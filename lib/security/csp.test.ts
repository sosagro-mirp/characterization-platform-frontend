import { describe, expect, it } from "vitest";
import nextConfig from "@/next.config";
import { buildContentSecurityPolicy, generateNonce } from "./csp";

/** Spec 106 — detalles de la CSP que no cubre `e2e-106-imagesCsp.test.ts`. */

describe("CSP estricta", () => {
  it("declara report-uri además de report-to (D7)", () => {
    const csp = buildContentSecurityPolicy({ isDev: false, apiOrigin: "https://api.test" });
    expect(csp).toContain("report-uri /api/csp-report");
    expect(csp).not.toContain("'unsafe-eval'");
  });

  it("genera nonces de 128 bits en base64", () => {
    expect(atob(generateNonce())).toHaveLength(16);
  });

  it("next.config mantiene X-Frame-Options: DENY (C7)", async () => {
    const rules = await nextConfig.headers!();
    expect(rules[0].headers).toContainEqual({ key: "X-Frame-Options", value: "DENY" });
  });
});
