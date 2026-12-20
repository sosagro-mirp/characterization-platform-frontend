/**
 * e2e-120 — Spec 120 «Dashboard público: retiro de bloques fijos, tooltips y
 * ejes legibles en modo oscuro».
 * `spec/120_dashboard_publico_bloques_fijos_y_tooltips.md` (raíz del ecosistema).
 * Cubre C1–C3, C5–C10 y C13; C4 y C11 viven en
 * `backend/test/e2e-120-dashboard-publico.e2e-spec.ts` y C12 en
 * `docs/testing/test-120-dashboard-publico-bloques-fijos-y-tooltips.md`.
 *
 * NACE EN ROJO (test-first): los módulos nuevos se cargan con `import()`
 * dinámico para que cada caso falle por separado. Los casos marcados
 * «regresión» ya pasan y protegen lo que no debe cambiar.
 *
 * El repo no tiene jsdom (entorno `node`): se usa `renderToStaticMarkup` con
 * `apiClient` simulado, funciones puras y lectura de fuentes, como en el 105.
 *
 * ── Contrato ────────────────────────────────────────────────────────────────
 * `lib/dashboard/chartTooltip.ts`
 *   - `CHART_TOOLTIP_STYLES: { contentStyle, labelStyle, itemStyle }`
 *   - `CHART_TOOLTIP_CURSOR: { fill, fillOpacity }`
 *   - `likertTooltipEntry(dataKey, options): [valor, nombre] | null`
 *   - `quartileTooltipEntry(q1, q3): [valor, nombre]`
 * `lib/dashboard/chartAxis.ts`
 *   - `chartAxisTick(fontSize): { fontSize, fill }`
 *   - `CHART_AXIS_LINE: { stroke }`
 * `lib/dashboard/overviewState.ts`
 *   - `resolveOverviewState(data): { kind: "empty" | "suppressed" | "charts"; charts }`
 * `app/(dashboard)/components/charts/ChartTooltip.tsx`
 *   - Único archivo que importa `Tooltip` de `recharts`.
 */
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import type { ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type {
  AggregationOption,
  DashboardFilters,
  ServedChart,
  ServedChartsResponse,
} from "@/app/(dashboard)/types";
import { chartsToCsv } from "./csv";
import { SUPPRESSED_TOOLTIP_LABEL } from "./suppressedOption";

const get = vi.hoisted(() => vi.fn());
vi.mock("@/lib/apiClient", () => ({
  apiClient: { get: (...args: unknown[]) => get(...args) },
}));

// ── Utilidades ──────────────────────────────────────────────────────────────

const ROOT = resolve(__dirname, "../..");
const COMPONENTS = "app/(dashboard)/components";
const CHARTS = `${COMPONENTS}/charts`;

const source = (rel: string) => readFileSync(resolve(ROOT, rel), "utf8");

/** Fuente sin comentarios: un comentario histórico no cuenta como uso. */
const code = (rel: string) =>
  source(rel)
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|\s)\/\/.*$/gm, "$1");

async function load<T>(rel: string): Promise<T> {
  const specifier = resolve(ROOT, rel);
  return (await import(/* @vite-ignore */ specifier)) as T;
}

function walk(dir: string): string[] {
  const abs = resolve(ROOT, dir);
  return readdirSync(abs).flatMap((name) => {
    const path = join(abs, name);
    const rel = relative(ROOT, path);
    if (statSync(path).isDirectory()) return walk(rel);
    return /\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name) ? [rel] : [];
  });
}

const SOURCES = ["app", "components", "lib", "services", "store"].flatMap(walk);

/** Valor hexadecimal de un token en claro (`:root`) y en oscuro (`.dark`). */
function token(name: string): { light: string; dark: string } {
  const css = source("app/globals.css");
  const valueIn = (selector: string) => {
    const start = css.indexOf(`${selector} {`);
    const block = css.slice(start, css.indexOf("\n}", start));
    const match = block.match(new RegExp(`${name}:\\s*(#[0-9a-fA-F]{6})`));
    if (!match) throw new Error(`Token ${name} no definido en ${selector}`);
    return match[1];
  };
  return { light: valueIn(":root"), dark: valueIn(".dark") };
}

/** `"var(--x)"` → valores de `--x` por tema; falla si no es un token. */
function resolveVar(value: unknown) {
  const name = String(value).match(/^var\((--[\w-]+)\)$/)?.[1];
  if (!name) throw new Error(`Se esperaba un token var(--…), llegó: ${String(value)}`);
  return token(name);
}

function contrast(a: string, b: string): number {
  const luminance = (hex: string) => {
    const [r, g, bl] = [1, 3, 5].map((i) => {
      const c = parseInt(hex.slice(i, i + 2), 16) / 255;
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

const AA_TEXT = 4.5;

// ── Contrato tipado ─────────────────────────────────────────────────────────

type Style = Record<string, unknown>;

interface ChartTooltipModule {
  CHART_TOOLTIP_STYLES: { contentStyle: Style; labelStyle: Style; itemStyle: Style };
  CHART_TOOLTIP_CURSOR: { fill: string; fillOpacity: number };
  likertTooltipEntry: (
    dataKey: string,
    options: AggregationOption[],
  ) => [string, string] | null;
  quartileTooltipEntry: (q1: number, q3: number) => [string, string];
}

interface ChartAxisModule {
  chartAxisTick: (fontSize: number) => { fontSize: number; fill: string };
  CHART_AXIS_LINE: { stroke: string };
}

interface OverviewStateModule {
  resolveOverviewState: (data: ServedChartsResponse | null) => {
    kind: "empty" | "suppressed" | "charts";
    charts: ServedChart[];
  };
}

const loadTooltip = () => load<ChartTooltipModule>("lib/dashboard/chartTooltip.ts");
const loadAxis = () => load<ChartAxisModule>("lib/dashboard/chartAxis.ts");
const loadState = () => load<OverviewStateModule>("lib/dashboard/overviewState.ts");

// ── Datos ───────────────────────────────────────────────────────────────────

const option = (
  optionId: string,
  text: string,
  percentage: number | null,
): AggregationOption => ({
  optionId,
  text,
  count: percentage === null ? null : Math.round(percentage),
  percentage,
  value: null,
  suppressed: percentage === null,
});

function chart(
  title: string,
  sourceKind: ServedChart["sourceKind"],
  options = [option("a", "Opción A", 60), option("b", "Opción B", null)],
): ServedChart {
  return {
    chartId: `id-${title}`,
    title,
    subtitle: null,
    sourceKind,
    questionType: sourceKind === "questions" ? "single_choice" : null,
    chartKind: "horizontal-bars",
    combineMode: "merge",
    layout: "normal",
    audience: "public",
    settings: {},
    suppressed: false,
    answeredCount: 100,
    instrumentNames: [],
    series: [
      {
        seriesKey: "s1",
        label: title,
        answeredCount: 100,
        suppressed: false,
        aggregation: { type: "single_choice", options },
      },
    ],
  };
}

const QUESTION_A = chart("Gráfico pregunta A", "questions");
const METRIC = chart("Gráfico métrica", "entity_metric");
const QUESTION_B = chart("Gráfico pregunta B", "questions");

const response = (
  charts: ServedChart[],
  suppressed = false,
): ServedChartsResponse => ({
  category: { code: "OVERVIEW", name: "Resumen general" },
  totalCount: suppressed ? null : 100,
  suppressed,
  charts,
});

/** Respuesta de los endpoints antiguos, para que la vista actual no se caiga. */
const LEGACY_OVERVIEW = {
  totalCount: 100,
  suppressed: false,
  byActorType: [],
  byCrop: [{ id: "c1", name: "Café", count: 50 }],
  byDepartment: [],
  age: null,
  experienceYears: null,
};
const LEGACY_DIGITAL_DEMAND = {
  suppressed: false,
  acceptanceIndex: null,
  likertRanking: [],
  indexByCut: { age: [], education: [], connectivity: [] },
  barriersRadar: { b1: null, b2: null, b3: null },
  adoptionBarriers: [],
  institutionTrust: [],
  digitalSkills: [],
  platforms: [],
  preferredChannel: [],
};

/** Renderiza el Resumen con `/charts` respondiendo `served` (o 404 si es `null`). */
async function renderOverview(served: ServedChartsResponse | null) {
  get.mockImplementation(async (url: string) => {
    if (url.includes("/dashboard/overview")) return LEGACY_OVERVIEW;
    if (url.includes("/dashboard/digital-demand")) return LEGACY_DIGITAL_DEMAND;
    if (url.includes("/dashboard/charts")) {
      if (served) return served;
      throw Object.assign(new Error("Categoría no encontrada."), { status: 404 });
    }
    throw new Error(`Petición inesperada: ${url}`);
  });
  const { default: OverviewView } = await load<{
    default: (props: { filters: DashboardFilters }) => Promise<ReactElement>;
  }>(`${COMPONENTS}/OverviewView.tsx`);
  const html = renderToStaticMarkup(await OverviewView({ filters: {} }));
  return { html, urls: get.mock.calls.map(([url]) => String(url)) };
}

beforeEach(() => {
  get.mockReset();
});

// ─────────────────────────────────────────────────────────────────────────────

describe("Spec 120 — C1: el Resumen solo tiene gráficos del constructor", () => {
  it("C1 — consulta únicamente los gráficos de OVERVIEW", async () => {
    const { urls } = await renderOverview(response([QUESTION_A]));
    expect(urls).toHaveLength(1);
    expect(urls[0]).toContain("/api/dashboard/charts");
    expect(urls[0]).toContain("categoryId=OVERVIEW");
  });

  it("C1 — no dibuja los bloques fijos retirados", async () => {
    const { html } = await renderOverview(response([QUESTION_A]));
    expect(html).toContain("Gráfico pregunta A");
    for (const title of [
      "Distribución por cultivo",
      "Rango de edad",
      "Demanda digital",
      "Índice demanda",
    ]) {
      expect(html).not.toContain(title);
    }
  });

  it("C1 — regresión: conserva el orden del constructor", async () => {
    const { html } = await renderOverview(response([QUESTION_B, METRIC, QUESTION_A]));
    const positions = [QUESTION_B, METRIC, QUESTION_A].map((c) => html.indexOf(`>${c.title}<`));
    expect(positions.every((p) => p >= 0)).toBe(true);
    expect(positions).toEqual(positions.toSorted((a, b) => a - b));
  });
});

describe("Spec 120 — C2: estados vacío y suprimido del Resumen", () => {
  it("C2 — resolveOverviewState: sin respuesta (404) o sin gráficos es «empty»", async () => {
    const { resolveOverviewState } = await loadState();
    expect(resolveOverviewState(null)).toEqual({ kind: "empty", charts: [] });
    expect(resolveOverviewState(response([]))).toEqual({ kind: "empty", charts: [] });
  });

  it("C2 — resolveOverviewState: suprimido deja solo las métricas de entidad, en su orden", async () => {
    const { resolveOverviewState } = await loadState();
    const second = chart("Otra métrica", "entity_metric");
    expect(resolveOverviewState(response([second, QUESTION_A, METRIC], true))).toEqual({
      kind: "suppressed",
      charts: [second, METRIC],
    });
  });

  it("C2 — resolveOverviewState: suprimido sin métricas sigue siendo «suppressed», no «empty»", async () => {
    const { resolveOverviewState } = await loadState();
    for (const charts of [[], [QUESTION_A]]) {
      expect(resolveOverviewState(response(charts, true))).toEqual({
        kind: "suppressed",
        charts: [],
      });
    }
  });

  it("C2 — resolveOverviewState: con muestra y gráficos devuelve todos en su orden", async () => {
    const { resolveOverviewState } = await loadState();
    expect(resolveOverviewState(response([QUESTION_B, METRIC, QUESTION_A]))).toEqual({
      kind: "charts",
      charts: [QUESTION_B, METRIC, QUESTION_A],
    });
  });

  it("C2 — la vista suprimida muestra el aviso y solo la métrica de entidad", async () => {
    const { html } = await renderOverview(response([QUESTION_A, METRIC], true));
    expect(html).toMatch(/insuficiente/i);
    expect(html).toContain("Gráfico métrica");
    expect(html).not.toContain("Gráfico pregunta A");
  });

  it.each([
    ["404", null],
    ["sin gráficos", response([])],
  ])("C2 — la vista vacía (%s) muestra el mensaje del Resumen", async (_case, served) => {
    const { html } = await renderOverview(served);
    expect(html).toContain("El resumen general todavía no tiene gráficos publicados.");
  });
});

describe("Spec 120 — C3: C14 es una categoría normal", () => {
  it("C3 — la página no desvía C14 a una vista propia", () => {
    const src = code("app/(dashboard)/dashboard/page.tsx");
    expect(src).not.toMatch(/["']C14["']/);
    expect(src).not.toContain("DigitalDemandView");
    expect(src).toContain("<CategoryView");
  });

  it("C3 — la barra lateral no la marca con ★", () => {
    const src = code(`${COMPONENTS}/DashboardSidebar.tsx`);
    expect(src).not.toMatch(/["']C14["']/);
    expect(src).not.toContain("★");
  });
});

describe("Spec 120 — C5: CSV del Resumen", () => {
  it("C5 — la exportación no usa los KPIs", () => {
    const src = code(`${COMPONENTS}/GlobalFilterBar.tsx`);
    expect(src).not.toMatch(/\b(fetchKpis|kpisToCsv)\b/);
    expect(src).toContain("chartsToCsv(");
  });

  it("C5 — regresión: el CSV trae un gráfico por fila y respeta la supresión", () => {
    const rows = chartsToCsv([QUESTION_A, METRIC]).split("\n");
    expect(rows).toHaveLength(3);
    expect(rows[1]).toContain("Gráfico pregunta A");
    expect(rows[1]).toContain("Opción A (60%)");
    expect(rows[1]).toContain("Opción B (oculto por privacidad)");
    expect(rows[2]).toContain("Gráfico métrica");
  });
});

describe("Spec 120 — C6: un único tooltip para los gráficos de Recharts", () => {
  const importsRechartsTooltip = (rel: string) =>
    [...code(rel).matchAll(/import\s*\{([^}]*)\}\s*from\s*["']recharts["']/g)].some((m) =>
      /\bTooltip\b/.test(m[1]),
    );

  it("C6 — solo ChartTooltip importa Tooltip de recharts", () => {
    expect(SOURCES.filter(importsRechartsTooltip)).toEqual([`${CHARTS}/ChartTooltip.tsx`]);
  });

  it("C6 — ChartTooltip aplica los estilos y el cursor compartidos", () => {
    expect(existsSync(resolve(ROOT, `${CHARTS}/ChartTooltip.tsx`))).toBe(true);
    const src = code(`${CHARTS}/ChartTooltip.tsx`);
    expect(src).toContain("CHART_TOOLTIP_STYLES");
    expect(src).toContain("CHART_TOOLTIP_CURSOR");
  });

  it.each([
    ["NumericChart", 2],
    ["LikertChart", 1],
    ["DonutChart", 1],
    ["YesNoChart", 1],
    ["HorizontalBarChart", 1],
    ["NumericWithUnitChart", 1],
    ["ComplianceChart", 1],
  ])("C6 — %s usa ChartTooltip (%i)", (name, uses) => {
    expect(code(`${CHARTS}/${name}.tsx`).match(/<ChartTooltip\b/g) ?? []).toHaveLength(uses);
  });

  it("C6 — regresión: la vista previa del constructor dibuja con la misma fábrica", () => {
    expect(code("components/admin/dashboard-builder/ChartPreview.tsx")).toContain(
      "<ServedChartFactory",
    );
  });
});

describe("Spec 120 — C7: contraste del tooltip en ambos temas", () => {
  it("C7 — fondo, borde y texto salen de los tokens del contrato, sin hexadecimales", async () => {
    const { CHART_TOOLTIP_STYLES: styles } = await loadTooltip();
    expect(styles.contentStyle.backgroundColor).toBe("var(--surface-elevated)");
    expect(styles.contentStyle.border).toContain("var(--border-strong)");
    for (const style of [styles.contentStyle, styles.labelStyle, styles.itemStyle]) {
      expect(style.color).toBe("var(--text-primary)");
    }
    expect(JSON.stringify(styles)).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
  });

  it("C7 — texto primario y secundario ≥ 4,5:1 sobre el fondo, en claro y en oscuro", async () => {
    const { CHART_TOOLTIP_STYLES: styles } = await loadTooltip();
    const background = resolveVar(styles.contentStyle.backgroundColor);
    for (const text of [resolveVar(styles.itemStyle.color), token("--text-muted")]) {
      expect(contrast(text.light, background.light)).toBeGreaterThanOrEqual(AA_TEXT);
      expect(contrast(text.dark, background.dark)).toBeGreaterThanOrEqual(AA_TEXT);
    }
  });

  it("C7 — en oscuro el fondo se distingue del de la tarjeta", async () => {
    const { CHART_TOOLTIP_STYLES: styles } = await loadTooltip();
    expect(resolveVar(styles.contentStyle.backgroundColor).dark).not.toBe(
      token("--surface").dark,
    );
  });

  it("C7 — el texto parte línea y el ancho está limitado", async () => {
    const { CHART_TOOLTIP_STYLES: styles } = await loadTooltip();
    expect(styles.contentStyle.whiteSpace).toBe("normal");
    expect(styles.contentStyle.maxWidth).toBeTruthy();
  });

  it("C7 — el cursor es un token translúcido", async () => {
    const { CHART_TOOLTIP_CURSOR: cursor } = await loadTooltip();
    expect(cursor.fill).toBe("var(--border)");
    expect(cursor.fillOpacity).toBeGreaterThan(0);
    expect(cursor.fillOpacity).toBeLessThan(1);
  });
});

describe("Spec 120 — C8: contenido de los tooltips Likert y de cuartiles", () => {
  const OPTIONS = [
    option("uuid-1", "En desacuerdo", 20),
    option("uuid-2", "Neutral", 12.5),
    option("uuid-3", "De acuerdo", null),
  ];

  it("C8 — un nivel muestra su texto y su porcentaje, nunca el id", async () => {
    const { likertTooltipEntry } = await loadTooltip();
    expect(likertTooltipEntry("uuid-1", OPTIONS)).toEqual(["20.0%", "En desacuerdo"]);
  });

  it("C8 — el neutro sale en una sola fila con el porcentaje completo", async () => {
    const { likertTooltipEntry } = await loadTooltip();
    expect(likertTooltipEntry("uuid-2_neg", OPTIONS)).toBeNull();
    expect(likertTooltipEntry("uuid-2_pos", OPTIONS)).toEqual(["12.5%", "Neutral"]);
  });

  it("C8 — una celda suprimida muestra el mensaje de privacidad", async () => {
    const { likertTooltipEntry } = await loadTooltip();
    expect(likertTooltipEntry("uuid-3", OPTIONS)).toEqual([
      SUPPRESSED_TOOLTIP_LABEL,
      "De acuerdo",
    ]);
  });

  it("C8 — una clave desconocida no genera fila", async () => {
    const { likertTooltipEntry } = await loadTooltip();
    expect(likertTooltipEntry("otra", OPTIONS)).toBeNull();
  });

  it("C8 — los cuartiles se rotulan «Q1 a Q3»", async () => {
    const { quartileTooltipEntry } = await loadTooltip();
    expect(quartileTooltipEntry(3, 8)).toEqual(["3 – 8", "Q1 a Q3"]);
  });

  it("C8 — los gráficos usan esas funciones", () => {
    expect(code(`${CHARTS}/LikertChart.tsx`)).toContain("likertTooltipEntry(");
    expect(code(`${CHARTS}/NumericChart.tsx`)).toContain("quartileTooltipEntry(");
  });
});

describe("Spec 120 — C9: misma superficie en los tooltips propios", () => {
  it.each([`${CHARTS}/DepartmentMap.tsx`, `${COMPONENTS}/HarvestCalendar.tsx`])(
    "C9 — %s usa CHART_TOOLTIP_STYLES",
    (file) => {
      const src = code(file);
      expect(src).toContain("CHART_TOOLTIP_STYLES");
      expect(src).not.toContain("bg-surface/95");
    },
  );
});

describe("Spec 120 — C10: código retirado", () => {
  it.each([
    "DigitalDemandView",
    "CropDonut",
    "CropChips",
    "RadarBarriers",
    "EmptyStateCard",
    "KpiCard",
    "aggregate/RespondentProfile",
    "aggregate/YesNoBatteryChart",
    "aggregate/FocalizationChart",
    "aggregate/LikertBatteryChart",
  ])("C10 — no existe %s.tsx", (name) => {
    expect(existsSync(resolve(ROOT, `${COMPONENTS}/${name}.tsx`))).toBe(false);
  });

  it.each([
    "fetchDashboardOverview",
    "fetchDigitalDemand",
    "fetchKpis",
    "fetchDashboardAnalytics",
    "fetchCategories",
    "fetchDepartmentCounts",
    "fetchPublicInstruments",
    "questionsToCsv",
    "kpisToCsv",
    "AGE_RANGE_BUCKETS",
    "DashboardOverview",
    "DashboardDigitalDemand",
    "DashboardKpi",
    "DashboardDepartmentCount",
  ])("C10 — nadie declara ni usa %s", (identifier) => {
    const pattern = new RegExp(`\\b${identifier}\\b`);
    expect(SOURCES.filter((f) => pattern.test(code(f)))).toEqual([]);
  });

  it("C10 — ChartsGrid y LikertDivergingMatrix pierden sus props sin uso", () => {
    expect(code(`${COMPONENTS}/ChartsGrid.tsx`)).not.toMatch(/\bleading(After)?\b/);
    expect(code(`${COMPONENTS}/LikertDivergingMatrix.tsx`)).not.toMatch(/\blimit\b/);
  });

  it("C10 — regresión: se conserva lo que usa ServedChartFactory", () => {
    const factory = code(`${COMPONENTS}/ServedChartFactory.tsx`);
    for (const name of [
      "LikertDivergingMatrix",
      "IndexBars",
      "OptionBars",
      "SuppressedDataCard",
    ]) {
      expect(existsSync(resolve(ROOT, `${COMPONENTS}/${name}.tsx`))).toBe(true);
      expect(factory).toContain(`<${name}`);
    }
  });
});

describe("Spec 120 — C13: etiquetas de los ejes legibles en ambos temas", () => {
  /** Ejes visibles (sin `hide`) de un gráfico, como texto JSX. */
  const visibleAxes = (rel: string) =>
    [...code(rel).matchAll(/<[XY]Axis\b[\s\S]*?\/>/g)]
      .map((m) => m[0])
      .filter((axis) => !/\bhide\b/.test(axis));

  const AXIS_FILES = walk(CHARTS).filter((f) => visibleAxes(f).length > 0);

  it("C13 — chartAxisTick devuelve el tamaño pedido con el token de texto secundario", async () => {
    const { chartAxisTick } = await loadAxis();
    expect(chartAxisTick(9)).toEqual({ fontSize: 9, fill: "var(--text-muted)" });
    expect(chartAxisTick(11)).toEqual({ fontSize: 11, fill: "var(--text-muted)" });
  });

  it("C13 — la etiqueta tiene ≥ 4,5:1 sobre la tarjeta, en claro y en oscuro", async () => {
    const { chartAxisTick } = await loadAxis();
    const text = resolveVar(chartAxisTick(9).fill);
    const card = token("--surface");
    expect(contrast(text.light, card.light)).toBeGreaterThanOrEqual(AA_TEXT);
    expect(contrast(text.dark, card.dark)).toBeGreaterThanOrEqual(AA_TEXT);
  });

  it("C13 — la línea del eje usa un token", async () => {
    const { CHART_AXIS_LINE } = await loadAxis();
    expect(CHART_AXIS_LINE).toEqual({ stroke: "var(--border-strong)" });
  });

  it("C13 — todo eje visible usa chartAxisTick (o el tick propio de HorizontalBarChart)", () => {
    expect(AXIS_FILES.length).toBeGreaterThanOrEqual(4);
    const offenders = AXIS_FILES.flatMap((f) =>
      visibleAxes(f)
        .filter((axis) => !/tick=\{(chartAxisTick\(|CategoryTick\})/.test(axis))
        .map(() => f),
    );
    expect(offenders).toEqual([]);
  });

  it("C13 — todo eje visible oculta su línea y sus marcas o las pinta con CHART_AXIS_LINE", () => {
    const offenders = AXIS_FILES.flatMap((f) =>
      visibleAxes(f)
        .filter((axis) =>
          ["axisLine", "tickLine"].some(
            (prop) => !new RegExp(`${prop}=\\{(false|CHART_AXIS_LINE)\\}`).test(axis),
          ),
        )
        .map(() => f),
    );
    expect(offenders).toEqual([]);
  });
});
