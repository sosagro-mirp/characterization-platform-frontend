"use client";

import { useState } from "react";
import { TriangleAlert } from "lucide-react";
import {
  draftActions,
  draftNotices,
  draftOrigin,
} from "@/lib/selection-criteria/drafts";
import type { CriterionView, DraftView } from "@/lib/selection-criteria/types";
import { getCriterion, listDrafts } from "@/services/selection-criteria.service";
import { DiscardDraftDialog, DraftReviewDialog } from "./DraftReviewDialog";
import { ghostButton, secondaryButton } from "./ModalShell";

const CLOSED_LABEL = { published: "Publicado", discarded: "Descartado" } as const;

/** Sección «Borradores» de la página de criterios (spec 116). */
export function DraftsPanel({
  drafts,
  criteria,
  onEdit,
  onChanged,
  onReload,
}: {
  drafts: DraftView[];
  /**
   * Criterios que la página muestra (los archivados solo con «Mostrar
   * archivados»), para comparar contra lo vigente. Si falta el vigente de un
   * borrador (p. ej. está archivado), la revisión lo consulta por id.
   */
  criteria: CriterionView[];
  onEdit: (draft: DraftView) => void;
  onChanged: (message: string) => void;
  /** Recarga criterios y borradores tras un 409 o 400 al publicar o descartar. */
  onReload: () => void;
}) {
  const [reviewing, setReviewing] = useState<{
    draft: DraftView;
    current: CriterionView | null;
  } | null>(null);
  const [discarding, setDiscarding] = useState<DraftView | null>(null);
  const [closed, setClosed] = useState<DraftView[] | null>(null);
  const [showClosed, setShowClosed] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const toggleClosed = async (show: boolean) => {
    setShowClosed(show);
    if (!show) return;
    try {
      const [published, discarded] = await Promise.all([
        listDrafts("published"),
        listDrafts("discarded"),
      ]);
      setClosed(
        [...published, ...discarded].toSorted((a, b) =>
          (b.closedAt ?? "").localeCompare(a.closedAt ?? ""),
        ),
      );
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo cargar el historial.");
    }
  };

  // La lista se recarga tras un fallo: el diálogo abierto se pone al día con
  // la versión que llegue (o conserva la que tenía si el borrador se cerró).
  const fresh = (d: DraftView) => drafts.find((x) => x.draftId === d.draftId) ?? d;

  const review = async (d: DraftView) => {
    setError(null);
    let current: CriterionView | null = null;
    if (d.criterionId !== null) {
      current = criteria.find((c) => c.criterionId === d.criterionId) ?? null;
      if (!current) {
        try {
          current = await getCriterion(d.criterionId);
        } catch (e) {
          setError(
            e instanceof Error ? e.message : "No se pudo cargar el criterio vigente.",
          );
          return;
        }
      }
    }
    setReviewing({ draft: d, current });
  };

  const done = (message: string) => {
    setReviewing(null);
    setDiscarding(null);
    setClosed(null);
    setShowClosed(false);
    onChanged(message);
  };

  const label = (d: DraftView) =>
    d.criterionId === null
      ? "Criterio nuevo"
      : `Cambios a «${d.criterionName ?? "criterio"}»`;

  return (
    <section aria-labelledby="drafts-title" className="space-y-2">
      <h2 id="drafts-title" className="text-lg font-semibold">
        Borradores ({drafts.length})
      </h2>
      <p className="max-w-2xl text-xs text-[var(--text-muted)]">
        Un borrador no cambia la evaluación: solo se aplica cuando una persona lo
        publica. El agente solo puede proponer borradores.
      </p>
      {error && (
        <p role="alert" className="text-xs text-[var(--danger-fg)]">
          {error}
        </p>
      )}
      {drafts.length === 0 && (
        <p className="text-xs text-[var(--text-muted)]">No hay borradores abiertos.</p>
      )}
      <ul className="space-y-2">
        {drafts.map((d) => {
          const actions = draftActions(d);
          const notices = draftNotices(d);
          return (
            <li key={d.draftId} className="rounded-md border border-[var(--border)] bg-[var(--surface)] p-3">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0 flex-1 space-y-0.5 break-words">
                  <p className="text-sm font-medium">{d.definition.name}</p>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    {label(d)} · {draftOrigin(d)} ·{" "}
                    {new Date(d.updatedAt).toLocaleString("es-CO")}
                    {d.isSensitive ? " · quedará sensible" : ""}
                  </p>
                  {d.note && (
                    <p className="whitespace-pre-wrap text-xs">{d.note}</p>
                  )}
                  {notices.map((n) => (
                    <p key={n} className="flex items-start gap-1 text-[11px] text-[var(--warning-fg)]">
                      <TriangleAlert className="mt-0.5 size-3 shrink-0" aria-hidden="true" />
                      {n}
                    </p>
                  ))}
                </div>
                <div className="flex shrink-0 gap-1.5">
                  <button type="button" onClick={() => void review(d)} className={secondaryButton}>
                    Revisar
                  </button>
                  {actions.edit && (
                    <button type="button" onClick={() => onEdit(d)} className={ghostButton}>
                      Editar
                    </button>
                  )}
                  {actions.discard && (
                    <button type="button" onClick={() => setDiscarding(d)} className={ghostButton}>
                      Descartar
                    </button>
                  )}
                </div>
              </div>
            </li>
          );
        })}
      </ul>

      <label className="inline-flex items-center gap-2 text-xs">
        <input
          type="checkbox"
          checked={showClosed}
          onChange={(e) => void toggleClosed(e.target.checked)}
          className="accent-[var(--brand)]"
        />
        Mostrar publicados y descartados
      </label>
      {showClosed && closed && (
        <ul className="space-y-1 text-xs">
          {closed.length === 0 && (
            <li className="text-[var(--text-muted)]">Aún no hay borradores cerrados.</li>
          )}
          {closed.map((d) => (
            <li key={d.draftId} className="rounded-md border border-[var(--border)] px-3 py-1.5 break-words">
              <span className="font-medium">{d.definition.name}</span> ·{" "}
              {CLOSED_LABEL[d.status as keyof typeof CLOSED_LABEL]} · {draftOrigin(d)}
              {d.closedAt ? ` · ${new Date(d.closedAt).toLocaleString("es-CO")}` : ""}
            </li>
          ))}
        </ul>
      )}

      {reviewing && (
        <DraftReviewDialog
          draft={fresh(reviewing.draft)}
          current={reviewing.current}
          onEdit={(d) => {
            setReviewing(null);
            onEdit(d);
          }}
          onChanged={done}
          onFailed={onReload}
          onClose={() => setReviewing(null)}
        />
      )}
      {discarding && (
        <DiscardDraftDialog
          draft={fresh(discarding)}
          onDone={done}
          onFailed={onReload}
          onClose={() => setDiscarding(null)}
        />
      )}
    </section>
  );
}
