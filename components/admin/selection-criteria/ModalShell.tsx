"use client";

import { useEffect, useId, useRef, type ReactNode } from "react";
import { X } from "lucide-react";

/**
 * `<dialog>` nativo abierto con `showModal()` al montarse: el navegador da la
 * página inerte, el foco contenido, `Esc` y la devolución del foco. Se cierra
 * desmontándolo (el padre escucha `onClose`).
 */
export function ModalShell({
  title,
  subtitle,
  onClose,
  children,
  wide = false,
}: {
  title: string;
  subtitle?: ReactNode;
  onClose: () => void;
  children: ReactNode;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      // `close` sube por React desde un diálogo anidado: solo cuenta el propio.
      onClose={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className={`m-auto max-h-[90vh] w-full ${wide ? "max-w-4xl" : "max-w-xl"} overflow-auto rounded-lg border border-[var(--border)] bg-[var(--surface-elevated)] p-5 text-[var(--text-primary)] shadow-xl overscroll-contain backdrop:overflow-hidden backdrop:overscroll-contain backdrop:bg-black/40`}
    >
      <div className="mb-4 flex items-start justify-between gap-4">
        <div>
          <h1 id={titleId} className="text-lg font-semibold">
            {title}
          </h1>
          {subtitle && (
            <div className="text-xs text-[var(--text-muted)]">{subtitle}</div>
          )}
        </div>
        <button
          type="button"
          onClick={() => ref.current?.close()}
          aria-label="Cerrar"
          className="rounded-md p-1 text-[var(--text-muted)] hover:bg-[var(--surface-muted)]"
        >
          <X className="size-5" aria-hidden="true" />
        </button>
      </div>
      {children}
    </dialog>
  );
}

export const inputClass =
  "w-full rounded-md border border-[var(--border-strong)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text-primary)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand)]";
export const primaryButton =
  "rounded-md bg-[var(--brand)] px-4 py-2 text-xs font-medium text-[var(--brand-foreground)] hover:bg-[var(--brand-hover)] disabled:opacity-50";
export const secondaryButton =
  "rounded-md border border-[var(--border)] px-3 py-2 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--surface-muted)] disabled:opacity-50";
export const ghostButton =
  "rounded-md px-3 py-2 text-xs font-medium text-[var(--text-muted)] hover:bg-[var(--surface-muted)]";
