/**
 * Spec 122 — «No sabe» y rangos en el panel: corrección (C13, lado del cliente) y
 * presentación (C21). `spec/122_calidad_captura_numericos.md`. NACE EN ROJO: los
 * módulos existen, pero aún no conocen `dontKnow`, `rangeConfirmed` ni los rangos.
 *
 * Contrato que define esta prueba:
 *   CorrectableQuestion  + allowDontKnow?: boolean; numericRange?: NumericRange | null;
 *                          options[].numericRange?: NumericRange | null
 *   CorrectionValue      + dontKnow?: boolean; rangeConfirmed?: boolean
 *   CorrectionPayload    + dontKnow?: true; rangeConfirmed?: true
 *   FormattableResponse  + dontKnow?: boolean  => "No sabe"
 */
import { describe, expect, it } from "vitest";
import { buildCorrectionPayload, type CorrectableQuestion, type CorrectionValue } from "./correction";
import { formatResponseValue, type FormattableResponse } from "./formatResponseValue";

interface NumericRange {
  hardMin: number | null;
  hardMax: number | null;
  softMin: number | null;
  softMax: number | null;
}
type Question = Omit<CorrectableQuestion, "options"> & {
  allowDontKnow?: boolean;
  numericRange?: NumericRange | null;
  options: (CorrectableQuestion["options"][number] & { numericRange?: NumericRange | null })[];
};
type Value = CorrectionValue & { dontKnow?: boolean; rangeConfirmed?: boolean };

const REASON = "El productor no conoce el dato";
const KG = "11111111-1111-4111-8111-111111111122";
const CARGAS = "22222222-2222-4222-8222-222222222122";

const ph = (over: Partial<Question> = {}): Question => ({
  questionType: "numeric",
  systemField: null,
  archivedAt: null,
  options: [],
  allowDontKnow: true,
  numericRange: { hardMin: 2, hardMax: 12, softMin: 4, softMax: 8 },
  ...over,
});
const rend = (): Question => ({
  questionType: "numeric_with_unit",
  systemField: null,
  archivedAt: null,
  allowDontKnow: true,
  numericRange: null,
  options: [
    {
      optionId: KG,
      isOther: false,
      archivedAt: null,
      numericRange: { hardMin: 0, hardMax: 8000, softMin: 300, softMax: 4000 },
    },
    {
      optionId: CARGAS,
      isOther: false,
      archivedAt: null,
      numericRange: { hardMin: 0, hardMax: 64, softMin: 2.4, softMax: 32 },
    },
  ],
});
const build = (question: Question, value: Value) =>
  buildCorrectionPayload(question, value, REASON, 2);
const base = { reason: REASON, expectedRevision: 2 };

describe("C13 — corrección desde el panel", () => {
  it("C13 — «No sabe» arma un cuerpo sin valores, con y sin unidad", () => {
    expect(build(ph(), { dontKnow: true })).toEqual({
      ok: true,
      payload: { dontKnow: true, ...base },
    });
    expect(build(rend(), { dontKnow: true })).toEqual({
      ok: true,
      payload: { dontKnow: true, ...base },
    });
  });

  it("C13 — «No sabe» no permitido se rechaza con un mensaje propio", () => {
    const res = build(ph({ allowDontKnow: false }), { dontKnow: true });
    expect(res).toEqual({ ok: false, error: expect.stringMatching(/no sabe/i) });
  });

  it("C13 — un valor imposible se rechaza, aunque llegue confirmado", () => {
    expect(build(ph(), { numericValue: 0, rangeConfirmed: true }).ok).toBe(false);
    expect(build(rend(), { numericValue: 800, optionId: CARGAS }).ok).toBe(false);
  });

  it("C13 — un valor inusual exige confirmación y la envía", () => {
    expect(build(rend(), { numericValue: 20, optionId: KG }).ok).toBe(false);
    expect(build(rend(), { numericValue: 20, optionId: KG, rangeConfirmed: true })).toEqual({
      ok: true,
      payload: { numericValue: 20, optionId: KG, rangeConfirmed: true, ...base },
    });
  });

  it("C13 — un valor habitual no lleva campos nuevos", () => {
    expect(build(rend(), { numericValue: 20, optionId: CARGAS })).toEqual({
      ok: true,
      payload: { numericValue: 20, optionId: CARGAS, ...base },
    });
  });
});

describe("C21 — presentación en el panel y en los envíos públicos", () => {
  const row = (over: Partial<FormattableResponse> & { dontKnow?: boolean }) =>
    formatResponseValue({
      questionType: "numeric",
      numericValue: null,
      optionText: null,
      textValue: null,
      booleanValue: null,
      ...over,
    } as FormattableResponse);

  it.each(["numeric", "numeric_with_unit"])("C21 — %s: «No sabe»", (questionType) => {
    expect(row({ questionType, dontKnow: true })).toBe("No sabe");
  });

  it("C21 — sin responder sigue siendo «—», y número + unidad no cambia", () => {
    expect(row({ dontKnow: false })).toBe("—");
    expect(
      row({ questionType: "numeric_with_unit", numericValue: 76, optionText: "Hectáreas" }),
    ).toBe("76 Hectáreas");
  });
});
