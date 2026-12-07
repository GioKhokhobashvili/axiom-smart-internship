import { speechLanguage, speechText } from "@/lib/speech-text";

/** Called only after the caller's access to the saved reply has been verified. */
export async function generateReplyAudio(content: string): Promise<string> {
  const { generateSpeech } = await import("@lovable.dev/ai-gateway");
  const text = speechText(content);
  const audio = await generateSpeech({
    model: "elevenlabs/eleven_v3",
    voice_id: "hpp4J3VqNfWAUOO0d1Us",
    text,
    language_code: speechLanguage(text),
    output_format: "mp3_44100_128",
    voice_settings: { stability: 0.5 },
  });
  return `data:audio/mpeg;base64,${Buffer.from(await audio.arrayBuffer()).toString("base64")}`;
}
