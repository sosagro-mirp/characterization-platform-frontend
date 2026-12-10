import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "./route";

/** Spec 106 — receptor de reportes de la CSP. */

const send = (body: BodyInit, contentType = "application/csp-report") =>
  POST(
    new Request("https://app.sosagro.test/api/csp-report", {
      method: "POST",
      headers: { "content-type": contentType },
      body,
      duplex: "half",
    } as RequestInit),
  );

let warn: ReturnType<typeof vi.spyOn>;
const logged = () =>
  warn.mock.calls.map((c: unknown[]) => JSON.parse(c[1] as string));

beforeEach(() => {
  warn = vi.spyOn(console, "warn").mockImplementation(() => {});
});
afterEach(() => warn.mockRestore());

describe("POST /api/csp-report", () => {
  it("acepta application/csp-report y recorta query y fragmento", async () => {
    const res = await send(
      JSON.stringify({
        "csp-report": {
          "document-uri": "https://x.test/login?token=abc#frag",
          "blocked-uri": "inline",
          "violated-directive": "script-src",
          "script-sample": "a".repeat(100),
        },
      }),
    );
    expect(res.status).toBe(204);
    expect(logged()).toEqual([
      {
        directive: "script-src",
        blocked: "inline",
        document: "https://x.test/login",
        disposition: "",
        sample: "a".repeat(40),
      },
    ]);
  });

  it("acepta reports+json, ignora otros tipos y registra como mucho 10", async () => {
    const violation = {
      type: "csp-violation",
      body: { effectiveDirective: "img-src", blockedURL: "data:text/plain,secreto" },
    };
    await send(
      JSON.stringify([{ type: "deprecation", body: {} }, ...Array(15).fill(violation)]),
      "application/reports+json",
    );
    expect(logged()).toHaveLength(10);
    expect(logged()[0].blocked).toBe("data:");
  });

  it("descarta un cuerpo de más de 16 KB sin content-length", async () => {
    const chunk = new TextEncoder().encode("ñ".repeat(4096));
    let sent = 0;
    const stream = new ReadableStream({
      pull(controller) {
        if (sent++ < 5) controller.enqueue(chunk);
        else controller.close();
      },
    });
    const res = await send(stream);
    expect(res.status).toBe(204);
    expect(warn).not.toHaveBeenCalled();
  });

  it("responde 204 ante un cuerpo ilegible", async () => {
    expect((await send("no es json")).status).toBe(204);
    expect(warn).not.toHaveBeenCalled();
  });
});
