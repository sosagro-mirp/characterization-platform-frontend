"use client";

import { useEffect, useState } from "react";
import { ChevronRight, ClipboardList } from "lucide-react";
import type {
  CorrectionResult,
  SurveyListItem,
  SurveyResponseItem,
  SurveyResponsesResult,
} from "@/app/(admin)/types";
import { CorrectResponseDialog } from "@/components/admin/responses/CorrectResponseDialog";
import { useAuthStore } from "@/store/useAuthStore";
import {
  getSurveysByFarmer,
  getSurveyResponses,
} from "@/services/surveys.service";
import { ResponsesAccordion } from "./ResponsesAccordion";

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString("es-CO", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

export function SurveysTab({
  farmerId,
  initialSurveyId = null,
  onOpenDiscrepancies,
}: {
  farmerId: string;
  /** Spec 101 — encuesta que se abre al llegar desde «Cobertura». */
  initialSurveyId?: string | null;
  /** Spec 118 — lleva a la ficha, donde viven las discrepancias que deja una corrección. */
  onOpenDiscrepancies?: () => void;
}) {
  const role = useAuthStore((s) => s.user?.role);
  const canCorrect = role === "admin" || role === "researcher";
  const [correcting, setCorrecting] = useState<{
    surveyId: string;
    rows: SurveyResponseItem[];
  } | null>(null);
  const [notice, setNotice] = useState<{
    surveyId: string;
    discrepancies: number;
  } | null>(null);
  const [surveys, setSurveys] = useState<SurveyListItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [responsesMap, setResponsesMap] = useState<
    Record<string, SurveyResponsesResult>
  >({});
  const [loadingResponses, setLoadingResponses] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    getSurveysByFarmer(farmerId)
      .then((data) => {
        if (!cancelled) setSurveys(data);
      })
      .catch((err) => {
        if (!cancelled)
          setError(
            err instanceof Error ? err.message : "Error al cargar encuestas.",
          );
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [farmerId]);

  useEffect(() => {
    if (!initialSurveyId || loading) return;
    if (!surveys.some((s) => s.surveyId === initialSurveyId)) return;
    handleExpand(initialSurveyId);
    // Solo al llegar: no reabrir tras cerrar a mano.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialSurveyId, loading]);

  async function handleExpand(surveyId: string) {
    if (expandedId === surveyId) {
      setExpandedId(null);
      return;
    }
    setExpandedId(surveyId);
    if (responsesMap[surveyId]) return;
    setLoadingResponses(surveyId);
    try {
      const data = await getSurveyResponses(surveyId);
      setResponsesMap((prev) => ({ ...prev, [surveyId]: data }));
    } catch {
      // keep expandedId to show the empty state
    } finally {
      setLoadingResponses(null);
    }
  }

  /** Recarga las respuestas; devuelve la revisión vigente y las filas de esa pregunta, o `null`. */
  async function reloadResponses(
    surveyId: string,
    questionId?: string,
  ): Promise<{ revision: number; rows: SurveyResponseItem[] } | null> {
    try {
      const data = await getSurveyResponses(surveyId);
      setResponsesMap((prev) => ({ ...prev, [surveyId]: data }));
      return {
        revision: data.correctionRevision ?? 0,
        rows: questionId
          ? data.responses.filter((r) => r.questionId === questionId)
          : [],
      };
    } catch {
      return null;
    }
  }

  async function handleSaved(surveyId: string, result: CorrectionResult) {
    setCorrecting(null);
    await reloadResponses(surveyId);
    setNotice({ surveyId, discrepancies: result.discrepanciesCreated });
  }

  if (loading)
    return (
      <p className="text-sm text-[var(--text-muted)]">Cargando encuestas…</p>
    );

  if (error) return <p className="text-sm text-[var(--danger-fg)]">{error}</p>;

  if (surveys.length === 0) {
    return (
      <div className="flex flex-col items-center rounded-md border border-[var(--border)] bg-[var(--surface)] px-6 py-16 text-center">
        <div className="mb-4 flex size-10 items-center justify-center rounded-lg bg-[var(--surface-muted)]">
          <ClipboardList
            className="size-5 text-[var(--text-muted)]"
            aria-hidden="true"
          />
        </div>
        <p className="text-sm font-semibold text-[var(--text-primary)]">
          Este agricultor no tiene encuestas registradas
        </p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2.5">
      {surveys.map((survey) => {
        const instrumentName =
          survey.instruments?.[0]?.name ?? "Sin instrumento";
        const isExpanded = expandedId === survey.surveyId;
        const result = responsesMap[survey.surveyId];
        const isLoadingThis = loadingResponses === survey.surveyId;

        return (
          <div
            key={survey.surveyId}
            className="overflow-hidden rounded-md border border-[var(--border)]"
          >
            <button
              type="button"
              onClick={() => handleExpand(survey.surveyId)}
              className="flex w-full items-center gap-3 bg-[var(--surface-muted)] px-4 py-3 text-left transition-colors hover:bg-[var(--surface)]"
            >
              <ChevronRight
                className={`size-3.5 shrink-0 text-[var(--text-muted)] transition-transform ${isExpanded ? "rotate-90" : ""}`}
                aria-hidden="true"
              />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold text-[var(--text-primary)]">
                  {instrumentName}
                </p>
                <p className="mt-0.5 text-[10.5px] text-[var(--text-muted)]">
                  Aplicada el {formatDate(survey.createdAt)}
                </p>
                {survey.campaignName && (
                  <p className="mt-0.5 truncate text-[10.5px] text-[var(--text-muted)]">
                    Campaña: {survey.campaignName}
                  </p>
                )}
                {(survey.farm || survey.crop) && (
                  <p className="mt-0.5 truncate text-[10.5px] text-[var(--text-muted)]">
                    {[survey.farm?.name, survey.crop?.name]
                      .filter(Boolean)
                      .join(" · ")}
                  </p>
                )}
              </div>
              <span
                className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold whitespace-nowrap ${
                  survey.sincronized
                    ? "bg-[var(--success-bg)] text-[var(--success-fg)]"
                    : "bg-[var(--warning-bg)] text-[var(--warning-fg)]"
                }`}
              >
                {survey.sincronized ? "Sincronizada" : "Pendiente"}
              </span>
            </button>

            {isExpanded && (
              <div className="border-t border-[var(--border)] bg-[var(--surface)] px-4 py-4">
                {isLoadingThis ? (
                  <p className="text-sm text-[var(--text-muted)]">
                    Cargando respuestas…
                  </p>
                ) : result ? (
                  <>
                    {notice?.surveyId === survey.surveyId && (
                      <p
                        role="status"
                        className="mb-3 rounded-md bg-[var(--success-bg)] px-3 py-2 text-sm text-[var(--success-fg)]"
                      >
                        Corrección registrada. La ficha del productor no cambió.
                        {notice.discrepancies > 0 && (
                          <>
                            {" "}
                            Quedaron {notice.discrepancies} diferencia(s) por
                            revisar
                            {onOpenDiscrepancies && (
                              <>
                                {" — "}
                                <button
                                  type="button"
                                  onClick={onOpenDiscrepancies}
                                  className="font-semibold underline"
                                >
                                  Revisarlas en la ficha
                                </button>
                              </>
                            )}
                            .
                          </>
                        )}
                      </p>
                    )}
                    <ResponsesAccordion
                      responses={result.responses}
                      surveyId={survey.surveyId}
                      correctionRevision={result.correctionRevision ?? 0}
                      canCorrect={canCorrect}
                      onCorrect={(rows) =>
                        setCorrecting({ surveyId: survey.surveyId, rows })
                      }
                    />
                  </>
                ) : (
                  <p className="text-sm text-[var(--danger-fg)]">
                    No se pudieron cargar las respuestas.
                  </p>
                )}
              </div>
            )}
          </div>
        );
      })}
      {correcting && (
        <CorrectResponseDialog
          surveyId={correcting.surveyId}
          rows={correcting.rows}
          revision={responsesMap[correcting.surveyId]?.correctionRevision ?? 0}
          onClose={() => setCorrecting(null)}
          onSaved={(result) => handleSaved(correcting.surveyId, result)}
          onReload={() =>
            reloadResponses(correcting.surveyId, correcting.rows[0].questionId)
          }
        />
      )}
    </div>
  );
}
