import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { vector } from "@electric-sql/pglite-pgvector";
import {
  EMBEDDING_DIMENSIONS,
  type KnowledgeStore,
  type MatchedChunk,
} from "@/lib/knowledge-ingestion";

const MIGRATIONS_DIR = path.resolve(__dirname, "../../../drizzle/migrations");

/**
 * A real Postgres (with pgvector) running in-process, built from the project's own
 * migration files, so tests exercise the actual tables, policies and functions.
 */
export async function createKnowledgeDb(): Promise<PGlite> {
  const db = await PGlite.create({ extensions: { vector } });
  // The minimum of the hosted platform that the migrations assume to exist.
  await db.exec(`
    CREATE ROLE anon NOLOGIN; CREATE ROLE authenticated NOLOGIN; CREATE ROLE service_role NOLOGIN BYPASSRLS;
    CREATE SCHEMA auth; CREATE SCHEMA extensions;
    CREATE EXTENSION vector SCHEMA extensions;
    CREATE TABLE auth.users (id uuid PRIMARY KEY, email text, raw_user_meta_data jsonb NOT NULL DEFAULT '{}'::jsonb);
    CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
    GRANT USAGE ON SCHEMA public, auth, extensions TO anon, authenticated, service_role;
    SET search_path TO public, extensions;
    SET check_function_bodies = off;
  `);
  const files = readdirSync(MIGRATIONS_DIR)
    .filter((file) => file.endsWith(".sql"))
    .sort();
  for (const file of files) await db.exec(readFileSync(path.join(MIGRATIONS_DIR, file), "utf8"));
  await db.exec("SET check_function_bodies = on;");
  return db;
}

async function asUser<T>(db: PGlite, userId: string, run: () => Promise<T>): Promise<T> {
  await db.exec(
    `SET ROLE authenticated; SELECT set_config('request.jwt.claim.sub', '${userId}', false);`,
  );
  try {
    return await run();
  } finally {
    await db.exec(`RESET ROLE; SELECT set_config('request.jwt.claim.sub', '', false);`);
  }
}

/** The same database functions the app calls, executed as a signed-in user so row-level security applies. */
export function createTestKnowledgeStore(db: PGlite, userId: string): KnowledgeStore {
  return {
    beginJob: (sourceId, pending) =>
      asUser(db, userId, async () => {
        const result = await db.query<{ job: number }>(
          "SELECT public.begin_knowledge_job($1, $2, $3) AS job",
          [sourceId, pending?.content ?? null, pending?.name ?? null],
        );
        return result.rows[0]!.job;
      }),
    stageChunks: (sourceId, job, chunks) =>
      asUser(db, userId, async () => {
        const result = await db.query<{ ok: boolean }>(
          "SELECT public.stage_knowledge_chunks($1, $2, $3::jsonb) AS ok",
          [sourceId, job, JSON.stringify(chunks)],
        );
        return result.rows[0]!.ok;
      }),
    activate: (sourceId, job, version) =>
      asUser(db, userId, async () => {
        const result = await db.query<{ ok: boolean }>(
          "SELECT public.activate_knowledge_version($1, $2, $3, $4, $5) AS ok",
          [sourceId, job, version.content, version.chunkCount, version.name ?? null],
        );
        return result.rows[0]!.ok;
      }),
    failJob: (sourceId, job, error) =>
      asUser(db, userId, async () => {
        await db.query("SELECT public.fail_knowledge_job($1, $2, $3)", [sourceId, job, error]);
      }),
    match: (assistantId, embedding, count) =>
      asUser(db, userId, async () => {
        const result = await db.query<MatchedChunk>(
          "SELECT * FROM public.match_knowledge_chunks($1, $2::extensions.vector, $3)",
          [assistantId, JSON.stringify(embedding), count],
        );
        return result.rows;
      }),
    // The public chat runs with the server's own access, never as a signed-in user.
    matchGuest: async (assistantId, embedding, count) => {
      const result = await db.query<MatchedChunk>(
        "SELECT * FROM public.match_guest_knowledge_chunks($1, $2::extensions.vector, $3)",
        [assistantId, JSON.stringify(embedding), count],
      );
      return result.rows;
    },
  };
}

export type Tenant = { userId: string; workspaceId: string; assistantId: string };

let counter = 0;
function uuid(): string {
  counter += 1;
  return `00000000-0000-4000-8000-${counter.toString(16).padStart(12, "0")}`;
}

/** Creates a business owner with their own workspace and assistant. */
export async function createTenant(db: PGlite, label: string): Promise<Tenant> {
  const tenant = { userId: uuid(), workspaceId: uuid(), assistantId: uuid() };
  await db.query("INSERT INTO auth.users (id, email) VALUES ($1, $2)", [
    tenant.userId,
    `${label}@example.test`,
  ]);
  await db.query(
    "INSERT INTO public.workspaces (id, name, slug, created_by) VALUES ($1, $2, $3, $4)",
    [tenant.workspaceId, label, `${label}-${counter}`, tenant.userId],
  );
  await db.query(
    "INSERT INTO public.workspace_members (workspace_id, user_id, role) VALUES ($1, $2, 'owner')",
    [tenant.workspaceId, tenant.userId],
  );
  await db.query("INSERT INTO public.assistants (id, workspace_id, name) VALUES ($1, $2, $3)", [
    tenant.assistantId,
    tenant.workspaceId,
    `${label} assistant`,
  ]);
  return tenant;
}

/** Creates a not-yet-processed source the way the app does: as the signed-in owner. */
export async function createSource(db: PGlite, tenant: Tenant, name: string): Promise<string> {
  const id = uuid();
  await asUser(db, tenant.userId, async () => {
    await db.query(
      "INSERT INTO public.knowledge_sources (id, workspace_id, assistant_id, name, source_type, status) VALUES ($1, $2, $3, $4, 'text', 'processing')",
      [id, tenant.workspaceId, tenant.assistantId, name],
    );
  });
  return id;
}

export type SourceState = {
  name: string;
  content: string;
  status: string;
  error_message: string | null;
  update_status: string;
  update_error: string | null;
  active_version: number;
  active_chunk_count: number;
  pending_content: string | null;
};

export async function sourceState(db: PGlite, sourceId: string): Promise<SourceState> {
  const result = await db.query<SourceState>(
    "SELECT name, content, status, error_message, update_status, update_error, active_version, active_chunk_count, pending_content FROM public.knowledge_sources WHERE id = $1",
    [sourceId],
  );
  return result.rows[0]!;
}

/** Every stored chunk of a source, including staged ones that retrieval must not see. */
export async function storedChunks(
  db: PGlite,
  sourceId: string,
): Promise<{ version: number; chunk_index: number; content: string }[]> {
  const result = await db.query<{ version: number; chunk_index: number; content: string }>(
    "SELECT version, chunk_index, content FROM public.knowledge_chunks WHERE source_id = $1 ORDER BY version, chunk_index",
    [sourceId],
  );
  return result.rows;
}

function hash(token: string): number {
  let value = 2166136261;
  for (let index = 0; index < token.length; index += 1) {
    value ^= token.charCodeAt(index);
    value = Math.imul(value, 16777619);
  }
  return (value >>> 0) % EMBEDDING_DIMENSIONS;
}

/**
 * Controlled stand-in for the AI embedding model: a deterministic bag-of-words vector
 * of the real size, so texts that share words are close and results never vary.
 */
export function fixtureEmbedding(text: string): number[] {
  const vectorValues = new Array<number>(EMBEDDING_DIMENSIONS).fill(0);
  for (const token of text.toLowerCase().match(/[\p{L}\p{N}:]+/gu) ?? []) {
    const slot = hash(token);
    vectorValues[slot] = (vectorValues[slot] ?? 0) + 1;
  }
  const length = Math.sqrt(vectorValues.reduce((sum, value) => sum + value * value, 0)) || 1;
  return vectorValues.map((value) => value / length);
}

export async function fixtureEmbed(texts: string[]): Promise<number[][]> {
  return texts.map(fixtureEmbedding);
}
