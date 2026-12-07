import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { transcriptionInput } from "@/lib/transcription-input";

export const transcribeWorkspaceAudio = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(transcriptionInput)
  .handler(async ({ data }) => {
    const { transcribeRecording } = await import("@/lib/transcription-service.server");
    try {
      return { ...(await transcribeRecording(data)), error: null };
    } catch (error) {
      const code = error instanceof Error ? error.message : "";
      return {
        text: "",
        error: code === "TRANSCRIPTION_UNAVAILABLE" ? code : "TRANSCRIPTION_FAILED",
      };
    }
  });

export const speakWorkspaceReply = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator(z.object({ messageId: z.string().uuid() }))
  .handler(async ({ data, context }) => {
    const { data: message, error } = await context.supabase
      .from("messages")
      .select("content")
      .eq("id", data.messageId)
      .eq("role", "assistant")
      .single();
    if (error) throw error;
    const { generateReplyAudio } = await import("@/lib/speech-service");
    return { audio: await generateReplyAudio(message.content) };
  });
