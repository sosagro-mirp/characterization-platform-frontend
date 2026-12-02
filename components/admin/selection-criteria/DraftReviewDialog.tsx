"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { TriangleAlert } from "lucide-react";
import {
  diffDraft,
  draftActions,
  draftAsCriterion,
  draftNotices,
  draftOrigin,
} from "@/lib/selection-criteria/drafts";
import type { CriterionView, DraftView } from "@/lib/selection-criteria/types";
import {
  discardDraft,
  publishDraft,
} from "@/services/selection-criteria.service";
import {
  ghostButton,
  ModalShell,
  primaryButton,
  secondaryButton,
} from "./ModalShell";

/**
 * Confirmación en un `<dialog>` modal propio. El foco inicial va a la acción
 * segura («Cancelar»): publicar cambia la evaluación de todas las fincas.
 */
export function DraftConfirmDialog({
  title,
  confirmLabel,
  busy,
  error,
  onConfirm,
  onClose,
  children,
}: {
  title: string;
  confirmLabel: string;
  busy: boolean;
  error: string | null;
  onConfirm: () => void;
  onClose: () => void;
  children: ReactNode;
}) {
  const cancel = useRef<HTMLButtonElement>(null);
  // `ModalShell` abre el diálogo en su efecto, después de los de sus hijos:
  // se espera un turno para enfocar la acción segura.
  useEffect(() => {
    const t = setTimeout(() => cancel.current?.focus(), 0);
    return () => clearTimeout(t);
  }, []);
  return (
    <ModalShell title={title} onClose={onClose}>
      <div className="space-y-3 text-sm">
        {children}
        {error && (
          <p role="alert" className="rounded-lg bg-[var(--danger-bg)] px-3 py-2 text-xs text-[var(--danger-fg)]">
            {error}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <button ref={cancel} type="button" onClick={onClose} className={ghostButton}>
            Cancelar
          </button>
          <button type="button" disabled={busy} onClick={onConfirm} className={primaryButton}>
            {busy ? "Procesando…" : confirmLabel}
          </button>
        </div>
      </div>
    </ModalShell>
  );
}

/** Descartar un borrador con confirmación; la usan el panel y la revisión. */
export function DiscardDraftDialog({
  draft,
  onDone,
  onFailed,
  onClose,
}: {
  draft: DraftView;
  onDone: (message: string) => void;
  /** Tras un fallo (409, 400…): que la lista se ponga al día. */
  onFailed?: () => void;
  onClose: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const run = async () => {
    setBusy(true);
    setError(null);
    try {
      await discardDraft(draft.draftId, draft.version);
      onDone(`Borrador «${draft.definition.name}» descartado.`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo descartar.");
      onFailed?.();
    } finally {
      setBusy(false);
    }
  };
  return (
    <DraftConfirmDialog
      title="¿Descartar el borrador?"
      confirmLabel="Descartar borrador"
      busy={busy}
      error={error}
      onConfirm={() => void run()}
      onClose={onClose}
    >
      <p>
        «{draft.definition.name}» ya no podrá publicarse. Queda en el historial de
        borradores; el criterio no cambia.
      </p>
    </DraftConfirmDialog>
  );
}

/** Revisión de un borrador frente a lo vigente: editar, publicar o descartar. */
export function DraftReviewDialog({
  draft,
  current,
  onEdit,
  onChanged,
  onFailed,
  onClose,
}: {
  draft: DraftView;
  /** Criterio vigente (también archivado); `null` en un borrador de criterio nuevo. */
  current: CriterionView | null;
  onEdit: (draft: DraftView) => void;
  onChanged: (message: string) => void;
  /** Tras un fallo al publicar o descartar: que la lista se ponga al día. */
  onFailed?: () => void;
  onClose: () => void;
}) {
  const [confirm, setConfirm] = useState<"publish" | "discard" | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const actions = draftActions(draft);
  const notices = draftNotices(draft);
  const isNew = draft.criterionId === null;
  const changes = diffDraft(
    draftAsCriterion(draft),
    isNew || !current ? null : current,
  );

  const publish = async () => {
    setBusy(true);
    setError(null);
    try {
      await publishDraft(draft.draftId, draft.version);
      onChanged(
        isNew
          ? `Criterio «${draft.definition.name}» creado desde el borrador.`
          : `Borrador publicado: «${draft.definition.name}» tiene una nueva versión.`,
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo publicar.");
      onFailed?.();
    } finally {
      setBusy(false);
    }
  };

  return (
    <ModalShell
      title={`Revisar borrador: «${draft.definition.name}»`}
      subtitle={`${draftOrigin(draft)} · ${new Date(draft.updatedAt).toLocaleString("es-CO")}`}
      onClose={onClose}
      wide
    >
      <div className="space-y-3 text-xs">
        {notices.length > 0 && (
          <ul role="alert" className="space-y-1 rounded-lg bg-[var(--warning-bg)] px-3 py-2 text-[var(--warning-fg)]">
            {notices.map((n) => (
              <li key={n} className="flex items-start gap-1">
                <TriangleAlert className="mt-0.5 size-3 shrink-0" aria-hidden="true" />
                {n}
              </li>
            ))}
          </ul>
        )}
        {draft.isSensitive && (
          <p className="text-[var(--text-muted)]">
            Al publicarse, el criterio quedará <strong>sensible</strong>: usa o usó un
            dato personal o sensible.
          </p>
        )}
        {draft.note && (
          <div>
            <p className="font-medium">Nota</p>
            {/* Texto del agente o de una persona: siempre plano. */}
            <p className="whitespace-pre-wrap break-words">{draft.note}</p>
          </div>
        )}
        <div>
          <p className="font-medium">
            {isNew ? "Definición completa (criterio nuevo)" : "Cambios frente a lo vigente"}
          </p>
          {changes.length ? (
            <ul className="list-disc space-y-0.5 pl-5 break-words">
              {changes.map((c, i) => (
                <li key={`${i}-${c}`}>{c}</li>
              ))}
            </ul>
          ) : (
            <p className="text-[var(--text-muted)]">Sin cambios en la definición.</p>
          )}
        </div>
        <p className="text-[var(--text-muted)]">
          La comparación es entre definiciones, no mide cuántas fincas cambiarían de resultado.
        </p>
        {error && (
          <p role="alert" className="rounded-lg bg-[var(--danger-bg)] px-3 py-2 text-[var(--danger-fg)]">
            {error}
          </p>
        )}
        <div className="flex flex-wrap justify-end gap-2 border-t border-[var(--border)] pt-3">
          <button type="button" onClick={onClose} className={ghostButton}>
            Cerrar
          </button>
          {actions.discard && (
            <button type="button" onClick={() => setConfirm("discard")} className={secondaryButton}>
              Descartar
            </button>
          )}
          {actions.edit && (
            <button type="button" onClick={() => onEdit(draft)} className={secondaryButton}>
              Editar
            </button>
          )}
          {actions.publish && (
            <button type="button" onClick={() => setConfirm("publish")} className={primaryButton}>
              Publicar…
            </button>
          )}
        </div>
      </div>

      {confirm === "publish" && (
        <DraftConfirmDialog
          title="¿Publicar el borrador?"
          confirmLabel="Publicar ahora"
          busy={busy}
          error={error}
          onConfirm={() => void publish()}
          onClose={() => setConfirm(null)}
        >
          <p>
            {isNew
              ? "Se creará el criterio y se empezará a evaluar de inmediato en todas las fincas."
              : "Publicar crea la versión siguiente del criterio y cambia de inmediato la evaluación de todas las fincas."}{" "}
            Los ajustes manuales del criterio quedan marcados como desactualizados.
          </p>
        </DraftConfirmDialog>
      )}
      {confirm === "discard" && (
        <DiscardDraftDialog
          draft={draft}
          onDone={onChanged}
          onFailed={onFailed}
          onClose={() => setConfirm(null)}
        />
      )}
    </ModalShell>
  );
}
