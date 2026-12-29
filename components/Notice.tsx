"use client";
import { useEffect, useRef } from "react";

/** Opens by itself over the first screen. Only "I understand" removes it, so nothing is scanned or typed before that. */
export function Notice({ onAccept }: { onAccept: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const open = () => {
    if (!dialog.current || dialog.current.open) return;
    dialog.current.showModal();
    dialog.current.focus(); // Start at the text. The browser would pick the button and draw a ring around it.
  };
  useEffect(open, []);
  return (
    // Browsers can still close it, for example with a second press of the back button. Then it opens again.
    <dialog ref={dialog} tabIndex={-1} className="sheet" aria-labelledby="notice-title" aria-describedby="notice-text" onCancel={(e) => e.preventDefault()} onClose={open}>
      <div className="sheet-body stack">
        <h2 id="notice-title">Before you start</h2>
        <div id="notice-text" className="stack">
          <p>This app gives general information, not medical advice. It can miss things, so always check the packet, above all for allergies.</p>
          <p>Your photos, voice and health issues are sent to Sarvam AI to prepare answers. This app does not store them on its server. Your health issues are saved only in this browser.</p>
        </div>
        <button className="button" onClick={onAccept}>I understand</button>
      </div>
    </dialog>
  );
}
