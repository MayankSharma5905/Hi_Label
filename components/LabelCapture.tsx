"use client";
import { useState } from "react";
import { readPhotos } from "@/lib/browser";
import type { ScanResponse } from "@/lib/schemas";
import { CameraScan } from "./CameraScan";

interface Props {
  hasText: boolean;
  hasNutrition: boolean;
  onText: (result: ScanResponse) => void;
  onError: (message: string) => void;
}

export function LabelCapture({ hasText, hasNutrition, onText, onError }: Props) {
  const [busy, setBusy] = useState(false);
  const [camera, setCamera] = useState(false);
  const [noCamera, setNoCamera] = useState(false);

  async function handle(files: FileList | null) {
    if (!files?.length) return;
    setBusy(true);
    onError("");
    try {
      onText(await readPhotos([...files]));
    } catch (e) {
      onError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (busy) return <p className="status" role="status">Reading the label…</p>;
  if (camera) {
    return (
      <CameraScan
        hasNutrition={hasNutrition}
        onText={onText} onClose={() => setCamera(false)}
        onFail={(message) => { setCamera(false); setNoCamera(true); onError(message); }}
      />
    );
  }
  const input = (camera: boolean) => (
    <input
      type="file" accept="image/*" multiple={!camera} {...(camera ? { capture: "environment" as const } : {})}
      onChange={(e) => { void handle(e.target.files); e.target.value = ""; }}
    />
  );
  return (
    <div className="stack">
      <button className={hasText ? "button secondary" : "button"} onClick={() => { onError(""); setCamera(true); }}>{hasText ? "Scan more of this packet" : "Scan with camera"}</button>
      {noCamera && <label className="button secondary">Take a photo{input(true)}</label>}
      <label className="button secondary">Choose from gallery{input(false)}</label>
    </div>
  );
}
