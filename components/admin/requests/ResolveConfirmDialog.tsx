"use client";

import { ChangeRequestListItem } from "@/app/(admin)/types";
import { Dialog, dialogAutoFocus } from "@/components/ui/Dialog";

interface Props {
  item: ChangeRequestListItem;
  onConfirm: () => void;
  onCancel: () => void;
  loading: boolean;
}

export default function ResolveConfirmDialog({ item, onConfirm, onCancel, loading }: Props) {
  return (
    <Dialog
      open
      onClose={onCancel}
      title="Marcar como resuelta"
      description="¿Confirmás que ya atendiste esta solicitud y querés marcarla como resuelta?"
      // Mientras guarda no se puede cerrar con Esc (el botón Cancelar también está deshabilitado).
      onCancel={(e) => {
        if (loading) e.preventDefault();
      }}
    >
      <blockquote className="mt-4 border-l-4 border-[var(--brand)] pl-3 text-sm text-[var(--text-primary)] bg-[var(--surface-muted)] rounded-r-md py-2 pr-3 mb-6 line-clamp-3">
        {item.description}
      </blockquote>
      <div className="flex justify-end gap-3">
        <button
          type="button"
          onClick={onCancel}
          disabled={loading}
          className="rounded-md border border-[var(--border)] px-4 py-2 text-sm font-medium text-[var(--text-primary)] hover:bg-[var(--surface-muted)] transition-colors disabled:opacity-50"
        >
          Cancelar
        </button>
        <button
          type="button"
          onClick={onConfirm}
          disabled={loading}
          {...dialogAutoFocus}
          className="rounded-md bg-[var(--brand)] px-4 py-2 text-sm font-medium text-[var(--brand-foreground)] hover:bg-[var(--brand-hover)] transition-colors disabled:opacity-50"
        >
          {loading ? "Guardando…" : "Confirmar"}
        </button>
      </div>
    </Dialog>
  );
}
