/**
 * e2e-116 — Spec 116 «Borradores de criterios»: lógica pura del panel (C17).
 * Nace EN ROJO. Lo visual vive en el `test-116` manual. Import dinámico por el
 * mismo motivo que en `e2e-113-criteria.test.ts`.
 */
import { describe, expect, it } from "vitest";

interface Draft {
  criterionId: string | null;
  status: "open" | "published" | "discarded";
  origin: "user" | "api_key";
  authorName: string;
  stale: boolean;
  problem: string | null;
}
interface DraftsModule {
  draftActions(d: Draft): { edit: boolean; publish: boolean; discard: boolean };
  draftNotices(d: Draft): string[];
  draftOrigin(d: Draft): string;
  /** Cambios por ids; `current` nulo = criterio nuevo, con todo su contenido. */
  diffDraft(
    proposed: Record<string, unknown>,
    current: Record<string, unknown> | null,
  ): string[];
}
const load = async (): Promise<DraftsModule> => {
  const specifier = "./drafts";
  return (await import(/* @vite-ignore */ specifier)) as DraftsModule;
};

const draft = (over: Partial<Draft> = {}): Draft => ({
  criterionId: "c1",
  status: "open",
  origin: "user",
  authorName: "Ana Ruiz",
  stale: false,
  problem: null,
  ...over,
});

describe("e2e-116 — acciones (C17)", () => {
  const all = { edit: true, publish: true, discard: true };
  const cases: [string, Partial<Draft>, typeof all][] = [
    ["abierto", {}, all],
    // Con problema se edita para corregirlo, pero no se publica.
    ["con problema", { problem: "Falta una pregunta" }, { ...all, publish: false }],
    // Desactualizado no se fusiona: solo se descarta.
    ["desactualizado", { stale: true }, { edit: false, publish: false, discard: true }],
    ["publicado", { status: "published" }, { edit: false, publish: false, discard: false }],
    ["descartado", { status: "discarded" }, { edit: false, publish: false, discard: false }],
  ];
  it.each(cases)("%s", async (_name, over, expected) => {
    expect((await load()).draftActions(draft(over))).toEqual(expected);
  });
});

describe("e2e-116 — avisos y origen (C17)", () => {
  it("sin avisos si está al día", async () => {
    expect((await load()).draftNotices(draft())).toEqual([]);
  });

  it("avisa de desactualizado y del problema", async () => {
    const notices = (await load()).draftNotices(
      draft({ stale: true, problem: "Alguna pregunta no existe." }),
    );
    expect(notices).toHaveLength(2);
    expect(notices[0]).toMatch(/cambió/);
    expect(notices[1]).toContain("Alguna pregunta no existe.");
  });

  it("distingue al agente de una persona", async () => {
    const { draftOrigin } = await load();
    expect(draftOrigin(draft({ origin: "api_key" }))).toBe("Propuesto por el agente");
    expect(draftOrigin(draft())).toBe("Ana Ruiz");
  });
});

describe("e2e-116 — comparación con lo vigente (C17)", () => {
  const question = (id: string, instrument: string, text = "¿Tiene agua?") => ({
    source: "question",
    operator: "is_true",
    quantifier: "any",
    optionIds: [],
    unitOptionIds: [],
    catalogIds: [],
    value: null,
    valueTo: null,
    questions: [
      {
        questionId: id,
        text,
        instrumentCode: instrument,
        instrumentName: instrument,
        questionOptions: [],
      },
    ],
    options: [],
    unitOptions: [],
    catalogValues: [],
  });
  const town = {
    ...question("", ""),
    source: "field",
    field: "farm.town",
    fieldLabel: "Municipio",
    operator: "in",
    questions: [],
    catalogIds: ["1"],
    catalogValues: [{ id: "1", name: "Andes" }],
  };
  const A = question("q1", "TALLER");
  const B = question("q2", "S_FINCA", "¿Tiene energía?");
  const criterion = (over: Record<string, unknown> = {}) => ({
    name: "K",
    description: null,
    phase: "preselection",
    kind: "inclusion",
    weight: "mandatory",
    combination: "all",
    archived: false,
    departmentIds: ["d1", "d2"],
    departments: [
      { departmentId: "d1", name: "Antioquia" },
      { departmentId: "d2", name: "Meta" },
    ],
    cropIds: [],
    crops: [],
    conditions: [A],
    ...over,
  });
  const diff = async (
    proposed: Record<string, unknown>,
    current: Record<string, unknown> | null = {},
  ) =>
    (await load()).diffDraft(criterion(proposed), current && criterion(current));

  it("sin cambios", async () => {
    expect(await diff({})).toEqual([]);
  });

  it("el orden del ámbito no es un cambio", async () => {
    expect(await diff({ departmentIds: ["d2", "d1"] })).toEqual([]);
  });

  it("muestra lo que cambia", async () => {
    expect(await diff({ combination: "any" })).toEqual([
      "Combinación: Todas las condiciones → Alguna condición",
    ]);
  });

  it("muestra una condición nueva de la ficha, con nombres", async () => {
    expect(await diff({ conditions: [A, town] })).toEqual([
      "Condición nueva: Ficha: Municipio — es alguna de Andes",
    ]);
  });

  it("detecta otra pregunta con el mismo texto, y dice el instrumento", async () => {
    const changes = await diff({ conditions: [question("q9", "S_FINCA")] });
    expect(changes).toHaveLength(2);
    expect(changes[0]).toMatch(/^Condición nueva: .*S_FINCA.*¿Tiene agua\?/);
    expect(changes[1]).toMatch(/^Condición quitada: .*TALLER.*¿Tiene agua\?/);
  });

  it("detecta una condición repetida", async () => {
    expect((await diff({ conditions: [A, A] })).length).toBeGreaterThan(0);
  });

  it("detecta el reordenamiento de las condiciones", async () => {
    expect(await diff({ conditions: [B, A] }, { conditions: [A, B] })).toEqual([
      "Cambió el orden de las condiciones",
    ]);
  });

  it("un criterio nuevo muestra la definición completa", async () => {
    const text = (await diff({ conditions: [A, town] }, null)).join("\n");
    for (const part of ["K", "Preselección", "Antioquia", "¿Tiene agua?", "Andes"]) {
      expect(text).toContain(part);
    }
  });
});
