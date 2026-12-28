"use client";
import { useEffect, useRef, useState } from "react";
import { post, stopSpeaking } from "@/lib/browser";

const MAX_MS = 25_000; // Sarvam accepts up to 30 seconds.
const TYPES = ["audio/webm;codecs=opus", "audio/mp4", "audio/ogg;codecs=opus"];

interface Props {
  language: string;
  disabled: boolean;
  onText: (text: string) => void;
  onError: (message: string) => void;
}

export function MicButton({ language, disabled, onText, onError }: Props) {
  const [state, setState] = useState<"idle" | "starting" | "recording" | "sending">("idle");
  const recorder = useRef<MediaRecorder | null>(null);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      if (recorder.current?.state === "recording") recorder.current.stop();
    };
  }, []);

  async function start() {
    onError("");
    stopSpeaking();
    if (!navigator.mediaDevices || typeof MediaRecorder === "undefined") {
      return onError("The microphone needs a secure (https) page. You can type instead.");
    }
    setState("starting");
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
    } catch {
      setState("idle");
      return onError("The microphone is blocked. Allow it in your browser settings, or type instead.");
    }
    const release = () => stream.getTracks().forEach((t) => t.stop());
    if (!mounted.current) return release();
    const rec = new MediaRecorder(stream, { mimeType: TYPES.find((t) => MediaRecorder.isTypeSupported(t)) });
    const chunks: Blob[] = [];
    const began = Date.now();
    const timer = setTimeout(() => rec.state === "recording" && rec.stop(), MAX_MS);
    rec.ondataavailable = (e) => chunks.push(e.data);
    rec.onstop = async () => {
      clearTimeout(timer);
      release();
      if (!mounted.current) return;
      if (Date.now() - began < 500) {
        setState("idle");
        return onError("That was too short. Tap once, speak, then tap again.");
      }
      setState("sending");
      try {
        const form = new FormData();
        form.append("audio", new Blob(chunks, { type: rec.mimeType.split(";")[0] }), "speech");
        form.append("language", language);
        const { text } = await post<{ text: string }>("/api/transcribe", form);
        if (!mounted.current) return;
        if (text) onText(text);
        else onError("I could not hear any words. Please try again.");
      } catch (e) {
        if (mounted.current) onError((e as Error).message);
      } finally {
        if (mounted.current) setState("idle");
      }
    };
    recorder.current = rec;
    rec.start();
    setState("recording");
  }

  const recording = state === "recording";
  return (
    <button
      className={recording ? "mic recording" : "mic"}
      disabled={disabled || state === "starting" || state === "sending"}
      onClick={() => (recording ? recorder.current?.stop() : void start())}
    >
      {recording ? "Listening. Tap when done" : state === "sending" ? "Understanding…" : "Tap to speak"}
    </button>
  );
}
