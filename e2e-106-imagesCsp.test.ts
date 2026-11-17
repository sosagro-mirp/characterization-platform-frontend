import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Spec 106 — Imágenes de la landing y endurecimiento de la CSP.
 *
 * Pruebas estáticas (entorno node, sin navegador ni servidor) que codifican los
 * criterios de aceptación C1–C8 del spec (etapa A). Arrancan en rojo:
 *  - C1–C4 (imágenes) hasta la Fase 2;
 *  - C5–C8 (contrato de la CSP en `lib/security/csp.ts`) hasta la Fase 3.
 * C9 (aplicar la CSP estricta) vive en `e2e-106-cspEnforcement.test.ts` y solo
 * se exige en verde en la etapa B (Fase 6).
 * El LCP real, la consola sin violaciones y HSTS se verifican a mano
 * (`docs/testing/test-106-imagenes-landing-y-csp.md`).
 */

const ROOT = __dirname;
const read = (rel: string) => readFileSync(path.join(ROOT, rel), "utf8");

/** Bloques JSX `<Image … />` de un archivo fuente. */
function imageBlocks(source: string): string[] {
  return source.match(/<Image\b[\s\S]*?\/>/g) ?? [];
}

/** Archivos .tsx bajo `app/` y `components/`. */
function tsxFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(path.join(ROOT, dir), { withFileTypes: true })) {
    const rel = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...tsxFiles(rel));
    else if (entry.name.endsWith(".tsx")) out.push(rel);
  }
  return out;
}

/** Asset local (`/logo…`) que usa como `src` el `<Image>` del logo de un archivo. */
function logoImage(rel: string): { src: string; block: string } {
  const block = imageBlocks(read(rel)).find((b) => /src=["']\/logo/.test(b));
  if (!block) throw new Error(`No se encontró el <Image> del logo en ${rel}`);
  const src = block.match(/src=["']([^"']+)["']/)![1];
  return { src, block };
}

const MAX_LOGO_BYTES = 100 * 1024;
const MAX_LOGO_INTRINSIC_WIDTH = 400;

describe("e2e-106 — Imágenes de la landing (M3)", () => {
  it("C1 — ningún <Image> usa la prop `priority` (deprecada en Next 16.1)", () => {
    const offenders = [...tsxFiles("app"), ...tsxFiles("components")].filter((f) =>
      imageBlocks(read(f)).some((b) => /\spriority(\s|=|\/|>)/.test(b)),
    );
    expect(offenders).toEqual([]);
  });

  it("C2 — la imagen del hero (oculta en móvil) no se precarga ni pide 100vw", () => {
    const hero = read("components/landing/hero/Hero.tsx");
    expect(hero).not.toMatch(/\bpriority\b/);
    expect(hero).not.toMatch(/\bpreload\b/);
    expect(hero).not.toMatch(/100vw/);
  });

  it("C3 — el logo del navbar no se precarga ni se marca con alta prioridad", () => {
    const { block } = logoImage("components/navbar/Navbar.tsx");
    expect(block).not.toMatch(/\bpriority\b/);
    expect(block).not.toMatch(/\bpreload\b/);
    expect(block).not.toMatch(/fetchPriority=["']high["']/);
  });

  it.each(["components/navbar/Navbar.tsx", "components/footer/Footer.tsx"])(
    "C4 — el logo de %s pesa ≤ 100 KB y declara un ancho intrínseco acorde a su tamaño mostrado",
    (rel) => {
      const { src, block } = logoImage(rel);
      const bytes = statSync(path.join(ROOT, "public", src)).size;
      expect(bytes, `${src} pesa ${bytes} bytes`).toBeLessThanOrEqual(MAX_LOGO_BYTES);
      const width = Number(block.match(/width=\{(\d+)\}/)?.[1] ?? NaN);
      expect(width).toBeLessThanOrEqual(MAX_LOGO_INTRINSIC_WIDTH);
    },
  );
});

// ---------------------------------------------------------------------------
// CSP (M7)
// ---------------------------------------------------------------------------

/** Contrato que el spec 106 fija para `lib/security/csp.ts`. */
interface CspModule {
  buildContentSecurityPolicy(options: {
    nonce?: string;
    isDev: boolean;
    apiOrigin: string;
    mediaOrigin?: string;
  }): string;
  buildReportingEndpointsHeader(): string;
}

const CSP_MODULE = "@/lib/security/csp";

async function loadCspModule(): Promise<CspModule> {
  try {
    return (await import(/* @vite-ignore */ CSP_MODULE)) as CspModule;
  } catch (error) {
    throw new Error(
      `Falta lib/security/csp.ts (contrato del spec 106): ${(error as Error).message}`,
    );
  }
}

function parseCsp(csp: string): Map<string, string[]> {
  return new Map(
    csp
      .split(";")
      .map((d) => d.trim())
      .filter(Boolean)
      .map((d) => {
        const [name, ...sources] = d.split(/\s+/);
        return [name, sources] as const;
      }),
  );
}

const NONCE = "c3BlYzEwNi1ub25jZQ==";
const API_ORIGIN = "https://sosagroapi.up.railway.app";
const MEDIA_ORIGIN =
  "https://sosagro-media.0000000000000000000000000000000.r2.cloudflarestorage.com";

async function productionCsp(): Promise<Map<string, string[]>> {
  const { buildContentSecurityPolicy } = await loadCspModule();
  return parseCsp(
    buildContentSecurityPolicy({
      nonce: NONCE,
      isDev: false,
      apiOrigin: API_ORIGIN,
      mediaOrigin: MEDIA_ORIGIN,
    }),
  );
}

describe("e2e-106 — CSP estricta (M7)", () => {
  it("C5 — script-src sin 'unsafe-inline' ni 'unsafe-eval' en producción", async () => {
    const scriptSrc = (await productionCsp()).get("script-src") ?? [];
    expect(scriptSrc).not.toContain("'unsafe-inline'");
    expect(scriptSrc).not.toContain("'unsafe-eval'");
  });

  it("C5 — script-src autoriza por nonce o hash, con 'strict-dynamic' y 'report-sample'", async () => {
    const scriptSrc = (await productionCsp()).get("script-src") ?? [];
    const byNonceOrHash = scriptSrc.some(
      (s) => s === `'nonce-${NONCE}'` || /^'sha(256|384|512)-/.test(s),
    );
    expect(byNonceOrHash).toBe(true);
    expect(scriptSrc).toContain("'strict-dynamic'");
    expect(scriptSrc).toContain("'report-sample'");
  });

  it("C6 — report-to apunta a un endpoint declarado en Reporting-Endpoints", async () => {
    const { buildReportingEndpointsHeader } = await loadCspModule();
    const reportTo = (await productionCsp()).get("report-to") ?? [];
    expect(reportTo).toHaveLength(1);
    const endpoints = buildReportingEndpointsHeader();
    expect(endpoints).toMatch(new RegExp(`(^|,\\s*)${reportTo[0]}="[^"]+"`));
  });

  it("C7 — mantiene object-src, base-uri y frame-ancestors en 'none'", async () => {
    const csp = await productionCsp();
    expect(csp.get("object-src")).toEqual(["'none'"]);
    expect(csp.get("base-uri")).toEqual(["'none'"]);
    expect(csp.get("frame-ancestors")).toEqual(["'none'"]);
  });

  it("C8 — conserva los orígenes del API y de la evidencia multimedia (spec 85)", async () => {
    const csp = await productionCsp();
    expect(csp.get("connect-src")).toContain(API_ORIGIN);
    expect(csp.get("img-src")).toContain(MEDIA_ORIGIN);
    expect(csp.get("media-src")).toContain(MEDIA_ORIGIN);
    expect(csp.get("script-src")).not.toContain(MEDIA_ORIGIN);
  });
});
