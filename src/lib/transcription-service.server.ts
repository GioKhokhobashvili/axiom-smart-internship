import {
  MAX_RECORDING_BYTES,
  transcriptionInput,
  type TranscriptionInput,
} from "@/lib/transcription-input";

/**
 * Fails with TRANSCRIPTION_UNAVAILABLE when the service cannot be reached or refuses us, and with
 * TRANSCRIPTION_FAILED when it rejects this recording. Logs carry sizes and status only: never audio, keys or provider text.
 */
export async function transcribeRecording(input: TranscriptionInput): Promise<{ text: string }> {
  const data = transcriptionInput.parse(input);
  const key = process.env["ELEVENLABS_API_KEY"];
  if (!key) throw new Error("TRANSCRIPTION_UNAVAILABLE");
  const bytes = Uint8Array.from(Buffer.from(data.audio, "base64"));
  if (!bytes.length || bytes.length > MAX_RECORDING_BYTES) throw new Error("INVALID_AUDIO");
  const form = new FormData();
  const extension = data.mimeType.split("/")[1] ?? "webm";
  form.append("file", new Blob([bytes], { type: data.mimeType }), `recording.${extension}`);
  form.append("model_id", "scribe_v2");
  form.append(
    "language_code",
    data.language === "ka" ? "kat" : data.language === "ru" ? "rus" : "eng",
  );
  form.append("tag_audio_events", "false");
  form.append("diarize", "false");
  const details = `bytes=${bytes.length} type=${data.mimeType} language=${data.language}`;
  let response: Response;
  try {
    response = await fetch("https://api.elevenlabs.io/v1/speech-to-text", {
      method: "POST",
      headers: { "xi-api-key": key },
      body: form,
      signal: AbortSignal.timeout(60_000),
    });
  } catch {
    console.error(`Transcription unreachable: ${details}`);
    throw new Error("TRANSCRIPTION_UNAVAILABLE");
  }
  if (!response.ok) {
    console.error(`Transcription refused: status=${response.status} ${details}`);
    const rejectedRecording =
      response.status === 400 ||
      response.status === 413 ||
      response.status === 415 ||
      response.status === 422;
    throw new Error(rejectedRecording ? "TRANSCRIPTION_FAILED" : "TRANSCRIPTION_UNAVAILABLE");
  }
  const result: unknown = await response.json();
  if (
    !result ||
    typeof result !== "object" ||
    !("text" in result) ||
    typeof result.text !== "string"
  ) {
    console.error(`Transcription unreadable: ${details}`);
    throw new Error("TRANSCRIPTION_FAILED");
  }
  const text = result.text.trim();
  console.info(`Transcription done: ${details} characters=${text.length}`);
  return { text };
}
