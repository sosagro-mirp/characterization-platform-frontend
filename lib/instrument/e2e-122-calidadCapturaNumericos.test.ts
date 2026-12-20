/**
 * Spec 122 — Calidad de captura numérica en la web (C19, C20 y C21: captura y payloads).
 * `spec/122_calidad_captura_numericos.md`. NACE EN ROJO: `./numericRange` y
 * `./isAnswerAcceptable` no existen hasta la Fase 4; se cargan dentro de cada caso
 * para que cada uno falle por separado.
 *
 * Contrato que define esta prueba (sección «Contrato» del spec):
 *   classifyNumericValue(value, range | null) => "ok" | "unusual" | "impossible"
 *   validateNumericRange(range) => string | null
 *   rangeForAnswer(question, answer) => NumericRange | null   // unidad elegida o pregunta
 *   describeRange(range, "hard" | "soft", unitText?) => string
 *   answerProblem(question, answer) => "required" | "missing_unit" | "missing_number"
 *                                    | "impossible" | "unusual" | null
 *   isAnswerConsistent(question, answer) => boolean
 *   isAnswerAcceptable(question, answer) => boolean           // answerProblem === null
 *
 * La interfaz (avisos, foco, casilla) se verifica en
 * `docs/testing/test-122-calidad-captura-numericos.md`.
 */
import { describe, expect, it } from "vitest";
import type { InstrumentDraftAnswer, InstrumentQuestion } from "@/app/(instrument)/types";
import { buildPublicSubmissionPayload } from "@/lib/public-surveys/publicSurveyPayload";
import { buildResponsesPayload, type FlattenedQuestionItem } from "./buildResponsesPayload";

interface NumericRange {
  hardMin: number | null;
  hardMax: number | null;
  softMin: number | null;
  softMax: number | null;
}
/** Campos que agrega el spec 122 a los tipos actuales. */
type Answer = InstrumentDraftAnswer & { dontKnow?: boolean; rangeConfirmed?: boolean };
type Question = Omit<InstrumentQuestion, "options"> & {
  numericRange?: NumericRange | null;
  allowDontKnow?: boolean;
  options: (InstrumentQuestion["options"][number] & { numericRange?: NumericRange | null })[];
};

interface RangeModule {
  classifyNumericValue(value: number, range: NumericRange | null): string;
  validateNumericRange(range: NumericRange): string | null;
  rangeForAnswer(question: Question, answer?: Answer): NumericRange | null;
  describeRange(range: NumericRange, level: "hard" | "soft", unitText?: string): string;
}
interface AcceptableModule {
  answerProblem(question: Question, answer?: Answer): string | null;
  isAnswerConsistent(question: Question, answer?: Answer): boolean;
  isAnswerAcceptable(question: Question, answer?: Answer): boolean;
}
async function load<T>(path: string): Promise<T> {
  return (await import(/* @vite-ignore */ path)) as T;
}
const rangeModule = () => load<RangeModule>("./numericRange");
const acceptableModule = () => load<AcceptableModule>("./isAnswerAcceptable");

const r = (
  hardMin: number | null,
  hardMax: number | null,
  softMin: number | null,
  softMax: number | null,
): NumericRange => ({ hardMin, hardMax, softMin, softMax });
const PH = r(2, 12, 4, 8);
const KG = r(0, 8000, 300, 4000);
const CARGAS = r(0, 64, 2.4, 32);

const option = (optionId: string, text: string, numericRange: NumericRange | null) => ({
  optionId,
  text,
  value: null,
  isOther: false,
  numericRange,
});
const ph = (over: Partial<Question> = {}): Question => ({
  questionId: "ph",
  text: "pH del suelo",
  isRequired: false,
  order: 1,
  type: { typeId: "t-num", name: "numeric" },
  options: [],
  numericRange: PH,
  allowDontKnow: true,
  ...over,
});
const rend = (over: Partial<Question> = {}): Question => ({
  questionId: "rend",
  text: "Rendimiento de café",
  isRequired: false,
  order: 2,
  type: { typeId: "t-unit", name: "numeric_with_unit" },
  options: [
    option("u-kg", "kg/ha/año", KG),
    option("u-cargas", "cargas/ha/año", CARGAS),
    option("u-libre", "otra", null),
  ],
  numericRange: null,
  allowDontKnow: true,
  ...over,
});
const a = (questionId: string, over: Partial<Answer> = {}): Answer => ({ questionId, ...over });

const flattened = [ph(), rend()].map((question) => ({
  sectionId: "s",
  sectionName: "Sección",
  sectionOrder: 1,
  question,
})) as FlattenedQuestionItem[];
const fieldPayload = (answers: Record<string, Answer>) =>
  buildResponsesPayload("survey-1", flattened, answers);
const publicPayload = (answers: Record<string, Answer>) =>
  buildPublicSubmissionPayload({
    instrumentId: "i",
    consent: { acceptedDataProcessing: true },
    answers,
    questions: [ph(), rend()],
  }).responses;

describe("C19 — rangos", () => {
  it("C19 — classifyNumericValue: límites inclusivos y opcionales", async () => {
    const { classifyNumericValue } = await rangeModule();
    const cases: [number, NumericRange | null, string][] = [
      [1.99, PH, "impossible"],
      [2, PH, "unusual"],
      [3.99, PH, "unusual"],
      [4, PH, "ok"],
      [8, PH, "ok"],
      [8.01, PH, "unusual"],
      [12, PH, "unusual"],
      [12.01, PH, "impossible"],
      [0, KG, "unusual"],
      [-1, KG, "impossible"],
      [0, r(null, 10, null, null), "ok"],
      [11, r(null, 10, null, null), "impossible"],
      [3, r(null, null, 4, null), "unusual"],
      [1e9, null, "ok"],
    ];
    for (const [value, range, expected] of cases) {
      expect([value, classifyNumericValue(value, range)]).toEqual([value, expected]);
    }
  });

  it("C19 — validateNumericRange: coherencia de los límites (editor)", async () => {
    const { validateNumericRange } = await rangeModule();
    expect(validateNumericRange(PH)).toBeNull();
    expect(validateNumericRange(r(null, null, null, null))).toBeNull();
    for (const bad of [
      r(10, 5, null, null),
      r(10, 110, 5, 90),
      r(10, 110, 18, 120),
      r(null, null, 9, 4),
    ]) {
      expect(validateNumericRange(bad)).toEqual(expect.any(String));
    }
  });

  it("C19 — rangeForAnswer usa el rango de la unidad elegida", async () => {
    const { rangeForAnswer } = await rangeModule();
    expect(rangeForAnswer(ph(), a("ph", { numericValue: 5 }))).toEqual(PH);
    expect(rangeForAnswer(rend(), a("rend", { optionId: "u-kg" }))).toEqual(KG);
    expect(rangeForAnswer(rend(), a("rend", { optionId: "u-cargas" }))).toEqual(CARGAS);
    expect(rangeForAnswer(rend(), a("rend", { optionId: "u-libre" }))).toBeNull();
    expect(rangeForAnswer(rend(), a("rend"))).toBeNull();
  });

  it("C19 — describeRange nombra los límites del nivel y la unidad", async () => {
    const { describeRange } = await rangeModule();
    const soft = describeRange(KG, "soft", "kg/ha/año");
    expect(soft).toContain("kg/ha/año");
    expect(soft.replace(/[.,\s]/g, "")).toContain("300");
    expect(soft.replace(/[.,\s]/g, "")).toContain("4000");
    expect(describeRange(PH, "hard")).toMatch(/2\D+12/);
    expect(describeRange(r(null, 10, null, null), "hard")).not.toMatch(/null|undefined/);
  });

  it("C19 — imposible bloquea, aunque llegue confirmado", async () => {
    const { answerProblem, isAnswerAcceptable } = await acceptableModule();
    for (const answer of [
      a("ph", { numericValue: 0 }),
      a("ph", { numericValue: 0, rangeConfirmed: true }),
    ]) {
      expect(answerProblem(ph(), answer)).toBe("impossible");
      expect(isAnswerAcceptable(ph(), answer)).toBe(false);
    }
    expect(
      answerProblem(rend(), a("rend", { numericValue: 800, optionId: "u-cargas" })),
    ).toBe("impossible");
  });

  it("C19 — inusual pide confirmación y, confirmado, continúa", async () => {
    const { answerProblem, isAnswerAcceptable } = await acceptableModule();
    const answer = a("rend", { numericValue: 20, optionId: "u-kg" });
    expect(answerProblem(rend(), answer)).toBe("unusual");
    expect(isAnswerAcceptable(rend(), answer)).toBe(false);
    expect(isAnswerAcceptable(rend(), { ...answer, rangeConfirmed: true })).toBe(true);
    // El mismo número es habitual en otra unidad.
    expect(answerProblem(rend(), { ...answer, optionId: "u-cargas" })).toBeNull();
  });

  it("C19 — sin rango configurado (instrumento anterior) no hay avisos", async () => {
    const { isAnswerAcceptable } = await acceptableModule();
    const old = ph({ numericRange: undefined, allowDontKnow: undefined });
    expect(isAnswerAcceptable(old, a("ph", { numericValue: -5000 }))).toBe(true);
  });

  it("C19 — rangeConfirmed viaja solo si se confirmó, en los dos canales", () => {
    const answers = {
      ph: a("ph", { numericValue: 9, rangeConfirmed: true }),
      rend: a("rend", { numericValue: 1500, optionId: "u-kg", rangeConfirmed: false }),
    };
    for (const rows of [fieldPayload(answers), publicPayload(answers)]) {
      const row = (id: string) => rows.find((x) => x.questionId === id)!;
      expect(row("ph")).toMatchObject({ numericValue: 9, rangeConfirmed: true });
      expect(row("rend")).toMatchObject({ numericValue: 1500, optionId: "u-kg" });
      expect(row("rend")).not.toHaveProperty("rangeConfirmed");
    }
  });
});

describe("C20 — número y unidad completos", () => {
  it.each([false, true])("C20 — obligatoria=%s: una mitad no deja continuar", async (isRequired) => {
    const { answerProblem, isAnswerAcceptable, isAnswerConsistent } = await acceptableModule();
    const question = rend({ isRequired });
    const onlyNumber = a("rend", { numericValue: 1500 });
    const onlyUnit = a("rend", { optionId: "u-kg" });
    expect(answerProblem(question, onlyNumber)).toBe("missing_unit");
    expect(answerProblem(question, onlyUnit)).toBe("missing_number");
    for (const half of [onlyNumber, onlyUnit]) {
      expect(isAnswerConsistent(question, half)).toBe(false);
      expect(isAnswerAcceptable(question, half)).toBe(false);
    }
  });

  it("C20 — vacía: continúa si es opcional y no si es obligatoria", async () => {
    const { answerProblem, isAnswerAcceptable } = await acceptableModule();
    for (const empty of [undefined, a("rend")]) {
      expect(isAnswerAcceptable(rend(), empty)).toBe(true);
      expect(answerProblem(rend({ isRequired: true }), empty)).toBe("required");
    }
    expect(
      isAnswerAcceptable(rend({ isRequired: true }), a("rend", { numericValue: 1500, optionId: "u-kg" })),
    ).toBe(true);
  });
});

describe("C21 — «No sabe»", () => {
  it("C21 — cuenta como respondida en una obligatoria", async () => {
    const { answerProblem, isAnswerAcceptable } = await acceptableModule();
    for (const question of [ph({ isRequired: true }), rend({ isRequired: true })]) {
      const answer = a(question.questionId, { dontKnow: true });
      expect(answerProblem(question, answer)).toBeNull();
      expect(isAnswerAcceptable(question, answer)).toBe(true);
    }
  });

  it("C21 — el payload lleva solo dontKnow, en los dos canales", () => {
    const answers = {
      ph: a("ph", { dontKnow: true }),
      rend: a("rend", { dontKnow: true }),
    };
    expect(fieldPayload(answers)).toEqual([
      { surveyId: "survey-1", questionId: "ph", dontKnow: true },
      { surveyId: "survey-1", questionId: "rend", dontKnow: true },
    ]);
    expect(publicPayload(answers)).toEqual([
      { questionId: "ph", dontKnow: true },
      { questionId: "rend", dontKnow: true },
    ]);
  });

  it("C21 — dontKnow: false nunca viaja", () => {
    const answers = { ph: a("ph", { numericValue: 6, dontKnow: false }) };
    expect(fieldPayload(answers)).toEqual([
      { surveyId: "survey-1", questionId: "ph", numericValue: 6 },
    ]);
    expect(publicPayload(answers)).toEqual([{ questionId: "ph", numericValue: 6 }]);
  });
});
