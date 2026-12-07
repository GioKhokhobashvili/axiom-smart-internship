import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "@/integrations/supabase/types";

/** Vector size of google/gemini-embedding-2, the model every stored chunk uses. */
export const EMBEDDING_DIMENSIONS = 3072;
/** Largest document that is indexed in full. Bigger documents are rejected, never truncated. */
export const MAX_CHUNKS_PER_SOURCE = 512;
export const EMBEDDING_BATCH_SIZE = 32;
export const MIN_SIMILARITY = 0.34;

export const KNOWLEDGE_ERROR_CODES = [
  "no_readable_text",
  "document_too_large",
  "embedding_failed",
  "storage_failed",
  "source_unavailable",
] as const;
export type KnowledgeErrorCode = (typeof KNOWLEDGE_ERROR_CODES)[number];

export class KnowledgeIngestionError extends Error {
  readonly code: KnowledgeErrorCode;
  constructor(code: KnowledgeErrorCode, message?: string) {
    super(message ?? code);
    this.name = "KnowledgeIngestionError";
    this.code = code;
  }
}

export type SourceReference = {
  id: string;
  sourceId: string;
  name: string;
  content: string;
  similarity: number;
};
export type StagedChunk = { chunk_index: number; content: string; embedding: number[] };
export type MatchedChunk = {
  id: string;
  source_id: string;
  content: string;
  source_name: string;
  similarity: number;
};
export type EmbedFn = (texts: string[]) => Promise<number[][]>;

/**
 * Persistence used by ingestion and retrieval. Every write goes through a database
 * function that locks the source, so overlapping jobs are ordered by the database.
 */
export interface KnowledgeStore {
  /** Starts a job and returns its number; a later job always gets a higher number. */
  beginJob(sourceId: string, pending?: { content?: string; name?: string }): Promise<number>;
  /** Stores prepared chunks beside the active version. False means a newer version is already active. */
  stageChunks(sourceId: string, job: number, chunks: StagedChunk[]): Promise<boolean>;
  /** Switches content, chunks and citation name together. False means a newer version is already active. */
  activate(
    sourceId: string,
    job: number,
    version: { content: string; chunkCount: number; name?: string },
  ): Promise<boolean>;
  failJob(sourceId: string, job: number, error: string): Promise<void>;
  match(assistantId: string, embedding: number[], count: number): Promise<MatchedChunk[]>;
  /** Like `match`, limited to sources the owner shares with guests of the public customer chat. */
  matchGuest(assistantId: string, embedding: number[], count: number): Promise<MatchedChunk[]>;
}

export type IngestResult =
  | { status: "activated"; version: number; chunks: number }
  | { status: "superseded"; version: number }
  | { status: "failed"; version: number; code: KnowledgeErrorCode; message: string };

export function chunkText(input: string, targetSize = 1100, overlap = 140): string[] {
  const normalized = input
    .replace(/\r\n/g, "\n")
    .replace(/[\t ]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  if (!normalized) return [];
  const chunks: string[] = [];
  let start = 0;
  while (start < normalized.length) {
    let end = Math.min(start + targetSize, normalized.length);
    if (end < normalized.length) {
      const paragraph = normalized.lastIndexOf("\n\n", end);
      const sentence = normalized.lastIndexOf(". ", end);
      const boundary = Math.max(paragraph, sentence);
      if (boundary > start + Math.floor(targetSize * 0.55))
        end = boundary + (boundary === paragraph ? 2 : 1);
    }
    const chunk = normalized.slice(start, end).trim();
    if (chunk) chunks.push(chunk);
    if (end >= normalized.length) break;
    start = Math.max(start + 1, end - overlap);
  }
  return chunks;
}

function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (typeof error === "object" && error !== null && "message" in error)
    return String(error.message);
  return "Processing failed";
}

function assertEmbeddings(embeddings: number[][], expected: number): void {
  if (embeddings.length !== expected)
    throw new KnowledgeIngestionError(
      "embedding_failed",
      "Embedding generation returned an incomplete result",
    );
  for (const embedding of embeddings) {
    if (
      !Array.isArray(embedding) ||
      embedding.length !== EMBEDDING_DIMENSIONS ||
      !embedding.every(Number.isFinite)
    ) {
      throw new KnowledgeIngestionError(
        "embedding_failed",
        "Embedding generation returned an unsupported vector",
      );
    }
  }
}

/**
 * Builds a complete replacement version of a source and activates it only when every
 * chunk is embedded and stored. Until then, and after any failure, the previous
 * successful version stays the one retrieval uses.
 */
export async function ingestKnowledgeVersion(input: {
  store: KnowledgeStore;
  embed: EmbedFn;
  sourceId: string;
  loadContent: () => Promise<string>;
  /** New content or name requested by the manager, remembered so a failed update can be retried. */
  pending?: { content?: string; name?: string };
  /** Citation name to switch to together with the new chunks. */
  name?: string;
}): Promise<IngestResult> {
  const { store, embed, sourceId } = input;
  const version = await store.beginJob(sourceId, input.pending);
  try {
    let content: string;
    try {
      content = await input.loadContent();
    } catch (error) {
      if (error instanceof KnowledgeIngestionError) throw error;
      throw new KnowledgeIngestionError("source_unavailable", errorMessage(error));
    }
    const chunks = chunkText(content);
    if (!chunks.length) throw new KnowledgeIngestionError("no_readable_text");
    if (chunks.length > MAX_CHUNKS_PER_SOURCE) {
      throw new KnowledgeIngestionError(
        "document_too_large",
        `Document needs ${chunks.length} searchable chunks; the limit is ${MAX_CHUNKS_PER_SOURCE}`,
      );
    }

    for (let offset = 0; offset < chunks.length; offset += EMBEDDING_BATCH_SIZE) {
      const batch = chunks.slice(offset, offset + EMBEDDING_BATCH_SIZE);
      let embeddings: number[][];
      try {
        embeddings = await embed(batch);
      } catch (error) {
        if (error instanceof KnowledgeIngestionError) throw error;
        throw new KnowledgeIngestionError("embedding_failed", errorMessage(error));
      }
      assertEmbeddings(embeddings, batch.length);
      let accepted: boolean;
      try {
        accepted = await store.stageChunks(
          sourceId,
          version,
          batch.map((chunk, index) => ({
            chunk_index: offset + index,
            content: chunk,
            embedding: embeddings[index] ?? [],
          })),
        );
      } catch (error) {
        throw new KnowledgeIngestionError("storage_failed", errorMessage(error));
      }
      if (!accepted) return { status: "superseded", version };
    }

    let activated: boolean;
    try {
      activated = await store.activate(sourceId, version, {
        content,
        chunkCount: chunks.length,
        ...(input.name !== undefined ? { name: input.name } : {}),
      });
    } catch (error) {
      throw new KnowledgeIngestionError("storage_failed", errorMessage(error));
    }
    return activated
      ? { status: "activated", version, chunks: chunks.length }
      : { status: "superseded", version };
  } catch (error) {
    const code: KnowledgeErrorCode =
      error instanceof KnowledgeIngestionError ? error.code : "storage_failed";
    const message = errorMessage(error);
    console.error("Knowledge ingestion failed", { sourceId, version, code, message });
    try {
      await store.failJob(sourceId, version, code);
    } catch (failError) {
      console.error("Could not record failed knowledge job", failError);
    }
    return { status: "failed", version, code, message };
  }
}

export async function retrieveFromStore(
  store: Pick<KnowledgeStore, "match" | "matchGuest">,
  embed: EmbedFn,
  assistantId: string,
  query: string,
  audience: "owner" | "guest" = "owner",
): Promise<SourceReference[]> {
  const [embedding] = await embed([query]);
  if (!embedding) return [];
  const rows =
    audience === "guest"
      ? await store.matchGuest(assistantId, embedding, 5)
      : await store.match(assistantId, embedding, 5);
  return rows
    .filter((row) => row.similarity >= MIN_SIMILARITY)
    .map((row) => ({
      id: row.id,
      sourceId: row.source_id,
      name: row.source_name,
      content: row.content,
      similarity: row.similarity,
    }));
}

export function createSupabaseKnowledgeStore(supabase: SupabaseClient<Database>): KnowledgeStore {
  return {
    async beginJob(sourceId, pending) {
      const { data, error } = await supabase.rpc("begin_knowledge_job", {
        p_source_id: sourceId,
        ...(pending?.content !== undefined ? { p_content: pending.content } : {}),
        ...(pending?.name !== undefined ? { p_name: pending.name } : {}),
      });
      if (error) throw error;
      return data;
    },
    async stageChunks(sourceId, job, chunks) {
      const { data, error } = await supabase.rpc("stage_knowledge_chunks", {
        p_source_id: sourceId,
        p_job: job,
        p_chunks: chunks as unknown as Json,
      });
      if (error) throw error;
      return data;
    },
    async activate(sourceId, job, version) {
      const { data, error } = await supabase.rpc("activate_knowledge_version", {
        p_source_id: sourceId,
        p_job: job,
        p_content: version.content,
        p_expected_chunks: version.chunkCount,
        ...(version.name !== undefined ? { p_name: version.name } : {}),
      });
      if (error) throw error;
      return data;
    },
    async failJob(sourceId, job, error) {
      const { error: rpcError } = await supabase.rpc("fail_knowledge_job", {
        p_source_id: sourceId,
        p_job: job,
        p_error: error,
      });
      if (rpcError) throw rpcError;
    },
    async match(assistantId, embedding, count) {
      const { data, error } = await supabase.rpc("match_knowledge_chunks", {
        p_assistant_id: assistantId,
        p_query_embedding: JSON.stringify(embedding),
        p_match_count: count,
      });
      if (error) throw error;
      return data ?? [];
    },
    async matchGuest(assistantId, embedding, count) {
      const { data, error } = await supabase.rpc("match_guest_knowledge_chunks", {
        p_assistant_id: assistantId,
        p_query_embedding: JSON.stringify(embedding),
        p_match_count: count,
      });
      if (error) throw error;
      return data ?? [];
    },
  };
}
