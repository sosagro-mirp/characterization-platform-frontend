/**
 * e2e-114 — Spec 114 «Evaluación de criterios fiel a las respuestas»: lógica
 * pura del editor (C15). Nace EN ROJO. Lo visual vive en el `test-114` manual.
 * Import dinámico por el mismo motivo que en `e2e-113-criteria.test.ts`.
 */
import { describe, expect, it } from "vitest";

type Mode = "all" | "any" | "any_known" | "fallback";

interface LabelsModule {
  COMBINATION_LABEL: Record<Mode, string>;
  COMBINATION_HELP: Record<Mode, string>;
  WARNING_LABEL: Record<string, string>;
}
interface ValidationModule {
  combinationWarning(
    kind: "inclusion" | "exclusion",
    combination: Mode,
  ): string | null;
}
interface OrderModule {
  moveCondition<T>(list: T[], index: number, delta: -1 | 1): T[];
}

async function load<T>(name: string): Promise<T> {
  const specifier = `./${name}`;
  return (await import(/* @vite-ignore */ specifier)) as T;
}

const MODES: Mode[] = ["all", "any", "any_known", "fallback"];

describe("e2e-114 — modos de combinar (C15)", () => {
  it("rotula los dos modos nuevos y conserva los del 113", async () => {
    const { COMBINATION_LABEL } = await load<LabelsModule>("labels");
    expect(COMBINATION_LABEL).toEqual({
      all: "Todas las condiciones",
      any: "Alguna condición",
      any_known: "Alguna, ignorando las sin información",
      fallback: "Primera con información",
    });
  });

  it("cada modo tiene una ayuda distinta", async () => {
    const { COMBINATION_HELP } = await load<LabelsModule>("labels");
    const texts = MODES.map((m) => COMBINATION_HELP[m]);
    expect(texts.every((t) => typeof t === "string" && t.length > 0)).toBe(true);
    expect(new Set(texts).size).toBe(MODES.length);
  });

  it("avisa solo en exclusión con un modo nuevo", async () => {
    const { combinationWarning } = await load<ValidationModule>(
      "condition-validation",
    );
    for (const m of MODES) {
      expect(combinationWarning("inclusion", m)).toBeNull();
      const isNew = m === "any_known" || m === "fallback";
      const w = combinationWarning("exclusion", m);
      if (isNew) expect(w).toMatch(/No excluye/);
      else expect(w).toBeNull();
    }
  });
});

describe("e2e-114 — avisos (C15)", () => {
  it.each(["misma_visita", "unidad_convertida", "unidad_ambigua"])(
    "«%s» tiene texto",
    async (code) => {
      const { WARNING_LABEL } = await load<LabelsModule>("labels");
      expect(WARNING_LABEL[code]).toBeTruthy();
    },
  );

  it("unidad_distinta ya no afirma que nunca se convierte", async () => {
    const { WARNING_LABEL } = await load<LabelsModule>("labels");
    expect(WARNING_LABEL.unidad_distinta).not.toContain("no se convierte");
  });
});

describe("e2e-114 — orden de las condiciones (C15)", () => {
  it("sube y baja sin mutar la lista", async () => {
    const { moveCondition } = await load<OrderModule>("condition-order");
    const list = ["a", "b", "c"];
    expect(moveCondition(list, 2, -1)).toEqual(["a", "c", "b"]);
    expect(moveCondition(list, 0, 1)).toEqual(["b", "a", "c"]);
    expect(list).toEqual(["a", "b", "c"]);
  });

  it("en los extremos no cambia nada", async () => {
    const { moveCondition } = await load<OrderModule>("condition-order");
    expect(moveCondition(["a", "b"], 0, -1)).toEqual(["a", "b"]);
    expect(moveCondition(["a", "b"], 1, 1)).toEqual(["a", "b"]);
  });
});

describe("e2e-114 — historial: orden de las condiciones (C15)", () => {
  interface Summary {
    header: string;
    description: string;
    combination: string;
    scope: string;
    conditions: string[];
  }
  interface RevisionModule {
    diffSummaries(prev: Summary, cur: Summary): string[];
  }
  const sum = (conditions: string[]): Summary => ({
    header: "h",
    description: "",
    combination: "Primera con información",
    scope: "s",
    conditions,
  });

  it("reordenar se muestra como cambio de orden", async () => {
    const { diffSummaries } = await load<RevisionModule>("revision-summary");
    expect(diffSummaries(sum(["a", "b"]), sum(["b", "a"]))).toEqual([
      "Cambió el orden de las condiciones",
    ]);
    expect(diffSummaries(sum(["a", "b"]), sum(["a", "b"]))).toEqual([]);
  });
});
