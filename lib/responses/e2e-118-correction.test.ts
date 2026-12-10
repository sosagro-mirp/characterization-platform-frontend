import { describe, expect, it } from "vitest";
import {
  buildCorrectionPayload,
  isCorrectable,
  validateCorrectionReason,
  type CorrectableQuestion,
} from "@/lib/responses/correction";

/**
 * Spec 118 — Corrección de respuestas de encuestas ya sincronizadas (C15).
 * `spec/118_correccion_respuestas_tras_sincronizar.md`. NACE EN ROJO: el módulo
 * `lib/responses/correction.ts` no existe hasta la Fase 4.
 *
 * Contrato que define esta prueba (copiado al spec):
 *
 *   interface CorrectableQuestion {
 *     questionType: string;            // nombre de types_of_questions
 *     systemField: string | null;
 *     archivedAt: string | null;
 *     options: { optionId: string; isOther: boolean; archivedAt: string | null }[];
 *   }
 *   interface CorrectionValue {        // lo que captura el diálogo
 *     textValue?: string | null;
 *     numericValue?: number | null;
 *     booleanValue?: boolean | null;
 *     optionId?: string | null;        // opción única / likert / compliance / unidad
 *     optionIds?: string[];            // selección múltiple
 *   }
 *   interface CorrectionPayload {      // cuerpo del PATCH (Contrato del spec)
 *     textValue?: string; numericValue?: number; booleanValue?: boolean;
 *     optionId?: string; optionIds?: string[];
 *     reason: string; expectedRevision: number;
 *   }
 *   buildCorrectionPayload(question, value, reason, expectedRevision)
 *     => { ok: true; payload: CorrectionPayload } | { ok: false; error: string }
 *   validateCorrectionReason(text) => string | null   // null = válido (10–500 tras recortar)
 *   isCorrectable(question) => boolean
 *
 * El payload solo lleva los campos que pide el tipo (nunca claves `undefined`),
 * el motivo recortado y la revisión esperada.
 */

const OPT_A = "11111111-1111-4111-8111-111111111111";
const OPT_B = "22222222-2222-4222-8222-222222222222";
const OTHER = "33333333-3333-4333-8333-333333333333";
const UNIT = "44444444-4444-4444-8444-444444444444";
const REASON = "  Dato mal digitado en campo, confirmado con el técnico  ";
const TRIMMED = REASON.trim();

const q = (
  questionType: string,
  over: Partial<CorrectableQuestion> = {},
): CorrectableQuestion => ({
  questionType,
  systemField: null,
  archivedAt: null,
  options: [
    { optionId: OPT_A, isOther: false, archivedAt: null },
    { optionId: OPT_B, isOther: false, archivedAt: null },
    { optionId: OTHER, isOther: true, archivedAt: null },
  ],
  ...over,
});

function payloadOf(result: ReturnType<typeof buildCorrectionPayload>) {
  expect(result.ok).toBe(true);
  if (!result.ok) throw new Error(result.error);
  return result.payload;
}

describe("buildCorrectionPayload — un payload por tipo corregible", () => {
  it("open_text: textValue recortado", () => {
    expect(
      payloadOf(buildCorrectionPayload(q("open_text"), { textValue: "  Vereda La Palma " }, REASON, 0)),
    ).toEqual({ textValue: "Vereda La Palma", reason: TRIMMED, expectedRevision: 0 });
  });

  it("numeric: numericValue", () => {
    expect(
      payloadOf(buildCorrectionPayload(q("numeric"), { numericValue: 3.5 }, REASON, 2)),
    ).toEqual({ numericValue: 3.5, reason: TRIMMED, expectedRevision: 2 });
  });

  it("numeric acepta 0 como valor", () => {
    expect(
      payloadOf(buildCorrectionPayload(q("numeric"), { numericValue: 0 }, REASON, 0)).numericValue,
    ).toBe(0);
  });

  it("numeric_with_unit: número y unidad en optionId", () => {
    expect(
      payloadOf(
        buildCorrectionPayload(
          q("numeric_with_unit", { options: [{ optionId: UNIT, isOther: false, archivedAt: null }] }),
          { numericValue: 1.5, optionId: UNIT },
          REASON,
          1,
        ),
      ),
    ).toEqual({ numericValue: 1.5, optionId: UNIT, reason: TRIMMED, expectedRevision: 1 });
  });

  it("numeric_with_unit sin unidad se rechaza", () => {
    const res = buildCorrectionPayload(q("numeric_with_unit"), { numericValue: 1.5 }, REASON, 0);
    expect(res.ok).toBe(false);
  });

  it("yes_no: booleanValue, incluido false", () => {
    expect(
      payloadOf(buildCorrectionPayload(q("yes_no"), { booleanValue: false }, REASON, 0)),
    ).toEqual({ booleanValue: false, reason: TRIMMED, expectedRevision: 0 });
  });

  it.each(["single_choice", "likert", "compliance"])("%s: optionId", (type) => {
    expect(
      payloadOf(buildCorrectionPayload(q(type), { optionId: OPT_B }, REASON, 0)),
    ).toEqual({ optionId: OPT_B, reason: TRIMMED, expectedRevision: 0 });
  });

  it("multiple_choice: optionIds sin duplicados", () => {
    expect(
      payloadOf(
        buildCorrectionPayload(q("multiple_choice"), { optionIds: [OPT_A, OPT_B, OPT_A] }, REASON, 0),
      ),
    ).toEqual({ optionIds: [OPT_A, OPT_B], reason: TRIMMED, expectedRevision: 0 });
  });

  it("multiple_choice vacía se rechaza (D6: no se deja sin respuesta)", () => {
    expect(buildCorrectionPayload(q("multiple_choice"), { optionIds: [] }, REASON, 0).ok).toBe(false);
  });

  it("«Otros» en opción única lleva su texto", () => {
    expect(
      payloadOf(
        buildCorrectionPayload(q("single_choice"), { optionId: OTHER, textValue: " Aguacate " }, REASON, 0),
      ),
    ).toEqual({ optionId: OTHER, textValue: "Aguacate", reason: TRIMMED, expectedRevision: 0 });
  });

  it("«Otros» en selección múltiple lleva su texto", () => {
    expect(
      payloadOf(
        buildCorrectionPayload(
          q("multiple_choice"),
          { optionIds: [OPT_A, OTHER], textValue: "Plátano" },
          REASON,
          0,
        ),
      ),
    ).toEqual({ optionIds: [OPT_A, OTHER], textValue: "Plátano", reason: TRIMMED, expectedRevision: 0 });
  });

  it("«Otros» sin texto se rechaza", () => {
    expect(buildCorrectionPayload(q("single_choice"), { optionId: OTHER }, REASON, 0).ok).toBe(false);
  });

  it("el texto solo viaja con «Otros» en preguntas de opción", () => {
    const payload = payloadOf(
      buildCorrectionPayload(q("single_choice"), { optionId: OPT_A, textValue: "sobrante" }, REASON, 0),
    );
    expect(payload).not.toHaveProperty("textValue");
  });

  it.each([
    ["open_text", { textValue: "   " }],
    ["numeric", { numericValue: null }],
    ["numeric", { numericValue: Number.NaN }],
    ["yes_no", { booleanValue: null }],
    ["single_choice", { optionId: null }],
  ])("%s con valor vacío se rechaza (D6)", (type, value) => {
    expect(buildCorrectionPayload(q(type), value, REASON, 0).ok).toBe(false);
  });

  it("una opción que no es de la pregunta o está archivada se rechaza", () => {
    expect(
      buildCorrectionPayload(q("single_choice"), { optionId: "99999999-9999-4999-8999-999999999999" }, REASON, 0).ok,
    ).toBe(false);
    const archived = q("single_choice", {
      options: [{ optionId: OPT_A, isOther: false, archivedAt: "2026-11-01T00:00:00Z" }],
    });
    expect(buildCorrectionPayload(archived, { optionId: OPT_A }, REASON, 0).ok).toBe(false);
  });

  it("un motivo inválido rechaza el payload", () => {
    expect(buildCorrectionPayload(q("open_text"), { textValue: "x" }, "corto", 0).ok).toBe(false);
  });

  it("no envía claves con undefined", () => {
    const payload = payloadOf(buildCorrectionPayload(q("numeric"), { numericValue: 7 }, REASON, 0));
    expect(Object.values(payload).every((v) => v !== undefined)).toBe(true);
  });
});

describe("validateCorrectionReason — 10 a 500 caracteres tras recortar (D7)", () => {
  it("acepta un motivo válido", () => {
    expect(validateCorrectionReason(REASON)).toBeNull();
    expect(validateCorrectionReason("a".repeat(10))).toBeNull();
    expect(validateCorrectionReason("a".repeat(500))).toBeNull();
  });

  it.each(["", "     ", "corto", `  ${"a".repeat(9)}  `, "a".repeat(501)])(
    "rechaza %j con un mensaje",
    (text) => {
      const error = validateCorrectionReason(text);
      expect(typeof error).toBe("string");
      expect((error ?? "").length).toBeGreaterThan(0);
    },
  );
});

describe("isCorrectable — qué preguntas ofrecen «Corregir» (D3)", () => {
  it.each([
    "open_text",
    "numeric",
    "numeric_with_unit",
    "yes_no",
    "single_choice",
    "multiple_choice",
    "likert",
    "compliance",
  ])("%s es corregible", (type) => {
    expect(isCorrectable(q(type))).toBe(true);
  });

  it.each(["image", "voice_recording", "document", "video"])("%s (multimedia) no es corregible", (type) => {
    expect(isCorrectable(q(type))).toBe(false);
  });

  it.each([
    "farmer.name",
    "farmer.documentId",
    "farmer.documentType",
    "farmer.isRespondent",
    "farmer.producerName",
    "farmer.producerDocumentId",
  ])("systemField de identidad %s no es corregible", (systemField) => {
    expect(isCorrectable(q("open_text", { systemField }))).toBe(false);
  });

  it("otros systemField sí son corregibles (la ficha recibe una discrepancia)", () => {
    expect(isCorrectable(q("numeric", { systemField: "farmer.age" }))).toBe(true);
    expect(isCorrectable(q("open_text", { systemField: "farmer.phone" }))).toBe(true);
    expect(isCorrectable(q("numeric_with_unit", { systemField: "farm.area" }))).toBe(true);
  });

  it("una pregunta archivada no es corregible", () => {
    expect(isCorrectable(q("open_text", { archivedAt: "2026-11-01T00:00:00Z" }))).toBe(false);
  });
});
