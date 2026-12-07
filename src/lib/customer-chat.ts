import { z } from "zod";
import { transcriptionInput } from "@/lib/transcription-input";

export const customerInput = z.union([
  z.object({
    token: z.string().uuid(),
    message: z.string().trim().min(1).max(2000),
    sessionId: z.string().uuid(),
  }),
  z.object({
    token: z.string().uuid(),
    action: z.literal("speech"),
    messageId: z.string().uuid(),
    sessionId: z.string().uuid(),
  }),
  transcriptionInput.extend({
    token: z.string().uuid(),
    action: z.literal("transcribe"),
    sessionId: z.string().uuid(),
  }),
]);

export const customerSessionKey = (token: string, sessionId: string) =>
  `customer:${token}:${sessionId}`;
export const CUSTOMER_RATE_LIMIT = 12;
