/**
 * e2e-105 — Spec 105 «Accesibilidad y modernización web del frontend».
 * `spec/105_accesibilidad_web_frontend.md` (raíz del ecosistema). Cubre los
 * criterios verificables de forma estática: C1, C2, C4–C15.
 *
 * Escrito junto con el spec, antes de la implementación: arranca EN ROJO,
 * salvo el bloque C15 (refactor de la Fase 0, ya hecho), que arranca en verde
 * y queda como regresión. El comportamiento en el navegador (Esc, foco,
 * lector de pantalla, modo oscuro real, ancho de móvil) se valida en la ronda
 * manual `docs/testing/test-105-accesibilidad-web-frontend.md`.
 *
 * El repo no tiene jsdom ni Testing Library (entorno `node`): se usa
 * `react-dom/server` (`renderToStaticMarkup`) para los componentes y lectura
 * de fuentes y CSS para el resto, como en los e2e anteriores.
 *
 * ── Contrato tras el spec 105 ───────────────────────────────────────────────
 * `components/ui/Dialog.tsx`
 *   - `export function Dialog(props: { open: boolean; onClose: () => void;
 *       title: ReactNode; description?: ReactNode;
 *       closedBy?: "any" | "closerequest" | "none"; children?: ReactNode })`
 *   - Renderiza un `<dialog>` nativo nombrado con `aria-labelledby` (id de
 *     `useId()`) que apunta a su título. Sin `role="dialog"` ni `aria-modal`.
 *   - Abre con `showModal()` y cierra con `close()`; si usa `closedby`, trae
 *     el fallback de light dismiss para navegadores sin soporte.
 * `components/instrument-editor/ConfirmDialog.tsx`
 *   - Usa el `<dialog>` base. `autofocus` en «Cancelar» si es destructivo; en
 *     la acción principal si no lo es.
 * `lib/forms/focusFirstInvalid.ts`
 *   - `export function focusFirstInvalid(form): boolean` — enfoca el primer
 *     control con `aria-invalid="true"`; devuelve si enfocó algo.
 * `app/globals.css`
 *   - `color-scheme` en `:root` (light) y `.dark` (dark); token
 *     `--danger-foreground`; reglas `dialog:modal` / `dialog::backdrop` con
 *     `overscroll-behavior: contain`; sin la regla global
 *     `animation-duration: 0.01ms`; marquesina solo con
 *     `prefers-reduced-motion: no-preference`.
 */
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { createElement, type ComponentType } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

const ROOT = resolve(__dirname, "..");
const source = (rel: string) => readFileSync(resolve(ROOT, rel), "utf8");

function walk(dir: string): string[] {
  const abs = resolve(ROOT, dir);
  return readdirSync(abs).flatMap((name) => {
    const p = join(abs, name);
    if (statSync(p).isDirectory()) return walk(relative(ROOT, p));
    return /\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name)
      ? [relative(ROOT, p)]
      : [];
  });
}

const UI_FILES = [...walk("app"), ...walk("components")].filter((f) =>
  f.endsWith(".tsx"),
);

async function load<T>(rel: string): Promise<T> {
  const specifier = resolve(ROOT, rel);
  return (await import(/* @vite-ignore */ specifier)) as T;
}

/** Bloque `selector { … }` de primer nivel en globals.css. */
function cssBlock(css: string, selector: string): string {
  const start = css.indexOf(`${selector} {`);
  if (start === -1) return "";
  const end = css.indexOf("\n}", start);
  return css.slice(start, end);
}

function tokens(block: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of block.matchAll(/(--[\w-]+):\s*(#[0-9a-fA-F]{6})\s*;/g)) {
    out[m[1]] = m[2].toLowerCase();
  }
  return out;
}

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

/** Cadenas literales de clases (comillas dobles, simples o backticks). */
function classStrings(src: string): string[] {
  return [...src.matchAll(/(["'`])([^"'`\n]{0,400})\1/g)].map((m) => m[2]);
}

interface DialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
}

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  description: string;
  onConfirm: () => void;
  onCancel: () => void;
  confirmLabel?: string;
  destructive?: boolean;
}

/** Los 17 modales que hoy son overlays `fixed inset-0` (informe 92, A1). */
const MODAL_FILES = [
  "app/(admin)/admin/farmers/[id]/DeleteFarmerDialog.tsx",
  "app/(admin)/admin/farmers/[id]/DiscrepanciesPanel.tsx",
  "app/(admin)/admin/public-submissions/[id]/page.tsx",
  "app/(instrument)/productores/[id]/page.tsx",
  "components/admin/consents/RevokeConsentModal.tsx",
  "components/admin/production-units/SelectionDialog.tsx",
  "components/admin/public-submissions/CollisionResolutionDialog.tsx",
  "components/admin/requests/NewRequestModal.tsx",
  "components/admin/requests/RequestDetailModal.tsx",
  "components/admin/requests/ResolveConfirmDialog.tsx",
  "components/consents/ConsentModal.tsx",
  "components/farmers/DocumentCollisionDialog.tsx",
  "components/farmers/DuplicateDialog.tsx",
  "components/instrument-editor/ConfirmDialog.tsx",
  "components/instrument-editor/CopyQuestionDialog.tsx",
  "components/instrument-editor/DuplicateInstrumentDialog.tsx",
  "components/instrument/InstrumentQuestionFlow.tsx",
];

// ─────────────────────────────────────────────────────────────────────────────

describe("Spec 105 — C1: componente base de diálogo sobre <dialog>", () => {
  it("existe components/ui/Dialog.tsx", () => {
    expect(existsSync(resolve(ROOT, "components/ui/Dialog.tsx"))).toBe(true);
  });

  it("renderiza un <dialog> nativo nombrado por su título, sin ARIA redundante", async () => {
    const { Dialog } = await load<{ Dialog: ComponentType<DialogProps> }>(
      "components/ui/Dialog.tsx",
    );
    const html = renderToStaticMarkup(
      createElement(Dialog, {
        open: true,
        onClose: () => {},
        title: "Título de prueba",
      }),
    );
    expect(html).toMatch(/^<dialog\b/);
    const labelledBy = html.match(/aria-labelledby="([^"]+)"/)?.[1];
    expect(labelledBy).toBeTruthy();
    expect(html).toMatch(
      new RegExp(`id="${labelledBy}"[^>]*>[^<]*Título de prueba`),
    );
    expect(html).not.toContain('role="dialog"');
    expect(html).not.toContain("aria-modal");
  });

  it("abre con showModal(), cierra con close() y trae fallback de closedby", () => {
    const src = source("components/ui/Dialog.tsx");
    expect(src).toContain(".showModal(");
    expect(src).toContain(".close(");
    if (/closedby/i.test(src)) {
      // closedby es Limited availability: hace falta el fallback de la guía.
      expect(src).toMatch(/["']closedBy["']\s+in\s+HTMLDialogElement\.prototype/);
    }
  });
});

describe("Spec 105 — C2: no quedan overlays modales hechos a mano", () => {
  it("ningún componente fuera del menú móvil usa un overlay fixed inset-0", () => {
    const offenders = UI_FILES.filter(
      (f) =>
        f !== "components/navbar/Navbar.tsx" &&
        /\bfixed inset-0\b/.test(source(f)),
    );
    expect(offenders).toEqual([]);
  });

  it("los 17 modales del informe 92 usan <dialog> o el componente base", () => {
    const missing = MODAL_FILES.filter(
      (f) => !/<dialog\b|<Dialog\b|<ConfirmDialog\b/.test(source(f)),
    );
    expect(missing).toEqual([]);
  });
});

describe("Spec 105 — C4: foco inicial y nombre del diálogo de confirmación", () => {
  async function renderConfirm(destructive: boolean) {
    const mod = await load<{ default: ComponentType<ConfirmDialogProps> }>(
      "components/instrument-editor/ConfirmDialog.tsx",
    );
    return renderToStaticMarkup(
      createElement(mod.default, {
        open: true,
        title: "Eliminar sección",
        description: "Esta acción no se puede deshacer.",
        onConfirm: () => {},
        onCancel: () => {},
        confirmLabel: "Eliminar",
        destructive,
      }),
    );
  }

  it("es un <dialog> nombrado por su título", async () => {
    const html = await renderConfirm(true);
    expect(html).toContain("<dialog");
    const labelledBy = html.match(/aria-labelledby="([^"]+)"/)?.[1];
    expect(labelledBy).toBeTruthy();
    expect(html).toMatch(new RegExp(`id="${labelledBy}"[^>]*>Eliminar sección`));
  });

  it("si es destructivo, el foco inicial va a «Cancelar»", async () => {
    const html = await renderConfirm(true);
    expect(html).toMatch(/<button(?=[^>]*\bautofocus\b)[^>]*>\s*Cancelar/);
    expect(html).not.toMatch(/<button(?=[^>]*\bautofocus\b)[^>]*>\s*Eliminar/);
  });

  it("si no es destructivo, el foco inicial va a la acción principal", async () => {
    const html = await renderConfirm(false);
    expect(html).toMatch(/<button(?=[^>]*\bautofocus\b)[^>]*>\s*Eliminar/);
  });
});

describe("Spec 105 — C5: la página no se desplaza bajo un modal", () => {
  it("globals.css contiene overscroll-behavior en dialog:modal y ::backdrop", () => {
    const css = source("app/globals.css");
    expect(css).toMatch(/dialog:modal\s*\{[^}]*overscroll-behavior:\s*contain/);
    expect(css).toMatch(
      /dialog::backdrop\s*\{(?=[^}]*overflow:\s*hidden)(?=[^}]*overscroll-behavior:\s*contain)[^}]*\}/,
    );
  });
});

describe("Spec 105 — C6: cada <label> está asociado a su control", () => {
  it("no hay <label> sin htmlFor que tampoco envuelva su control", () => {
    const offenders: string[] = [];
    for (const f of UI_FILES) {
      const src = source(f);
      for (const m of src.matchAll(/<label\b([^>]*)>([\s\S]*?)<\/label>/g)) {
        if (/htmlFor=/.test(m[1])) continue;
        if (/<(input|select|textarea)\b/i.test(m[2])) continue;
        offenders.push(`${f}:${src.slice(0, m.index).split("\n").length}`);
      }
    }
    expect(offenders).toEqual([]);
  });

  it("todo htmlFor literal apunta a un id que existe en el mismo archivo", () => {
    const broken: string[] = [];
    for (const f of UI_FILES) {
      const src = source(f);
      for (const m of src.matchAll(/htmlFor="([^"]+)"/g)) {
        if (!src.includes(`id="${m[1]}"`)) broken.push(`${f} → ${m[1]}`);
      }
    }
    expect(broken).toEqual([]);
  });
});

describe("Spec 105 — C7: los filtros tienen nombre accesible", () => {
  const FILTER_FILES = [
    "app/(admin)/admin/public-submissions/page.tsx",
    "app/(admin)/admin/consents/page.tsx",
    "components/instrument-editor/InstrumentsTable.tsx",
  ];

  it.each(FILTER_FILES)("%s: cada <select>/<input> visible tiene nombre", (f) => {
    const src = source(f);
    const unnamed = [...src.matchAll(/<(select|input)\b([^>]*)>/g)]
      .filter((m) => !/type="hidden"/.test(m[2]))
      .filter((m) => {
        if (/aria-label(ledby)?=/.test(m[2])) return false;
        const id = m[2].match(/\bid=(?:"([^"]+)"|\{([^}]+)\})/);
        if (!id) return true;
        return id[1]
          ? !src.includes(`htmlFor="${id[1]}"`)
          : !src.includes(`htmlFor={${id[2]}}`);
      });
    expect(unnamed.map((m) => m[0].slice(0, 60))).toEqual([]);
  });
});

describe("Spec 105 — C8: contraste AA de los botones primario y destructivo", () => {
  const css = source("app/globals.css");
  const light = tokens(cssBlock(css, ":root"));
  const dark = tokens(cssBlock(css, ".dark"));

  it("--brand-foreground sobre --brand cumple 4,5:1 en claro y oscuro", () => {
    expect(contrast(light["--brand"], light["--brand-foreground"])).toBeGreaterThanOrEqual(4.5);
    expect(contrast(dark["--brand"], dark["--brand-foreground"])).toBeGreaterThanOrEqual(4.5);
  });

  it("existe --danger-foreground y cumple 4,5:1 sobre --danger-fg en ambos modos", () => {
    expect(light["--danger-foreground"]).toBeTruthy();
    expect(dark["--danger-foreground"]).toBeTruthy();
    expect(contrast(light["--danger-fg"], light["--danger-foreground"])).toBeGreaterThanOrEqual(4.5);
    expect(contrast(dark["--danger-fg"], dark["--danger-foreground"])).toBeGreaterThanOrEqual(4.5);
  });

  it("ningún botón pinta text-white sobre bg-[var(--brand)] o bg-[var(--danger-fg)]", () => {
    const offenders: string[] = [];
    for (const f of UI_FILES) {
      const src = source(f);
      for (const cls of classStrings(src)) {
        if (
          /\btext-white\b/.test(cls) &&
          /\bbg-\[var\(--(brand|danger-fg)\)\]/.test(cls)
        ) {
          offenders.push(`${f}: ${cls.slice(0, 60)}`);
        }
      }
      // ConfirmDialog arma la clase con una plantilla: text-white + ramas brand/danger.
      if (
        /text-white[^`]*\$\{[^}]*bg-\[var\(--(brand|danger-fg)\)\]/.test(src)
      ) {
        offenders.push(`${f}: plantilla con text-white`);
      }
    }
    expect(offenders).toEqual([]);
  });
});

describe("Spec 105 — C9: color-scheme para los controles nativos", () => {
  const css = source("app/globals.css");

  it(":root declara color-scheme: light y .dark declara color-scheme: dark", () => {
    expect(cssBlock(css, ":root")).toMatch(/color-scheme:\s*light\s*;/);
    expect(cssBlock(css, ".dark")).toMatch(/color-scheme:\s*dark\s*;/);
  });

  it("el layout declara los dos esquemas antes del primer render", () => {
    const layout = source("app/layout.tsx");
    expect(layout).toMatch(
      /colorScheme:\s*["']light dark["']|name="color-scheme"\s+content="light dark"/,
    );
  });
});

describe("Spec 105 — C10: errores asociados a su campo", () => {
  const FORMS = [
    "components/auth/LoginForm.tsx",
    "components/auth/RegisterForm.tsx",
    "components/auth/ChangePasswordForm.tsx",
    "components/admin/users/UserForm.tsx",
  ];

  it.each(FORMS)("%s usa aria-invalid, aria-describedby y focusFirstInvalid", (f) => {
    const src = source(f);
    expect(src).toContain("aria-invalid");
    expect(src).toContain("aria-describedby");
    expect(src).toContain("focusFirstInvalid");
  });

  it("focusFirstInvalid enfoca el primer campo con aria-invalid", async () => {
    const { focusFirstInvalid } = await load<{
      focusFirstInvalid: (form: unknown) => boolean;
    }>("lib/forms/focusFirstInvalid.ts");
    const field = { focus: vi.fn() };
    const form = {
      querySelector: vi.fn((sel: string) =>
        sel.includes("aria-invalid") ? field : null,
      ),
    };
    expect(focusFirstInvalid(form)).toBe(true);
    expect(field.focus).toHaveBeenCalledOnce();
  });

  it("focusFirstInvalid no hace nada si no hay campos inválidos", async () => {
    const { focusFirstInvalid } = await load<{
      focusFirstInvalid: (form: unknown) => boolean;
    }>("lib/forms/focusFirstInvalid.ts");
    expect(focusFirstInvalid({ querySelector: () => null })).toBe(false);
  });
});

describe("Spec 105 — C11: tablas con nombre, encabezados y scroll accesible", () => {
  const TABLE_FILES = UI_FILES.filter((f) => /<table\b/.test(source(f)));

  it("hay al menos 10 archivos con tablas (inventario del informe 92)", () => {
    expect(TABLE_FILES.length).toBeGreaterThanOrEqual(10);
  });

  it.each(TABLE_FILES)("%s: caption, scope=col y contenedor region desplazable", (f) => {
    const src = source(f);
    const tables = (src.match(/<table\b/g) ?? []).length;
    const captions = (src.match(/<caption\b/g) ?? []).length;
    expect(captions).toBeGreaterThanOrEqual(tables);
    expect(src).toContain('scope="col"');
    const region =
      (src.includes('role="region"') && src.includes("tabIndex={0}")) ||
      /<TableRegion\b/.test(src);
    expect(region).toBe(true);
  });
});

describe("Spec 105 — C12: el menú de sesión es un disclosure", () => {
  const navbar = source("components/navbar/Navbar.tsx");

  it("no declara roles de menú que no implementa", () => {
    expect(navbar).not.toContain('role="menu"');
    expect(navbar).not.toContain('role="menuitem"');
    expect(navbar).not.toContain('aria-haspopup="menu"');
  });

  it("el botón conserva aria-expanded y apunta al panel con aria-controls", () => {
    // El botón de sesión (no el del menú móvil, que ya tiene aria-controls).
    const trigger = navbar.match(
      /<button\b(?=[^>]*aria-expanded=\{isSessionMenuOpen\})[^>]*>/,
    )?.[0];
    expect(trigger).toBeTruthy();
    expect(trigger).toMatch(/aria-controls=/);
  });
});

describe("Spec 105 — C13: carrusel de logos y movimiento reducido", () => {
  const carousel = source("components/landing/logoCarousel/LogoCarousel.tsx");
  const css = source("app/globals.css");

  it("tiene un botón visible para pausar la marquesina", () => {
    expect(carousel).toMatch(/<button\b/);
    expect(carousel).toMatch(/Pausar/);
  });

  it("la segunda copia de los logos se oculta al lector de pantalla", () => {
    expect(carousel).toMatch(/aria-hidden=\{[^}]*setIndex[^}]*\}/);
  });

  it("el nombre «Entidades aliadas» está en un elemento con rol", () => {
    expect(carousel).toMatch(
      /<section\b[^>]*aria-label="Entidades aliadas"|role="region"[^>]*aria-label="Entidades aliadas"|aria-label="Entidades aliadas"[^>]*role="region"/,
    );
  });

  it("globals.css ya no anula todas las animaciones con 0.01ms", () => {
    expect(css).not.toMatch(/animation-duration:\s*0\.01ms/);
  });

  it("la marquesina solo se anima con prefers-reduced-motion: no-preference", () => {
    expect(css).toMatch(
      /@media \(prefers-reduced-motion: no-preference\)\s*\{[^@]*\.animate-marquee/,
    );
  });
});

describe("Spec 105 — C14: ningún control quita el foco sin reemplazo", () => {
  it("outline-none siempre viene con un indicador de foco alternativo", () => {
    const offenders: string[] = [];
    for (const f of UI_FILES) {
      const src = source(f);
      const hasFocusWithin = /focus-within:(ring|border|outline)/.test(src);
      for (const cls of classStrings(src)) {
        if (!/\boutline-none\b/.test(cls)) continue;
        if (/(focus|focus-visible|focus-within):(ring|border|outline(?!-none))/.test(cls)) continue;
        if (hasFocusWithin) continue;
        offenders.push(`${f}: ${cls.slice(0, 60)}`);
      }
    }
    expect(offenders).toEqual([]);
  });
});

describe("Spec 105 — C15 (Fase 0, ya hecha): copias ordenadas sin [...arr].sort()", () => {
  const REFACTORED = [
    "app/(admin)/admin/farmers/[id]/page.tsx",
    "app/(dashboard)/components/aggregate/RespondentProfile.tsx",
    "app/(dashboard)/components/OptionBars.tsx",
    "components/instrument-editor/QuestionForm.tsx",
    "components/instrument/InstrumentQuestionFlow.tsx",
    "components/landing/news/News.tsx",
    "lib/farmers/farmerFarms.ts",
  ];

  it.each(REFACTORED)("%s usa toSorted()", (f) => {
    const src = source(f);
    expect(src).not.toMatch(/\[\.\.\.[^\]]+\]\.sort\(/);
    expect(src).toContain(".toSorted(");
  });

  it("ResponsesAccordion agrupa con Map.groupBy", () => {
    expect(source("app/(admin)/admin/farmers/[id]/ResponsesAccordion.tsx")).toContain(
      "Map.groupBy(",
    );
  });
});
