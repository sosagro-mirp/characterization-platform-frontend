/**
 * e2e-113 — hallazgo del TC-012: un 409 por criterio de selección no debe abrir
 * el diálogo «Esta pregunta ya tiene respuestas».
 */
import { describe, expect, it } from "vitest";
import { ApiError } from "@/lib/apiClient";
import { getDeleteQuestionConflict } from "./deleteQuestionConflict";

const conflict = (body: unknown) => new ApiError(409, "conflict", body);

describe("e2e-113 — conflicto al borrar una pregunta", () => {
  it("criterio de selección → «criteria», no «responses»", () => {
    expect(
      getDeleteQuestionConflict(
        conflict({
          message: "No se puede borrar esta pregunta: la usan los criterios…",
          questionId: "q",
          criteria: [{ criterionId: "c", name: "TC-012" }],
        }),
      ),
    ).toBe("criteria");
  });

  it("conserva los casos anteriores", () => {
    expect(
      getDeleteQuestionConflict(conflict({ responseCount: 3, questionId: "q" })),
    ).toBe("responses");
    expect(
      getDeleteQuestionConflict(conflict({ dependentQuestions: [] })),
    ).toBe("dependents");
    expect(getDeleteQuestionConflict(conflict(undefined))).toBe("responses");
  });

  it("otros errores no son conflicto", () => {
    expect(getDeleteQuestionConflict(new ApiError(500, "x", null))).toBeNull();
    expect(getDeleteQuestionConflict(new Error("x"))).toBeNull();
  });
});
