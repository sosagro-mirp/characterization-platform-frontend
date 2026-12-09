/**
 * e2e-115 — Spec 115 «Criterios sobre campos de la ficha»: lógica pura de la
 * vista (C15). Nace EN ROJO. Lo visual vive en el `test-115` manual. Import
 * dinámico por el mismo motivo que en `e2e-113-criteria.test.ts`.
 */
import { describe, expect, it } from "vitest";

interface FieldMeta {
  field: string;
  label: string;
  level: "farm" | "farmer";
  type: string;
  unit: string | null;
  operators: string[];
  values: { id: string; name: string; group: string | null }[] | null;
}
interface FieldCondition {
  source: "field";
  field: string;
  operator: string;
  catalogIds: string[];
  value: number | null;
  valueTo: number | null;
}
interface RecordModule {
  validateFieldCondition(c: FieldCondition, fields: FieldMeta[]): string[];
  conditionTitle(c: {
    source?: string;
    fieldLabel?: string | null;
    questions: { text: string }[];
  }): string;
  conditionOperands(c: {
    source?: string;
    operator: string;
    value: number | null;
    valueTo: number | null;
    unit?: string | null;
    options: { text: string }[];
    catalogValues?: { name: string }[];
  }): string;
  groupValues(
    values: NonNullable<FieldMeta["values"]>,
    query: string,
  ): { group: string | null; values: { id: string; name: string }[] }[];
}
interface EditorModule {
  fromView(c: unknown): { conditions: Record<string, unknown>[] };
  toInput(s: unknown): { conditions: Record<string, unknown>[] };
  switchSource(
    c: Record<string, unknown>,
    source: "question" | "field",
  ): Record<string, unknown>;
}

async function load<T>(name: string): Promise<T> {
  const specifier = name;
  return (await import(/* @vite-ignore */ specifier)) as T;
}
const record = () => load<RecordModule>("./record-fields");

const FIELDS: FieldMeta[] = [
  {
    field: "farm.town",
    label: "Municipio",
    level: "farm",
    type: "single_choice",
    unit: null,
    operators: ["in", "not_in"],
    values: [
      { id: "1", name: "Andes", group: "Antioquia" },
      { id: "2", name: "Abejorral", group: "Antioquia" },
      { id: "3", name: "Quibdó", group: "Chocó" },
    ],
  },
  {
    field: "farm.area",
    label: "Área total (ha)",
    level: "farm",
    type: "numeric",
    unit: "ha",
    operators: ["gt", "gte", "lt", "lte", "eq", "between"],
    values: null,
  },
];
const cond = (over: Partial<FieldCondition>): FieldCondition => ({
  source: "field",
  field: "farm.town",
  operator: "in",
  catalogIds: ["1"],
  value: null,
  valueTo: null,
  ...over,
});
const area = { field: "farm.area", operator: "gte", catalogIds: [] };

describe("e2e-115 — validación (C15)", () => {
  const cases: [string, Partial<FieldCondition>, boolean][] = [
    ["catálogo válido", {}, true],
    ["numérico válido", { ...area, value: 0 }, true],
    ["entre válido", { ...area, operator: "between", value: 1, valueTo: 1 }, true],
    ["campo desconocido", { field: "farm.vereda" }, false],
    ["operador ajeno", { operator: "gte" }, false],
    ["answered no se ofrece", { operator: "answered" }, false],
    ["catálogo vacío", { catalogIds: [] }, false],
    ["valor ajeno", { catalogIds: ["9"] }, false],
    ["número ausente", { ...area }, false],
    ["entre invertido", { ...area, operator: "between", value: 3, valueTo: 1 }, false],
  ];
  it.each(cases)("%s", async (_name, over, ok) => {
    const { validateFieldCondition } = await record();
    const errors = validateFieldCondition(cond(over), FIELDS);
    expect(errors.length === 0).toBe(ok);
  });
});

describe("e2e-115 — rótulos (C15)", () => {
  it("rotula la condición por su fuente", async () => {
    const { conditionTitle } = await record();
    expect(conditionTitle({ questions: [{ text: "¿Tiene agua?" }] })).toBe(
      "¿Tiene agua?",
    );
    expect(
      conditionTitle({ source: "field", fieldLabel: "Municipio", questions: [] }),
    ).toBe("Ficha: Municipio");
    expect(conditionTitle({ questions: [] })).toBe("Condición");
  });

  it("rotula los operandos de las dos fuentes", async () => {
    const { conditionOperands } = await record();
    const base = { operator: "in", value: null, valueTo: null, options: [] };
    expect(
      conditionOperands({ ...base, options: [{ text: "Sí" }, { text: "Sí" }] }),
    ).toBe("Sí");
    const field = { ...base, source: "field", catalogValues: [] };
    expect(
      conditionOperands({
        ...field,
        catalogValues: [{ name: "Antioquia" }, { name: "Meta" }],
      }),
    ).toBe("Antioquia, Meta");
    expect(
      conditionOperands({ ...field, operator: "gte", value: 0, unit: "ha" }),
    ).toBe("0 ha");
    expect(
      conditionOperands({
        ...field,
        operator: "between",
        value: 1,
        valueTo: 3,
        unit: "ha",
      }),
    ).toBe("1 y 3 ha");
  });

  it("el aviso de valor inexistente tiene texto", async () => {
    const { WARNING_LABEL } = await load<{
      WARNING_LABEL: Record<string, string>;
    }>("./labels");
    expect(WARNING_LABEL.valor_inexistente).toBeTruthy();
  });
});

describe("e2e-115 — municipios (C15)", () => {
  it("agrupa por departamento y ordena por nombre", async () => {
    const { groupValues } = await record();
    const groups = groupValues(FIELDS[0].values!, "");
    expect(groups.map((g) => [g.group, g.values.map((v) => v.name)])).toEqual([
      ["Antioquia", ["Abejorral", "Andes"]],
      ["Chocó", ["Quibdó"]],
    ]);
  });

  it("busca sin tildes ni mayúsculas, también por departamento", async () => {
    const { groupValues } = await record();
    const names = (q: string) =>
      groupValues(FIELDS[0].values!, q).flatMap((g) => g.values.map((v) => v.name));
    expect(names("QUIBDO")).toEqual(["Quibdó"]);
    expect(names("choco")).toEqual(["Quibdó"]);
    expect(names("zzz")).toEqual([]);
  });
});

describe("e2e-115 — editor (C15)", () => {
  it("cambiar de fuente limpia los operandos y conserva la clave", async () => {
    const { switchSource } = await load<EditorModule>(
      "../../components/admin/selection-criteria/editor-state",
    );
    const next = switchSource(
      {
        key: "k1",
        source: "question",
        questions: [{ questionId: "q" }],
        operator: "in",
        optionIds: ["o"],
        unitOptionIds: ["u"],
        value: "1",
        valueTo: "2",
        quantifier: "all",
      },
      "field",
    );
    expect(next).toMatchObject({
      key: "k1",
      source: "field",
      questions: [],
      operator: "",
      optionIds: [],
      unitOptionIds: [],
      catalogIds: [],
      value: "",
      valueTo: "",
      quantifier: "any",
    });
  });
});

describe("e2e-115 — historial (C15)", () => {
  it("resume una condición de campo con nombres", async () => {
    const { buildLookup, summarizeDefinition } = await load<{
      buildLookup(c: unknown): unknown;
      summarizeDefinition(d: unknown, lk: unknown): { conditions: string[] };
    }>("./revision-summary");
    const lk = buildLookup({
      departments: [],
      crops: [],
      conditions: [
        {
          source: "field",
          field: "farm.town",
          fieldLabel: "Municipio",
          questions: [],
          options: [],
          unitOptions: [],
          catalogValues: [{ id: "1", name: "Andes" }],
        },
      ],
    });
    const { conditions } = summarizeDefinition(
      {
        conditions: [
          { source: "field", field: "farm.town", operator: "in", catalogIds: ["1"] },
        ],
      },
      lk,
    );
    expect(conditions).toEqual(["Ficha: Municipio — es alguna de Andes"]);
  });
});

describe("e2e-115 — ida y vuelta del editor (C15)", () => {
  const view = (condition: Record<string, unknown>) => ({
    name: "K",
    description: null,
    phase: "preselection",
    kind: "inclusion",
    weight: "mandatory",
    combination: "all",
    departmentIds: [],
    cropIds: [],
    conditions: [
      {
        source: "field",
        quantifier: "any",
        questions: [],
        options: [],
        unitOptions: [],
        optionIds: [],
        unitOptionIds: [],
        value: null,
        valueTo: null,
        catalogIds: [],
        catalogValues: [],
        ...condition,
      },
    ],
  });
  const roundTrip = async (condition: Record<string, unknown>) => {
    const { fromView, toInput } = await load<EditorModule>(
      "../../components/admin/selection-criteria/editor-state",
    );
    return toInput(fromView(view(condition))).conditions[0];
  };

  it("conserva una condición de catálogo y descarta los valores borrados", async () => {
    const out = await roundTrip({
      field: "farm.town",
      operator: "in",
      catalogIds: ["1", "borrado"],
      catalogValues: [{ id: "1", name: "Andes" }],
    });
    expect(out).toMatchObject({
      source: "field",
      field: "farm.town",
      operator: "in",
      catalogIds: ["1"],
    });
  });

  it("conserva una condición numérica", async () => {
    const out = await roundTrip({
      field: "farm.area",
      operator: "between",
      value: 0,
      valueTo: 2.5,
    });
    expect(out).toMatchObject({
      source: "field",
      field: "farm.area",
      value: 0,
      valueTo: 2.5,
    });
  });
});

describe("e2e-115 — historial con valores retirados (C15)", () => {
  it("nombra con el catálogo lo que ya no está en el criterio", async () => {
    const { buildLookup, summarizeDefinition } = await load<{
      buildLookup(c: unknown, fields?: FieldMeta[]): unknown;
      summarizeDefinition(d: unknown, lk: unknown): { conditions: string[] };
    }>("./revision-summary");
    const lk = buildLookup({ departments: [], crops: [], conditions: [] }, FIELDS);
    const { conditions } = summarizeDefinition(
      {
        conditions: [
          { source: "field", field: "farm.town", operator: "in", catalogIds: ["3"] },
        ],
      },
      lk,
    );
    expect(conditions).toEqual(["Ficha: Municipio — es alguna de Quibdó"]);
  });
});
