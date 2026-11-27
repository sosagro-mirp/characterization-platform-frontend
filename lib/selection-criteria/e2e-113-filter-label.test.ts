import { describe, expect, it } from "vitest";
import { buildFilterLabel, listPart } from "./filter-label";

describe("e2e-113 — texto de filtros del Excel", () => {
  it("une solo los filtros activos", () => {
    expect(
      buildFilterLabel([
        "Departamento: Antioquia",
        null,
        listPart("Resultado", ["No cumple", "Parcial"]),
        listPart("Veredicto", []),
        false,
      ]),
    ).toBe("Departamento: Antioquia · Resultado: No cumple, Parcial");
  });

  it("sin filtros lo dice", () => {
    expect(buildFilterLabel([null, undefined, false])).toBe("Sin filtros");
  });
});
