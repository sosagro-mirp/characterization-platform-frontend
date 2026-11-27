/**
 * e2e-113 — hallazgos de la ronda manual (TC-002 y TC-009): etiqueta del
 * instrumento sin código repetido y tipos de pregunta en español.
 */
import { describe, expect, it } from "vitest";
import { instrumentLabel } from "@/components/admin/selection-criteria/editor-state";
import { questionTypeLabel } from "./labels";

describe("e2e-113 — etiquetas de la interfaz", () => {
  it("no repite el código cuando el nombre ya empieza por él", () => {
    expect(instrumentLabel("S4.1", "S4.1: Poscosecha Cacao")).toBe(
      "S4.1: Poscosecha Cacao",
    );
  });

  it("un código que es prefijo de otro no se confunde", () => {
    expect(instrumentLabel("S4", "S4.1: Poscosecha Cacao")).toBe(
      "S4 — S4.1: Poscosecha Cacao",
    );
  });

  it("antepone el código cuando el nombre no lo trae", () => {
    expect(instrumentLabel("TALLER", "Talleres de co-creación")).toBe(
      "TALLER — Talleres de co-creación",
    );
    expect(instrumentLabel(null, "Sin código")).toBe("Sin código");
  });

  it("traduce los tipos de pregunta y deja pasar los desconocidos", () => {
    expect(questionTypeLabel("numeric")).toBe("numérica");
    expect(questionTypeLabel("yes_no")).toBe("sí/no");
    expect(questionTypeLabel("otro_tipo")).toBe("otro_tipo");
  });
});
