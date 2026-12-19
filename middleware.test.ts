import { describe, expect, it, beforeEach, afterEach } from "vitest";
import { NextRequest } from "next/server";
import { middleware } from "./middleware";

function makeRequest(
  pathname: string,
  cookies: Record<string, string> = {},
): NextRequest {
  const url = `https://app.sosagro.test${pathname}`;
  const cookieHeader = Object.entries(cookies)
    .map(([k, v]) => `${k}=${v}`)
    .join("; ");
  return new NextRequest(url, {
    headers: cookieHeader ? { cookie: cookieHeader } : {},
  });
}

describe("middleware", () => {
  const originalMaintenance = process.env.NEXT_PUBLIC_MAINTENANCE_MODE;

  beforeEach(() => {
    delete process.env.NEXT_PUBLIC_MAINTENANCE_MODE;
  });

  afterEach(() => {
    if (originalMaintenance === undefined) {
      delete process.env.NEXT_PUBLIC_MAINTENANCE_MODE;
    } else {
      process.env.NEXT_PUBLIC_MAINTENANCE_MODE = originalMaintenance;
    }
  });

  it("redirects unauthenticated requests on protected routes to /login with from=", () => {
    const res = middleware(makeRequest("/admin/instruments"));
    expect(res.status).toBe(307);
    const location = new URL(res.headers.get("location")!);
    expect(location.pathname).toBe("/login");
    expect(location.searchParams.get("from")).toBe("/admin/instruments");
  });

  it("lets an authenticated request through to a protected non-admin route", () => {
    const res = middleware(
      makeRequest("/productores", { "sosagro.session": "1" }),
    );
    expect(res.status).toBe(200);
  });

  it("forces /change-password when must_change cookie is set", () => {
    const res = middleware(
      makeRequest("/productores", {
        "sosagro.session": "1",
        "sosagro.must_change": "1",
      }),
    );
    expect(res.status).toBe(307);
    expect(new URL(res.headers.get("location")!).pathname).toBe(
      "/change-password",
    );
  });

  it("redirects a non-panel role away from /admin", () => {
    const res = middleware(
      makeRequest("/admin", {
        "sosagro.session": "1",
        "sosagro.role": "pollster",
      }),
    );
    expect(res.status).toBe(307);
    expect(new URL(res.headers.get("location")!).pathname).toBe("/productores");
  });

  it("redirects a researcher away from /admin/users to /admin/instruments", () => {
    const res = middleware(
      makeRequest("/admin/users", {
        "sosagro.session": "1",
        "sosagro.role": "researcher",
      }),
    );
    expect(res.status).toBe(307);
    expect(new URL(res.headers.get("location")!).pathname).toBe(
      "/admin/instruments",
    );
  });

  it("lets an admin through to /admin/users", () => {
    const res = middleware(
      makeRequest("/admin/users", {
        "sosagro.session": "1",
        "sosagro.role": "admin",
      }),
    );
    expect(res.status).toBe(200);
  });

  it("redirects an authenticated /login visit to a safe `from` target", () => {
    const res = middleware(
      makeRequest("/login?from=%2Fproductores", { "sosagro.session": "1" }),
    );
    expect(res.status).toBe(307);
    expect(new URL(res.headers.get("location")!).pathname).toBe("/productores");
  });

  it("falls back to the role default route when `from` is unsafe", () => {
    const res = middleware(
      makeRequest("/login?from=%2F%2Fevil.com", {
        "sosagro.session": "1",
        "sosagro.role": "admin",
      }),
    );
    expect(res.status).toBe(307);
    expect(new URL(res.headers.get("location")!).pathname).toBe(
      "/admin/instruments",
    );
  });

  it("redirects everything to /maintenance when maintenance mode is on", () => {
    process.env.NEXT_PUBLIC_MAINTENANCE_MODE = "true";
    const res = middleware(makeRequest("/productores"));
    expect(res.status).toBe(307);
    expect(new URL(res.headers.get("location")!).pathname).toBe(
      "/maintenance",
    );
  });
});

describe("middleware — nonce de la CSP estricta (spec 106)", () => {
  it("emite la CSP estricta aplicada con un nonce y Reporting-Endpoints", () => {
    const res = middleware(makeRequest("/"));
    const csp = res.headers.get("content-security-policy") ?? "";
    expect(csp).toMatch(/script-src [^;]*'nonce-[A-Za-z0-9+/=]+'/);
    expect(csp).not.toMatch(/script-src [^;]*'unsafe-inline'/);
    expect(res.headers.get("reporting-endpoints")).toMatch(/^csp-endpoint="/);
  });

  // bug/frontend-csp-nonce-prod — en producción Next leía el nonce de la
  // cabecera `content-security-policy` de la petición y sus scripts salían sin él.
  it("pasa la política estricta a Next en la cabecera content-security-policy de la petición", () => {
    const res = middleware(makeRequest("/"));
    const sent = res.headers.get("content-security-policy") ?? "";
    const forNext = res.headers.get("x-middleware-request-content-security-policy") ?? "";
    expect(forNext).toBe(sent);
    expect(res.headers.get("x-middleware-override-headers")).toContain(
      "content-security-policy",
    );
  });

  // El layout toma de `x-nonce` el nonce del script anti-FOUC.
  it("pasa en x-nonce el mismo nonce que lleva la CSP", () => {
    const res = middleware(makeRequest("/"));
    const csp = res.headers.get("content-security-policy") ?? "";
    const nonce = res.headers.get("x-middleware-request-x-nonce");
    expect(nonce).toBeTruthy();
    expect(csp).toContain(`'nonce-${nonce}'`);
  });

  it("no sirve además una copia en Report-Only", () => {
    const res = middleware(makeRequest("/"));
    expect(res.headers.get("content-security-policy-report-only")).toBeNull();
  });

  it("declara el endpoint de reportes con URL absoluta del mismo origen", () => {
    const res = middleware(makeRequest("/login"));
    expect(res.headers.get("reporting-endpoints")).toBe(
      'csp-endpoint="https://app.sosagro.test/api/csp-report"',
    );
  });

  it("genera un nonce distinto en cada petición", () => {
    const nonceOf = (r: Response) =>
      r.headers.get("content-security-policy")!.match(/'nonce-([^']+)'/)![1];
    expect(nonceOf(middleware(makeRequest("/")))).not.toBe(
      nonceOf(middleware(makeRequest("/"))),
    );
  });
});
