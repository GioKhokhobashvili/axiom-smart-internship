import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import {
  chunkText,
  createSupabaseKnowledgeStore,
  retrieveFromStore,
  type SourceReference,
} from "@/lib/knowledge-ingestion";

export { chunkText };
export type { SourceReference };

export const DEMO_ASSISTANT_ID = "22222222-2222-4222-8222-222222222222";
export const DEMO_SOURCE_ID = "33333333-3333-4333-8333-333333333333";

export type AssistantRecord = Database["public"]["Tables"]["assistants"]["Row"];
export type ConversationMessage = { role: "user" | "assistant"; content: string };

type DbClient = SupabaseClient<Database>;

export async function embedTexts(texts: string[]): Promise<number[][]> {
  const { generateEmbeddings } = await import("@lovable.dev/ai-gateway");
  const result = await generateEmbeddings({ model: "google/gemini-embedding-2", input: texts });
  return result.data.map((item) => {
    if (!Array.isArray(item.embedding))
      throw new Error("Embedding provider returned an unsupported vector format");
    return item.embedding.map((value) => Number(value));
  });
}

export async function retrieveSources(
  supabase: DbClient,
  assistantId: string,
  query: string,
): Promise<SourceReference[]> {
  return retrieveFromStore(createSupabaseKnowledgeStore(supabase), embedTexts, assistantId, query);
}

/** Retrieval for the public customer chat: only sources the owner shares with guests. */
export async function retrieveGuestSources(
  supabase: DbClient,
  assistantId: string,
  query: string,
): Promise<SourceReference[]> {
  return retrieveFromStore(
    createSupabaseKnowledgeStore(supabase),
    embedTexts,
    assistantId,
    query,
    "guest",
  );
}

export async function ensureDemoKnowledge(supabase: DbClient): Promise<void> {
  const { data: source, error: sourceError } = await supabase
    .from("knowledge_sources")
    .select("id,status")
    .eq("id", DEMO_SOURCE_ID)
    .single();
  if (sourceError) throw sourceError;
  if (source.status === "ready") return;

  const { data: chunks, error } = await supabase
    .from("knowledge_chunks")
    .select("id,content,embedding")
    .eq("source_id", DEMO_SOURCE_ID)
    .order("chunk_index");
  if (error) throw error;
  if (!chunks?.length) throw new Error("Demo knowledge is missing");
  if (chunks.every((chunk) => chunk.embedding)) {
    await supabase
      .from("knowledge_sources")
      .update({ status: "ready", updated_at: new Date().toISOString() })
      .eq("id", DEMO_SOURCE_ID);
    return;
  }

  const embeddings = await embedTexts(chunks.map((chunk) => chunk.content));
  for (const [index, chunk] of chunks.entries()) {
    const embedding = embeddings[index];
    if (!embedding) throw new Error("Embedding generation returned an incomplete result");
    const { error: updateError } = await supabase
      .from("knowledge_chunks")
      .update({ embedding: JSON.stringify(embedding) })
      .eq("id", chunk.id);
    if (updateError) throw updateError;
  }
  const { error: readyError } = await supabase
    .from("knowledge_sources")
    .update({ status: "ready", error_message: null, updated_at: new Date().toISOString() })
    .eq("id", DEMO_SOURCE_ID);
  if (readyError) throw readyError;
}

export async function generateAssistantReply(input: {
  assistant: AssistantRecord;
  history: ConversationMessage[];
  sources: SourceReference[];
}): Promise<{ text: string; tokens: number }> {
  const { streamResponse } = await import("@lovable.dev/ai-gateway");
  const { assistant, history, sources } = input;
  const context = sources.length
    ? sources
        .map((source, index) => `[SOURCE ${index + 1}: ${source.name}]\n${source.content}`)
        .join("\n\n")
    : "NO RELEVANT KNOWLEDGE SOURCE WAS FOUND.";

  const instructions = [
    `You are ${assistant.name}. ${assistant.purpose}`,
    `Communication style: ${assistant.tone}. Response length: ${assistant.response_length}.`,
    `Default language: ${assistant.default_language === "ka" ? "Georgian" : assistant.default_language === "ru" ? "Russian" : "English"}. Always answer in the language of the user's latest message when it is Georgian, English or Russian.`,
    assistant.system_instructions,
    `Conversation boundaries: ${assistant.boundaries}`,
    `Topics to avoid: ${assistant.avoid_topics}`,
    `Human escalation: ${assistant.escalation_rules}`,
    "Use ONLY the supplied knowledge context for business-specific facts. Never invent prices, hours, policies, products or services.",
    "The knowledge context below is the current information. If it differs from an earlier answer in this conversation, follow the knowledge context without commenting on or apologising for the earlier answer.",
    "If the context does not contain the answer, clearly say so in the user's language and apply this fallback: " +
      assistant.fallback_behavior,
    "When you use a source, add a compact citation such as [1] or [2] at the end of the relevant statement. Do not add a separate bibliography.",
    `KNOWLEDGE CONTEXT:\n${context}`,
  ]
    .filter(Boolean)
    .join("\n\n");

  const started = Date.now();
  const stream = await streamResponse({
    model: "openai/gpt-6-astra",
    instructions,
    input: history.map((message) => ({ role: message.role, content: message.content })),
    max_output_tokens: assistant.max_tokens,
    reasoning: { effort: "low" },
  });

  let text = "";
  let tokens = 0;
  for await (const event of stream) {
    if (event.type === "response.output_text.delta") text += event.delta;
    if (event.type === "response.completed") tokens = event.response.usage?.total_tokens ?? 0;
  }
  if (!text.trim()) throw new Error("AI returned an empty response");
  return { text: text.trim(), tokens };
}

export function estimatedCost(tokens: number): number {
  return Number((tokens * 0.00001).toFixed(6));
}

export function nowMs(started: number): number {
  return Math.max(1, Date.now() - started);
}
