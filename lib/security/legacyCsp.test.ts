import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";

/**
 * bug/frontend-csp-nonce-prod — la CSP laxa aplicada de la etapa A del spec 106
 * va en un <meta> del layout, y ni `next.config.ts` ni el middleware la sirven
 * por cabecera.
 */
describe("CSP laxa en <meta> (spec 106, etapa A)", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("conserva la política laxa sin frame-ancestors, que <meta> no admite", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.resetModules();
    const { legacyCspFromEnv } = await import("./legacyCsp");
    const csp = legacyCspFromEnv();
    expect(csp).toMatch(/script-src 'self' 'unsafe-inline'(;|$)/);
    expect(csp).toContain("object-src 'none'");
    expect(csp).not.toContain("frame-ancestors");
    expect(csp).not.toMatch(/'nonce-/);
  });

  it("el layout declara la política en un <meta http-equiv>", () => {
    const layout = readFileSync("app/layout.tsx", "utf8");
    expect(layout).toMatch(
      /<meta httpEquiv="Content-Security-Policy" content=\{legacyCspFromEnv\(\)\}/,
    );
  });

  it("next.config.ts no declara ninguna CSP en cabecera", async () => {
    vi.resetModules();
    const { default: nextConfig } = await import("../../next.config");
    const rules = (await nextConfig.headers?.()) ?? [];
    const keys = rules.flatMap((r) => r.headers.map((h) => h.key.toLowerCase()));
    expect(keys.filter((k) => k.startsWith("content-security-policy"))).toEqual([]);
  });
});
