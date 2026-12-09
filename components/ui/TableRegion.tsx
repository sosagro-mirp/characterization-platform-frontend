import type { ReactNode } from "react";

/**
 * Región con nombre y scroll horizontal accesible por teclado para una tabla
 * (spec 105, M4). `tabIndex={0}` permite desplazarla con el teclado cuando la
 * tabla no cabe en pantallas estrechas.
 */
export function TableRegion({
  label,
  className = "",
  children,
}: {
  label: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div
      role="region"
      aria-label={label}
      tabIndex={0}
      className={`overflow-x-auto focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--brand)] ${className}`}
    >
      {children}
    </div>
  );
}
