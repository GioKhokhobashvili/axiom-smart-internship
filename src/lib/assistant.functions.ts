import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { languages } from "@/lib/i18n";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const assistantInput = z.object({
  workspaceId: z.string().uuid(),
  name: z.string().trim().min(2).max(80),
  description: z.string().max(500).default(""),
  industry: z.enum(["hotel", "restaurant", "retail", "healthcare", "education", "office", "other"]),
  purpose: z.string().max(1000).default(""),
  tone: z.enum(["friendly", "professional", "formal", "casual"]),
  defaultLanguage: z.enum(languages),
  supportedLanguages: z.array(z.enum(languages)).min(1).max(languages.length),
  responseLength: z.enum(["concise", "balanced", "detailed"]),
  welcomeMessage: z.string().max(1000).default(""),
  systemInstructions: z.string().max(5000).default(""),
  boundaries: z.string().max(2000).default(""),
  avoidTopics: z.string().max(2000).default(""),
  escalationRules: z.string().max(2000).default(""),
  maxTokens: z.number().int().min(128).max(4000),
  memoryTurns: z.number().int().min(0).max(20),
  retrievalEnabled: z.boolean(),
  fallbackBehavior: z.string().max(1000),
  status: z.enum(["draft", "active", "inactive"]),
  avatarUrl: z.string().url().max(1000).optional().or(z.literal("")),
  temperature: z.number().min(0).max(2),
});

function databaseValues(data: z.infer<typeof assistantInput>, userId: string) {
  return {
    workspace_id: data.workspaceId,
    name: data.name,
    description: data.description,
    industry: data.industry,
    purpose: data.purpose,
    tone: data.tone,
    default_language: data.defaultLanguage,
    supported_languages: data.supportedLanguages,
    response_length: data.responseLength,
    welcome_message: data.welcomeMessage,
    system_instructions: data.systemInstructions,
    boundaries: data.boundaries,
    avoid_topics: data.avoidTopics,
    escalation_rules: data.escalationRules,
    max_tokens: data.maxTokens,
    memory_turns: data.memoryTurns,
    retrieval_enabled: data.retrievalEnabled,
    fallback_behavior: data.fallbackBehavior,
    status: data.status,
    avatar_url: data.avatarUrl || null,
    temperature: data.temperature,
    created_by: userId,
  };
}

export const listAssistants = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ workspaceId: z.string().uuid() }))
  .handler(async ({ data, context }) => {
    const [{ data: assistants, error }, { data: sources, error: sourcesError }] = await Promise.all(
      [
        context.supabase
          .from("assistants")
          .select("*")
          .eq("workspace_id", data.workspaceId)
          .order("created_at", { ascending: false }),
        context.supabase
          .from("knowledge_sources")
          .select("assistant_id,status")
          .eq("workspace_id", data.workspaceId),
      ],
    );
    if (error) throw error;
    if (sourcesError) throw sourcesError;
    return (assistants ?? []).map((assistant) => ({
      ...assistant,
      sourceCount: (sources ?? []).filter((source) => source.assistant_id === assistant.id).length,
      readySourceCount: (sources ?? []).filter(
        (source) => source.assistant_id === assistant.id && source.status === "ready",
      ).length,
    }));
  });

export const createAssistant = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(assistantInput)
  .handler(async ({ data, context }) => {
    const { data: assistant, error } = await context.supabase
      .from("assistants")
      .insert(databaseValues(data, context.userId))
      .select("*")
      .single();
    if (error) throw error;
    return assistant;
  });

export const updateAssistant = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(assistantInput.extend({ assistantId: z.string().uuid() }))
  .handler(async ({ data, context }) => {
    const values = databaseValues(data, context.userId);
    const { data: assistant, error } = await context.supabase
      .from("assistants")
      .update({ ...values, updated_at: new Date().toISOString() })
      .eq("id", data.assistantId)
      .eq("workspace_id", data.workspaceId)
      .select("*")
      .single();
    if (error) throw error;
    return assistant;
  });

export const updateAssistantStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({ assistantId: z.string().uuid(), status: z.enum(["draft", "active", "inactive"]) }),
  )
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("assistants")
      .update({ status: data.status, updated_at: new Date().toISOString() })
      .eq("id", data.assistantId);
    if (error) throw error;
    return { ok: true };
  });
