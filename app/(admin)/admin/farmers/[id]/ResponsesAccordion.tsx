"use client";

import { useEffect, useState } from "react";
import type {
  CorrectionEvent,
  CorrectionValueView,
  SurveyResponseItem,
} from "@/app/(admin)/types";
import { MediaEvidence } from "@/components/inputs/MediaAttachmentViewer";
import { formatResponseValue } from "@/lib/responses/formatResponseValue";
import { getSurveyCorrections } from "@/services/surveys.service";

const MULTIMEDIA_TYPES = new Set([
  "image",
  "voice_recording",
  "document",
  "video",
]);

/** Texto de un valor del historial (valores ocultos para API key no llegan al panel). */
function describeValue(v: CorrectionValueView | null): string {
  if (!v) return "Sin respuesta";
  if (v.optionTexts?.length) {
    const text = v.textValue ? ` (${v.textValue})` : "";
    const number = v.numericValue != null ? `${v.numericValue} ` : "";
    return `${number}${v.optionTexts.join(", ")}${text}`;
  }
  if (v.textValue) return v.textValue;
  if (v.numericValue != null) return String(v.numericValue);
  if (v.booleanValue != null) return v.booleanValue ? "Sí" : "No";
  return "Sin respuesta";
}

const dateFormat = new Intl.DateTimeFormat("es-CO", {
  dateStyle: "medium",
  timeStyle: "short",
});

export function ResponsesAccordion({
  responses,
  surveyId,
  correctionRevision = 0,
  canCorrect = false,
  onCorrect,
}: {
  responses: SurveyResponseItem[];
  surveyId?: string;
  /** Spec 118 — correcciones ya hechas; con > 0 se carga el historial. */
  correctionRevision?: number;
  /** Spec 118 — ADMIN y RESEARCHER ven «Corregir». */
  canCorrect?: boolean;
  /** Spec 118 — abre el diálogo con todas las filas de la pregunta. */
  onCorrect?: (rows: SurveyResponseItem[]) => void;
}) {
  const [events, setEvents] = useState<CorrectionEvent[]>([]);
  const [historyFailed, setHistoryFailed] = useState(false);

  useEffect(() => {
    if (!surveyId || correctionRevision === 0) return;
    let cancelled = false;
    getSurveyCorrections(surveyId)
      .then((r) => {
        if (!cancelled) {
          setEvents(r.items);
          setHistoryFailed(false);
        }
      })
      .catch(() => {
        // El historial es complementario: sin él la lista de respuestas sigue útil.
        if (!cancelled) setHistoryFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [surveyId, correctionRevision]);

  if (responses.length === 0) {
    return (
      <p className="py-2 text-sm text-[var(--text-muted)]">
        Esta encuesta no tiene respuestas registradas.
      </p>
    );
  }

  const sections = Map.groupBy(
    responses,
    (r) => r.sectionTitle ?? "Sin sección",
  );
  const rowsByQuestion = Map.groupBy(responses, (r) => r.questionId);

  return (
    <div className="space-y-5">
      {Array.from(sections, ([sectionTitle, items]) => (
        <div key={sectionTitle}>
          <p className="mb-2.5 text-[10.5px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
            {sectionTitle}
          </p>
          <div className="overflow-hidden rounded-md border border-[var(--border)] bg-[var(--surface)]">
            {items.map((r, idx) => {
              const questionRows = rowsByQuestion.get(r.questionId) ?? [r];
              const isFirstOfQuestion =
                questionRows[0].responseId === r.responseId;
              const history = events.filter(
                (e) => e.questionId === r.questionId,
              );
              // El servidor decide qué se puede corregir (identidad, archivada, multimedia).
              const showButton =
                canCorrect &&
                !!onCorrect &&
                isFirstOfQuestion &&
                r.correctable !== false;
              return (
                <div
                  key={r.responseId}
                  className={`grid grid-cols-[1.3fr_1fr] items-start gap-4 px-3.5 py-3 ${
                    idx < items.length - 1
                      ? "border-b border-[var(--border)]"
                      : ""
                  }`}
                >
                  <p className="text-xs leading-relaxed text-[var(--text-muted)]">
                    {r.questionText}
                  </p>
                  <div>
                    {MULTIMEDIA_TYPES.has(r.questionType) ? (
                      <div className="mt-1">
                        <MediaEvidence
                          attachmentId={r.attachmentId}
                          mimeType={r.mimeType}
                          originalFilename={r.originalFilename}
                        />
                      </div>
                    ) : (
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-sm font-medium text-[var(--text-primary)]">
                          {formatResponseValue(r)}
                        </p>
                        {showButton && (
                          <button
                            type="button"
                            onClick={() => onCorrect(questionRows)}
                            aria-label={`Corregir la respuesta: ${r.questionText}`}
                            className="shrink-0 rounded-md border border-[var(--border)] px-2 py-0.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--surface-muted)]"
                          >
                            Corregir
                          </button>
                        )}
                      </div>
                    )}
                    {r.corrected && isFirstOfQuestion && (
                      <details className="mt-1.5">
                        <summary className="cursor-pointer text-xs font-medium text-[var(--brand-subtle-fg)]">
                          Corregida · ver historial
                        </summary>
                        <ul className="mt-1.5 space-y-1.5">
                          {history.length === 0 && (
                            <li className="text-xs text-[var(--text-muted)]">
                              {historyFailed
                                ? "No se pudo cargar el historial."
                                : "Cargando historial…"}
                            </li>
                          )}
                          {history.map((e) => (
                            <li
                              key={e.correctionId}
                              className="rounded-md bg-[var(--surface-muted)] px-2 py-1.5 text-xs text-[var(--text-primary)]"
                            >
                              <p>
                                <span className="text-[var(--text-muted)]">
                                  Antes:{" "}
                                </span>
                                {describeValue(e.before)}
                                <span className="text-[var(--text-muted)]">
                                  {" "}
                                  → Ahora:{" "}
                                </span>
                                {describeValue(e.after)}
                              </p>
                              <p className="mt-0.5 text-[var(--text-muted)]">
                                {e.reason} · {e.userName ?? "—"} ·{" "}
                                {dateFormat.format(new Date(e.createdAt))}
                              </p>
                            </li>
                          ))}
                        </ul>
                      </details>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}
