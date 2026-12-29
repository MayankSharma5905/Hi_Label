"use client";
import { LabelTable } from "./LabelTable";
import { toTable } from "@/lib/labelTable";
import { hasUnreadIngredients } from "@/lib/sections";

interface Props {
  text: string;
  product: string;
  unclear: boolean;
  doubts: string[];
  busy: boolean;
  onChange: (text: string) => void;
  onProduct: (name: string) => void;
  onConfirm: () => void;
  onRetake: () => void;
}

export function IngredientReview({ text, product, unclear, doubts, busy, onChange, onProduct, onConfirm, onRetake }: Props) {
  const gaps = hasUnreadIngredients(text);
  const { hasList, nutrition } = toTable(text);
  return (
    <div className="stack">
      {(unclear || gaps) && (
        <p className="notice warn" role="alert">
          Part of the ingredient list could not be read. Take a closer photo in good light, or fix the parts marked [unclear].
        </p>
      )}
      {doubts.length > 0 && (
        <p className="notice warn" role="alert">I am not sure about these words, marked yellow below where I can. Please check them on the packet: {doubts.join(", ")}</p>
      )}
      <p>Check these tables against the packet. Tap any cell to fix a mistake.</p>
      <LabelTable text={text} doubts={doubts} onChange={(t) => onChange(t.slice(0, 12000))} />
      <details open={!hasList && !nutrition.rows.length}>
        <summary>All the text I read</summary>
        <textarea aria-label="All the text I read" value={text} rows={12} maxLength={12000} onChange={(e) => onChange(e.target.value)} />
      </details>
      {hasList && (
        <label className="field">
          <span>Product name, if you can see it. I use it to check how much of the real thing is inside.</span>
          <input value={product} maxLength={80} placeholder="For example: Tomato ketchup" onChange={(e) => onProduct(e.target.value)} />
        </label>
      )}
      <button className="button" disabled={busy || text.trim().length < 10} onClick={onConfirm}>
        {busy ? "Understanding the label…" : !hasList ? "Continue without the ingredient list" : gaps ? "Continue with parts missing" : "It matches the packet"}
      </button>
      <button className="button secondary" disabled={busy} onClick={onRetake}>Start again with a new photo</button>
    </div>
  );
}
