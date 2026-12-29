"use client";
import { useRef } from "react";
import { LabelTable } from "./LabelTable";

/** An "i" button that opens everything read from the packet. A native dialog handles focus, Escape and the phone's back button. */
export function PacketInfo({ text }: { text: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const close = () => dialog.current?.close();
  return (
    <>
      <button type="button" className="info" aria-label="What is on this packet" title="What is on this packet" aria-haspopup="dialog" onClick={() => dialog.current?.showModal()}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9.5" /><path d="M12 11v6M12 7.2v.1" /></svg>
      </button>
      <dialog ref={dialog} className="sheet" aria-labelledby="packet-title" onClick={(e) => { if (e.target === e.currentTarget) close(); /* the dark area outside */ }}>
        <div className="sheet-body">
          <div className="sheet-head">
            <h2 id="packet-title">What is on this packet</h2>
            <button type="button" className="info" aria-label="Close" title="Close" onClick={close}>
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
            </button>
          </div>
          <LabelTable text={text} />
        </div>
      </dialog>
    </>
  );
}
