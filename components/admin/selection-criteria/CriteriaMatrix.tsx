"use client";

import { useId, useMemo, useState } from "react";
import Link from "next/link";
import { Download } from "lucide-react";
import { buildFilterLabel, listPart } from "@/lib/selection-criteria/filter-label";
import { applyCriteriaFilters } from "@/lib/selection-criteria/filters";
import {
  KIND_LABEL,
  PHASE_LABEL,
  resultLabel,
  VERDICT_LABEL,
  WEIGHT_LABEL,
} from "@/lib/selection-criteria/labels";
import type {
  CriteriaMatrix as Matrix,
  CriteriaRow,
  CriterionStatus,
  CriterionView,
  PhaseVerdict,
} from "@/lib/selection-criteria/types";
import type { UnitRow } from "@/lib/production-units/types";
import { exportCriteria } from "@/services/selection-criteria.service";
import { CriterionCellDialog } from "./CriterionCellDialog";
import { primaryButton } from "./ModalShell";
import { ResultChip, scoreText, VerdictBadge } from "./ResultChip";

const STATUSES: CriterionStatus[] = [
  "cumple",
  "parcial",
  "no_cumple",
  "sin_informacion",
  "no_aplica",
];
const VERDICTS = Object.keys(VERDICT_LABEL) as PhaseVerdict[];

const chip = (on: boolean) =>
  `rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors ${
    on
      ? "border-brand bg-brand-subtle-bg text-brand-subtle-fg"
      : "border-[var(--border)] text-[var(--text-muted)] hover:bg-[var(--surface-muted)]"
  }`;
const selectClass =
  "rounded-md border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-xs text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--brand)]";

const toggle = <T,>(list: T[], v: T) =>
  list.includes(v) ? list.filter((x) => x !== v) : [...list, v];

/**
 * Spec 113 — pestaña «Criterios»: matriz finca × criterio sobre las fincas que
 * ya dejaron pasar los filtros del 98 y el 99 (`units`), con sus propios filtros.
 */
export function CriteriaMatrix({
  units,
  matrix,
  baseFilters,
  onReload,
  onDownload,
}: {
  units: UnitRow[];
  matrix: Matrix;
  baseFilters: Record<string, unknown>;
  onReload: () => void;
  onDownload: (blob: Blob, fileName: string) => void;
}) {
  const captionId = useId();
  const [criterionId, setCriterionId] = useState("");
  const [statuses, setStatuses] = useState<CriterionStatus[]>([]);
  const [preselection, setPreselection] = useState<PhaseVerdict[]>([]);
  const [selection, setSelection] = useState<PhaseVerdict[]>([]);
  const [withOverrides, setWithOverrides] = useState(false);
  const [incompleteOnly, setIncompleteOnly] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<{ row: UnitRow; criterion: CriterionView } | null>(null);

  const criteria = matrix.criteria;
  const criterion = criteria.find((c) => c.criterionId === criterionId);
  const byFarm = useMemo(
    () => new Map(matrix.rows.map((r) => [r.farmId, r])),
    [matrix],
  );

  const rows = useMemo(() => {
    const joined = units.flatMap((u) => {
      const r = byFarm.get(u.farmId);
      return r ? [{ ...r, unit: u }] : [];
    });
    return applyCriteriaFilters(joined, {
      criterion: criterionId && statuses.length ? { criterionId, statuses } : null,
      preselection,
      selection,
      withOverrides,
      incompleteOnly,
    });
  }, [units, byFarm, criterionId, statuses, preselection, selection, withOverrides, incompleteOnly]);

  const selectedCriterion = matrix.criteria.find((c) => c.criterionId === criterionId);
  const criterionName = selectedCriterion?.name;
  const filterLabel = buildFilterLabel([
    typeof baseFilters.label === "string" && baseFilters.label !== "Sin filtros"
      ? baseFilters.label
      : null,
    criterionName && `Criterio: ${criterionName}`,
    criterionName &&
      listPart(
        "Resultado",
        statuses.map((s) => resultLabel(selectedCriterion?.kind ?? "inclusion", s).text),
      ),
    listPart("Preselección", preselection.map((v) => VERDICT_LABEL[v])),
    listPart("Selección", selection.map((v) => VERDICT_LABEL[v])),
    withOverrides && "Con ajustes manuales",
    incompleteOnly && "Incompletas",
  ]);
  const filters = {
    ...baseFilters,
    label: filterLabel,
    criteria: { criterionId, statuses, preselection, selection, withOverrides, incompleteOnly },
  };

  const handleExport = async () => {
    if (!rows.length || exporting) return;
    setExporting(true);
    setError(null);
    try {
      const blob = await exportCriteria(rows.map((r) => r.farmId), filters);
      onDownload(blob, `criterios-seleccion-${new Date().toISOString().slice(0, 10)}.xlsx`);
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo generar el Excel.");
    } finally {
      setExporting(false);
    }
  };

  if (criteria.length === 0) {
    return (
      <p className="rounded-lg bg-[var(--info-bg)] px-3 py-2 text-sm text-[var(--info-fg)]">
        No hay criterios vigentes. Defínelos en{" "}
        <Link href="/admin/selection-criteria" className="underline">
          Criterios de selección
        </Link>
        .
      </p>
    );
  }

  const label = (c: CriterionView, s: CriterionStatus) => resultLabel(c.kind, s).text;

  return (
    <div className="space-y-4">
      <search className="flex flex-wrap items-end gap-3">
        <select
          aria-label="Criterio"
          value={criterionId}
          onChange={(e) => {
            setCriterionId(e.target.value);
            setStatuses([]);
          }}
          className={selectClass}
        >
          <option value="">Criterio…</option>
          {criteria.map((c) => (
            <option key={c.criterionId} value={c.criterionId}>
              {c.name}
            </option>
          ))}
        </select>
        {criterion && (
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Resultado del criterio">
            {STATUSES.map((s) => (
              <button
                key={s}
                type="button"
                aria-pressed={statuses.includes(s)}
                onClick={() => setStatuses((cur) => toggle(cur, s))}
                className={chip(statuses.includes(s))}
              >
                {label(criterion, s)}
              </button>
            ))}
          </div>
        )}
        {(
          [
            ["Preselección", preselection, setPreselection],
            ["Selección", selection, setSelection],
          ] as const
        ).map(([name, value, setter]) => (
          <div key={name} className="flex flex-wrap items-center gap-1.5" role="group" aria-label={`Veredicto de ${name.toLowerCase()}`}>
            <span className="text-[11px] text-[var(--text-muted)]">{name}:</span>
            {VERDICTS.map((v) => (
              <button
                key={v}
                type="button"
                aria-pressed={value.includes(v)}
                onClick={() => setter((cur: PhaseVerdict[]) => toggle(cur, v))}
                className={chip(value.includes(v))}
              >
                {VERDICT_LABEL[v]}
              </button>
            ))}
          </div>
        ))}
        <label className="inline-flex items-center gap-1.5 text-xs">
          <input
            type="checkbox"
            checked={withOverrides}
            onChange={(e) => setWithOverrides(e.target.checked)}
            className="accent-[var(--brand)]"
          />
          Con ajustes manuales
        </label>
        <label className="inline-flex items-center gap-1.5 text-xs">
          <input
            type="checkbox"
            checked={incompleteOnly}
            onChange={(e) => setIncompleteOnly(e.target.checked)}
            className="accent-[var(--brand)]"
          />
          Incompletas
        </label>
        <button
          type="button"
          onClick={() => void handleExport()}
          disabled={exporting || rows.length === 0}
          className={`${primaryButton} ml-auto flex items-center gap-1.5`}
        >
          <Download className="size-3.5" aria-hidden="true" />
          {exporting ? "Generando…" : `Exportar criterios (${rows.length})`}
        </button>
      </search>
      {error && (
        <p className="rounded-lg bg-[var(--danger-bg)] px-3 py-2 text-sm text-[var(--danger-fg)]">{error}</p>
      )}

      <div
        tabIndex={0}
        role="region"
        aria-labelledby={captionId}
        className="max-h-[70vh] overflow-auto rounded-md border border-[var(--border)] bg-[var(--surface)] focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand)]"
      >
        <table className="w-max min-w-full border-separate border-spacing-0 text-xs">
          <caption id={captionId} className="sr-only">
            Resultado de cada criterio por finca ({rows.length} fincas)
          </caption>
          <thead className="sticky top-0 z-20 bg-[var(--surface-muted)] text-[10.5px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">
            <tr>
              <th scope="col" className="sticky left-0 z-30 border-b border-[var(--border)] bg-[var(--surface-muted)] px-3 py-2.5 text-left">
                Finca
              </th>
              <th scope="col" className="border-b border-[var(--border)] px-3 py-2.5 text-left">Preselección</th>
              <th scope="col" className="border-b border-[var(--border)] px-3 py-2.5 text-left">Selección</th>
              <th scope="col" className="border-b border-[var(--border)] px-3 py-2.5 text-left" title="Deseables: cumple = 1, parcial = 0,5">
                Deseables
              </th>
              {criteria.map((c) => (
                <th
                  key={c.criterionId}
                  scope="col"
                  className="border-b border-[var(--border)] px-3 py-2.5 text-left normal-case"
                  title={`${PHASE_LABEL[c.phase]} · ${KIND_LABEL[c.kind]} · ${WEIGHT_LABEL[c.weight]}`}
                >
                  <span className="block w-40 break-words">{c.name}</span>
                  <span className="block w-40 font-normal text-[10px]">
                    {PHASE_LABEL[c.phase]} · {KIND_LABEL[c.kind]} · {WEIGHT_LABEL[c.weight]}
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr>
                <td colSpan={4 + criteria.length} className="px-4 py-6 text-center text-[var(--text-muted)]">
                  Ninguna finca coincide con los filtros.
                </td>
              </tr>
            )}
            {rows.map((r: CriteriaRow & { unit: UnitRow }) => (
              <tr key={r.farmId}>
                <th scope="row" className="sticky left-0 z-10 border-b border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-left font-medium">
                  {r.unit.name}
                  <span className="block font-normal text-[10.5px] text-[var(--text-muted)]">
                    {r.unit.department?.name ?? "Sin departamento"}
                    {r.unit.crops.length ? ` · ${r.unit.crops.map((c) => c.name).join(", ")}` : ""}
                  </span>
                </th>
                <td className="border-b border-[var(--border)] px-3 py-2">
                  <VerdictBadge summary={r.summary.preselection} />
                </td>
                <td className="border-b border-[var(--border)] px-3 py-2">
                  <VerdictBadge summary={r.summary.selection} />
                </td>
                <td className="border-b border-[var(--border)] px-3 py-2 tabular-nums">
                  {scoreText(r.summary.preselection)} / {scoreText(r.summary.selection)}
                </td>
                {criteria.map((c) => {
                  const cell = r.results[c.criterionId];
                  return (
                    <td key={c.criterionId} className="border-b border-[var(--border)] px-3 py-2">
                      {cell && (
                        <button
                          type="button"
                          onClick={() => setOpen({ row: r.unit, criterion: c })}
                          aria-label={`${c.name}, ${r.unit.name}: ${label(c, cell.effective)}${cell.override ? (cell.override.stale ? ", ajuste manual desactualizado" : ", ajuste manual") : ""}${cell.incomplete ? ", incompleto" : ""}. Ver detalle`}
                          className="rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--brand)]"
                        >
                          <ResultChip
                            kind={c.kind}
                            status={cell.effective}
                            adjusted={cell.override !== null}
                            stale={cell.override?.stale}
                            incomplete={cell.incomplete}
                          />
                        </button>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-[11px] text-[var(--text-muted)]">
        * ajuste manual · *~ ajuste desactualizado · ! incompleto: alguna condición sin
        información. En una exclusión, «Excluye» significa que la condición
        excluyente se cumple. Calculado: {new Date(matrix.computedAt).toLocaleString("es-CO")}.
      </p>

      {open && (
        <CriterionCellDialog
          farmId={open.row.farmId}
          farmName={open.row.name}
          criterion={open.criterion}
          cell={byFarm.get(open.row.farmId)!.results[open.criterion.criterionId]}
          onClose={() => setOpen(null)}
          onSaved={() => {
            setOpen(null);
            onReload();
          }}
        />
      )}
    </div>
  );
}
