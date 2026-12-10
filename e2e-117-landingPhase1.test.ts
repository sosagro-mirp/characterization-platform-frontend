import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/**
 * Spec 117 — Landing: resultados de la Fase 1, talleres, equipo y logos livianos.
 *
 * Pruebas estáticas (entorno node, sin navegador ni servidor) que codifican los
 * criterios C1–C10 del spec. Arrancan en rojo hasta las Fases 2–7.
 * C11 (claro/oscuro, teclado, lector de pantalla) y C12 (LCP) son manuales:
 * `docs/testing/test-117-landing-fase1-talleres-equipo.md`.
 */

const ROOT = __dirname;
const read = (rel: string) => readFileSync(path.join(ROOT, rel), "utf8");
const KB = 1024;

type Row = Record<string, unknown>;

async function content(): Promise<Record<string, unknown>> {
  return (await import("@/lib/landing-content")) as Record<string, unknown>;
}

function list(mod: Record<string, unknown>, name: string): Row[] {
  const value = mod[name];
  expect(Array.isArray(value), `lib/landing-content debe exportar ${name} como arreglo`).toBe(true);
  return value as Row[];
}

/** Archivos .tsx de un directorio (recursivo); [] si no existe. */
function tsxFiles(dir: string): string[] {
  const abs = path.join(ROOT, dir);
  if (!existsSync(abs)) return [];
  const out: string[] = [];
  for (const entry of readdirSync(abs, { withFileTypes: true })) {
    const rel = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...tsxFiles(rel));
    else if (entry.name.endsWith(".tsx")) out.push(rel);
  }
  return out;
}

const NEW_DIRS = [
  "components/landing/phase1",
  "components/landing/workshops",
  "components/landing/selection",
  "components/landing/team",
];

function sourceOf(dir: string): string {
  const files = tsxFiles(dir);
  expect(files.length, `${dir} debe tener componentes`).toBeGreaterThan(0);
  return files.map(read).join("\n");
}

/** Ruta pública (`/landing/...`) → archivo en `public/`. */
const publicFile = (src: string) => path.join(ROOT, "public", src.replace(/^\//, ""));

/** true si el WebP trae un chunk EXIF (o XMP). */
function webpHasMetadata(buf: Buffer): boolean {
  let offset = 12; // "RIFF" + tamaño + "WEBP"
  while (offset + 8 <= buf.length) {
    const fourcc = buf.toString("ascii", offset, offset + 4);
    if (fourcc === "EXIF" || fourcc === "XMP ") return true;
    const size = buf.readUInt32LE(offset + 4);
    offset += 8 + size + (size % 2);
  }
  return false;
}

function expectOptimizedWebp(src: string, maxKb: number) {
  expect(src, `${src} debe vivir bajo /landing/`).toMatch(/^\/landing\//);
  expect(src, `${src} debe ser WebP`).toMatch(/\.webp$/);
  const file = publicFile(src);
  expect(existsSync(file), `no existe ${file}`).toBe(true);
  const buf = readFileSync(file);
  expect(buf.toString("ascii", 0, 4) + buf.toString("ascii", 8, 12), `${src} no es un WebP válido`).toBe("RIFFWEBP");
  expect(webpHasMetadata(buf), `${src} conserva metadatos EXIF/XMP`).toBe(false);
  expect(statSync(file).size, `${src} pesa más de ${maxKb} KB`).toBeLessThanOrEqual(maxKb * KB);
}

describe("C1 — contenido de la Fase 1 en lib/landing-content", () => {
  it("phase1Timeline tiene 7 hitos con título y periodo", async () => {
    const timeline = list(await content(), "phase1Timeline");
    expect(timeline).toHaveLength(7);
    for (const m of timeline) {
      expect(typeof m.title === "string" && m.title.length > 0).toBe(true);
      expect(m.start, "cada hito declara su mes de inicio (YYYY-MM)").toMatch(/^2026-\d{2}$/);
    }
    const starts = timeline.map((m) => m.start as string);
    expect(starts).toEqual([...starts].sort());
  });

  it("selectionSteps tiene 10 pasos numerados 1–10, cada uno con grupo y detalle", async () => {
    const steps = list(await content(), "selectionSteps");
    expect(steps.map((s) => s.number)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    for (const s of steps) {
      expect(typeof s.group === "string" && s.group.length > 0).toBe(true);
      expect(typeof s.title === "string" && s.title.length > 0).toBe(true);
      expect(typeof s.detail === "string" && s.detail.length > 0).toBe(true);
    }
  });

  it("exporta workshops, territoryProgress, productiveUnitsByDepartment y team", async () => {
    const mod = await content();
    for (const name of ["workshops", "territoryProgress", "productiveUnitsByDepartment", "team"]) {
      expect(list(mod, name).length, `${name} vacío`).toBeGreaterThan(0);
    }
  });
});

describe("C2 — unidades por departamento coherentes con crops y heroStats", () => {
  it("suman 40 y 18/12/5/5 por cultivo", async () => {
    const mod = await content();
    const rows = list(mod, "productiveUnitsByDepartment");
    expect(rows).toHaveLength(6);
    const byCrop: Record<string, number> = { cafe: 0, cacao: 0, cannabis: 0, canamo: 0 };
    for (const r of rows) {
      const units = r.units as Record<string, number>;
      for (const [crop, n] of Object.entries(units)) byCrop[crop] = (byCrop[crop] ?? 0) + n;
    }
    expect(byCrop).toEqual({ cafe: 18, cacao: 12, cannabis: 5, canamo: 5 });

    const crops = list(mod, "crops");
    for (const c of crops) expect(byCrop[c.slug as string]).toBe(c.productiveUnits);

    const hero = list(mod, "heroStats").find((s) => s.key === "productiveUnits");
    const total = Object.values(byCrop).reduce((a, b) => a + b, 0);
    expect(total).toBe(40);
    expect(String(total)).toBe(hero?.value);
  });
});

describe("C3 — productores por taller", () => {
  it("suman 119 e igualan workshopRespondentsTotal", async () => {
    const mod = await content();
    const sum = list(mod, "workshops").reduce((a, w) => a + (w.respondents as number), 0);
    expect(sum).toBe(119);
    expect(mod.workshopRespondentsTotal).toBe(119);
  });
});

describe("C4 — estados de la tabla de avance", () => {
  const VALID = ["realizado", "adaptado", "en_revision", "por_confirmar", "pendiente", "pendiente_2027", "no_realizado"];

  it("toda celda tiene un estado válido con texto legible", async () => {
    const mod = await content();
    const rows = list(mod, "territoryProgress");
    expect(rows).toHaveLength(9);
    const labels = mod.stageStatusLabels as Record<string, string> | undefined;
    expect(labels, "falta stageStatusLabels").toBeDefined();
    for (const status of VALID) expect(labels?.[status], `sin texto para ${status}`).toBeTruthy();
    for (const r of rows) {
      const stages = r.stages as { status: string }[];
      expect(stages).toHaveLength(4);
      for (const s of stages) expect(VALID).toContain(s.status);
    }
    expect(typeof mod.territoryProgressCutoff, "falta la fecha de corte").toBe("string");
  });
});

describe("C5 — equipo con contacto institucional y sin teléfono", () => {
  it("cada persona tiene datos completos, correo institucional y retrato", async () => {
    const team = list(await content(), "team");
    for (const m of team) {
      for (const field of ["name", "role", "institution", "email", "photo"]) {
        expect(typeof m[field] === "string" && (m[field] as string).length > 0, `${String(m.name)}: falta ${field}`).toBe(true);
      }
      expect(["investigador", "tecnico"]).toContain(m.group);
      const email = m.email as string;
      expect(email).toMatch(/^[^\s@]+@[^\s@]+\.[^\s@]+$/);
      expect(email, `${email} no es institucional`).not.toMatch(/@(gmail|hotmail|outlook|yahoo|live)\./i);
      expect(Object.keys(m).some((k) => /phone|tel|celular|whatsapp/i.test(k)), "no se publican teléfonos").toBe(false);
    }
  });
});

describe("C6 — fotos optimizadas y sin metadatos", () => {
  it("fotos de talleres: WebP ≤ 300 KB sin EXIF y con alt", async () => {
    const workshops = list(await content(), "workshops");
    const photos = workshops.flatMap((w) => (w.photos as Row[]) ?? []);
    expect(photos.length, "los talleres deben tener fotos").toBeGreaterThan(0);
    for (const p of photos) {
      expectOptimizedWebp(p.src as string, 300);
      expect(typeof p.alt === "string" && (p.alt as string).trim().length > 0, `${String(p.src)} sin alt`).toBe(true);
    }
  });

  it("retratos del equipo: WebP ≤ 80 KB sin EXIF", async () => {
    for (const m of list(await content(), "team")) expectOptimizedWebp(m.photo as string, 80);
  });
});

describe("C7 — secciones montadas en el home y enlazadas en el Navbar", () => {
  it("existen los ids de sección y page.tsx importa los componentes nuevos", () => {
    const all = NEW_DIRS.map(sourceOf).join("\n");
    for (const id of ["fase-1", "talleres", "seleccion", "avance", "unidades", "equipo"]) {
      expect(all, `falta id="${id}"`).toMatch(new RegExp(`id=["']${id}["']`));
    }
    const page = read("app/(main)/page.tsx");
    for (const dir of ["phase1", "workshops", "selection", "team"]) {
      expect(page, `page.tsx no importa components/landing/${dir}`).toMatch(new RegExp(`components/landing/${dir}/`));
    }
  });

  it("el Navbar enlaza a /#fase-1 y /#equipo", () => {
    const navbar = read("components/navbar/Navbar.tsx");
    expect(navbar).toMatch(/["']\/#fase-1["']/);
    expect(navbar).toMatch(/["']\/#equipo["']/);
  });
});

describe("C8 — imágenes sin prioridad y colores de cultivo desde la paleta", () => {
  it("ningún componente nuevo precarga imágenes", () => {
    for (const dir of NEW_DIRS) {
      const src = sourceOf(dir);
      expect(src, `${dir} usa priority`).not.toMatch(/\bpriority\b/);
      expect(src, `${dir} usa preload`).not.toMatch(/\bpreload\b/);
      expect(src, `${dir} usa fetchPriority="high"`).not.toMatch(/fetch[Pp]riority=["']high["']/);
    }
  });

  it("UnitsByDepartment usa CROP_COLORS y no declara hexes propios", () => {
    const file = "components/landing/selection/UnitsByDepartment.tsx";
    expect(existsSync(path.join(ROOT, file)), `falta ${file}`).toBe(true);
    const src = read(file);
    expect(src).toMatch(/lib\/dashboard\/palette/);
    expect(src).not.toMatch(/#[0-9a-fA-F]{6}\b/);
  });
});

describe("C9 — galería con Dialog y tabla accesible", () => {
  it("la galería de talleres usa components/ui/Dialog", () => {
    expect(sourceOf("components/landing/workshops")).toMatch(/components\/ui\/Dialog|\.\.\/\.\.\/ui\/Dialog/);
  });

  it("la tabla de avance tiene caption, scope=col y TableRegion", () => {
    const file = "components/landing/selection/TerritoryProgress.tsx";
    expect(existsSync(path.join(ROOT, file)), `falta ${file}`).toBe(true);
    const src = read(file);
    expect(src).toMatch(/<caption\b/);
    expect(src).toMatch(/scope=["']col["']/);
    expect(src).toMatch(/TableRegion/);
  });
});

describe("C10 — logos del carrusel livianos y sin precarga", () => {
  const file = "components/landing/logoCarousel/LogoCarousel.tsx";

  it("no usa <img> ni precarga logos", () => {
    const src = read(file);
    expect(src, "debe usar next/image (D1)").toMatch(/from ["']next\/image["']/);
    expect(src).not.toMatch(/<img\b/);
    expect(src).not.toMatch(/\bpriority\b|\bpreload\b|fetch[Pp]riority=["']high["']/);
  });

  it("cada logo del carrusel pesa ≤ 100 KB", () => {
    const logos = read(file).match(/\/logos-institucionales\/[\w.-]+/g) ?? [];
    expect(logos.length).toBeGreaterThan(0);
    for (const logo of logos) {
      expect(statSync(publicFile(logo)).size, `${logo} pesa más de 100 KB`).toBeLessThanOrEqual(100 * KB);
    }
  });
});
