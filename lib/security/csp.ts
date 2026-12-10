// Spec 106 — Política de seguridad de contenido (CSP) estricta.
//
// Módulo puro (sin acceso a `process.env` ni a la petición): quien lo llama
// aporta el nonce y los orígenes. Lo usa `middleware.ts` en cada petición.

/** Nombre del endpoint en `Reporting-Endpoints` y valor de `report-to`. */
export const CSP_REPORT_ENDPOINT = "csp-endpoint";

/** Ruta del receptor de reportes (`app/api/csp-report/route.ts`). */
export const CSP_REPORT_PATH = "/api/csp-report";

export interface CspOptions {
  /** Nonce de la petición (base64). Sin él, `script-src` no autoriza scripts inline. */
  nonce?: string;
  isDev: boolean;
  apiOrigin: string;
  /** Origen de la evidencia multimedia (R2, spec 85). */
  mediaOrigin?: string;
}

export function buildContentSecurityPolicy({
  nonce,
  isDev,
  apiOrigin,
  mediaOrigin,
}: CspOptions): string {
  const withMedia = (sources: string) =>
    mediaOrigin ? `${sources} ${mediaOrigin}` : sources;

  const scriptSrc = [
    "'self'",
    ...(nonce ? [`'nonce-${nonce}'`] : []),
    "'strict-dynamic'",
    "'report-sample'",
    ...(isDev ? ["'unsafe-eval'"] : []),
  ].join(" ");

  return [
    "default-src 'self'",
    `script-src ${scriptSrc}`,
    // Next, Tailwind y los atributos `style` dependen de estilos inline.
    "style-src 'self' 'unsafe-inline'",
    `img-src ${withMedia("'self' data: blob:")}`,
    `media-src ${withMedia("'self' blob:")}`,
    "font-src 'self' data:",
    `connect-src 'self' ${apiOrigin}${isDev ? " ws: wss:" : ""}`,
    "frame-ancestors 'none'",
    "base-uri 'none'",
    "form-action 'self'",
    "object-src 'none'",
    `report-uri ${CSP_REPORT_PATH}`,
    `report-to ${CSP_REPORT_ENDPOINT}`,
  ].join("; ");
}

/**
 * CSP laxa que sigue **aplicada** durante la etapa A del spec 106. Va en una
 * etiqueta `<meta http-equiv>` del layout, no en una cabecera: Next copia a la
 * petición las cabeceras de `next.config.ts` y las de respuesta del middleware,
 * así que una CSP aplicada por cabecera pisaba la estricta y Next leía de ella
 * el nonce, que no tiene (bug/frontend-csp-nonce-prod). Mismo contenido que
 * antes salvo `frame-ancestors`, que `<meta>` no admite (lo cubre
 * `X-Frame-Options: DENY`). Se retira en la etapa B.
 */
export function buildLegacyContentSecurityPolicy({
  isDev,
  apiOrigin,
  mediaOrigin,
}: Omit<CspOptions, "nonce">): string {
  const withMedia = (sources: string) =>
    mediaOrigin ? `${sources} ${mediaOrigin}` : sources;
  return [
    "default-src 'self'",
    `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
    "style-src 'self' 'unsafe-inline'",
    `img-src ${withMedia("'self' data: blob:")}`,
    `media-src ${withMedia("'self' blob:")}`,
    "font-src 'self' data:",
    `connect-src 'self' ${apiOrigin}${isDev ? " ws: wss:" : ""}`,
    "base-uri 'self'",
    "form-action 'self'",
    "object-src 'none'",
  ].join("; ");
}

/**
 * `Reporting-Endpoints` con la URL del receptor. Con `origin` se declara
 * absoluta: Chrome no siempre resuelve una ruta relativa y entonces no entrega
 * los reportes (bug/frontend-csp-nonce-prod).
 */
export function buildReportingEndpointsHeader(origin?: string): string {
  const base = origin ? origin.replace(/\/$/, "") : "";
  return `${CSP_REPORT_ENDPOINT}="${base}${CSP_REPORT_PATH}"`;
}

/** Nonce aleatorio de 128 bits en base64 (Web Crypto: corre en el runtime del middleware). */
export function generateNonce(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return btoa(String.fromCharCode(...bytes));
}
