"use client";

import { Dialog, dialogAutoFocus } from "@/components/ui/Dialog";

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  children?: React.ReactNode;
  onConfirm: () => void;
  onCancel: () => void;
  confirmLabel?: string;
  destructive?: boolean;
}

export default function ConfirmDialog({
  open,
  title,
  description,
  children,
  onConfirm,
  onCancel,
  confirmLabel = "Confirmar",
  destructive = false,
}: ConfirmDialogProps) {
  return (
    <Dialog
      open={open}
      onClose={onCancel}
      title={title}
      description={description}
      closedBy="any"
      size="sm"
    >
      {children && <div className="mt-3">{children}</div>}
      <div className="mt-6 flex justify-end gap-3">
        {/* Acción segura con el foco inicial si es destructivo; si no, la principal. */}
        <button
          type="button"
          onClick={onCancel}
          {...(destructive ? dialogAutoFocus : {})}
          className="rounded-md px-4 py-2 text-sm font-medium text-[var(--text-primary)] hover:bg-[var(--surface-muted)] transition-colors"
        >
          Cancelar
        </button>
        <button
          type="button"
          onClick={onConfirm}
          {...(destructive ? {} : dialogAutoFocus)}
          className={`rounded-md px-4 py-2 text-sm font-medium transition-colors ${
            destructive
              ? "bg-[var(--danger-fg)] text-[var(--danger-foreground)] hover:bg-[var(--danger-fg)]/85"
              : "bg-[var(--brand)] text-[var(--brand-foreground)] hover:bg-[var(--brand-hover)]"
          }`}
        >
          {confirmLabel}
        </button>
      </div>
    </Dialog>
  );
}
