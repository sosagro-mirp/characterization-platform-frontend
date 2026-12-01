"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { ArrowDown, ArrowUp, Plus, TriangleAlert } from "lucide-react";
import { CriterionForm } from "@/components/admin/selection-criteria/CriterionForm";
import {
  ghostButton,
  primaryButton,
  secondaryButton,
} from "@/components/admin/selection-criteria/ModalShell";
import { DraftsPanel } from "@/components/admin/selection-criteria/DraftsPanel";
import { RevisionsDialog } from "@/components/admin/selection-criteria/RevisionsDialog";
import {
  KIND_LABEL,
  OPERATOR_LABEL,
  PHASE_LABEL,
  WARNING_LABEL,
  WEIGHT_LABEL,
} from "@/lib/selection-criteria/labels";
import { conditionOperands, conditionTitle, recordUnit } from "@/lib/selection-criteria/record-fields";
import type { CriterionView, DraftView } from "@/lib/selection-criteria/types";
import {
  archiveCriterion,
  listCriteria,
  listDrafts,
  reorderCriteria,
  restoreCriterion,
} from "@/services/selection-criteria.service";
import { listDepartments } from "@/services/departments.service";
import { listCrops } from "@/services/types-of-crops.service";

// Spec 113 — catálogo de criterios de preselección y selección.

export default function SelectionCriteriaPage() {
  const [criteria, setCriteria] = useState<CriterionView[] | null>(null);
  const [showArchived, setShowArchived] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Aviso de catálogos aparte: la recarga de la lista no debe borrarlo.
  const [catalogError, setCatalogError] = useState<string | null>(null);
  // Aviso de borradores aparte: ni comparte ni borra el de la lista de criterios.
  const [draftsError, setDraftsError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [editing, setEditing] = useState<CriterionView | "new" | null>(null);
  const [history, setHistory] = useState<CriterionView | null>(null);
  // Spec 116: borradores abiertos y el que se está editando en el formulario.
  const [drafts, setDrafts] = useState<DraftView[]>([]);
  const [editingDraft, setEditingDraft] = useState<DraftView | null>(null);
  const [catalog, setCatalog] = useState<{
    departments: { departmentId: string; name: string }[];
    crops: { cropId: string; name: string }[];
  }>({ departments: [], crops: [] });

  const load = useCallback(() => {
    listCriteria(showArchived)
      .then((c) => {
        setCriteria(c);
        setError(null);
      })
      .catch((e) =>
        setError(e instanceof Error ? e.message : "No se pudieron cargar los criterios."),
      );
  }, [showArchived]);

  useEffect(load, [load]);
  const loadDrafts = useCallback(() => {
    listDrafts("open")
      .then((d) => {
        setDrafts(d);
        setDraftsError(null);
      })
      .catch((e) =>
        setDraftsError(
          e instanceof Error ? e.message : "No se pudieron cargar los borradores.",
        ),
      );
  }, []);
  useEffect(loadDrafts, [loadDrafts]);
  // Cada catálogo por separado: si uno falla, el otro sigue disponible y se avisa.
  useEffect(() => {
    const byName = <T extends { name: string }>(xs: T[]) =>
      xs.toSorted((a, b) => a.name.localeCompare(b.name, "es"));
    listDepartments()
      .then((departments) =>
        setCatalog((c) => ({ ...c, departments: byName(departments) })),
      )
      .catch(() =>
        setCatalogError("No se pudo cargar la lista de departamentos para el ámbito."),
      );
    listCrops()
      .then((crops) => setCatalog((c) => ({ ...c, crops: byName(crops) })))
      .catch(() =>
        setCatalogError("No se pudo cargar la lista de cultivos para el ámbito."),
      );
  }, []);

  const toggleArchive = async (c: CriterionView) => {
    try {
      if (c.archived) await restoreCriterion(c.criterionId);
      else await archiveCriterion(c.criterionId);
      setStatus(
        c.archived
          ? `«${c.name}» restaurado: vuelve a evaluarse.`
          : `«${c.name}» archivado: deja de evaluarse y no sale en la matriz ni en el Excel.`,
      );
      load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo cambiar el criterio.");
    }
  };

  // Mueve un criterio dentro de su fase; el orden es el de la matriz y el Excel.
  const move = async (phaseItems: CriterionView[], index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (!criteria || target < 0 || target >= phaseItems.length) return;
    const moved = phaseItems.toSpliced(index, 1).toSpliced(target, 0, phaseItems[index]);
    const others = criteria.filter((c) => !phaseItems.includes(c));
    const ordered = [...others, ...moved].toSorted((a, b) =>
      a.phase === b.phase ? 0 : a.phase === "preselection" ? -1 : 1,
    );
    try {
      await reorderCriteria(ordered.map((c) => c.criterionId));
      setStatus(`«${phaseItems[index].name}» movido ${delta < 0 ? "arriba" : "abajo"}.`);
      load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo cambiar el orden.");
    }
  };

  const scope = (c: CriterionView) =>
    [
      c.departments.length ? c.departments.map((d) => d.name).join(", ") : "Todos los departamentos",
      c.crops.length ? c.crops.map((x) => x.name).join(", ") : "todos los cultivos",
    ].join(" · ");

  const grouped = (["preselection", "selection"] as const).map((phase) => ({
    phase,
    items: (criteria ?? []).filter((c) => c.phase === phase),
  }));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-[var(--text-primary)]">
            Criterios de selección
          </h1>
          <p className="max-w-2xl text-sm text-[var(--text-muted)]">
            Criterios de preselección y selección de unidades productivas. Son
            informativos: no deciden ni bloquean la selección. Consulta quién
            cumple en{" "}
            <Link href="/admin/production-units" className="text-brand underline">
              Unidades productivas → Criterios
            </Link>
            .
          </p>
        </div>
        <button
          type="button"
          onClick={() => setEditing("new")}
          className={`${primaryButton} flex items-center gap-1.5`}
        >
          <Plus className="size-3.5" aria-hidden="true" /> Nuevo criterio
        </button>
      </div>

      <label className="inline-flex items-center gap-2 text-xs">
        <input
          type="checkbox"
          checked={showArchived}
          onChange={(e) => setShowArchived(e.target.checked)}
          className="accent-[var(--brand)]"
        />
        Mostrar archivados
      </label>

      <p role="status" className="text-xs text-[var(--success-fg)]">
        {status}
      </p>
      {error && (
        <p className="rounded-lg bg-[var(--danger-bg)] px-3 py-2 text-sm text-[var(--danger-fg)]">
          {error}
        </p>
      )}
      {draftsError && (
        <p role="alert" className="rounded-lg bg-[var(--danger-bg)] px-3 py-2 text-sm text-[var(--danger-fg)]">
          {draftsError}
        </p>
      )}
      {catalogError && (
        <p role="alert" className="rounded-lg bg-[var(--danger-bg)] px-3 py-2 text-sm text-[var(--danger-fg)]">
          {catalogError}
        </p>
      )}
      {!criteria && !error && <p className="text-sm text-[var(--text-muted)]">Cargando…</p>}
      {criteria && criteria.length === 0 && (
        <p className="text-sm text-[var(--text-muted)]">
          Aún no hay criterios. Crea el primero con «Nuevo criterio».
        </p>
      )}

      {criteria && (
        <DraftsPanel
          drafts={drafts}
          criteria={criteria}
          onEdit={setEditingDraft}
          onReload={() => {
            load();
            loadDrafts();
          }}
          onChanged={(message) => {
            setStatus(message);
            load();
            loadDrafts();
          }}
        />
      )}

      {criteria &&
        grouped
          .filter((g) => g.items.length)
          .map((g) => (
            <section key={g.phase} className="space-y-2">
              <h2 className="text-lg font-semibold">{PHASE_LABEL[g.phase]}</h2>
              <ol className="space-y-2">
                {g.items.map((c, index) => (
                  <li
                    key={c.criterionId}
                    className={`rounded-md border border-[var(--border)] bg-[var(--surface)] p-3 ${c.archived ? "opacity-70" : ""}`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1 space-y-0.5 break-words">
                        <p className="text-sm font-medium">
                          {c.name}
                          {c.archived && (
                            <span className="ml-2 text-[11px] text-[var(--text-muted)]">(archivado)</span>
                          )}
                        </p>
                        <p className="text-[11px] text-[var(--text-muted)]">
                          {KIND_LABEL[c.kind]} · {WEIGHT_LABEL[c.weight]} · versión {c.definitionVersion}
                          {c.isSensitive ? " · sensible" : ""}
                        </p>
                        <p className="text-[11px] text-[var(--text-muted)]">{scope(c)}</p>
                        {c.description && <p className="text-xs">{c.description}</p>}
                        <ul className="list-disc pl-5 text-xs">
                          {c.conditions.map((k) => (
                            <li key={k.conditionId}>
                              {k.source === "field"
                                ? `${conditionTitle(k)} — ${OPERATOR_LABEL[k.operator] ?? k.operator} ${conditionOperands({ ...k, unit: recordUnit(k.field) })}`
                                : `${k.questions.map((q) => q.instrumentCode ?? q.instrumentName).join(" / ")}: ${conditionTitle(k)} — ${OPERATOR_LABEL[k.operator] ?? k.operator} ${conditionOperands(k)}`}
                              {k.unitOptions.length
                                ? ` ${[...new Set(k.unitOptions.map((o) => o.text))].join("/")}`
                                : ""}
                            </li>
                          ))}
                        </ul>
                        {c.warnings.length > 0 && (
                          <p className="flex items-start gap-1 text-[11px] text-[var(--warning-fg)]">
                            <TriangleAlert className="mt-0.5 size-3 shrink-0" aria-hidden="true" />
                            {c.warnings.map((w) => WARNING_LABEL[w] ?? w).join(" ")}
                          </p>
                        )}
                      </div>
                      <div className="flex shrink-0 gap-1.5">
                        <button
                          type="button"
                          onClick={() => void move(g.items, index, -1)}
                          disabled={index === 0}
                          aria-label={`Subir «${c.name}»`}
                          className={`${ghostButton} disabled:opacity-30`}
                        >
                          <ArrowUp className="size-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void move(g.items, index, 1)}
                          disabled={index === g.items.length - 1}
                          aria-label={`Bajar «${c.name}»`}
                          className={`${ghostButton} disabled:opacity-30`}
                        >
                          <ArrowDown className="size-3.5" aria-hidden="true" />
                        </button>
                        {!c.archived && (
                          <button type="button" onClick={() => setEditing(c)} className={secondaryButton}>
                            Editar
                          </button>
                        )}
                        <button type="button" onClick={() => setHistory(c)} className={ghostButton}>
                          Versiones
                        </button>
                        <button type="button" onClick={() => void toggleArchive(c)} className={ghostButton}>
                          {c.archived ? "Restaurar" : "Archivar"}
                        </button>
                      </div>
                    </div>
                  </li>
                ))}
              </ol>
            </section>
          ))}

      {editing && (
        <CriterionForm
          criterion={editing === "new" ? null : editing}
          openDraft={
            editing === "new"
              ? null
              : (drafts.find((d) => d.criterionId === editing.criterionId) ?? null)
          }
          catalog={catalog}
          onClose={() => setEditing(null)}
          onSaved={(kind) => {
            setStatus(
              kind === "draft"
                ? "Borrador guardado. No cambia la evaluación hasta que se publique."
                : editing === "new"
                  ? "Criterio creado."
                  : "Nueva versión guardada.",
            );
            setEditing(null);
            load();
            loadDrafts();
          }}
        />
      )}
      {editingDraft && (
        <CriterionForm
          criterion={
            criteria?.find((c) => c.criterionId === editingDraft.criterionId) ?? null
          }
          draft={editingDraft}
          catalog={catalog}
          onClose={() => setEditingDraft(null)}
          onSaved={() => {
            setStatus("Borrador actualizado. No cambia la evaluación hasta que se publique.");
            setEditingDraft(null);
            loadDrafts();
          }}
        />
      )}
      {history && <RevisionsDialog criterion={history} onClose={() => setHistory(null)} />}
    </div>
  );
}
