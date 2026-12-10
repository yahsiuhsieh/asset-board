"use client";

import { Plus, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { RealEstatePropertyForm } from "@/components/dashboard/RealEstatePropertyForm";
import s from "./portfolio.module.css";

export function AddPropertyDialog() {
  const dialog = useRef<HTMLDialogElement>(null);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    function followHash() {
      if (window.location.hash === "#add-property" && !dialog.current?.open) {
        dialog.current?.showModal();
      }
    }
    followHash();
    window.addEventListener("hashchange", followHash);
    return () => window.removeEventListener("hashchange", followHash);
  }, []);

  const handleSuccess = useCallback((message: string) => {
    dialog.current?.close();
    setNotice(message);
  }, []);

  function open() {
    setNotice("");
    dialog.current?.showModal();
  }

  function clearHash() {
    if (window.location.hash === "#add-property") {
      window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search);
    }
  }

  return (
    <>
      <button type="button" className={s.addLink} aria-haspopup="dialog" onClick={open}>
        <Plus size={15} /> Add property
      </button>
      <span role="status" className={s.notice}>{notice}</span>
      <dialog className={s.dialog} ref={dialog} aria-labelledby="add-property-title" onClose={clearHash}>
        <div className={s.dialogHeader}>
          <h2 id="add-property-title">Add property</h2>
          <button type="button" className={s.closeButton} onClick={() => dialog.current?.close()} aria-label="Close add property">
            <X size={19} />
          </button>
        </div>
        <div className={s.dialogBody}>
          <RealEstatePropertyForm mode="create" onSuccess={handleSuccess} />
        </div>
      </dialog>
    </>
  );
}
