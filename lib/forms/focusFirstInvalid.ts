/**
 * Enfoca el primer control marcado con `aria-invalid="true"` dentro de un
 * formulario. Se llama tras un envío fallido para que el foco llegue al campo
 * con error (spec 105, M2). Devuelve si enfocó algo.
 */
export function focusFirstInvalid(
  form: Pick<ParentNode, "querySelector"> | null | undefined,
): boolean {
  const field = form?.querySelector<HTMLElement>('[aria-invalid="true"]');
  if (!field) return false;
  field.focus();
  return true;
}
