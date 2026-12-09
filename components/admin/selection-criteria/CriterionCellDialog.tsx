"use client";

import { useEffect, useId, useState, type FormEvent } from "react";
import { ApiError } from "@/lib/apiClient";
import {
  OPERATOR_LABEL,
  OVERRIDE_STATUSES,
  resultLabel,
  WARNING_LABEL,
} from "@/lib/selection-criteria/labels";
import { conditionOperands, conditionTitle, recordUnit } from "@/lib/selection-criteria/record-fields";
import type {
  CriterionView,
  MatrixCell,
  OverrideEvent,
  OverrideStatus,
} from "@/lib/selection-criteria/types";
import {
  getOverrideHistory,
  setCriterionOverride,
} from "@/services/selection-criteria.service";
import { ghostButton, inputClass, ModalShell, primaryButton } from "./ModalShell";
import { ResultChip } from "./ResultChip";
import { TableRegion } from "@/components/ui/TableRegion";

const UNIT_LABEL = { farmer: "Productor", farm: "Finca", farm_crop: "Cultivo" };

/**
 * Detalle de una celda finca × criterio: resultado por condición (valor
 * encontrado y encuesta usada), ajuste manual con motivo e historial.
 */
export function CriterionCellDialog({
  farmId,
  farmName,
  criterion,
  cell,
  onClose,
  onSaved,
}: {
  farmId: string;
  farmName: string;
  criterion: CriterionView;
  cell: MatrixCell;
  onClose: () => void;
  onSaved: () => void;
}) {
  const id = useId();
  const [status, setStatus] = useState<OverrideStatus | "auto">(
    cell.override?.status ?? "auto",
  );
  const [reason, setReason] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [conflict, setConflict] = useState(false);
  const [history, setHistory] = useState<OverrideEvent[] | null>(null);

  useEffect(() => {
    getOverrideHistory(farmId, criterion.criterionId)
      .then(setHistory)
      .catch(() => setHistory([]));
  }, [farmId, criterion.criterionId]);

  // Un ajuste desactualizado se puede reconfirmar con el mismo resultado y un
  // motivo nuevo: así vuelve a quedar vigente.
  const unchanged =
    (status === "auto" && !cell.override) ||
    (status === cell.override?.status && !cell.override.stale);
  const label = (s: Parameters<typeof resultLabel>[1]) =>
    resultLabel(criterion.kind, s).text;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    if (!reason.trim() || saving || unchanged) return;
    setSaving(true);
    setError(null);
    try {
      await setCriterionOverride(criterion.criterionId, farmId, {
        status: status === "auto" ? null : status,
        reason: reason.trim(),
        expectedVersion: cell.override?.version ?? 0,
      });
      onSaved();
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        setConflict(true);
        setError("Otra persona cambió este ajuste. Cierra y recarga la matriz.");
      } else {
        setError(err instanceof Error ? err.message : "No se pudo guardar.");
      }
    } finally {
      setSaving(false);
    }
  };

  const conditionById = new Map(criterion.conditions.map((c) => [c.conditionId, c]));
  const reasonError = submitted && !reason.trim();

  return (
    <ModalShell
      title={`${criterion.name} · ${farmName}`}
      subtitle="Los criterios son informativos: no deciden la selección."
      onClose={onClose}
      wide
    >
      <div className="space-y-4 text-xs">
        <div className="flex flex-wrap items-center gap-3">
          <span>
            Automático: <ResultChip kind={criterion.kind} status={cell.auto} incomplete={cell.incomplete} />
          </span>
          <span>
            Efectivo:{" "}
            <ResultChip
              kind={criterion.kind}
              status={cell.effective}
              adjusted={cell.override !== null}
              stale={cell.override?.stale}
            />
          </span>
        </div>
        {cell.override && (
          <p className={`rounded-md px-3 py-2 ${cell.override.stale ? "bg-[var(--warning-bg)] text-[var(--warning-fg)]" : "bg-[var(--surface-muted)]"}`}>
            Ajuste manual: «{cell.override.reason}» — {cell.override.updatedBy},{" "}
            {new Date(cell.override.updatedAt).toLocaleString("es-CO")}.
            {cell.override.stale &&
              ` Desactualizado: se hizo con «${label(cell.override.autoStatusAtOverride)}» automático y la versión ${cell.override.criterionVersion} del criterio; hoy el automático es «${label(cell.auto)}» y la versión ${criterion.definitionVersion}. Sigue vigente hasta que alguien lo cambie.`}
          </p>
        )}
        {cell.warnings.map((w) => (
          <p key={w} className="text-[var(--warning-fg)]">{WARNING_LABEL[w] ?? w}</p>
        ))}

        <section>
          <h2 className="mb-1 text-sm font-semibold">Detalle por condición</h2>
          <ol className="space-y-2">
            {cell.conditions.map((d, i) => {
              const c = conditionById.get(d.conditionId);
              return (
                <li key={d.conditionId} className="rounded-md border border-[var(--border)] p-2">
                  <p className="flex flex-wrap items-center gap-2 font-medium">
                    {i + 1}. {c ? conditionTitle(c) : "Condición"}{" "}
                    <span className="font-normal text-[var(--text-muted)]">
                      {c ? OPERATOR_LABEL[c.operator] ?? c.operator : ""}{" "}
                      {c ? conditionOperands({ ...c, unit: recordUnit(c.field) }) : ""}
                    </span>
                    <ResultChip kind="inclusion" status={d.result} />
                  </p>
                  {d.warnings.map((w) => (
                    <p key={w} className="text-[var(--warning-fg)]">{WARNING_LABEL[w] ?? w}</p>
                  ))}
                  {d.units.length === 0 ? (
                    <p className="text-[var(--text-muted)]">
                      {d.result === "no_aplica"
                        ? "Sin unidades aplicables (o fuera del ámbito del criterio)."
                        : "Sin unidades."}
                    </p>
                  ) : (
                    <TableRegion label="Unidades evaluadas en el criterio">
                    <table className="mt-1 w-full">
                      <caption className="sr-only">Unidades evaluadas en el criterio</caption>
                      <thead className="text-left text-[10.5px] uppercase text-[var(--text-muted)]">
                        <tr>
                          <th scope="col" className="py-1 pr-2">Unidad</th>
                          <th scope="col" className="py-1 pr-2">Valor encontrado</th>
                          <th scope="col" className="py-1 pr-2">Encuesta usada</th>
                          <th scope="col" className="py-1">Resultado</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--border)]">
                        {d.units.map((u) => (
                          <tr key={u.unitId}>
                            <th scope="row" className="py-1 pr-2 text-left font-normal">
                              {UNIT_LABEL[u.unitType]}: {u.label}
                            </th>
                            <td className="py-1 pr-2">{u.value ?? "—"}</td>
                            <td className="py-1 pr-2 text-[var(--text-muted)]">
                              {u.source === "record"
                                ? "Ficha"
                                : u.surveyId
                                  ? `${u.surveyId.slice(0, 8)} · ${new Date(u.surveyDate!).toLocaleDateString("es-CO")}${u.inferred ? " (inferida)" : ""}${u.sameVisit ? " (misma visita)" : ""}`
                                  : "Ninguna contable"}
                            </td>
                            <td className="py-1">
                              <ResultChip kind="inclusion" status={u.result} />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    </TableRegion>
                  )}
                </li>
              );
            })}
          </ol>
        </section>

        <form onSubmit={(e) => void submit(e)} noValidate className="space-y-2 rounded-md border border-[var(--border)] p-3">
          <h2 className="text-sm font-semibold">Ajuste manual</h2>
          <fieldset>
            <legend className="sr-only">Resultado efectivo</legend>
            <label className="mr-3 inline-flex items-center gap-1.5">
              <input
                type="radio"
                name={`${id}-status`}
                checked={status === "auto"}
                onChange={() => setStatus("auto")}
                className="accent-[var(--brand)]"
              />
              Automático ({label(cell.auto)})
            </label>
            {OVERRIDE_STATUSES.map((s) => (
              <label key={s} className="mr-3 inline-flex items-center gap-1.5">
                <input
                  type="radio"
                  name={`${id}-status`}
                  checked={status === s}
                  onChange={() => setStatus(s)}
                  className="accent-[var(--brand)]"
                />
                {label(s)}
              </label>
            ))}
          </fieldset>
          <label htmlFor={`${id}-reason`} className="block font-medium">
            Motivo <span aria-hidden="true">*</span>
          </label>
          <textarea
            id={`${id}-reason`}
            required
            rows={2}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            aria-invalid={reasonError}
            aria-describedby={reasonError ? `${id}-reason-error` : undefined}
            className={inputClass}
          />
          {reasonError && (
            <p id={`${id}-reason-error`} className="text-[var(--danger-fg)]">
              El motivo es obligatorio.
            </p>
          )}
          <p role="status" className="text-[var(--danger-fg)]">{error}</p>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={onClose} className={ghostButton}>
              Cerrar
            </button>
            {!conflict && (
              <button type="submit" disabled={saving || unchanged} className={primaryButton}>
                {saving ? "Guardando…" : status === "auto" ? "Volver a automático" : status === cell.override?.status ? "Reconfirmar ajuste" : "Guardar ajuste"}
              </button>
            )}
          </div>
        </form>

        <section>
          <h2 className="mb-1 text-sm font-semibold">Historial de ajustes</h2>
          {!history && <p className="text-[var(--text-muted)]">Cargando…</p>}
          {history?.length === 0 && <p className="text-[var(--text-muted)]">Sin ajustes registrados.</p>}
          <ol className="space-y-1">
            {history?.map((e, i) => (
              <li key={`${e.createdAt}-${i}`} className="rounded-md border border-[var(--border)] px-2 py-1">
                <p className="font-medium">
                  {e.fromStatus ? label(e.fromStatus) : "Automático"} →{" "}
                  {e.toStatus ? label(e.toStatus) : "Automático"}
                  <span className="font-normal text-[var(--text-muted)]">
                    {" "}(automático entonces: {label(e.autoStatus)}, versión {e.criterionVersion})
                  </span>
                </p>
                <p>{e.reason}</p>
                <p className="text-[var(--text-muted)]">
                  {e.userName} · {new Date(e.createdAt).toLocaleString("es-CO")}
                </p>
              </li>
            ))}
          </ol>
        </section>
      </div>
    </ModalShell>
  );
}
