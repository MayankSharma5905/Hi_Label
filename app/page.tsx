"use client";
import { useEffect, useRef, useState } from "react";
import { Dropdown } from "@/components/Dropdown";
import { HealthChips } from "@/components/HealthChips";
import { IngredientReview } from "@/components/IngredientReview";
import { LabelCapture } from "@/components/LabelCapture";
import { Notice } from "@/components/Notice";
import { PacketInfo } from "@/components/PacketInfo";
import { VerdictCard } from "@/components/VerdictCard";
import { SidePanel } from "@/components/SidePanel";
import { Composer } from "@/components/Composer";
import { post, speakAloud, stopSpeaking, unlockAudio } from "@/lib/browser";
import { Food, MAX_FOODS } from "@/lib/foods";
import { CONDITION_IDS, type Condition } from "@/lib/healthRules";
import { toTable } from "@/lib/labelTable";
import { LANGUAGES, LANGUAGE_CODES, healthQuestion, type LanguageCode } from "@/lib/languages";
import type { ChatResponse, Label, ScanResponse, Turn } from "@/lib/schemas";
import { verdict } from "@/lib/verdict";

/** Kept from the old app name, so that saved health issues are not lost. */
const STORE = "label-helper";
type Step = "scan" | "talk";
/** Each message keeps its language, so "Listen" still reads it correctly after the user changes the language. */
type Message = Turn & { lang: LanguageCode };

export default function Home() {
  const [step, setStep] = useState<Step>("scan");
  const [language, setLanguage] = useState<LanguageCode>("en-IN");
  /** The user has read the notice. Asked once in each browser, and again after "Clear my data". */
  const [accepted, setAccepted] = useState(false);
  const [conditions, setConditions] = useState<Condition[]>([]);
  const [other, setOther] = useState<string[]>([]);
  const [foods, setFoods] = useState<Food[]>([]);
  const [noIssue, setNoIssue] = useState(false);
  const [voice, setVoice] = useState(true);
  const [loaded, setLoaded] = useState(false);
  const [text, setText] = useState("");
  const [product, setProduct] = useState("");
  const [unclear, setUnclear] = useState(false);
  const [doubts, setDoubts] = useState<string[]>([]);
  const [label, setLabel] = useState<Label | null>(null);
  const [turns, setTurns] = useState<Message[]>([]);
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [speaking, setSpeaking] = useState("");
  /** The health section stays hidden until the packet is explained, unless issues are already saved. */
  const [asked, setAsked] = useState(false);
  const [emergency, setEmergency] = useState(false);
  const [error, setError] = useState("");
  const end = useRef<HTMLDivElement>(null);
  /** Changes when the user speaks or starts again, so that a late health question is dropped. */
  const flow = useRef(0);

  // Health issues are saved only in this browser.
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(STORE) ?? "{}");
      if (LANGUAGE_CODES.includes(saved.language)) setLanguage(saved.language);
      if (Array.isArray(saved.conditions)) setConditions(saved.conditions.filter((c: Condition) => CONDITION_IDS.includes(c)));
      if (Array.isArray(saved.other)) setOther(saved.other.filter((o: unknown) => typeof o === "string").slice(0, 10));
      if (Array.isArray(saved.foods)) setFoods(saved.foods.filter((f: unknown) => Food.safeParse(f).success).slice(0, MAX_FOODS));
      if (saved.voice === false) setVoice(false);
      if (saved.accepted === true) setAccepted(true);
    } catch { /* unreadable or blocked storage: start fresh */ }
    setLoaded(true);
  }, []);
  useEffect(() => {
    if (!loaded) return;
    try { localStorage.setItem(STORE, JSON.stringify({ language, conditions, other, foods, voice, accepted })); } catch { /* private mode */ }
  }, [loaded, language, conditions, other, foods, voice, accepted]);
  const result = label && verdict(label, { conditions, foods, other, noIssue });
  const level = result?.level;
  const issueCount = conditions.length + other.length + foods.length;
  const seenLevel = useRef(level);
  const levelAtOpen = useRef(level);
  // The coloured result is at the top of each new screen, so the page must not open scrolled down.
  useEffect(() => { window.scrollTo(0, 0); }, [step]);
  useEffect(() => {
    if (!turns.some((t) => t.role === "user")) return; // The first explanation is read from the top.
    if (seenLevel.current !== level) window.scrollTo({ top: 0, behavior: "smooth" }); // The answer changed the result: show it.
    else void end.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    // Only a new message should move the page, not a change made with the buttons.
  }, [turns]);
  useEffect(() => { seenLevel.current = level; }, [level]); // Must stay after the effect above.

  /** True if the reply was heard to the end. */
  async function listen(reply: string, lang = language) {
    setSpeaking(reply);
    try {
      return await speakAloud(reply, lang);
    } catch (e) {
      setError((e as Error).message);
      return false;
    } finally {
      setSpeaking((now) => (now === reply ? "" : now));
    }
  }

  async function explainThenAsk(summary: string, hasSaved: boolean) {
    const mine = flow.current;
    const heard = voice && (await listen(summary));
    if (mine !== flow.current) return;
    const question = healthQuestion(language, hasSaved);
    setTurns((t) => [...t, { role: "assistant", content: question, lang: language }]);
    setAsked(true);
    if (heard) void listen(question);
  }

  async function ask(current: Label, message?: string) {
    const mine = ++flow.current;
    setBusy(true);
    setError("");
    try {
      const res = await post<ChatResponse>("/api/chat", { language, label: current, conditions, other, foods, noIssue, history: turns.slice(-12).map(({ role, content }) => ({ role, content })), message });
      if (mine !== flow.current) return; // The user started again while we waited.
      setConditions(res.conditions);
      setOther(res.other);
      setFoods(res.foods);
      setNoIssue(res.noIssue);
      setEmergency((was) => was || res.reactionNow);
      setTurns((t) => [...t, ...(message ? [{ role: "user" as const, content: message, lang: language }] : []), { role: "assistant", content: res.reply, lang: language }]);
      setTyped("");
      if (!message) void explainThenAsk(res.reply, res.conditions.length + res.other.length + res.foods.length > 0);
      else {
        setAsked(true);
        if (voice) void listen(res.reply);
      }
    } catch (e) {
      setError((e as Error).message);
      if (message) setTyped(message); // Keep the question so it can be sent again.
    } finally {
      setBusy(false);
    }
  }

  async function confirmLabel() {
    unlockAudio();
    setBusy(true);
    setError("");
    try {
      const read = await post<Label>("/api/structure", { text, product: product.trim() || undefined });
      setLabel(read);
      setTurns([]);
      setAsked(false);
      setStep("talk");
      await ask(read);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  function addText(r: ScanResponse) {
    setText((t) => (t ? `${t}\n\n${r.text}` : r.text));
    setUnclear((u) => u || r.unclear);
    setDoubts((d) => [...new Set([...d, ...r.doubts])]);
  }

  function restart() {
    flow.current++;
    stopSpeaking();
    setText(""); setProduct(""); setUnclear(false); setDoubts([]); setLabel(null); setTurns([]); setTyped(""); setError(""); setEmergency(false); setAsked(false); setNoIssue(false);
    setStep("scan");
  }

  function clearData() {
    restart();
    setConditions([]); setOther([]); setFoods([]); setAccepted(false);
  }

  const nativeName = LANGUAGES.find((l) => l.code === language)!.native;
  const oldLanguage = turns.length > 0 && turns.at(-1)!.lang !== language;
  return (
    <main>
      <header>
        <h1>Hi_Label</h1>
        <div className="icons">
          <Dropdown
            label="Language" value={language} onChange={setLanguage}
            options={LANGUAGES.map((l) => ({ value: l.code, text: l.native === l.name ? l.native : `${l.native} (${l.name})` }))}
            button={<><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9" /><path d="M3 12h18M12 3c5 5 5 13 0 18M12 3c-5 5-5 13 0 18" /></svg><span lang={language}>{nativeName}</span></>}
          />
          <SidePanel count={issueCount} onClear={clearData} onOpen={() => { levelAtOpen.current = level; }} onClosed={() => { if (levelAtOpen.current !== level) window.scrollTo({ top: 0, behavior: "smooth" }); /* show the new result */ }}>
            <section className="switch-row">
              <h3 id="voice-title">Voice</h3>
              <button type="button" role="switch" className="switch" aria-checked={voice} aria-labelledby="voice-title" onClick={() => { if (voice) stopSpeaking(); setVoice(!voice); }}>
                <span>{voice ? "On" : "Off"}</span>
              </button>
            </section>
            <HealthChips
              conditions={conditions} other={other} foods={foods}
              onConditions={(c) => { setNoIssue(false); setConditions(c); }} onOther={(o) => { setNoIssue(false); setOther(o); }} onFoods={(f) => { setNoIssue(false); setFoods(f); }}
            />
          </SidePanel>
        </div>
      </header>
      {emergency && <p className="notice danger" role="alert">If you feel unwell now, call <a href="tel:112">112</a> or go to the nearest hospital.</p>}

      {loaded && !accepted && <Notice onAccept={() => { unlockAudio(); setAccepted(true); }} />}

      {step === "scan" && (
        <section className={text ? "stack" : "stack centered"}>
          <p className="lead">Open the camera and point it at the ingredient list. It scans by itself when the print is clear.</p>
          <LabelCapture
            hasText={!!text} hasNutrition={toTable(text).nutrition.rows.length > 0} onError={setError}
            onText={addText}
          />
          {text && <IngredientReview text={text} product={product} onProduct={setProduct} unclear={unclear} doubts={doubts} busy={busy} onChange={(t) => { setText(t); setUnclear(false); }} onConfirm={() => void confirmLabel()} onRetake={restart} />}
        </section>
      )}

      {step === "talk" && label && result && (
        <>
          <VerdictCard verdict={result} language={language}><PacketInfo text={label.text} /></VerdictCard>
          <section className="stack" aria-live="polite">
            {turns.map((t, i) => (
              <div key={i} className={`bubble ${t.role}`}>
                <p lang={t.lang}>{t.content}</p>
                {t.role === "assistant" && (
                  <button className="link" onClick={() => (speaking === t.content ? stopSpeaking() : void listen(t.content, t.lang))}>{speaking === t.content ? "Stop" : "Listen"}</button>
                )}
              </div>
            ))}
            {busy && <p className="status" role="status">Thinking…</p>}
            {!busy && turns.length === 0 && <button className="button" onClick={() => void ask(label)}>Try again</button>}
            {!busy && oldLanguage && (
              <button className="button secondary" onClick={() => { unlockAudio(); stopSpeaking(); setTurns([]); setAsked(false); void ask(label); }}>
                Explain again in {nativeName}
              </button>
            )}
            <div ref={end} />
          </section>
          <Composer
            language={language} typed={typed} busy={busy} onTyped={setTyped} onError={setError}
            onSend={(message) => void ask(label, message)}
            // New text is checked by the user first, as with every photo.
            onPhotos={(r) => { flow.current++; addText(r); setStep("scan"); }}
          />
          {issueCount === 0 && asked && !noIssue && <button className="button secondary" onClick={() => setNoIssue(true)}>I have no health issue</button>}
          <button className="button secondary" onClick={() => { stopSpeaking(); setStep("scan"); }}>Scan more of this packet</button>
          <button className="button secondary" onClick={restart}>Scan another packet</button>
        </>
      )}
      {error && <p className="notice danger" role="alert">{error}</p>}
    </main>
  );
}
