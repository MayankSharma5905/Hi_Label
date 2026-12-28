"use client";
import { hasUnreadIngredients } from "@/lib/sections";

interface Props {
  text: string;
  unclear: boolean;
  doubts: string[];
  busy: boolean;
  onChange: (text: string) => void;
  onConfirm: () => void;
  onRetake: () => void;
}

export function IngredientReview({ text, unclear, doubts, busy, onChange, onConfirm, onRetake }: Props) {
  const gaps = hasUnreadIngredients(text);
  return (
    <div className="stack">
      {(unclear || gaps) && (
        <p className="notice warn" role="alert">
          Part of the ingredient list could not be read. Take a closer photo in good light, or fix the parts marked [unclear].
        </p>
      )}
      {doubts.length > 0 && (
        <p className="notice warn" role="alert">I am not sure about these words. Please check them on the packet: {doubts.join(", ")}</p>
      )}
      <label className="field">
        <span>Check this against the packet and fix any mistakes</span>
        <textarea value={text} rows={12} maxLength={12000} onChange={(e) => onChange(e.target.value)} />
      </label>
      <button className="button" disabled={busy || text.trim().length < 10} onClick={onConfirm}>
        {busy ? "Understanding the label…" : gaps ? "Continue with parts missing" : "It matches the packet"}
      </button>
      <button className="button secondary" disabled={busy} onClick={onRetake}>Start again with a new photo</button>
    </div>
  );
}
