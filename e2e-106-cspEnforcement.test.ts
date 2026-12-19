import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";

/**
 * Spec 106, etapa B (Fase 6) — la CSP estricta pasa de Report-Only a aplicarse.
 *
 * C9: ninguna política que sirva `next.config.ts` en producción conserva
 * 'unsafe-inline' en script-src. Arranca en rojo y solo se exige en verde al
 * cerrar la etapa B; la etapa A (Fases 1–5) mantiene a propósito la CSP actual
 * aplicada mientras la estricta corre en Report-Only. Si la CSP se mueve por
 * completo al proxy (nonce por petición), `next.config.ts` ya no emite CSP y
 * esta prueba cubre que no quede una política laxa olvidada en él.
 */

function scriptSrc(csp: string): string[] {
  const directive = csp
    .split(";")
    .map((d) => d.trim())
    .find((d) => d.startsWith("script-src "));
  return directive ? directive.split(/\s+/).slice(1) : [];
}

describe("e2e-106 — Aplicación de la CSP estricta (etapa B)", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("C9 — ninguna CSP de next.config.ts en producción deja 'unsafe-inline' en script-src", async () => {
    vi.resetModules();
    vi.stubEnv("NODE_ENV", "production");
    const { default: nextConfig } = await import("./next.config");
    const rules = (await nextConfig.headers?.()) ?? [];
    const policies = rules
      .flatMap((r) => r.headers)
      .filter((h) => /^Content-Security-Policy(-Report-Only)?$/i.test(h.key));
    for (const policy of policies) {
      expect(scriptSrc(policy.value), policy.key).not.toContain("'unsafe-inline'");
    }
  });

  // Next copia las cabeceras de `next.config.ts` a la petición: cualquier CSP ahí
  // pisaría la estricta y dejaría sus scripts sin nonce (bug/frontend-csp-nonce-prod).
  it("next.config.ts no declara ninguna CSP en cabecera", async () => {
    vi.resetModules();
    const { default: nextConfig } = await import("./next.config");
    const rules = (await nextConfig.headers?.()) ?? [];
    const keys = rules.flatMap((r) => r.headers.map((h) => h.key.toLowerCase()));
    expect(keys.filter((k) => k.startsWith("content-security-policy"))).toEqual([]);
  });

  // bug/frontend-csp-nonce-prod: la laxa pasó a un <meta> del layout. El caso de
  // arriba ya no la ve, así que estos dos cubren el resto de C9.
  it("C9 — el layout ya no aplica la CSP laxa por <meta>", () => {
    const layout = readFileSync("app/layout.tsx", "utf8");
    expect(layout).not.toContain("legacyCspFromEnv");
    expect(layout).not.toMatch(/httpEquiv="Content-Security-Policy"/);
  });

  it("C9 — la política estricta se sirve aplicada, con nonce y sin 'unsafe-inline'", async () => {
    vi.resetModules();
    vi.stubEnv("NODE_ENV", "production");
    const { NextRequest } = await import("next/server");
    const { middleware } = await import("./middleware");
    const res = middleware(new NextRequest("https://app.sosagro.test/"));
    const enforced = res.headers.get("content-security-policy") ?? "";
    expect(scriptSrc(enforced)).toContain("'strict-dynamic'");
    expect(scriptSrc(enforced).some((s) => s.startsWith("'nonce-"))).toBe(true);
    expect(scriptSrc(enforced)).not.toContain("'unsafe-inline'");
  });
});
