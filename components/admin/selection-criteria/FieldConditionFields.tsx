"use client";

import { useId, useState } from "react";
import {
  NUMERIC_OPERATORS,
} from "@/lib/selection-criteria/condition-validation";
import { OPERATOR_LABEL, QUANTIFIER_LABEL } from "@/lib/selection-criteria/labels";
import { groupValues, type FieldMeta } from "@/lib/selection-criteria/record-fields";
import type { EditorCondition } from "./editor-state";
import { inputClass } from "./ModalShell";

/** Catálogos de hasta este tamaño se muestran completos; más largos llevan búsqueda. */
const SEARCH_THRESHOLD = 12;

/** Spec 115 — campo de la ficha, operador y operandos de una condición. */
export function FieldConditionFields({
  condition,
  fields,
  onChange,
}: {
  condition: EditorCondition;
  fields: FieldMeta[];
  onChange: (patch: Partial<EditorCondition>) => void;
}) {
  const id = useId();
  const [query, setQuery] = useState("");
  const meta = fields.find((f) => f.field === condition.field) ?? null;
  const isNumeric = NUMERIC_OPERATORS.includes(condition.operator);
  const values = meta?.values ?? null;
  const searchable = (values?.length ?? 0) > SEARCH_THRESHOLD;
  const groups = values ? groupValues(values, searchable ? query : "") : [];

  const chooseField = (field: string) => {
    const next = fields.find((f) => f.field === field);
    setQuery("");
    onChange({
      field,
      operator: next?.operators[0] ?? "",
      catalogIds: [],
      value: "",
      valueTo: "",
      quantifier: "any",
    });
  };
  const toggle = (valueId: string, on: boolean) =>
    onChange({
      catalogIds: on
        ? [...condition.catalogIds, valueId]
        : condition.catalogIds.filter((x) => x !== valueId),
    });

  return (
    <div className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor={`${id}-field`} className="block text-xs font-medium">
            Campo de la ficha
          </label>
          <select
            id={`${id}-field`}
            value={condition.field}
            onChange={(e) => chooseField(e.target.value)}
            className={inputClass}
          >
            <option value="">Elige un campo…</option>
            {fields.map((f) => (
              <option key={f.field} value={f.field}>
                {f.label}
                {f.unit ? ` (${f.unit})` : ""}
              </option>
            ))}
          </select>
        </div>
        {meta && (
          <div>
            <label htmlFor={`${id}-op`} className="block text-xs font-medium">
              Operador
            </label>
            <select
              id={`${id}-op`}
              value={condition.operator}
              onChange={(e) => onChange({ operator: e.target.value })}
              className={inputClass}
            >
              {meta.operators.map((op) => (
                <option key={op} value={op}>
                  {OPERATOR_LABEL[op] ?? op}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {meta && (
        <p className="text-[10.5px] text-[var(--text-muted)]">
          Se lee de la ficha al consultar: si el dato está vacío, el resultado es
          «Sin información», nunca «No cumple».
          {meta.isSensitive
            ? " Es un dato personal: el criterio se marca como sensible y el agente (MCP) solo recibe conteos."
            : ""}
        </p>
      )}

      {meta?.level === "farmer" && (
        <fieldset>
          <legend className="text-xs font-medium">Si hay varios productores</legend>
          {(["any", "all"] as const).map((qn) => (
            <label key={qn} className="mr-3 inline-flex items-center gap-1.5 text-xs">
              <input
                type="radio"
                name={`${id}-quantifier`}
                checked={condition.quantifier === qn}
                onChange={() => onChange({ quantifier: qn })}
                className="accent-[var(--brand)]"
              />
              {QUANTIFIER_LABEL[qn]}
            </label>
          ))}
        </fieldset>
      )}

      {(condition.droppedCount ?? 0) > 0 && (
        <p role="status" className="text-[11px] text-[var(--warning-fg)]">
          {condition.droppedCount === 1
            ? "1 valor de este criterio ya no existe en el catálogo y no se cargó."
            : `${condition.droppedCount} valores de este criterio ya no existen en el catálogo y no se cargaron.`}{" "}
          Al guardar se quitan.
        </p>
      )}

      {meta && values && (
        <fieldset>
          <legend className="text-xs font-medium">
            Valores ({condition.catalogIds.length} elegidos)
          </legend>
          {searchable && (
            <div className="my-1">
              <label htmlFor={`${id}-q`} className="sr-only">
                Buscar valores
              </label>
              <input
                id={`${id}-q`}
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Buscar por nombre o departamento"
                autoComplete="off"
                autoCorrect="off"
                spellCheck={false}
                className={inputClass}
              />
            </div>
          )}
          <div
            className={
              searchable
                ? "max-h-56 space-y-2 overflow-y-auto rounded border border-[var(--border)] p-2"
                : "flex flex-wrap gap-x-4 gap-y-1"
            }
          >
            {groups.map((g) => (
              <div key={g.group ?? "sin-grupo"}>
                {g.group && (
                  <p className="text-[10.5px] font-semibold uppercase text-[var(--text-muted)]">
                    {g.group}
                  </p>
                )}
                <div className="flex flex-wrap gap-x-4 gap-y-1">
                  {g.values.map((v) => (
                    <label key={v.id} className="inline-flex items-center gap-1.5 text-xs">
                      <input
                        type="checkbox"
                        checked={condition.catalogIds.includes(v.id)}
                        onChange={(e) => toggle(v.id, e.target.checked)}
                        className="accent-[var(--brand)]"
                      />
                      {v.name}
                    </label>
                  ))}
                </div>
              </div>
            ))}
            {searchable && groups.length === 0 && (
              <p className="text-xs text-[var(--text-muted)]" role="status">
                Ningún valor coincide con la búsqueda.
              </p>
            )}
          </div>
        </fieldset>
      )}

      {meta && !values && isNumeric && (
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor={`${id}-v`} className="block text-xs font-medium">
              {condition.operator === "between" ? "Desde" : "Valor"}
              {meta.unit ? ` (${meta.unit})` : ""}
            </label>
            <input
              id={`${id}-v`}
              type="text"
              inputMode="decimal"
              value={condition.value}
              onChange={(e) => onChange({ value: e.target.value })}
              className={inputClass}
            />
          </div>
          {condition.operator === "between" && (
            <div>
              <label htmlFor={`${id}-vt`} className="block text-xs font-medium">
                Hasta{meta.unit ? ` (${meta.unit})` : ""}
              </label>
              <input
                id={`${id}-vt`}
                type="text"
                inputMode="decimal"
                value={condition.valueTo}
                onChange={(e) => onChange({ valueTo: e.target.value })}
                className={inputClass}
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
