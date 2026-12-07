import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const workspaceInput = z.string().uuid();

export const getDashboardAnalytics = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ workspaceId: workspaceInput }))
  .handler(async ({ data, context }) => {
    const { supabase } = context;
    const since = new Date(Date.now() - 30 * 86400000).toISOString();
    const [
      assistantsResult,
      devicesResult,
      conversationsResult,
      messagesResult,
      feedbackResult,
      usageResult,
    ] = await Promise.all([
      supabase.from("assistants").select("id,name,status").eq("workspace_id", data.workspaceId),
      supabase.from("devices").select("id,connection_status").eq("workspace_id", data.workspaceId),
      supabase
        .from("conversations")
        .select("id,title,assistant_id,channel,started_at,ended_at")
        .eq("workspace_id", data.workspaceId)
        .eq("is_demo", false)
        .order("started_at", { ascending: false })
        .limit(500),
      supabase
        .from("messages")
        .select(
          "id,conversation_id,assistant_id,role,content,response_time_ms,token_usage,is_unanswered,created_at",
        )
        .eq("workspace_id", data.workspaceId)
        .gte("created_at", since)
        .order("created_at", { ascending: true })
        .limit(2000),
      supabase.from("feedback").select("rating").eq("workspace_id", data.workspaceId),
      supabase
        .from("usage_events")
        .select("tokens,estimated_cost,response_time_ms,created_at")
        .eq("workspace_id", data.workspaceId)
        .gte("created_at", since),
    ]);
    for (const result of [
      assistantsResult,
      devicesResult,
      conversationsResult,
      messagesResult,
      feedbackResult,
      usageResult,
    ])
      if (result.error) throw result.error;
    const assistants = assistantsResult.data ?? [];
    const devices = devicesResult.data ?? [];
    const conversations = conversationsResult.data ?? [];
    const messages = messagesResult.data ?? [];
    const feedback = feedbackResult.data ?? [];
    const usage = usageResult.data ?? [];
    const responseTimes = messages
      .map((message) => message.response_time_ms)
      .filter((value): value is number => typeof value === "number");
    const tokens = usage.reduce((sum, event) => sum + event.tokens, 0);
    const cost = usage.reduce((sum, event) => sum + Number(event.estimated_cost), 0);
    const positive = feedback.filter((item) => item.rating === 1).length;

    const volume = Array.from({ length: 14 }, (_, index) => {
      const date = new Date(Date.now() - (13 - index) * 86400000);
      const key = date.toISOString().slice(0, 10);
      return {
        date: key,
        label: `${date.getDate()}.${date.getMonth() + 1}`,
        conversations: conversations.filter(
          (conversation) => conversation.started_at.slice(0, 10) === key,
        ).length,
      };
    });

    const questionCounts = new Map<string, { question: string; count: number }>();
    for (const message of messages.filter((item) => item.role === "user")) {
      const key = message.content.trim().toLocaleLowerCase();
      const current = questionCounts.get(key);
      questionCounts.set(key, { question: message.content, count: (current?.count ?? 0) + 1 });
    }
    const frequentQuestions = [...questionCounts.values()]
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);
    const gaps = messages
      .flatMap((message, index) => {
        if (!message.is_unanswered) return [];
        const question = [...messages.slice(0, index)]
          .reverse()
          .find((item) => item.conversation_id === message.conversation_id && item.role === "user");
        return question
          ? [
              {
                id: message.id,
                question: question.content,
                assistantId: message.assistant_id,
                createdAt: message.created_at,
              },
            ]
          : [];
      })
      .slice(-8)
      .reverse();

    const performance = assistants.map((assistant) => {
      const assistantConversations = conversations.filter(
        (conversation) => conversation.assistant_id === assistant.id,
      );
      const times = messages
        .filter((message) => message.assistant_id === assistant.id)
        .map((message) => message.response_time_ms)
        .filter((value): value is number => typeof value === "number");
      return {
        id: assistant.id,
        name: assistant.name,
        conversations: assistantConversations.length,
        avgResponseMs: times.length
          ? Math.round(times.reduce((sum, value) => sum + value, 0) / times.length)
          : 0,
      };
    });

    return {
      totals: {
        assistants: assistants.length,
        devices: devices.filter((device) => device.connection_status === "simulated").length,
        conversations: conversations.length,
        avgResponseMs: responseTimes.length
          ? Math.round(responseTimes.reduce((sum, value) => sum + value, 0) / responseTimes.length)
          : 0,
        tokens,
        cost,
        satisfaction: feedback.length ? Math.round((positive / feedback.length) * 100) : 0,
      },
      volume,
      frequentQuestions,
      gaps,
      performance,
      recent: conversations.slice(0, 6).map((conversation) => ({
        ...conversation,
        assistantName:
          assistants.find((assistant) => assistant.id === conversation.assistant_id)?.name ??
          "Assistant",
      })),
    };
  });

export const getConversations = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(
    z.object({
      workspaceId: workspaceInput,
      search: z.string().max(120).optional(),
      assistantId: z.string().uuid().optional(),
      channel: z.enum(["playground", "robot", "widget", "api"]).optional(),
    }),
  )
  .handler(async ({ data, context }) => {
    let query = context.supabase
      .from("conversations")
      .select("id,title,assistant_id,channel,started_at,ended_at")
      .eq("workspace_id", data.workspaceId)
      .eq("is_demo", false)
      .order("started_at", { ascending: false })
      .limit(100);
    if (data.assistantId) query = query.eq("assistant_id", data.assistantId);
    if (data.channel) query = query.eq("channel", data.channel);
    const { data: conversations, error } = await query;
    if (error) throw error;
    const ids = (conversations ?? []).map((conversation) => conversation.id);
    const { data: messages, error: messagesError } = ids.length
      ? await context.supabase
          .from("messages")
          .select("id,conversation_id,role,content,sources,response_time_ms,token_usage,created_at")
          .in("conversation_id", ids)
          .order("created_at", { ascending: true })
      : { data: [], error: null };
    if (messagesError) throw messagesError;
    const search = data.search?.trim().toLocaleLowerCase();
    return (conversations ?? [])
      .map((conversation) => ({
        ...conversation,
        messages: (messages ?? []).filter((message) => message.conversation_id === conversation.id),
      }))
      .filter(
        (conversation) =>
          !search ||
          conversation.title.toLocaleLowerCase().includes(search) ||
          conversation.messages.some((message) =>
            message.content.toLocaleLowerCase().includes(search),
          ),
      );
  });

export const deleteConversation = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ conversationId: z.string().uuid() }))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("conversations")
      .delete()
      .eq("id", data.conversationId)
      .eq("is_demo", false);
    if (error) throw error;
    return { ok: true };
  });
