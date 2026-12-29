import type { ReactNode } from "react";
import type { LanguageCode } from "@/lib/languages";
import { readOnlyNote, reasonText } from "@/lib/reasons";
import { verdictTitle, type Level, type Verdict } from "@/lib/verdict";

/** A sign as well as a colour, for people who cannot tell red from green. */
const SIGN: Record<Level, string> = { red: "✕", orange: "!", green: "✓", grey: "?", waiting: "…" };

export function VerdictCard({ verdict, language, children }: { verdict: Verdict; language: LanguageCode; children?: ReactNode }) {
  const { level, healthKnown } = verdict;
  // With a saved health issue every reason matters. Otherwise three are enough.
  const reasons = verdict.reasons.some((r) => "topic" in r) ? verdict.reasons : verdict.reasons.slice(0, 3);
  return (
    <section className={`verdict ${level}`}>
      <span className="sign" aria-hidden="true">{SIGN[level]}</span>
      <div className="say" role="status">
        <h2 lang={language}>{verdictTitle(level, language)}</h2>
        {reasons.length > 0 && <ul lang={language}>{reasons.map((r, i) => <li key={i}>{reasonText(r, language)}</li>)}</ul>}
        {!healthKnown && level !== "waiting" && <p lang={language}>{verdictTitle("waiting", language)}</p>}
        {level === "green" && <p lang={language}>{readOnlyNote(language)}</p>}
      </div>
      {children}
    </section>
  );
}
