/**
 * e2e-121 — Constructor de dashboard: avisos del panel y datos ocultos.
 *
 * Escrito junto con `spec/121_constructor_dashboard_validaciones_y_mcp.md`,
 * antes de la implementación: arranca EN ROJO. Cubre C5 (panel), C8
 * (mensajes), C10 (texto del aviso) y C12. Lo que aún no existe se lee en
 * tiempo de ejecución para que cada caso falle por separado. Los casos
 * «(guarda)» describen un comportamiento actual que no debe romperse.
 *
 * El entorno de Vitest es `node`: los componentes se renderizan a HTML.
 */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import IndexBars from "@/app/(dashboard)/components/IndexBars";
import ServedChartFactory from "@/app/(dashboard)/components/ServedChartFactory";
import type { ServedChart, ServedSeries } from "@/app/(dashboard)/types";
import { allowedChartKinds, type ChartCompatMatrix } from "./chartCompat";
import * as suppressedOption from "./suppressedOption";

// ── Contrato ────────────────────────────────────────────────────────────────

interface HealthChart {
  sourceKind: "questions" | "entity_metric";
  healthIssues?: { code: string; questionId: string | null }[];
  series: {
    seriesKey: string;
    label: string;
    sources: {
      questionId: string;
      instrumentCodeSnapshot: string | null;
      questionTextSnapshot: string;
    }[];
  }[];
}

interface ChartHealthModule {
  healthIssueMessages: (chart: HealthChart) => string[];
  catalogWarningMessage: (warning: {
    code: string;
    seriesKey: string;
    options: string[];
    questionIds: string[];
  }) => string;
}

/** Módulo nuevo: la ruta en variable evita que falle la carga del archivo. */
async function chartHealth(): Promise<ChartHealthModule> {
  const path = new URL("./chartHealth.ts", import.meta.url).href;
  return (await import(/* @vite-ignore */ path)) as ChartHealthModule;
}

const contract = suppressedOption as unknown as {
  SUPPRESSED_VALUE_LABEL?: string;
  SUPPRESSED_SERIES_NOTE?: string;
  yesPercentItem?: (series: ServedSeries) => {
    label: string;
    value: number | null;
    suppressed: boolean;
  };
};

const LABEL = "Oculto por privacidad";
const NOTE =
  "«Oculto por privacidad»: hay menos de 5 encuestas en alguna de las respuestas (Sí o No), así que el porcentaje no se muestra.";

// ── Datos de apoyo ──────────────────────────────────────────────────────────

const MATRIX: ChartCompatMatrix = [
  {
    questionType: "single_choice",
    charts: ["bars", "horizontal-bars", "donut", "map"],
    combineModes: ["merge"],
  },
  {
    questionType: "multiple_choice",
    charts: ["horizontal-bars", "harvest-calendar"],
    combineModes: ["merge"],
  },
];

const MONTHS = [
  "Enero",
  "Febrero",
  "Marzo",
  "Abril",
  "Mayo",
  "Junio",
  "Julio",
  "Agosto",
  "Septiembre",
  "Octubre",
  "Noviembre",
  "Diciembre",
];

const source = (questionId: string, questionType: string, options: string[]) => ({
  questionId,
  questionType,
  options,
  selectable: true,
});

const series = (
  label: string,
  yesPercentage: number | null,
  suppressed = false,
): ServedSeries => ({
  seriesKey: label,
  label,
  answeredCount: suppressed ? null : 20,
  suppressed,
  aggregation: suppressed
    ? null
    : {
        type: "yes_no",
        yesPercentage,
        noPercentage: yesPercentage === null ? null : 100 - yesPercentage,
        yesSuppressed: yesPercentage === null,
        noSuppressed: yesPercentage === null,
      },
});

/** Texto que ve el usuario: sin etiquetas ni atributos. */
const visibleText = (html: string) => html.replace(/<[^>]*>/g, "\n");
const count = (text: string, part: string) => text.split(part).length - 1;

// ── C5 ──────────────────────────────────────────────────────────────────────

describe("C5 — allowedChartKinds evalúa todas las fuentes", () => {
  const cases: [string, string, string, string[], string[]][] = [
    ["mapa", "map", "single_choice", ["Antioquia", "Caldas"], ["Rojo", "Verde"]],
    ["calendario", "harvest-calendar", "multiple_choice", MONTHS, ["Pala", "Machete"]],
    [
      "dona con más de 6 opciones en total",
      "donut",
      "single_choice",
      ["A1", "A2", "A3", "A4"],
      ["B1", "B2", "B3", "B4"],
    ],
  ];

  it.each(cases)("C5: no ofrece %s en ningún orden", (_label, kind, type, first, second) => {
    const a = source("a", type, first);
    const b = source("b", type, second);
    expect(allowedChartKinds(MATRIX, [a])).toContain(kind);
    expect(allowedChartKinds(MATRIX, [a, b])).not.toContain(kind);
    expect(allowedChartKinds(MATRIX, [b, a])).not.toContain(kind);
  });

  it("C5 (guarda): se ofrece si todas cumplen, con «Otros» y opciones repetidas", () => {
    const dep1 = source("a", "single_choice", ["Antioquia", "Caldas"]);
    const dep2 = source("b", "single_choice", ["Antioquia", "Caldas", "Otros"]);
    const kinds = allowedChartKinds(MATRIX, [dep1, dep2]);
    expect(kinds).toContain("map");
    expect(kinds).toContain("donut");
  });
});

// ── C8 ──────────────────────────────────────────────────────────────────────

describe("C8 — mensajes de «Requiere revisión»", () => {
  const chart = (
    healthIssues: HealthChart["healthIssues"],
    sourceKind: HealthChart["sourceKind"] = "questions",
  ): HealthChart => ({
    sourceKind,
    healthIssues,
    series: [
      {
        seriesKey: "s1",
        label: "Serie",
        sources: [
          {
            questionId: "q1",
            instrumentCodeSnapshot: "S1",
            questionTextSnapshot: "Área del predio",
          },
        ],
      },
    ],
  });

  it.each([
    [
      "private_only",
      "«Área del predio» usa datos que solo se muestran en audiencia privada. Cambia la audiencia a privada o quita la pregunta.",
    ],
    [
      "blocked",
      "«Área del predio» quedó bloqueada por privacidad. Quítala o reemplázala.",
    ],
    [
      "type_changed",
      "«Área del predio» cambió de tipo y ya no es compatible con este gráfico. Quítala o reemplázala.",
    ],
    [
      "unsupported_type",
      "«Área del predio» es de un tipo que no tiene gráfico. Quítala o reemplázala.",
    ],
  ])("C8: %s nombra la pregunta y qué hacer", async (code, message) => {
    const { healthIssueMessages } = await chartHealth();
    expect(healthIssueMessages(chart([{ code, questionId: "q1" }]))).toEqual([message]);
  });

  it("C8: métrica solo privada y gráfico sin preguntas tienen su propio mensaje", async () => {
    const { healthIssueMessages } = await chartHealth();
    expect(
      healthIssueMessages(
        chart([{ code: "private_only", questionId: null }], "entity_metric"),
      ),
    ).toEqual([
      "Esta métrica solo se muestra en audiencia privada. Cambia la audiencia a privada.",
    ]);
    expect(healthIssueMessages(chart([{ code: "no_sources", questionId: null }]))).toEqual([
      "El gráfico se quedó sin preguntas. Agrega al menos una.",
    ]);
  });

  it("C8: no repite mensajes y, sin healthIssues, usa el texto genérico", async () => {
    const { healthIssueMessages } = await chartHealth();
    const issue = { code: "blocked", questionId: "q1" };
    expect(healthIssueMessages(chart([issue, { ...issue }]))).toHaveLength(1);
    const fallback = healthIssueMessages(chart(undefined));
    expect(fallback).toHaveLength(1);
    expect(fallback[0]).toContain("ya no se puede usar");
  });
});

// ── C10 ─────────────────────────────────────────────────────────────────────

describe("C10 — aviso de opciones sin enlazar al catálogo", () => {
  it("C10: nombra las opciones y aclara que se puede guardar", async () => {
    const { catalogWarningMessage } = await chartHealth();
    expect(
      catalogWarningMessage({
        code: "CATALOG_LINK_MISMATCH",
        seriesKey: "s1",
        options: ["Café", "Cacao"],
        questionIds: ["q2"],
      }),
    ).toBe(
      "Estas opciones pueden salir en dos barras porque solo algunas preguntas las tienen enlazadas al catálogo: Café, Cacao. Puedes guardar igual; para corregirlo, enlaza las opciones en el instrumento.",
    );
  });
});

// ── C12 ─────────────────────────────────────────────────────────────────────

describe("C12 — series ocultas por privacidad", () => {
  it("C12: los textos son los del contrato", () => {
    expect(contract.SUPPRESSED_VALUE_LABEL).toBe(LABEL);
    expect(contract.SUPPRESSED_SERIES_NOTE).toBe(NOTE);
  });

  it("C12: yesPercentItem marca oculta la serie suprimida y la de celda «Sí» oculta", () => {
    expect(contract.yesPercentItem).toEqual(expect.any(Function));
    const item = contract.yesPercentItem!;
    expect(item(series("Hojas", 60))).toEqual({
      label: "Hojas",
      value: 60,
      suppressed: false,
    });
    for (const hidden of [series("Pulpa", null), series("Cáscara", null, true)]) {
      expect(item(hidden)).toEqual({
        label: hidden.label,
        value: null,
        suppressed: true,
      });
    }
  });

  it("C12: IndexBars muestra la etiqueta en lugar de «—» y de la barra, con una sola nota", () => {
    const render = (items: { label: string; value: number | null; suppressed?: boolean }[]) =>
      renderToStaticMarkup(createElement(IndexBars, { max: 100, items }));
    const html = render([
      { label: "Hojas", value: 60 },
      { label: "Pulpa", value: null },
      { label: "Cáscara", value: null, suppressed: true },
    ]);
    const text = visibleText(html);
    expect(text).not.toContain("—");
    expect(count(text, NOTE)).toBe(1);
    // Dos filas ocultas; la nota también contiene la frase.
    expect(count(text.replace(NOTE, ""), LABEL)).toBe(2);
    // Solo la serie visible conserva su barra.
    expect(count(html, "width:")).toBe(1);
    expect(text).toContain("60.0");
  });

  it("C12 (guarda): sin series ocultas no hay nota, y un 0 se muestra como 0.0", () => {
    const text = visibleText(
      renderToStaticMarkup(
        createElement(IndexBars, { max: 100, items: [{ label: "Hojas", value: 0 }] }),
      ),
    );
    expect(text).toContain("0.0");
    expect(text).not.toContain(LABEL);
  });

  it("C12: la comparación «% Sí» servida explica la serie con celda oculta (caso «Pulpa»)", () => {
    const chart: ServedChart = {
      chartId: "c1",
      title: "Residuos que genera el cultivo de café",
      subtitle: null,
      sourceKind: "questions",
      questionType: "yes_no",
      chartKind: "yes-percent-bars",
      combineMode: "compare",
      layout: "normal",
      audience: "public",
      settings: {},
      suppressed: false,
      answeredCount: 20,
      instrumentNames: [],
      series: [series("Hojas", 60), series("Pulpa", null)],
    };
    const text = visibleText(
      renderToStaticMarkup(createElement(ServedChartFactory, { chart })),
    );
    expect(text).toContain("Pulpa");
    expect(text).not.toContain("—");
    expect(count(text.replace(NOTE, ""), LABEL)).toBe(1);
    expect(count(text, NOTE)).toBe(1);
  });
});
