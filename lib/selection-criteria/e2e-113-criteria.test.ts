/**
 * e2e-113 — Spec 113 «Criterios de selección»: lógica pura de la vista.
 *
 * Escrito junto con el spec, antes de la implementación: arranca EN ROJO.
 * Cubre C03 (validación del editor, espejo de la del backend) y C17 (filtros
 * y rótulos por favorabilidad). Lo visual vive en el `test-113` manual.
 *
 * Import dinámico por el mismo motivo que en
 * `lib/production-units/e2e-098-filters.test.ts`.
 */
import { describe, expect, it } from "vitest";

type Status =
  "cumple" | "parcial" | "no_cumple" | "sin_informacion" | "no_aplica";
type Kind = "inclusion" | "exclusion";
type Verdict =
  | "excluida"
  | "no_cumple_obligatorios"
  | "incompleta"
  | "cumple_obligatorios"
  | "sin_criterios";
type Tone = "favorable" | "partial" | "unfavorable" | "unknown" | "na";

interface CriteriaRow {
  farmId: string;
  results: Record<
    string,
    {
      effective: Status;
      override: { stale: boolean } | null;
      incomplete: boolean;
    }
  >;
  summary: {
    preselection: { verdict: Verdict };
    selection: { verdict: Verdict };
  };
}

interface CriteriaFilters {
  criterion?: { criterionId: string; statuses: Status[] } | null;
  preselection?: Verdict[];
  selection?: Verdict[];
  withOverrides?: boolean;
  incompleteOnly?: boolean;
}

interface Condition {
  questionIds: string[];
  operator: string;
  optionIds?: string[];
  unitOptionIds?: string[];
  value?: number | null;
  valueTo?: number | null;
  quantifier: "any" | "all";
}

interface QuestionMeta {
  questionId: string;
  typeName: string;
  optionIds: string[];
}

interface LabelsModule {
  resultLabel(
    kind: Kind,
    status: Status,
  ): { text: string; tone: Tone; icon: string };
}
interface FiltersModule {
  applyCriteriaFilters(
    rows: CriteriaRow[],
    filters: CriteriaFilters,
  ): CriteriaRow[];
}
interface ValidationModule {
  operatorsForType(typeName: string): string[];
  validateCondition(condition: Condition, questions: QuestionMeta[]): string[];
  validateCriterion(c: {
    kind: Kind;
    weight: "mandatory" | "desirable";
  }): string[];
}

async function load<T>(name: string): Promise<T> {
  const specifier = `./${name}`;
  return (await import(/* @vite-ignore */ specifier)) as T;
}

describe("e2e-113 — rótulos por favorabilidad (C17)", () => {
  it("inclusión: cumple es favorable", async () => {
    const { resultLabel } = await load<LabelsModule>("labels");
    expect(resultLabel("inclusion", "cumple").tone).toBe("favorable");
    expect(resultLabel("inclusion", "no_cumple").tone).toBe("unfavorable");
    expect(resultLabel("inclusion", "parcial").tone).toBe("partial");
  });

  it("exclusión: cumplir es desfavorable y se rotula «Excluye»", async () => {
    const { resultLabel } = await load<LabelsModule>("labels");
    const excl = resultLabel("exclusion", "cumple");
    expect(excl.tone).toBe("unfavorable");
    expect(excl.text).toBe("Excluye");
    const ok = resultLabel("exclusion", "no_cumple");
    expect(ok.tone).toBe("favorable");
    expect(ok.text).toBe("No excluye");
  });

  it("sin información y no aplica se distinguen, y todos llevan icono", async () => {
    const { resultLabel } = await load<LabelsModule>("labels");
    expect(resultLabel("inclusion", "sin_informacion").tone).toBe("unknown");
    expect(resultLabel("inclusion", "no_aplica").tone).toBe("na");
    const statuses: Status[] = [
      "cumple",
      "parcial",
      "no_cumple",
      "sin_informacion",
      "no_aplica",
    ];
    for (const s of statuses) {
      expect(resultLabel("inclusion", s).icon).toBeTruthy();
    }
  });
});

describe("e2e-113 — filtros de criterios (C17)", () => {
  const row = (
    farmId: string,
    effective: Status,
    pre: Verdict,
    extra: Partial<CriteriaRow["results"][string]> = {},
  ): CriteriaRow => ({
    farmId,
    results: { k1: { effective, override: null, incomplete: false, ...extra } },
    summary: {
      preselection: { verdict: pre },
      selection: { verdict: "sin_criterios" },
    },
  });
  const ROWS = [
    row("a", "cumple", "cumple_obligatorios"),
    row("b", "no_cumple", "no_cumple_obligatorios"),
    row("c", "parcial", "incompleta", { incomplete: true }),
    row("d", "cumple", "cumple_obligatorios", { override: { stale: false } }),
  ];
  const ids = (rows: CriteriaRow[]) => rows.map((r) => r.farmId);

  it("criterio + resultados", async () => {
    const { applyCriteriaFilters } = await load<FiltersModule>("filters");
    expect(
      ids(
        applyCriteriaFilters(ROWS, {
          criterion: { criterionId: "k1", statuses: ["no_cumple", "parcial"] },
        }),
      ),
    ).toEqual(["b", "c"]);
  });

  it("veredicto de preselección", async () => {
    const { applyCriteriaFilters } = await load<FiltersModule>("filters");
    expect(
      ids(
        applyCriteriaFilters(ROWS, { preselection: ["cumple_obligatorios"] }),
      ),
    ).toEqual(["a", "d"]);
  });

  it("con ajustes manuales e incompletas, combinables", async () => {
    const { applyCriteriaFilters } = await load<FiltersModule>("filters");
    expect(ids(applyCriteriaFilters(ROWS, { withOverrides: true }))).toEqual([
      "d",
    ]);
    expect(ids(applyCriteriaFilters(ROWS, { incompleteOnly: true }))).toEqual([
      "c",
    ]);
    expect(
      ids(
        applyCriteriaFilters(ROWS, {
          withOverrides: true,
          preselection: ["incompleta"],
        }),
      ),
    ).toEqual([]);
  });

  it("sin filtros devuelve todo", async () => {
    const { applyCriteriaFilters } = await load<FiltersModule>("filters");
    expect(applyCriteriaFilters(ROWS, {})).toHaveLength(4);
  });
});

describe("e2e-113 — validación del editor (C03)", () => {
  const Q: QuestionMeta[] = [
    { questionId: "yn", typeName: "yes_no", optionIds: [] },
    { questionId: "num", typeName: "numeric", optionIds: [] },
    { questionId: "sc", typeName: "single_choice", optionIds: ["o1", "o2"] },
    { questionId: "sc2", typeName: "single_choice", optionIds: ["p1"] },
    {
      questionId: "nu",
      typeName: "numeric_with_unit",
      optionIds: ["ha", "m2"],
    },
  ];

  it("operadores por tipo; answered en todos", async () => {
    const { operatorsForType } = await load<ValidationModule>(
      "condition-validation",
    );
    expect(operatorsForType("yes_no")).toEqual(
      expect.arrayContaining(["is_true", "is_false", "answered"]),
    );
    expect(operatorsForType("numeric")).toEqual(
      expect.arrayContaining(["gte", "between", "answered"]),
    );
    expect(operatorsForType("multiple_choice")).toEqual(
      expect.arrayContaining(["includes_any", "includes_all", "excludes_all"]),
    );
    expect(operatorsForType("yes_no")).not.toContain("gte");
  });

  it("una condición válida no tiene errores", async () => {
    const { validateCondition } = await load<ValidationModule>(
      "condition-validation",
    );
    expect(
      validateCondition(
        {
          questionIds: ["sc", "sc2"],
          operator: "in",
          optionIds: ["o1", "p1"],
          quantifier: "any",
        },
        Q,
      ),
    ).toEqual([]);
  });

  it.each([
    [
      "operador incompatible",
      { questionIds: ["yn"], operator: "gte", value: 1, quantifier: "any" },
    ],
    [
      "between invertido",
      {
        questionIds: ["num"],
        operator: "between",
        value: 5,
        valueTo: 1,
        quantifier: "any",
      },
    ],
    [
      "tipos mezclados",
      { questionIds: ["yn", "num"], operator: "answered", quantifier: "any" },
    ],
    [
      "opción ajena",
      {
        questionIds: ["sc"],
        operator: "in",
        optionIds: ["zz"],
        quantifier: "any",
      },
    ],
    [
      "número con unidad sin unidad",
      { questionIds: ["nu"], operator: "gte", value: 1, quantifier: "any" },
    ],
  ] as const)("%s → error", async (_label, condition) => {
    const { validateCondition } = await load<ValidationModule>(
      "condition-validation",
    );
    expect(validateCondition(condition as unknown as Condition, Q).length).toBeGreaterThan(
      0,
    );
  });

  it("exclusión + deseable no se permite", async () => {
    const { validateCriterion } = await load<ValidationModule>(
      "condition-validation",
    );
    expect(
      validateCriterion({ kind: "exclusion", weight: "desirable" }).length,
    ).toBeGreaterThan(0);
    expect(
      validateCriterion({ kind: "exclusion", weight: "mandatory" }),
    ).toEqual([]);
  });
});
