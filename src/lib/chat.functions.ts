import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import {
  estimatedCost,
  generateAssistantReply,
  nowMs,
  retrieveSources,
  type ConversationMessage,
  type SourceReference,
} from "@/lib/ai-service";

export const sendWorkspaceMessage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      assistantId: z.string().uuid(),
      message: z.string().trim().min(1).max(2000),
      sessionId: z.string().uuid(),
      channel: z.enum(["playground", "robot"]).default("playground"),
    }),
  )
  .handler(async ({ data, context }) => {
    const started = Date.now();
    const { supabase, userId } = context;
    const { data: assistant, error: assistantError } = await supabase
      .from("assistants")
      .select("*")
      .eq("id", data.assistantId)
      .neq("status", "inactive")
      .single();
    if (assistantError) throw assistantError;
    const sessionKey = `${userId}:${data.sessionId}`;
    let { data: conversation } = await supabase
      .from("conversations")
      .select("*")
      .eq("session_key", sessionKey)
      .eq("assistant_id", assistant.id)
      .eq("is_demo", false)
      .maybeSingle();
    if (!conversation) {
      const { data: created, error } = await supabase
        .from("conversations")
        .insert({
          workspace_id: assistant.workspace_id,
          assistant_id: assistant.id,
          title: data.message.slice(0, 80),
          channel: data.channel,
          session_key: sessionKey,
          created_by: userId,
        })
        .select("*")
        .single();
      if (error) throw error;
      conversation = created;
    }
    const { data: previous, error: historyError } = await supabase
      .from("messages")
      .select("role,content")
      .eq("conversation_id", conversation.id)
      .order("created_at", { ascending: false })
      .limit(assistant.memory_turns * 2);
    if (historyError) throw historyError;
    const history = (previous ?? []).reverse().reduce<ConversationMessage[]>((result, message) => {
      if (message.role === "user") result.push({ role: "user", content: message.content });
      if (message.role === "assistant")
        result.push({ role: "assistant", content: message.content });
      return result;
    }, []);
    const { error: userError } = await supabase.from("messages").insert({
      conversation_id: conversation.id,
      workspace_id: assistant.workspace_id,
      assistant_id: assistant.id,
      role: "user",
      content: data.message,
    });
    if (userError) throw userError;
    const sources = assistant.retrieval_enabled
      ? await retrieveSources(supabase, assistant.id, data.message)
      : [];
    const reply = await generateAssistantReply({
      assistant,
      history: [...history, { role: "user", content: data.message }],
      sources,
    });
    const responseTimeMs = nowMs(started);
    const { data: saved, error: saveError } = await supabase
      .from("messages")
      .insert({
        conversation_id: conversation.id,
        workspace_id: assistant.workspace_id,
        assistant_id: assistant.id,
        role: "assistant",
        content: reply.text,
        sources,
        token_usage: reply.tokens,
        response_time_ms: responseTimeMs,
        is_unanswered: sources.length === 0,
      })
      .select("id")
      .single();
    if (saveError) throw saveError;
    await supabase.from("usage_events").insert({
      workspace_id: assistant.workspace_id,
      assistant_id: assistant.id,
      conversation_id: conversation.id,
      tokens: reply.tokens,
      estimated_cost: estimatedCost(reply.tokens),
      response_time_ms: responseTimeMs,
    });
    await supabase
      .from("conversations")
      .update({ ended_at: new Date().toISOString() })
      .eq("id", conversation.id);
    return { id: saved.id, content: reply.text, sources, responseTimeMs, tokens: reply.tokens };
  });

export const submitMessageFeedback = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({ messageId: z.string().uuid(), rating: z.union([z.literal(1), z.literal(-1)]) }),
  )
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { data: message, error } = await supabase
      .from("messages")
      .select("id,conversation_id,workspace_id")
      .eq("id", data.messageId)
      .single();
    if (error) throw error;
    const { error: feedbackError } = await supabase.from("feedback").upsert(
      {
        message_id: message.id,
        conversation_id: message.conversation_id,
        workspace_id: message.workspace_id,
        rating: data.rating,
        created_by: userId,
      },
      { onConflict: "message_id,created_by" },
    );
    if (feedbackError) throw feedbackError;
    return { ok: true };
  });

const storedSource = z.object({
  id: z.string(),
  sourceId: z.string(),
  name: z.string(),
  content: z.string(),
  similarity: z.number(),
});

type TranscriptMessage = {
  id: string;
  role: "user" | "assistant";
  content: string;
  sources?: SourceReference[];
  responseTimeMs?: number;
  tokens?: number;
};

/** The saved turns of one of the signed-in user's own sessions, so a test conversation survives leaving and returning. */
export const getSessionTranscript = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ assistantId: z.string().uuid(), sessionId: z.string().uuid() }))
  .handler(async ({ data, context }): Promise<TranscriptMessage[]> => {
    const { supabase, userId } = context;
    const { data: conversation, error } = await supabase
      .from("conversations")
      .select("id")
      .eq("session_key", `${userId}:${data.sessionId}`)
      .eq("assistant_id", data.assistantId)
      .eq("is_demo", false)
      .maybeSingle();
    if (error) throw error;
    if (!conversation) return [];
    const { data: messages, error: messagesError } = await supabase
      .from("messages")
      .select("id,role,content,sources,response_time_ms,token_usage")
      .eq("conversation_id", conversation.id)
      .order("created_at", { ascending: true })
      .limit(200);
    if (messagesError) throw messagesError;
    return (messages ?? []).flatMap((message): TranscriptMessage[] => {
      if (message.role === "user")
        return [{ id: message.id, role: "user", content: message.content }];
      if (message.role !== "assistant") return [];
      const sources = z.array(storedSource).safeParse(message.sources);
      return [
        {
          id: message.id,
          role: "assistant",
          content: message.content,
          sources: sources.success ? sources.data : [],
          ...(message.response_time_ms ? { responseTimeMs: message.response_time_ms } : {}),
          tokens: message.token_usage,
        },
      ];
    });
  });
