import { z } from "zod";
import { languages } from "@/lib/i18n";

export const MAX_RECORDING_BYTES = 5 * 1024 * 1024;
export const MAX_RECORDING_MS = 60_000;
export const transcriptionInput = z.object({
  audio: z
    .string()
    .min(4)
    .max(Math.ceil(MAX_RECORDING_BYTES / 3) * 4)
    .regex(/^[A-Za-z0-9+/]+={0,2}$/),
  mimeType: z.enum(["audio/webm", "audio/ogg", "audio/mp4", "audio/wav"]),
  language: z.enum(languages),
});
export type TranscriptionInput = z.infer<typeof transcriptionInput>;
