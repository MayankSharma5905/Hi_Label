"use client";
import { useState } from "react";
import { Dropdown } from "./Dropdown";
import { MAX_FOODS, makeFood, mergeFoods, type Food } from "@/lib/foods";
import { CONDITIONS, CONDITION_IDS, type Condition } from "@/lib/healthRules";

interface Props {
  conditions: Condition[];
  other: string[];
  foods: Food[];
  onConditions: (list: Condition[]) => void;
  onOther: (list: string[]) => void;
  onFoods: (list: Food[]) => void;
}

const Chip = ({ name, onRemove }: { name: string; onRemove: () => void }) => (
  <button type="button" className="chip" aria-label={`Remove ${name}`} onClick={onRemove}>{name} ✕</button>
);

/** Add and remove the saved health issues and foods. Each food also carries other names to look for, which are not shown. */
export function HealthChips({ conditions, other, foods, onConditions, onOther, onFoods }: Props) {
  const [typed, setTyped] = useState("");
  const full = foods.length >= MAX_FOODS;
  return (
    <div className="stack panel">
      <section className="stack">
        <h3>Health issues</h3>
        {conditions.length + other.length > 0 && (
          <div className="chips">
            {conditions.map((c) => <Chip key={c} name={CONDITIONS[c]} onRemove={() => onConditions(conditions.filter((x) => x !== c))} />)}
            {other.map((o) => <Chip key={o} name={o} onRemove={() => onOther(other.filter((x) => x !== o))} />)}
          </div>
        )}
        <Dropdown
          label="Add a health issue" value="" placeholder="Choose an issue"
          options={CONDITION_IDS.filter((c) => !conditions.includes(c)).map((c) => ({ value: c, text: CONDITIONS[c] }))}
          onChange={(c) => onConditions([...conditions, c])}
        />
      </section>

      <section className="stack">
        <h3>Foods that trouble you</h3>
        {foods.length > 0 && <div className="chips">{foods.map((f) => <Chip key={f.name} name={f.name} onRemove={() => onFoods(foods.filter((x) => x !== f))} />)}</div>}
        <form className="pill" onSubmit={(e) => { e.preventDefault(); if (typed.trim() && !full) { onFoods(mergeFoods(foods, [makeFood(typed)])); setTyped(""); } }}>
          <input value={typed} maxLength={60} placeholder="Garlic, palm oil…" aria-label="Add a food that troubles you" enterKeyHint="done" onChange={(e) => setTyped(e.target.value)} />
          <button className="round" aria-label="Add" title="Add" disabled={!typed.trim() || full}>
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
          </button>
        </form>
      </section>
    </div>
  );
}
