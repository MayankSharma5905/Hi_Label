"use client";
import { Fragment, useState } from "react";
import { addIngredient, editCell, toTable, type Cell } from "@/lib/labelTable";

interface Props {
  text: string;
  doubts?: string[];
  /** Leave out to show the tables without editing. */
  onChange?: (text: string) => void;
}

export function LabelTable({ text, doubts = [], onChange }: Props) {
  const [added, setAdded] = useState("");
  const { ingredients, allergens, nutrition, hasList } = toTable(text);
  const unsure = (value: string) => {
    const words: string[] = value.toLowerCase().match(/\d+(?:\.\d+)?|[\p{L}\p{M}]{3,}/gu) ?? [];
    return /\[unclear\]/i.test(value) || doubts.some((d) => words.includes(d));
  };
  // Saved when leaving the cell: a comma typed half way would otherwise split the row.
  const field = (c: Cell, label: string) => onChange
    ? <textarea key={`${c.from}:${c.value}`} className="cell" rows={Math.max(1, Math.ceil(c.value.length / 26))} aria-label={label} defaultValue={c.value}
        onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); e.currentTarget.blur(); } }}
        onBlur={(e) => { if (e.target.value.trim() !== c.value) onChange(editCell(text, c, e.target.value)); }} />
    : c.value;
  const showPercent = ingredients.some((i) => i.percent);
  const columns = Math.max(nutrition.head.length, ...nutrition.rows.map((r) => r.length));

  return (
    <div className="stack">
      {ingredients.length > 0 ? (
        <table className="items">
          <caption>Ingredients ({ingredients.length})</caption>
          <thead><tr><th scope="col">No.</th><th scope="col">Ingredient</th>{showPercent && <th scope="col">Amount</th>}{onChange && <th><span className="hidden">Remove</span></th>}</tr></thead>
          <tbody>
            {ingredients.map((c, i) => (
              <Fragment key={`${i}:${c.from}`}>
              {c.group && c.group !== ingredients[i - 1]?.group && <tr className="group"><th colSpan={2 + Number(showPercent) + Number(!!onChange)} scope="colgroup">{c.group}</th></tr>}
              <tr className={unsure(c.value) ? "unsure" : undefined}>
                <td>{i + 1}</td><td className="wide">{field(c, `Ingredient ${i + 1}`)}</td>
                {showPercent && <td>{c.percent || "–"}</td>}
                {onChange && <td><button className="link remove" aria-label={`Remove ${c.value}`} onClick={() => onChange(editCell(text, c, ""))}>✕</button></td>}
              </tr>
              </Fragment>
            ))}
          </tbody>
        </table>
      ) : !hasList && nutrition.rows.length > 0 ? (
        <p className="notice" role="status">
          <strong>I have read the nutrition table ✓</strong>
          <span>{onChange ? "Next, scan the ingredient list. It is often beside or below this table. Then I can explain what is in this food." : "The ingredient list has not been added yet."}</span>
        </p>
      ) : (
        <p className="notice warn" role="alert">{hasList ? "The ingredient list is empty." : "I did not find an ingredient list."} Please add a photo of it{onChange ? ", or type the ingredients below" : ""}.</p>
      )}
      {onChange && (
        <form className="type" onSubmit={(e) => { e.preventDefault(); onChange(addIngredient(text, added)); setAdded(""); }}>
          <input value={added} maxLength={200} placeholder="Add a missing ingredient" aria-label="Add a missing ingredient" onChange={(e) => setAdded(e.target.value)} />
          <button className="button secondary" disabled={!added.trim()}>Add</button>
        </form>
      )}
      {allergens.length > 0 && (
        <table>
          <caption>Allergy statements</caption>
          <tbody>{allergens.map((c, i) => <tr key={`${i}:${c.from}`} className={unsure(c.value) ? "unsure" : undefined}><td className="wide">{field(c, `Allergy statement ${i + 1}`)}</td></tr>)}</tbody>
        </table>
      )}
      {nutrition.rows.length > 0 && (
        <div className="scroll" tabIndex={0} role="region" aria-label="Nutrition table">
          <table>
            <caption>Nutrition</caption>
            <thead><tr>{Array.from({ length: columns }, (_, i) => <th key={i} scope="col">{(i === 0 ? "Nutrient" : nutrition.head[i]) || (i === 1 ? "Amount" : "")}</th>)}</tr></thead>
            <tbody>
              {nutrition.rows.map((row, r) => (
                <tr key={`${r}:${row[0].from}`} className={row.some((c) => unsure(c.value)) ? "unsure" : undefined}>
                  {Array.from({ length: columns }, (_, i) => <td key={i} className={i ? undefined : "wide"}>{row[i] && field(row[i], i ? `${row[0].value}, column ${i}` : `Nutrient ${r + 1}`)}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
