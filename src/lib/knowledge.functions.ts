import { createServerFn } from "@tanstack/react-start";
import { getRequestHeader } from "@tanstack/react-start/server";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Database } from "@/integrations/supabase/types";
import { embedTexts } from "@/lib/ai-service";
import {
  createSupabaseKnowledgeStore,
  ingestKnowledgeVersion,
  KnowledgeIngestionError,
  type EmbedFn,
} from "@/lib/knowledge-ingestion";
import { resolveTestFault, TEST_FAULT_HEADER } from "@/lib/test-faults";

type DbClient = SupabaseClient<Database>;
const textSourceTypes = ["text", "faq", "catalog", "service"] as const;

export type IngestionResponse = {
  ok: boolean;
  sourceId: string;
  status: "activated" | "superseded" | "failed";
  chunks: number;
  /** Why processing failed; one of the knowledge error codes. */
  code: string | null;
  /** True when a failed update left an earlier successful version in use. */
  previousVersionKept: boolean;
};

/** The real embedder, except on the development server when a test run asks for a controlled failure. The branch is removed from published builds. */
function ingestionEmbed(): EmbedFn {
  if (import.meta.env.DEV) {
    const fault = resolveTestFault({ dev: true, header: getRequestHeader(TEST_FAULT_HEADER) });
    if (fault === "embedding")
      return async () => {
        throw new Error("Simulated embedding failure (test run)");
      };
  }
  return embedTexts;
}

/** Prepares a new version of a source and reports whether it went live, without ever dropping the live one. */
async function runIngestion(
  supabase: DbClient,
  sourceId: string,
  options: {
    loadContent: () => Promise<string>;
    pending?: { content?: string; name?: string };
    name?: string;
  },
): Promise<IngestionResponse> {
  const result = await ingestKnowledgeVersion({
    store: createSupabaseKnowledgeStore(supabase),
    embed: ingestionEmbed(),
    sourceId,
    ...options,
  });
  if (result.status === "activated")
    return {
      ok: true,
      sourceId,
      status: "activated",
      chunks: result.chunks,
      code: null,
      previousVersionKept: false,
    };
  if (result.status === "superseded")
    return {
      ok: true,
      sourceId,
      status: "superseded",
      chunks: 0,
      code: null,
      previousVersionKept: true,
    };
  const { data: source } = await supabase
    .from("knowledge_sources")
    .select("status")
    .eq("id", sourceId)
    .maybeSingle();
  return {
    ok: false,
    sourceId,
    status: "failed",
    chunks: 0,
    code: result.code,
    previousVersionKept: source?.status === "ready",
  };
}

async function extractDocument(file: Blob, extension: string): Promise<string> {
  if (extension === "pdf") {
    const { extractText, getDocumentProxy } = await import("unpdf");
    const pdf = await getDocumentProxy(new Uint8Array(await file.arrayBuffer()));
    const extracted = await extractText(pdf, { mergePages: true });
    return extracted.text;
  }
  return file.text();
}

function privateAddress(address: string): boolean {
  const value = address.toLowerCase();
  return (
    value === "localhost" ||
    value === "::1" ||
    value.startsWith("fc") ||
    value.startsWith("fd") ||
    value.startsWith("fe80") ||
    /^(0|10|127|169\.254|192\.168|224|255)\./.test(value) ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(value) ||
    /^100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\./.test(value)
  );
}

async function assertPublicUrl(raw: string): Promise<URL> {
  const url = new URL(raw);
  if (
    !["http:", "https:"].includes(url.protocol) ||
    url.username ||
    url.password ||
    privateAddress(url.hostname)
  )
    throw new Error("Only public HTTP(S) URLs are supported");
  const response = await fetch(
    `https://cloudflare-dns.com/dns-query?name=${encodeURIComponent(url.hostname)}&type=A`,
    { headers: { accept: "application/dns-json" } },
  );
  if (!response.ok) throw new Error("Could not verify website address");
  const dns = (await response.json()) as { Answer?: { data?: string }[] };
  const addresses =
    dns.Answer?.map((answer) => answer.data).filter((value): value is string => Boolean(value)) ??
    [];
  if (!addresses.length || addresses.some(privateAddress))
    throw new Error("Private or unresolvable website addresses are blocked");
  return url;
}

async function fetchPublicText(raw: string): Promise<string> {
  let url = await assertPublicUrl(raw);
  for (let redirects = 0; redirects < 4; redirects += 1) {
    const response = await fetch(url, {
      redirect: "manual",
      signal: AbortSignal.timeout(12000),
      headers: { "User-Agent": "AxiomKnowledgeBot/1.0", Accept: "text/html,text/plain" },
    });
    if ([301, 302, 303, 307, 308].includes(response.status)) {
      const location = response.headers.get("location");
      if (!location) throw new Error("Invalid website redirect");
      url = await assertPublicUrl(new URL(location, url).toString());
      continue;
    }
    if (!response.ok) throw new Error(`Website returned ${response.status}`);
    const type = response.headers.get("content-type") ?? "";
    if (!type.includes("text/") && !type.includes("application/xhtml"))
      throw new Error("Website did not return readable text");
    const length = Number(response.headers.get("content-length") ?? 0);
    if (length > 2_000_000) throw new Error("Website content is too large");
    const html = (await response.text()).slice(0, 500_000);
    return html
      .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, " ")
      .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, " ")
      .replace(/<[^>]+>/g, " ")
      .replace(/&nbsp;/g, " ")
      .replace(/&amp;/g, "&")
      .replace(/&lt;/g, "<")
      .replace(/&gt;/g, ">")
      .replace(/\s+/g, " ")
      .trim();
  }
  throw new Error("Too many website redirects");
}

export const listKnowledgeSources = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({ workspaceId: z.string().uuid(), assistantId: z.string().uuid().optional() }),
  )
  .handler(async ({ data, context }) => {
    let query = context.supabase
      .from("knowledge_sources")
      .select(
        "id,workspace_id,assistant_id,name,source_type,original_url,storage_path,status,error_message,update_status,update_error,active_chunk_count,guest_visible,metadata,created_at,updated_at,content,pending_content",
      )
      .eq("workspace_id", data.workspaceId)
      .order("created_at", { ascending: false });
    if (data.assistantId) query = query.eq("assistant_id", data.assistantId);
    const { data: sources, error } = await query;
    if (error) throw error;
    return (sources ?? []).map(({ content, pending_content, active_chunk_count, ...source }) => ({
      ...source,
      // What the assistant currently answers from; for a source that never succeeded, the text waiting to be processed.
      preview: (source.status === "ready" ? content : content || pending_content || "").slice(
        0,
        400,
      ),
      chunkCount: source.status === "ready" ? active_chunk_count : 0,
      hasPendingUpdate: pending_content !== null,
    }));
  });

export const getKnowledgeSourceContent = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ sourceId: z.string().uuid() }))
  .handler(async ({ data, context }) => {
    const { data: source, error } = await context.supabase
      .from("knowledge_sources")
      .select("id,name,content,pending_content,pending_name")
      .eq("id", data.sourceId)
      .single();
    if (error) throw error;
    return {
      id: source.id,
      name: source.pending_name ?? source.name,
      content: source.pending_content ?? source.content,
    };
  });

export const addTextKnowledge = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      assistantId: z.string().uuid(),
      name: z.string().trim().min(2).max(160),
      content: z.string().trim().min(10).max(300000),
      sourceType: z.enum(textSourceTypes).default("text"),
    }),
  )
  .handler(async ({ data, context }): Promise<IngestionResponse> => {
    const { supabase } = context;
    const { data: assistant, error: assistantError } = await supabase
      .from("assistants")
      .select("id,workspace_id")
      .eq("id", data.assistantId)
      .single();
    if (assistantError) throw assistantError;
    const { data: source, error } = await supabase
      .from("knowledge_sources")
      .insert({
        workspace_id: assistant.workspace_id,
        assistant_id: assistant.id,
        name: data.name,
        source_type: data.sourceType,
        status: "processing",
      })
      .select("id")
      .single();
    if (error) throw error;
    return runIngestion(supabase, source.id, {
      pending: { content: data.content },
      loadContent: async () => data.content,
    });
  });

export const updateTextKnowledge = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      sourceId: z.string().uuid(),
      name: z.string().trim().min(2).max(160),
      content: z.string().trim().min(10).max(300000),
    }),
  )
  .handler(async ({ data, context }): Promise<IngestionResponse> => {
    const { supabase } = context;
    const { data: source, error } = await supabase
      .from("knowledge_sources")
      .select("id,source_type")
      .eq("id", data.sourceId)
      .single();
    if (error) throw error;
    if (!(textSourceTypes as readonly string[]).includes(source.source_type))
      throw new Error("Only text sources can be edited");
    return runIngestion(supabase, source.id, {
      pending: { content: data.content, name: data.name },
      name: data.name,
      loadContent: async () => data.content,
    });
  });

export const addUrlKnowledge = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      assistantId: z.string().uuid(),
      name: z.string().trim().min(2).max(160),
      url: z.string().url().max(2000),
    }),
  )
  .handler(async ({ data, context }): Promise<IngestionResponse> => {
    const { supabase } = context;
    const { data: assistant, error: assistantError } = await supabase
      .from("assistants")
      .select("id,workspace_id")
      .eq("id", data.assistantId)
      .single();
    if (assistantError) throw assistantError;
    const { data: source, error } = await supabase
      .from("knowledge_sources")
      .insert({
        workspace_id: assistant.workspace_id,
        assistant_id: assistant.id,
        name: data.name,
        source_type: "url",
        original_url: data.url,
        status: "processing",
      })
      .select("id")
      .single();
    if (error) throw error;
    return runIngestion(supabase, source.id, { loadContent: () => fetchPublicText(data.url) });
  });

export const uploadKnowledgeFile = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((data: FormData) => data)
  .handler(async ({ data, context }): Promise<IngestionResponse> => {
    const file = data.get("file");
    const assistantId = data.get("assistantId");
    if (!(file instanceof File) || typeof assistantId !== "string")
      throw new Error("Invalid upload");
    if (file.size === 0 || file.size > 5_000_000)
      throw new Error("File must be between 1 byte and 5 MB");
    const extension = file.name.toLowerCase().split(".").pop();
    if (!extension || !["pdf", "txt", "csv"].includes(extension))
      throw new Error("Only PDF, TXT and CSV are supported");
    // Read the text before the file is handed to storage; a failure is reported on the source instead of losing the upload.
    const extraction = await extractDocument(file, extension).then(
      (text) => ({ text, error: null }),
      (error: unknown) => ({ text: "", error }),
    );
    const { supabase } = context;
    const { data: assistant, error: assistantError } = await supabase
      .from("assistants")
      .select("id,workspace_id")
      .eq("id", assistantId)
      .single();
    if (assistantError) throw assistantError;
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "-").slice(-120);
    const storagePath = `${assistant.workspace_id}/${assistant.id}/${crypto.randomUUID()}-${safeName}`;
    const contentType =
      extension === "pdf" ? "application/pdf" : extension === "csv" ? "text/csv" : "text/plain";
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error: uploadError } = await supabaseAdmin.storage
      .from("knowledge-documents")
      .upload(storagePath, file, { contentType, upsert: false });
    if (uploadError) throw uploadError;
    const { data: source, error } = await supabase
      .from("knowledge_sources")
      .insert({
        workspace_id: assistant.workspace_id,
        assistant_id: assistant.id,
        name: file.name,
        source_type: extension as "pdf" | "txt" | "csv",
        storage_path: storagePath,
        status: "processing",
        metadata: { size: file.size, contentType },
      })
      .select("id")
      .single();
    if (error) {
      await supabaseAdmin.storage.from("knowledge-documents").remove([storagePath]);
      throw error;
    }
    // The stored file stays the source of truth, so a failed first attempt can be retried from it.
    return runIngestion(supabase, source.id, {
      loadContent: async () => {
        if (extraction.error || !extraction.text.trim())
          throw new KnowledgeIngestionError("no_readable_text");
        return extraction.text;
      },
    });
  });

/** Reprocesses a source, or retries its failed update with the content that was waiting. */
export const reprocessKnowledgeSource = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ sourceId: z.string().uuid() }))
  .handler(async ({ data, context }): Promise<IngestionResponse> => {
    const { supabase } = context;
    const { data: source, error } = await supabase
      .from("knowledge_sources")
      .select("id,content,pending_content,pending_name,original_url,storage_path,source_type")
      .eq("id", data.sourceId)
      .single();
    if (error) throw error;
    return runIngestion(supabase, source.id, {
      ...(source.pending_name !== null ? { name: source.pending_name } : {}),
      loadContent: async () => {
        if (source.pending_content) return source.pending_content;
        if (source.original_url) return fetchPublicText(source.original_url);
        if (source.content) return source.content;
        if (source.storage_path) {
          const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
          const { data: file, error: downloadError } = await supabaseAdmin.storage
            .from("knowledge-documents")
            .download(source.storage_path);
          if (downloadError) throw downloadError;
          return extractDocument(file, source.source_type);
        }
        throw new KnowledgeIngestionError("no_readable_text");
      },
    });
  });

/** The owner decides which sources the public customer chat may search and quote. */
export const setKnowledgeGuestVisibility = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ sourceId: z.string().uuid(), guestVisible: z.boolean() }))
  .handler(async ({ data, context }) => {
    const { data: source, error } = await context.supabase
      .from("knowledge_sources")
      .update({ guest_visible: data.guestVisible })
      .eq("id", data.sourceId)
      .select("id,guest_visible")
      .single();
    if (error) throw error;
    return source;
  });

export const deleteKnowledgeSource = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ sourceId: z.string().uuid() }))
  .handler(async ({ data, context }) => {
    const { data: source, error } = await context.supabase
      .from("knowledge_sources")
      .select("id,storage_path")
      .eq("id", data.sourceId)
      .single();
    if (error) throw error;
    const { error: deleteError } = await context.supabase
      .from("knowledge_sources")
      .delete()
      .eq("id", source.id);
    if (deleteError) throw deleteError;
    if (source.storage_path) {
      const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
      await supabaseAdmin.storage.from("knowledge-documents").remove([source.storage_path]);
    }
    return { ok: true };
  });
