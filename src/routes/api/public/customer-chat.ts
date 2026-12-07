import { createFileRoute } from "@tanstack/react-router";
import { createHash } from "node:crypto";
import { customerInput, customerSessionKey, CUSTOMER_RATE_LIMIT } from "@/lib/customer-chat";
import { keepCitedSources } from "@/lib/citations";
import {
  estimatedCost,
  generateAssistantReply,
  nowMs,
  retrieveGuestSources,
  type ConversationMessage,
} from "@/lib/ai-service";

export const Route = createFileRoute("/api/public/customer-chat")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        try {
          if (Number(request.headers.get("content-length")) > 7500000)
            return Response.json({ error: "INVALID_INPUT" }, { status: 413 });
          const parsed = customerInput.safeParse(await request.json());
          if (!parsed.success) return Response.json({ error: "INVALID_INPUT" }, { status: 400 });

          const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
          // The unguessable link is a narrowly scoped capability, never an assistant id supplied by the visitor.
          const { data: link, error: linkError } = await supabaseAdmin
            .from("assistant_public_links")
            .select("assistant_id,workspace_id,enabled")
            .eq("token", parsed.data.token)
            .eq("enabled", true)
            .maybeSingle();
          if (linkError) throw linkError;
          if (!link) return Response.json({ error: "NOT_FOUND" }, { status: 404 });
          const { data: assistant, error: assistantError } = await supabaseAdmin
            .from("assistants")
            .select("*")
            .eq("id", link.assistant_id)
            .eq("workspace_id", link.workspace_id)
            .eq("status", "active")
            .maybeSingle();
          if (assistantError) throw assistantError;
          if (!assistant) return Response.json({ error: "NOT_FOUND" }, { status: 404 });
          const sessionKey = customerSessionKey(parsed.data.token, parsed.data.sessionId);
          const ip =
            request.headers.get("cf-connecting-ip") ??
            request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
            "unknown";
          const salt = process.env["SUPABASE_SERVICE_ROLE_KEY"] ?? "axiom-demo";
          const keyHash = createHash("sha256")
            .update(
              `${salt}:customer:${parsed.data.token}:${ip}${"action" in parsed.data ? `:${parsed.data.action}` : ""}`,
            )
            .digest("hex");
          const { data: allowed, error: limitError } = await supabaseAdmin.rpc(
            "consume_demo_rate_limit",
            {
              p_key_hash: keyHash,
              p_limit: CUSTOMER_RATE_LIMIT,
              p_window_seconds: 3600,
            },
          );
          if (limitError) throw limitError;
          if (!allowed)
            return Response.json(
              { error: "DEMO_RATE_LIMIT" },
              { status: 429, headers: { "Retry-After": "3600" } },
            );

          if ("action" in parsed.data && parsed.data.action === "transcribe") {
            const { transcribeRecording } = await import("@/lib/transcription-service.server");
            return Response.json(await transcribeRecording(parsed.data));
          }

          if ("action" in parsed.data && parsed.data.action === "speech") {
            const { data: conversation, error: conversationError } = await supabaseAdmin
              .from("conversations")
              .select("id")
              .eq("session_key", sessionKey)
              .eq("assistant_id", assistant.id)
              .eq("is_demo", false)
              .maybeSingle();
            if (conversationError) throw conversationError;
            if (!conversation) return Response.json({ error: "NOT_FOUND" }, { status: 404 });
            const { data: message, error: messageError } = await supabaseAdmin
              .from("messages")
              .select("content")
              .eq("id", parsed.data.messageId)
              .eq("conversation_id", conversation.id)
              .eq("assistant_id", assistant.id)
              .eq("role", "assistant")
              .maybeSingle();
            if (messageError) throw messageError;
            if (!message) return Response.json({ error: "NOT_FOUND" }, { status: 404 });
            const { generateReplyAudio } = await import("@/lib/speech-service");
            return Response.json({ audio: await generateReplyAudio(message.content) });
          }

          const started = Date.now();
          let { data: conversation } = await supabaseAdmin
            .from("conversations")
            .select("*")
            .eq("session_key", sessionKey)
            .eq("assistant_id", assistant.id)
            .eq("is_demo", false)
            .maybeSingle();
          if (!conversation) {
            const { data: created, error: conversationError } = await supabaseAdmin
              .from("conversations")
              .insert({
                workspace_id: assistant.workspace_id,
                assistant_id: assistant.id,
                title: parsed.data.message.slice(0, 80),
                channel: "widget",
                session_key: sessionKey,
                is_demo: false,
              })
              .select("*")
              .single();
            if (conversationError) throw conversationError;
            conversation = created;
          }

          const { data: previous, error: historyError } = await supabaseAdmin
            .from("messages")
            .select("role,content")
            .eq("conversation_id", conversation.id)
            .order("created_at", { ascending: false })
            .limit(assistant.memory_turns * 2);
          if (historyError) throw historyError;
          const history = (previous ?? [])
            .reverse()
            .reduce<ConversationMessage[]>((result, message) => {
              if (message.role === "user") result.push({ role: "user", content: message.content });
              if (message.role === "assistant")
                result.push({ role: "assistant", content: message.content });
              return result;
            }, []);

          const { error: userError } = await supabaseAdmin.from("messages").insert({
            conversation_id: conversation.id,
            workspace_id: assistant.workspace_id,
            assistant_id: assistant.id,
            role: "user",
            content: parsed.data.message,
          });
          if (userError) throw userError;

          // Guests are answered only from sources the owner marked as shareable.
          const retrieved = assistant.retrieval_enabled
            ? await retrieveGuestSources(supabaseAdmin, assistant.id, parsed.data.message)
            : [];
          const generated = await generateAssistantReply({
            assistant,
            history: [...history, { role: "user", content: parsed.data.message }],
            sources: retrieved,
          });
          // A guest receives only the passages the reply cites, never the rest of the search results.
          const cited = keepCitedSources(generated.text, retrieved);
          const reply = { ...generated, text: cited.content };
          const sources = cited.sources;
          const responseTimeMs = nowMs(started);
          const { data: savedMessage, error: saveError } = await supabaseAdmin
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
              is_unanswered: retrieved.length === 0,
            })
            .select("id")
            .single();
          if (saveError) throw saveError;
          await supabaseAdmin.from("usage_events").insert({
            workspace_id: assistant.workspace_id,
            assistant_id: assistant.id,
            conversation_id: conversation.id,
            tokens: reply.tokens,
            estimated_cost: estimatedCost(reply.tokens),
            response_time_ms: responseTimeMs,
            metadata: { customer: true },
          });
          await supabaseAdmin
            .from("conversations")
            .update({ ended_at: new Date().toISOString() })
            .eq("id", conversation.id);

          return Response.json({
            message: { id: savedMessage.id, role: "assistant", content: reply.text },
            sources,
            responseTimeMs,
            tokens: reply.tokens,
          });
        } catch (error) {
          console.error("Customer chat failed");
          if (
            error instanceof Error &&
            (error.message === "TRANSCRIPTION_UNAVAILABLE" ||
              error.message === "TRANSCRIPTION_FAILED")
          ) {
            return Response.json({ error: error.message }, { status: 502 });
          }
          return Response.json({ error: "AI_UNAVAILABLE" }, { status: 500 });
        }
      },
    },
  },
});
