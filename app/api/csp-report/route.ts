// Spec 106 — Receptor de reportes de violación de la CSP (D3-a).
// Registra un resumen saneado en los logs; nunca guarda query strings, hashes
// de URL ni el cuerpo completo.

const MAX_BODY_BYTES = 16 * 1024;
const MAX_REPORTS = 10;
const MAX_SAMPLE_CHARS = 40;

/** Deja solo origen + ruta: sin query ni fragmento, que pueden llevar tokens. */
function stripUrl(value: unknown): string {
  if (typeof value !== "string" || value === "") return "";
  try {
    const url = new URL(value);
    return `${url.origin}${url.pathname}`;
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

export async function POST(request: Request) {
  const declared = Number(request.headers.get("content-length") ?? 0);
  if (declared > MAX_BODY_BYTES) return new Response(null, { status: 204 });

  try {
    const raw = await request.text();
    if (raw.length > MAX_BODY_BYTES) return new Response(null, { status: 204 });
    const reports = extractBodies(JSON.parse(raw)).slice(0, MAX_REPORTS);
    for (const report of reports) {
      console.warn("[csp-report]", JSON.stringify(summarize(report)));
    }
  } catch {
    // Cuerpo ilegible: se ignora, el navegador no reintenta por la respuesta.
  }
  return new Response(null, { status: 204 });
}
