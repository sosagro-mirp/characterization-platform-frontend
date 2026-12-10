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
});
