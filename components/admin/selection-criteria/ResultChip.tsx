"use client";

import { Ban, Check, CircleHelp, CircleSlash, Minus, X } from "lucide-react";
import {
  resultLabel,
  TONE_CLASS,
  VERDICT_LABEL,
  VERDICT_TONE,
  type Tone,
  type ToneIcon,
} from "@/lib/selection-criteria/labels";
import type {
  CriterionKind,
  CriterionStatus,
  PhaseSummary,
} from "@/lib/selection-criteria/types";

const ICONS: Record<ToneIcon, typeof Check> = {
  check: Check,
  half: CircleSlash,
  x: X,
  help: CircleHelp,
  minus: Minus,
  ban: Ban,
};

const VERDICT_ICON: Record<Tone, ToneIcon> = {
  favorable: "check",
  partial: "half",
  unfavorable: "x",
  unknown: "help",
  na: "minus",
};

/** Resultado de un criterio: color + icono + texto (el color no es el único indicador). */
export function ResultChip({
  kind,
  status,
  adjusted = false,
  stale = false,
  incomplete = false,
}: {
  kind: CriterionKind;
  status: CriterionStatus;
  adjusted?: boolean;
  stale?: boolean;
  incomplete?: boolean;
}) {
  const { text, tone, icon } = resultLabel(kind, status);
  const Icon = ICONS[icon];
  const marks = [
    adjusted && (stale ? "ajuste manual desactualizado" : "ajuste manual"),
    incomplete && "incompleto",
  ].filter(Boolean);
  return (
    <span
      className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-medium ${TONE_CLASS[tone]}`}
      title={marks.length ? `${text} (${marks.join(", ")})` : text}
    >
      <Icon className="size-3" aria-hidden="true" />
      {text}
      {/* Marcas visibles para la vista; el lector de pantalla oye el texto. */}
      {adjusted && <span aria-hidden="true">{stale ? "*~" : "*"}</span>}
      {incomplete && <span aria-hidden="true">!</span>}
      {marks.length > 0 && <span className="sr-only">, {marks.join(", ")}</span>}
    </span>
  );
}

export function VerdictBadge({ summary }: { summary: PhaseSummary }) {
  const tone = VERDICT_TONE[summary.verdict];
  const Icon = ICONS[VERDICT_ICON[tone]];
  return (
    <span
      className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-medium ${TONE_CLASS[tone]}`}
    >
      <Icon className="size-3" aria-hidden="true" />
      {VERDICT_LABEL[summary.verdict]}
    </span>
  );
}

export function scoreText(summary: PhaseSummary): string {
  return summary.desirableMax
    ? `${summary.desirableScore.toLocaleString("es-CO")}/${summary.desirableMax}`
    : "—";
}
