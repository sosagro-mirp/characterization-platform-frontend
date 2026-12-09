"use client";

import { useEffect, useState } from "react";
import type { FieldMeta } from "@/lib/selection-criteria/record-fields";
import { listRecordFields } from "@/services/selection-criteria.service";

/** Spec 115 — catálogo de campos de la ficha; si falla, `error` y lista vacía. */
export function useRecordFields(): { fields: FieldMeta[]; error: string | null } {
  const [fields, setFields] = useState<FieldMeta[]>([]);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    listRecordFields()
      .then(setFields)
      .catch(() =>
        setError("No se pudo cargar el catálogo de campos de la ficha."),
      );
  }, []);
  return { fields, error };
}
