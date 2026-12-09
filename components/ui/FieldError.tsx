/**
 * Mensaje de error de un campo (spec 105, M2). El control lo referencia con
 * `aria-describedby={id}` y `aria-invalid`; sin mensaje no renderiza nada.
 */
export function FieldError({
  id,
  message,
}: {
  id: string;
  message?: string | null;
}) {
  if (!message) return null;
  return (
    <p id={id} className="mt-1.5 text-xs text-[var(--danger-fg)]">
      {message}
    </p>
  );
}
