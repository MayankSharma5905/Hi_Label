"use client";
import { useState } from "react";
import { post, shrinkPhoto } from "@/lib/browser";
import type { ScanResponse } from "@/lib/schemas";

interface Props {
  hasText: boolean;
  onText: (result: ScanResponse) => void;
  onError: (message: string) => void;
}

export function LabelCapture({ hasText, onText, onError }: Props) {
  const [busy, setBusy] = useState(false);

  async function handle(files: FileList | null) {
    if (!files?.length) return;
    setBusy(true);
    onError("");
    try {
      const results = await Promise.all([...files].slice(0, 4).map(async (file) => {
        const form = new FormData();
        form.append("photo", await shrinkPhoto(file), "label.jpg");
        return post<ScanResponse>("/api/scan", form);
      }));
      onText({
        text: results.map((r) => r.text).join("\n\n"),
        unclear: results.some((r) => r.unclear),
        doubts: results.flatMap((r) => r.doubts),
      });
    } catch (e) {
      onError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (busy) return <p className="status" role="status">Reading the label…</p>;
  const input = (camera: boolean) => (
    <input
      type="file" accept="image/*" multiple={!camera} {...(camera ? { capture: "environment" as const } : {})}
      onChange={(e) => { void handle(e.target.files); e.target.value = ""; }}
    />
  );
  return (
    <div className="stack">
      <label className={hasText ? "button secondary" : "button"}>{hasText ? "Add another photo" : "Take a photo"}{input(true)}</label>
      <label className="button secondary">Choose from gallery{input(false)}</label>
    </div>
  );
}
