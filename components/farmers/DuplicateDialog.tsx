"use client";

import { Dialog, dialogAutoFocus } from "@/components/ui/Dialog";

interface DuplicateDialogProps {
  instrumentName: string;
  onOverwrite: () => void;
  onSkip: () => void;
  onCancel?: () => void;
  loading?: boolean;
}

export default function DuplicateDialog({
  instrumentName,
  onOverwrite,
  onSkip,
  onCancel,
  loading = false,
}: DuplicateDialogProps) {
  return (
    <Dialog
      open
      onClose={onCancel ?? (() => {})}
      // Sin `onCancel` (o procesando) el diálogo solo se resuelve con sus botones.
      closedBy={onCancel ? "closerequest" : "none"}
      onCancel={(e) => {
        if (!onCancel || loading) e.preventDefault();
      }}
      title={
        <span className="flex items-center gap-3">
          <span className="shrink-0 rounded-full bg-[var(--warning-bg)] p-2">
            <svg
              xmlns="http://www.w3.org/2000/svg"
              fill="none"
              viewBox="0 0 24 24"
              strokeWidth="1.5"
              stroke="currentColor"
              className="size-5 text-[var(--warning-fg)]"
              aria-hidden="true"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126ZM12 15.75h.007v.008H12v-.008Z"
              />
            </svg>
          </span>
          Respuestas existentes
        </span>
      }
      description={
        <>
          Este encuestado ya tiene respuestas asociadas a{" "}
          <span className="font-medium">{instrumentName}</span>.
          ¿Desea sobrescribirlas o pasar a la siguiente encuesta?
        </>
      }
    >
      <div className="mt-4 flex flex-col gap-2">
        <button
          type="button"
          onClick={onOverwrite}
          disabled={loading}
          {...dialogAutoFocus}
          className="w-full rounded-xl bg-brand px-4 py-2.5 text-sm font-medium text-brand-foreground hover:bg-brand-hover disabled:opacity-50 transition-colors"
        >
          {loading ? "Procesando…" : "Sobrescribir respuestas"}
        </button>
        <button
          type="button"
          onClick={onSkip}
          disabled={loading}
          className="w-full rounded-xl border border-[var(--border-strong)] px-4 py-2.5 text-sm font-medium text-text-primary hover:bg-surface-muted disabled:opacity-50 transition-colors"
        >
          Pasar a la siguiente encuesta
        </button>
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            disabled={loading}
            className="w-full px-4 py-2 text-sm text-text-muted hover:text-text-muted disabled:opacity-50 transition-colors"
          >
            Cancelar
          </button>
        )}
      </div>
    </Dialog>
  );
}
