"use client";

import { useEffect, useMemo, useState } from "react";
import { useRecordFields } from "@/hooks/useRecordFields";
import {
  buildLookup,
  diffSummaries,
  revisionOrigin,
  summarizeDefinition,
  type RevisionDefinition,
} from "@/lib/selection-criteria/revision-summary";
import type { CriterionView, RevisionView } from "@/lib/selection-criteria/types";
import { getCriterionRevisions } from "@/services/selection-criteria.service";
import { ModalShell } from "./ModalShell";

/** Historial inalterable de versiones del criterio. */
export function RevisionsDialog({
  criterion,
  onClose,
}: {
  criterion: CriterionView;
  onClose: () => void;
}) {
  const [revisions, setRevisions] = useState<RevisionView[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { fields } = useRecordFields();
  const lookup = useMemo(() => buildLookup(criterion, fields), [criterion, fields]);

  useEffect(() => {
    getCriterionRevisions(criterion.criterionId)
      .then(setRevisions)
      .catch((e) =>
        setError(e instanceof Error ? e.message : "No se pudo cargar el historial."),
      );
  }, [criterion.criterionId]);

  return (
    <ModalShell title={`Versiones de «${criterion.name}»`} onClose={onClose}>
      {error && <p className="text-xs text-[var(--danger-fg)]">{error}</p>}
      {!revisions && !error && (
        <p className="text-xs text-[var(--text-muted)]">Cargando…</p>
      )}
      <ol className="space-y-2">
        {revisions?.map((r, i) => {
          const d = (r.definition ?? {}) as RevisionDefinition;
          const sum = summarizeDefinition(d, lookup);
          const older = revisions[i + 1];
          const changes = older
            ? diffSummaries(
                {
                  ...summarizeDefinition((older.definition ?? {}) as RevisionDefinition, lookup),
                  archived: !!(older.definition as RevisionDefinition | null)?.archived,
                },
                { ...sum, archived: !!d.archived },
              )
            : [];
          return (
            <li key={r.version} className="rounded-md border border-[var(--border)] px-3 py-2 text-xs">
              <p className="font-medium">
                Versión {r.version}
                {d.archived ? " · archivado" : ""}
              </p>
              <p>{sum.header}</p>
              {revisionOrigin(d) && (
                <p className="text-[var(--text-muted)]">{revisionOrigin(d)}</p>
              )}
              <p className="text-[var(--text-muted)]">
                {sum.combination} · {sum.scope}
              </p>
              <ul className="list-disc pl-4">
                {sum.conditions.map((c, n) => (
                  <li key={`${n}-${c}`}>{c}</li>
                ))}
              </ul>
              {sum.description && (
                <p className="text-[var(--text-muted)]">{sum.description}</p>
              )}
              {older && (
                <p className="mt-1 font-medium">
                  Cambios:{" "}
                  <span className="font-normal">
                    {changes.length ? changes.join(" · ") : "ninguno en la definición"}
                  </span>
                </p>
              )}
              <p className="text-[var(--text-muted)]">
                {r.userName} · {new Date(r.createdAt).toLocaleString("es-CO")}
              </p>
            </li>
          );
        })}
      </ol>
    </ModalShell>
  );
}
