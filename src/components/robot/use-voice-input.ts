import { useEffect, useRef, useState } from "react";
import type { Language } from "@/lib/i18n";
import {
  MAX_RECORDING_BYTES,
  MAX_RECORDING_MS,
  type TranscriptionInput,
} from "@/lib/transcription-input";
import { createSpeechDetector, SIGNAL_FLOOR } from "@/lib/voice-activity";

/** "manual": the user stops the recording. "auto": it ends by itself once the speaker pauses. */
export type VoiceMode = "manual" | "auto";
export type MicDevice = { id: string; label: string; groupId: string };

const DEVICE_KEY = "axiom.microphone";
const AUDIO = { echoCancellation: true, noiseSuppression: true, autoGainControl: true };

function encodeAudio(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("INVALID_AUDIO"));
    reader.onload = () => {
      if (typeof reader.result !== "string") {
        reject(new Error("INVALID_AUDIO"));
        return;
      }
      resolve(reader.result.split(",")[1] ?? "");
    };
    reader.readAsDataURL(blob);
  });
}

export function useVoiceInput(options: {
  language: Language;
  scope: string;
  transcribe: (input: TranscriptionInput) => Promise<{ text: string }>;
  onText: (text: string, mode: VoiceMode) => void;
  onError: (code: string, mode: VoiceMode) => void;
}) {
  const [phase, setPhase] = useState<"idle" | "starting" | "recording" | "transcribing">("idle");
  const [devices, setDevices] = useState<MicDevice[]>([]);
  const [activeDeviceId, setActiveDeviceId] = useState("");
  const [deviceLabel, setDeviceLabel] = useState("");
  const recorder = useRef<MediaRecorder | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const meter = useRef<ReturnType<typeof setInterval> | null>(null);
  const context = useRef<AudioContext | null>(null);
  const level = useRef(0);
  const readLevel = useRef(() => level.current).current;
  const chosenDevice = useRef("");
  const mode = useRef<VoiceMode>("manual");
  const epoch = useRef(0);
  const busy = useRef(false);
  const latest = useRef(options);
  latest.current = options;

  function release() {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    if (meter.current) clearInterval(meter.current);
    meter.current = null;
    void context.current?.close().catch(() => {});
    context.current = null;
    level.current = 0;
    stream.current?.getTracks().forEach((track) => track.stop());
    stream.current = null;
    recorder.current = null;
  }

  function cancel() {
    epoch.current += 1;
    const current = recorder.current;
    if (current && current.state !== "inactive") current.stop();
    release();
    busy.current = false;
    setPhase("idle");
  }

  useEffect(() => {
    try {
      chosenDevice.current = window.localStorage.getItem(DEVICE_KEY) ?? "";
    } catch {
      /* storage unavailable */
    }
  }, []);

  useEffect(() => {
    cancel();
    return cancel;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [options.scope, options.language]);

  async function open(): Promise<MediaStream> {
    const wanted = chosenDevice.current;
    try {
      return await navigator.mediaDevices.getUserMedia({
        audio: wanted ? { ...AUDIO, deviceId: { exact: wanted } } : AUDIO,
        video: false,
      });
    } catch (error) {
      // The remembered microphone was unplugged: fall back to the system default.
      if (
        !wanted ||
        !(error instanceof DOMException) ||
        (error.name !== "OverconstrainedError" && error.name !== "NotFoundError")
      )
        throw error;
      chooseDevice("");
      return navigator.mediaDevices.getUserMedia({ audio: AUDIO, video: false });
    }
  }

  function chooseDevice(id: string) {
    chosenDevice.current = id;
    try {
      if (id) window.localStorage.setItem(DEVICE_KEY, id);
      else window.localStorage.removeItem(DEVICE_KEY);
    } catch {
      /* storage unavailable */
    }
  }

  async function describeInput(media: MediaStream) {
    const track = media.getTracks()[0];
    setDeviceLabel(track?.label ?? "");
    try {
      const settings = track?.getSettings();
      const inputs = (await navigator.mediaDevices.enumerateDevices()).filter(
        (device) => device.kind === "audioinput" && device.label,
      );
      // Browsers list the default microphone twice ("Default - …" and by name); keep the named entry.
      const named = inputs.filter(
        (device) =>
          (device.deviceId !== "default" && device.deviceId !== "communications") ||
          !inputs.some(
            (other) =>
              other !== device &&
              other.groupId === device.groupId &&
              other.deviceId !== "default" &&
              other.deviceId !== "communications",
          ),
      );
      setDevices(
        named.map((device) => ({
          id: device.deviceId,
          label: device.label,
          groupId: device.groupId,
        })),
      );
      const current =
        named.find((device) => device.deviceId === settings?.deviceId) ??
        named.find((device) => device.groupId === settings?.groupId);
      setActiveDeviceId(current?.deviceId ?? "");
    } catch {
      /* the name alone is enough */
    }
  }

  async function start(requested: VoiceMode) {
    if (busy.current) return;
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      latest.current.onError("MIC_UNSUPPORTED", requested);
      return;
    }
    busy.current = true;
    mode.current = requested;
    setPhase("starting");
    const active = ++epoch.current;
    const language = latest.current.language;
    try {
      const media = await open();
      if (active !== epoch.current) {
        media.getTracks().forEach((track) => track.stop());
        return;
      }
      stream.current = media;
      void describeInput(media);
      const mimeType = (["audio/webm", "audio/mp4", "audio/ogg"] as const).find((type) =>
        MediaRecorder.isTypeSupported(type),
      );
      if (!mimeType) throw new Error("MIC_UNSUPPORTED");
      const capture = new MediaRecorder(media, { mimeType });
      recorder.current = capture;
      const chunks: Blob[] = [];
      let size = 0;
      // The input level is measured from the live signal; without it, silence cannot be told from speech.
      const detector = createSpeechDetector(performance.now());
      let measured = false;
      const AudioContextClass =
        typeof window.AudioContext === "undefined" ? null : window.AudioContext;
      if (AudioContextClass) {
        try {
          const audio = new AudioContextClass();
          context.current = audio;
          const analyser = audio.createAnalyser();
          analyser.fftSize = 1024;
          audio.createMediaStreamSource(media).connect(analyser);
          const samples = new Float32Array(analyser.fftSize);
          meter.current = setInterval(() => {
            if (audio.state !== "running") {
              void audio.resume().catch(() => {});
              return;
            }
            analyser.getFloatTimeDomainData(samples);
            let sum = 0;
            for (const sample of samples) sum += sample * sample;
            const rms = Math.sqrt(sum / samples.length);
            measured = true;
            level.current = Math.min(1, rms * 8);
            const verdict = detector.push(rms, performance.now());
            if (requested !== "auto" || capture.state !== "recording") return;
            if (verdict === "ended") capture.stop();
            else if (verdict === "timeout") {
              cancel();
              latest.current.onError("NO_SIGNAL", requested);
            }
          }, 50);
        } catch {
          /* recording still works without a level meter */
        }
      }
      if (requested === "auto" && !meter.current) throw new Error("MIC_UNSUPPORTED");
      capture.ondataavailable = (event) => {
        size += event.data.size;
        chunks.push(event.data);
        if (size > MAX_RECORDING_BYTES && capture.state === "recording") capture.stop();
      };
      capture.onerror = () => {
        if (active !== epoch.current) return;
        cancel();
        latest.current.onError("MIC_FAILED", requested);
      };
      capture.onstop = async () => {
        if (active !== epoch.current) return;
        release();
        setPhase("transcribing");
        let text = "";
        let failure = "";
        try {
          if (
            measured &&
            (requested === "auto" ? !detector.started() : detector.peak() < SIGNAL_FLOOR)
          )
            throw new Error("NO_SIGNAL");
          if (!size || size > MAX_RECORDING_BYTES) throw new Error("INVALID_AUDIO");
          const audio = await encodeAudio(new Blob(chunks, { type: mimeType }));
          if (active !== epoch.current) return;
          text = (await latest.current.transcribe({ audio, mimeType, language })).text;
          if (!text) throw new Error("NO_SPEECH");
        } catch (error) {
          failure = error instanceof Error ? error.message : "TRANSCRIPTION_FAILED";
        }
        if (active !== epoch.current) return;
        // Idle first, so the caller may start listening again from its callback.
        busy.current = false;
        setPhase("idle");
        if (failure) latest.current.onError(failure, requested);
        else latest.current.onText(text, requested);
      };
      capture.start(250);
      setPhase("recording");
      timer.current = setTimeout(() => {
        if (capture.state === "recording") capture.stop();
      }, MAX_RECORDING_MS);
    } catch (error) {
      if (active !== epoch.current) return;
      release();
      busy.current = false;
      setPhase("idle");
      const code =
        error instanceof DOMException &&
        (error.name === "NotAllowedError" || error.name === "SecurityError")
          ? "MIC_DENIED"
          : error instanceof DOMException && error.name === "NotFoundError"
            ? "MIC_MISSING"
            : "MIC_FAILED";
      latest.current.onError(
        error instanceof Error && error.message === "MIC_UNSUPPORTED" ? error.message : code,
        requested,
      );
    }
  }

  async function toggle() {
    if (recorder.current?.state === "recording") {
      recorder.current.stop();
      return;
    }
    await start("manual");
  }

  /** Switches the input; a recording in progress restarts on the new microphone. */
  function selectDevice(id: string) {
    chooseDevice(id);
    setActiveDeviceId(id);
    if (recorder.current?.state !== "recording") return;
    const current = mode.current;
    cancel();
    void start(current);
  }

  return {
    phase,
    devices,
    activeDeviceId,
    deviceLabel,
    selectDevice,
    readLevel,
    toggle,
    start,
    cancel,
  };
}
