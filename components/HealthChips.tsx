"use client";
import { useState } from "react";
import { MAX_FOODS, makeFood, mergeFoods, type Food } from "@/lib/foods";
import { CONDITIONS, CONDITION_IDS, findMatches, type Condition } from "@/lib/healthRules";
import type { Label } from "@/lib/schemas";
import { hasUnreadIngredients } from "@/lib/sections";

const LEVEL = { avoid: "Avoid", possible: "May be present", check: "Check the packet", caution: "Limit" } as const;

interface Props {
  label: Label;
  conditions: Condition[];
  other: string[];
  foods: Food[];
  onConditions: (list: Condition[]) => void;
  onOther: (list: string[]) => void;
  onFoods: (list: Food[]) => void;
}

export function HealthChips({ label, conditions, other, foods, onConditions, onOther, onFoods }: Props) {
  const [typed, setTyped] = useState("");
  const findings = findMatches(label, conditions, foods);
  const titles = [...conditions.map((c) => CONDITIONS[c] as string), ...foods.map((f) => f.name)];
  const noList = label.ingredients.length === 0;
  return (
    <section className="stack">
      <h2>Your health issues</h2>
      <div className="chips">
        {conditions.map((c) => (
          <button key={c} className="chip" aria-label={`Remove ${CONDITIONS[c]}`} onClick={() => onConditions(conditions.filter((x) => x !== c))}>
            {CONDITIONS[c]} ✕
          </button>
        ))}
        {other.map((o) => (
          <button key={o} className="chip" aria-label={`Remove ${o}`} onClick={() => onOther(other.filter((x) => x !== o))}>{o} ✕</button>
        ))}
        {foods.map((f) => (
          <button key={f.name} className="chip" aria-label={`Remove ${f.name}`} onClick={() => onFoods(foods.filter((x) => x !== f))}>{f.name} ✕</button>
        ))}
        <select aria-label="Add a health issue" value="" onChange={(e) => onConditions([...conditions, e.target.value as Condition])}>
          <option value="" disabled>Add…</option>
          {CONDITION_IDS.filter((c) => !conditions.includes(c)).map((c) => <option key={c} value={c}>{CONDITIONS[c]}</option>)}
        </select>
      </div>
      <form className="type" onSubmit={(e) => { e.preventDefault(); if (typed.trim()) { onFoods(mergeFoods(foods, [makeFood(typed)])); setTyped(""); } }}>
        <input value={typed} maxLength={60} placeholder="Another food that troubles you" aria-label="Add a food that troubles you" onChange={(e) => setTyped(e.target.value)} />
        <button className="button secondary" disabled={!typed.trim() || foods.length >= MAX_FOODS}>Add</button>
      </form>
      {foods.map((f) => (
        <label key={f.name + f.words.join()} className="field">
          <span>Names I look for: {f.name}. Add any that are missing.</span>
          <input
            defaultValue={f.words.join(", ")}
            onBlur={(e) => {
              const words = [...new Set(e.target.value.split(/[,،\n]/).map((w) => w.trim().slice(0, 60)).filter(Boolean))].slice(0, 30);
              if (words.join() !== f.words.join()) onFoods(foods.map((x) => (x === f ? { ...f, words: words.length ? words : [f.name] } : x)));
            }}
          />
        </label>
      ))}
      {noList && <p className="notice danger" role="alert">I did not see an ingredient list, so I cannot check for allergies. Please add a photo of it.</p>}
      {hasUnreadIngredients(label.text) && <p className="notice warn">Part of the ingredient list could not be read, so something may be missing.</p>}
      {!noList && titles.filter((t) => !findings.some((f) => f.title === t)).map((t) => (
        <p key={t} className="notice">{t}: no match found in the text I could read. Please check the packet too.</p>
      ))}
      {other.length > 0 && <p className="notice">{other.join(", ")}: not in my checked list. Please ask a doctor.</p>}
      {findings.map((f, i) => (
        <article key={i} className={`finding ${f.severity}`}>
          <strong>{LEVEL[f.severity]}: {f.matched.join(", ")}</strong>
          <p>{f.reason}</p>
          <small>{f.title} · {f.source}</small>
        </article>
      ))}
    </section>
  );
}
