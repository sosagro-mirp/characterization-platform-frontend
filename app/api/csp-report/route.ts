// Spec 106 — Receptor de reportes de violación de la CSP (D3-a).
// Registra un resumen saneado en los logs; nunca guarda query strings, hashes
// de URL ni el cuerpo completo.

// Chrome agrupa los reportes y cada uno repite la política completa: un lote de
// ~40 violaciones pasa de 50 KB (bug/frontend-csp-nonce-prod).
const MAX_BODY_BYTES = 256 * 1024;
const MAX_REPORTS = 10;
const MAX_SAMPLE_CHARS = 40;
const MAX_URL_CHARS = 200;

/** Deja solo origen + ruta: sin query ni fragmento, que pueden llevar tokens. */
function stripUrl(value: unknown): string {
  if (typeof value !== "string" || value === "") return "";
  try {
    const url = new URL(value);
    // `data:` y `blob:` llevan contenido en la ruta: basta con el esquema.
    if (url.protocol !== "http:" && url.protocol !== "https:") return url.protocol;
    return `${url.origin}${url.pathname}`.slice(0, MAX_URL_CHARS);
  } catch {
    // `inline`, `eval`, `data`, etc.
    return value.slice(0, 32);
  }
}

function pick(body: Record<string, unknown>, ...keys: string[]): unknown {
  for (const key of keys) if (body[key] !== undefined) return body[key];
  return undefined;
}

function summarize(body: Record<string, unknown>) {
  const sample = pick(body, "sample", "script-sample");
  return {
    directive: String(
      pick(body, "effectiveDirective", "effective-directive", "violated-directive") ?? "",
    ).slice(0, 64),
    blocked: stripUrl(pick(body, "blockedURL", "blocked-uri")),
    document: stripUrl(pick(body, "documentURL", "document-uri")),
    disposition: String(body.disposition ?? "").slice(0, 16),
    sample: typeof sample === "string" ? sample.slice(0, MAX_SAMPLE_CHARS) : "",
  };
}

function extractBodies(payload: unknown): Record<string, unknown>[] {
  const isObject = (v: unknown): v is Record<string, unknown> =>
    typeof v === "object" && v !== null;
  // `application/reports+json`: lista de { type, body }.
  if (Array.isArray(payload)) {
    return payload
      .filter((r) => isObject(r) && r.type === "csp-violation" && isObject(r.body))
      .map((r) => (r as { body: Record<string, unknown> }).body);
  }
  // `application/csp-report`: { "csp-report": {...} }.
  if (isObject(payload) && isObject(payload["csp-report"])) {
    return [payload["csp-report"] as Record<string, unknown>];
  }
  return [];
}

/** Lee el cuerpo en bytes y corta al pasar el tope, venga o no `content-length`. */
async function readLimited(request: Request): Promise<string | null> {
  const reader = request.body?.getReader();
  if (!reader) return "";
  const decoder = new TextDecoder();
  let size = 0;
  let text = "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return text + decoder.decode();
    size += value.byteLength;
    if (size > MAX_BODY_BYTES) {
      await reader.cancel();
      return null;
    }
    text += decoder.decode(value, { stream: true });
  }
}

export async function POST(request: Request) {
  try {
    const raw = await readLimited(request);
    if (raw === null) {
      console.warn("[csp-report]", JSON.stringify({ dropped: "body-too-large" }));
      return new Response(null, { status: 204 });
    }
    const reports = extractBodies(JSON.parse(raw)).slice(0, MAX_REPORTS);
    for (const report of reports) {
      console.warn("[csp-report]", JSON.stringify(summarize(report)));
    }
  } catch {
    // Cuerpo ilegible: se ignora, el navegador no reintenta por la respuesta.
  }
  return new Response(null, { status: 204 });
}
