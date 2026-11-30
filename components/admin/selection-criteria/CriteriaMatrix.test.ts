/**
 * Bug: la cabecera de cada criterio se truncaba y el nombre completo no se
 * podía leer. En la lista, los botones bajaban bajo el texto en las tarjetas
 * con descripción y quedaban a la derecha en las demás.
 */
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { CriteriaMatrix } from "@/components/admin/selection-criteria/CriteriaMatrix";
import type { CriteriaMatrix as Matrix } from "@/lib/selection-criteria/types";

const NAME = "Acepta ser unidad productiva y participar en todas las fases del proyecto";

describe("CriteriaMatrix", () => {
  it("la cabecera muestra el nombre completo del criterio, sin truncar", () => {
    const matrix = {
      criteria: [
        { criterionId: "c1", name: NAME, phase: "preselection", kind: "inclusion", weight: "mandatory" },
      ],
      rows: [],
      computedAt: "2026-11-30T00:00:00.000Z",
    } as unknown as Matrix;
    const html = renderToStaticMarkup(
      createElement(CriteriaMatrix, {
        units: [],
        matrix,
        baseFilters: {},
        onReload: () => {},
        onDownload: () => {},
      }),
    );
    const head = html.slice(html.indexOf("<thead"), html.indexOf("</thead>"));
    expect(head).toContain(NAME);
    expect(head).not.toMatch(/truncate|line-clamp|text-ellipsis|overflow-hidden|whitespace-nowrap/);
    // Las dos líneas del criterio fijan el ancho: si no, la etiqueta ensancha la columna.
    const header = head.slice(head.lastIndexOf("<th "));
    expect(header.match(/class="block w-40 /g)).toHaveLength(2);
  });
});

describe("lista de criterios", () => {
  it("los botones comparten posición en todas las tarjetas", () => {
    const source = readFileSync("app/(admin)/admin/selection-criteria/page.tsx", "utf8");
    const card = source.slice(source.indexOf("g.items.map((c, index)"));
    expect(card).not.toMatch(/flex-wrap/);
    expect(card).toContain("min-w-0 flex-1");
    expect(card).toContain("flex shrink-0 gap-1.5");
  });
});
