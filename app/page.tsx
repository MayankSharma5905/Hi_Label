"use client";
import { useEffect, useRef, useState } from "react";
import { HealthChips } from "@/components/HealthChips";
import { IngredientReview } from "@/components/IngredientReview";
import { LabelCapture } from "@/components/LabelCapture";
import { MicButton } from "@/components/MicButton";
import { post, speakAloud, stopSpeaking, unlockAudio } from "@/lib/browser";
import { Food, MAX_FOODS } from "@/lib/foods";
import { CONDITION_IDS, type Condition } from "@/lib/healthRules";
import { LANGUAGES, LANGUAGE_CODES, type LanguageCode } from "@/lib/languages";
import type { ChatResponse, Label, Turn } from "@/lib/schemas";

const STORE = "label-helper";
type Step = "welcome" | "scan" | "talk";

export default function Home() {
  const [step, setStep] = useState<Step>("welcome");
  const [language, setLanguage] = useState<LanguageCode>("hi-IN");
  const [conditions, setConditions] = useState<Condition[]>([]);
  const [other, setOther] = useState<string[]>([]);
  const [foods, setFoods] = useState<Food[]>([]);
  const [voice, setVoice] = useState(true);
  const [loaded, setLoaded] = useState(false);
  const [text, setText] = useState("");
  const [unclear, setUnclear] = useState(false);
  const [doubts, setDoubts] = useState<string[]>([]);
  const [label, setLabel] = useState<Label | null>(null);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [emergency, setEmergency] = useState(false);
  const [error, setError] = useState("");
  const end = useRef<HTMLDivElement>(null);

  // Health issues are saved only in this browser.
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(STORE) ?? "{}");
      if (LANGUAGE_CODES.includes(saved.language)) setLanguage(saved.language);
      if (Array.isArray(saved.conditions)) setConditions(saved.conditions.filter((c: Condition) => CONDITION_IDS.includes(c)));
      if (Array.isArray(saved.other)) setOther(saved.other.filter((o: unknown) => typeof o === "string").slice(0, 10));
      if (Array.isArray(saved.foods)) setFoods(saved.foods.filter((f: unknown) => Food.safeParse(f).success).slice(0, MAX_FOODS));
      if (saved.voice === false) setVoice(false);
    } catch { /* unreadable or blocked storage: start fresh */ }
    setLoaded(true);
  }, []);
  useEffect(() => {
    if (!loaded) return;
    try { localStorage.setItem(STORE, JSON.stringify({ language, conditions, other, foods, voice })); } catch { /* private mode */ }
  }, [loaded, language, conditions, other, foods, voice]);
  // Braces matter: newer browsers return a promise here, which React would treat as a cleanup function.
  useEffect(() => { void end.current?.scrollIntoView({ behavior: "smooth", block: "nearest" }); }, [turns]);

  async function listen(reply: string) {
    setSpeaking(true);
    try {
      await speakAloud(reply, language);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSpeaking(false);
    }
  }

  async function ask(current: Label, message?: string) {
    setBusy(true);
    setError("");
    try {
      const res = await post<ChatResponse>("/api/chat", { language, label: current, conditions, other, foods, history: turns.slice(-12), message });
      setConditions(res.conditions);
      setOther(res.other);
      setFoods(res.foods);
      setEmergency((was) => was || res.reactionNow);
      setTurns((t) => [...t, ...(message ? [{ role: "user" as const, content: message }] : []), { role: "assistant", content: res.reply }]);
      setTyped("");
      if (voice) void listen(res.reply);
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
      const result = await post<Label>("/api/structure", { text });
      setLabel(result);
      setTurns([]);
      setStep("talk");
      await ask(result);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  function restart() {
    stopSpeaking();
    setText(""); setUnclear(false); setDoubts([]); setLabel(null); setTurns([]); setTyped(""); setError(""); setEmergency(false);
    setStep("scan");
  }

  function clearData() {
    restart();
    setConditions([]); setOther([]); setFoods([]);
    setStep("welcome");
  }

  return (
    <main>
      <header>
        <h1>Label Helper</h1>
        {step !== "welcome" && <button className="link" onClick={clearData}>Clear my data</button>}
      </header>
      <button className="link voice" aria-pressed={voice} onClick={() => { if (voice) stopSpeaking(); setVoice(!voice); }}>
        {voice ? "Voice is on. Turn off" : "Voice is off. Turn on"}
      </button>
      {emergency && <p className="notice danger" role="alert">If you feel unwell now, call <a href="tel:112">112</a> or go to the nearest hospital.</p>}

      {step === "welcome" && (
        <section className="stack">
          <p className="lead">Photograph a food packet and hear what is inside, in your language.</p>
          <label className="field">
            <span>Language / भाषा</span>
            <select value={language} onChange={(e) => setLanguage(e.target.value as LanguageCode)}>
              {LANGUAGES.map((l) => <option key={l.code} value={l.code}>{l.native}{l.native === l.name ? "" : ` (${l.name})`}</option>)}
            </select>
          </label>
          <div className="notice">
            <p>This app gives general information, not medical advice. It can miss things, so always check the packet, above all for allergies.</p>
            <p>Your photos, voice and health issues are sent to Sarvam AI to prepare answers. This app does not store them on its server. Your health issues are saved only in this browser.</p>
          </div>
          <button className="button" onClick={() => { unlockAudio(); setStep("scan"); }}>I understand, continue</button>
        </section>
      )}

      {step === "scan" && (
        <section className="stack">
          <p className="lead">Photograph the ingredient list and the nutrition table. Hold the phone close and avoid glare.</p>
          <LabelCapture
            hasText={!!text} onError={setError}
            onText={(r) => {
              setText((t) => (t ? `${t}\n\n${r.text}` : r.text));
              setUnclear((u) => u || r.unclear);
              setDoubts((d) => [...new Set([...d, ...r.doubts])]);
            }}
          />
          {text && <IngredientReview text={text} unclear={unclear} doubts={doubts} busy={busy} onChange={(t) => { setText(t); setUnclear(false); }} onConfirm={confirmLabel} onRetake={restart} />}
        </section>
      )}

      {step === "talk" && label && (
        <>
          <section className="stack" aria-live="polite">
            {turns.map((t, i) => (
              <div key={i} className={`bubble ${t.role}`}>
                <p lang={language}>{t.content}</p>
                {t.role === "assistant" && i === turns.length - 1 && (
                  <button className="link" onClick={() => (speaking ? stopSpeaking() : void listen(t.content))}>{speaking ? "Stop" : "Listen"}</button>
                )}
              </div>
            ))}
            {busy && <p className="status" role="status">Thinking…</p>}
            {!busy && turns.length === 0 && <button className="button" onClick={() => void ask(label)}>Try again</button>}
            <div ref={end} />
          </section>
          <section className="stack">
            <MicButton language={language} disabled={busy} onText={(t) => void ask(label, t)} onError={setError} />
            <form className="type" onSubmit={(e) => { e.preventDefault(); if (typed.trim() && !busy) { unlockAudio(); void ask(label, typed.trim()); } }}>
              <input value={typed} maxLength={1000} placeholder="Or type here" aria-label="Type your message" onChange={(e) => setTyped(e.target.value)} />
              <button className="button" disabled={busy || !typed.trim()}>Send</button>
            </form>
          </section>
          <HealthChips label={label} conditions={conditions} other={other} foods={foods} onConditions={setConditions} onOther={setOther} onFoods={setFoods} />
          <button className="button secondary" onClick={() => { stopSpeaking(); setStep("scan"); }}>Add a photo of this packet</button>
          <button className="button secondary" onClick={restart}>Scan another packet</button>
        </>
      )}
      {error && <p className="notice danger" role="alert">{error}</p>}
    </main>
  );
}
