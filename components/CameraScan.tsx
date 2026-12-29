"use client";
import { useEffect, useRef, useState } from "react";
import { post, shrinkPhoto } from "@/lib/browser";
import { judgeFrame, movement, viewChange } from "@/lib/frame";
import { toTable } from "@/lib/labelTable";
import type { ScanResponse } from "@/lib/schemas";

const CHECK_EVERY = 200;
/** Good checks in a row before a picture is taken: about a second on a mid-range phone. */
const STEADY_CHECKS = 3;
const MIN_PRINT = 0.025; // Sharp packet photos measured 0.03 to 0.34, blurred ones under 0.005.
const MAX_MOVE = 14; // A hand holding a phone still measured 2 to 13, moving it 18 to 57. Shake blur also lowers the print share.
const MIN_LIGHT = 45;
/** Time to turn the packet before the next picture. */
const PAUSE = 2500;
/** Each picture costs credit, so after this many without an ingredient list the user has to tap. */
const MAX_AUTO = 4;

interface Props {
  /** True when an earlier picture already gave the nutrition table. */
  hasNutrition: boolean;
  onText: (result: ScanResponse) => void;
  /** Called when the ingredient list has been read, or when the user closes the camera. */
  onClose: () => void;
  /** Called when the camera cannot be used at all. */
  onFail: (message: string) => void;
}

type Torch = MediaTrackConstraintSet & { torch?: boolean };

export function CameraScan({ hasNutrition, onText, onClose, onFail }: Props) {
  const video = useRef<HTMLVideoElement>(null);
  const track = useRef<MediaStreamTrack | null>(null);
  const capture = useRef<(byHand: boolean) => void>(() => {});
  const startedWithNutrition = useRef(hasNutrition);
  const calls = useRef({ onText, onClose, onFail });
  const [hint, setHint] = useState("Opening the camera…");
  const [note, setNote] = useState("");
  const [reading, setReading] = useState(false);
  const [torch, setTorch] = useState<boolean | null>(null);
  useEffect(() => { calls.current = { onText, onClose, onFail }; });

  useEffect(() => {
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let stream: MediaStream | undefined;
    let busy = false, steady = 0, tries = 0, resumeAt = 0;
    let gotNutrition = startedWithNutrition.current;
    /** The view of the last failed picture. The phone must show something else before the next one is sent. */
    let sent: Uint8ClampedArray | undefined;
    let before: Uint8ClampedArray | undefined;
    const view = video.current!;
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d", { willReadFrequently: true })!;

    const pixels = (sx: number, sy: number, sw: number, sh: number, w: number, h: number) => {
      canvas.width = w; canvas.height = h;
      context.drawImage(view, sx, sy, sw, sh, 0, 0, w, h);
      return context.getImageData(0, 0, w, h).data;
    };

    capture.current = async (byHand) => {
      if (busy || stopped || !view.videoWidth) return;
      busy = true;
      if (!byHand) tries++;
      sent = before;
      setReading(true);
      setNote("");
      try {
        const shot = document.createElement("canvas");
        shot.width = view.videoWidth; shot.height = view.videoHeight;
        shot.getContext("2d")!.drawImage(view, 0, 0);
        const picture = await new Promise<Blob | null>((done) => shot.toBlob(done, "image/jpeg", 0.95));
        if (!picture) throw new Error("The camera gave no picture. Please try again.");
        navigator.vibrate?.(60);
        const form = new FormData();
        form.append("photo", await shrinkPhoto(picture), "label.jpg");
        const result = await post<ScanResponse>("/api/scan", form);
        if (stopped) return;
        const { hasList, nutrition } = toTable(result.text);
        if (!hasList && nutrition.rows.length && gotNutrition) {
          // The same table again. Not kept, and no more pictures by itself: that would only spend credit.
          tries = MAX_AUTO;
          setNote("This is the nutrition table again. Turn to the ingredient list, then tap “Scan this now”. Or close the camera to continue without it.");
        } else {
          // Text from the front of a packet is not kept unless the user chose this view: it could pass for a list.
          if (hasList || nutrition.rows.length || byHand) calls.current.onText(result);
          if (hasList || (byHand && !nutrition.rows.length)) return calls.current.onClose();
          if (nutrition.rows.length) gotNutrition = true;
          setNote(gotNutrition ? "Nutrition table read ✓ Now show the ingredient list. If the packet has none, close the camera." : "I could not see an ingredient list here. Turn the packet to find it.");
        }
      } catch (e) {
        if (!stopped) setNote((e as Error).message);
      }
      busy = false; steady = 0; resumeAt = Date.now() + PAUSE;
      setReading(false);
    };

    const check = () => {
      if (stopped) return;
      timer = setTimeout(check, CHECK_EVERY);
      const { videoWidth: w, videoHeight: h } = view;
      if (busy || !w || document.hidden) return;
      const small = pixels(0, 0, w, h, 48, 48);
      const moved = before ? movement(before, small) : 255;
      before = small;
      if (moved > MAX_MOVE) {
        steady = 0;
        return setHint("Hold the phone still");
      }
      if (tries >= MAX_AUTO) return setHint("Tap the button when the ingredient list is clear");
      if (Date.now() < resumeAt || (sent && viewChange(sent, small, 48) < MAX_MOVE)) return setHint("Move to the ingredient list");
      const side = Math.min(640, w, h);
      const { light, print } = judgeFrame(pixels((w - side) / 2, (h - side) / 2, side, side, side, side), side, side);
      if (light < MIN_LIGHT) { steady = 0; return setHint("Too dark. Find more light"); }
      if (print < MIN_PRINT) { steady = 0; return setHint("Point at the ingredient list and move closer until it is sharp"); }
      setHint("Good. Keep still…");
      if (++steady >= STEADY_CHECKS) capture.current(false);
    };

    (async () => {
      if (!navigator.mediaDevices?.getUserMedia) return calls.current.onFail("The live camera needs a secure (https) page. Take a photo instead.");
      try {
        const got = await navigator.mediaDevices.getUserMedia({
          audio: false, video: { facingMode: { ideal: "environment" }, width: { ideal: 2560 }, height: { ideal: 1440 } },
        });
        if (stopped) return got.getTracks().forEach((t) => t.stop());
        stream = got;
        const [camera] = got.getVideoTracks();
        track.current = camera;
        camera.onended = () => { if (!stopped) calls.current.onFail("The camera stopped. Please open it again."); };
        const can = (camera.getCapabilities?.() ?? {}) as { torch?: boolean; focusMode?: string[] };
        if (can.torch) setTorch(false);
        if (can.focusMode?.includes("continuous")) void camera.applyConstraints({ advanced: [{ focusMode: "continuous" } as MediaTrackConstraintSet] }).catch(() => {});
        view.srcObject = got;
        await view.play();
        check();
      } catch (e) {
        if (stopped) return;
        const { name } = e as Error;
        calls.current.onFail(name === "NotAllowedError"
          ? "The camera is blocked. Allow it in your browser settings, or take a photo instead."
          : "The live camera could not be opened. Take a photo instead.");
      }
    })();

    return () => {
      stopped = true;
      clearTimeout(timer);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  async function toggleTorch() {
    try {
      await track.current?.applyConstraints({ advanced: [{ torch: !torch } as Torch] });
      setTorch(!torch);
    } catch { setTorch(null); }
  }

  return (
    <div className="stack">
      <div className={reading ? "camera reading" : "camera"}>
        <video ref={video} playsInline muted aria-label="Camera view" />
        <p className="hint" role="status">{reading ? "Reading the label… you can lower the phone" : hint}</p>
      </div>
      {note && <p className="notice" role="status">{note}</p>}
      <button className="button" disabled={reading} onClick={() => capture.current(true)}>Scan this now</button>
      {torch !== null && <button className="button secondary" onClick={() => void toggleTorch()}>{torch ? "Turn light off" : "Turn light on"}</button>}
      <button className="button secondary" onClick={onClose}>Close camera</button>
    </div>
  );
}
