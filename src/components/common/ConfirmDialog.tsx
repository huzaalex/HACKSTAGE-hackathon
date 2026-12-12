"use client";

import { useEffect, useRef } from "react";
import { Button } from "./Button";

/** Native modal dialog: focus trap, Esc to cancel and inert background come from the platform. */
export function ConfirmDialog({
  open,
  title,
  children,
  confirmLabel,
  cancelLabel = "Cancel",
  tone = "default",
  busy,
  onConfirm,
  onCancel,
  extra,
}: {
  open: boolean;
  title: string;
  children: React.ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  tone?: "default" | "danger";
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  extra?: React.ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        onCancel();
      }}
      className="m-auto w-[min(520px,calc(100vw-32px))] rounded-[4px] border border-line-2 bg-surface-2 p-0 text-ink backdrop:bg-black/70 backdrop:backdrop-blur-[2px]"
    >
      <div className="p-6">
        <h2 className="display text-[30px]">{title}</h2>
        <div className="mt-3 text-[14px] leading-relaxed text-ink-2">{children}</div>
      </div>
      <div className="flex flex-wrap items-center justify-end gap-2 border-t border-line px-6 py-4">
        {extra}
        <Button variant="ghost" onClick={onCancel} disabled={busy}>
          {cancelLabel}
        </Button>
        <Button variant={tone === "danger" ? "danger" : "primary"} onClick={onConfirm} loading={busy} autoFocus>
          {confirmLabel}
        </Button>
      </div>
    </dialog>
  );
}
