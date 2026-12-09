"use client";

import { useState } from "react";
import { Dialog } from "@/components/ui/Dialog";
import ConfirmDialog from "@/components/instrument-editor/ConfirmDialog";
import ConsentForm from "@/components/consents/ConsentForm";
import type { ConsentPayload } from "@/lib/consents/consentSubmission";
import type { ConsentRecord } from "@/services/consents.service";

interface ConsentModalProps {
  sessionId?: string;
  farmerId?: string;
  surveyId?: string;
  onCaptured?: (values: ConsentPayload) => void;
  defaultRespondentName?: string;
  onAccepted?: (record: ConsentRecord) => void;
  onClose: () => void;
}

/**
 * Cambio de alcance (2026-08-28, Fase 12) — overlay que monta `ConsentForm`
 * sin navegar, para abrirse desde el aviso persistente de
 * `InstrumentQuestionFlow` en cualquier punto de la aplicación del
 * instrumento. Mismo patrón visual que `DuplicateDialog.tsx`, con
 * `max-h-[90vh] overflow-y-auto` porque el texto de `ConsentForm` es más
 * largo que un diálogo de confirmación simple.
 */
export default function ConsentModal({
  sessionId,
  farmerId,
  surveyId,
  onCaptured,
  defaultRespondentName,
  onAccepted,
  onClose,
}: ConsentModalProps) {
  const [formState, setFormState] = useState({ dirty: false, submitting: false });
  const [askDiscard, setAskDiscard] = useState(false);

  // Datos sin enviar (D105-2): el cierre pide confirmación en lugar de perder
  // el nombre y las autorizaciones. Devolver `false` reabre al instante si el
  // navegador cierra igual (Esc repetido).
  function requestClose(): void | false {
    if (formState.submitting) return false;
    if (formState.dirty) {
      setAskDiscard(true);
      return false;
    }
    onClose();
  }

  return (
    <Dialog
      open
      onClose={requestClose}
      onCancel={(e) => {
        if (formState.submitting || formState.dirty) {
          e.preventDefault();
          requestClose();
        }
      }}
      title="Consentimiento informado"
      className="relative"
      titleClassName="pr-8 text-base font-semibold text-text-primary"
    >
      <button
        type="button"
        onClick={requestClose}
        aria-label="Cerrar"
        className="absolute right-4 top-4 shrink-0 rounded-lg p-1 text-text-muted hover:bg-surface-muted transition-colors"
      >
        <svg
          xmlns="http://www.w3.org/2000/svg"
          fill="none"
          viewBox="0 0 24 24"
          strokeWidth="1.5"
          stroke="currentColor"
          className="size-5"
          aria-hidden="true"
        >
          <path strokeLinecap="round" strokeLinejoin="round" d="M6 18 18 6M6 6l12 12" />
        </svg>
      </button>

      <div className="mt-4">
        <ConsentForm
          sessionId={sessionId}
          farmerId={farmerId}
          surveyId={surveyId}
          onCaptured={onCaptured}
          defaultRespondentName={defaultRespondentName}
          onAccepted={onAccepted}
          onStateChange={setFormState}
        />
      </div>

      <ConfirmDialog
        open={askDiscard}
        title="¿Descartar el consentimiento?"
        description="Hay datos sin enviar: el nombre o las autorizaciones marcadas se perderán."
        confirmLabel="Descartar"
        destructive
        onCancel={() => setAskDiscard(false)}
        onConfirm={() => {
          setAskDiscard(false);
          onClose();
        }}
      />
    </Dialog>
  );
}
