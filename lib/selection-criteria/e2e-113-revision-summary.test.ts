/**
 * e2e-113 — hallazgo del TC-011: el historial de versiones debe mostrar qué
 * cambió entre una versión y la anterior.
 */
import { describe, expect, it } from "vitest";
import {
  diffSummaries,
  summarizeDefinition,
  type Lookup,
  type RevisionDefinition,
} from "./revision-summary";

const lk: Lookup = {
  question: (id) => ({ q1: "¿Realiza fermentación?", q2: "¿Realiza catación?" })[id] ?? "(no disponible)",
  option: (id) => ({ o1: "Sí", o2: "No" })[id] ?? "(no disponible)",
  department: () => "Antioquia",
  crop: () => "Café",
};

const base: RevisionDefinition = {
  name: "TC",
  phase: "preselection",
  kind: "inclusion",
  weight: "mandatory",
  combination: "all",
  departmentIds: [],
  cropIds: [],
  conditions: [
    { questionIds: ["q1"], operator: "is_true", optionIds: [] },
    { questionIds: ["q2"], operator: "in", optionIds: ["o1"] },
  ],
};

describe("e2e-113 — resumen de versiones", () => {
  it("describe combinación, alcance y condiciones con nombres", () => {
    const s = summarizeDefinition(base, lk);
    expect(s.combination).toBe("Todas las condiciones");
    expect(s.scope).toBe("todos los departamentos · todos los cultivos");
    expect(s.conditions).toEqual([
      "¿Realiza fermentación? — es Sí",
      "¿Realiza catación? — es alguna de Sí",
    ]);
  });

  it("muestra el cambio Todas → Alguna", () => {
    const a = { ...summarizeDefinition(base, lk), archived: false };
    const b = {
      ...summarizeDefinition({ ...base, combination: "any" }, lk),
      archived: false,
    };
    expect(diffSummaries(a, b)).toEqual([
      "Combinación: Todas las condiciones → Alguna condición",
    ]);
  });

  it("detecta condiciones nuevas/quitadas, alcance y archivado", () => {
    const a = { ...summarizeDefinition(base, lk), archived: false };
    const b = {
      ...summarizeDefinition(
        {
          ...base,
          departmentIds: ["d1"],
          conditions: [base.conditions![0]],
        },
        lk,
      ),
      archived: true,
    };
    const d = diffSummaries(a, b);
    expect(d).toContain("Alcance: todos los departamentos · todos los cultivos → Antioquia · todos los cultivos");
    expect(d).toContain("Condición quitada: ¿Realiza catación? — es alguna de Sí");
    expect(d).toContain("Se archivó");
  });

  it("sin cambios devuelve lista vacía; ids desconocidos no rompen", () => {
    const a = { ...summarizeDefinition(base, lk), archived: false };
    expect(diffSummaries(a, a)).toEqual([]);
    const s = summarizeDefinition(
      { ...base, conditions: [{ questionIds: ["zz"], operator: "is_true" }] },
      lk,
    );
    expect(s.conditions[0]).toContain("(no disponible)");
  });

  it("el cuantificador, las unidades y la descripción forman parte de la versión", () => {
    const a = { ...summarizeDefinition(base, lk), archived: false };
    const b = {
      ...summarizeDefinition(
        {
          ...base,
          description: "Nuevo texto",
          conditions: [
            { ...base.conditions![0], quantifier: "all" },
            { ...base.conditions![1], unitOptionIds: ["o2"] },
          ],
        },
        lk,
      ),
      archived: false,
    };
    expect(b.conditions[0]).toBe("¿Realiza fermentación? — es Sí · todas las unidades");
    expect(b.conditions[1]).toBe("¿Realiza catación? — es alguna de Sí No");
    const d = diffSummaries(a, b);
    expect(d).toContain("Descripción: «Nuevo texto»");
    expect(d).toContain("Condición nueva: ¿Realiza fermentación? — es Sí · todas las unidades");
  });

  it("un between incompleto no muestra «null»", () => {
    const s = summarizeDefinition(
      { ...base, conditions: [{ questionIds: ["q1"], operator: "between" }] },
      lk,
    );
    expect(s.conditions[0]).not.toContain("null");
    expect(s.conditions[0]).not.toContain("undefined");
  });
});
