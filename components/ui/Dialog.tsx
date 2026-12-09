"use client";

import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  type ReactNode,
  type SyntheticEvent,
} from "react";

/**
 * Atributos para marcar el control con el foco inicial de un `<dialog>`.
 *
 * El `autoFocus` de React llama a `focus()` al montar y no deja el atributo
 * `autofocus` en el DOM del cliente; como el nodo se monta antes de
 * `showModal()`, ese `focus()` cae en un diálogo todavía cerrado y se pierde.
 * `data-autofocus` lo recoge `Dialog` justo después de abrir.
 */
export const dialogAutoFocus = {
  autoFocus: true,
  "data-autofocus": "",
} as const;

type ClosedBy = "any" | "closerequest" | "none";

const SIZE_CLASS = {
  sm: "max-w-sm",
  md: "max-w-md",
  lg: "max-w-lg",
  xl: "max-w-2xl",
  "2xl": "max-w-4xl",
} as const;

export interface DialogProps {
  open: boolean;
  /**
   * Se llama cuando el diálogo se cierra por `Esc`, clic fuera o `close()`.
   * Devolver `false` lo veta: el diálogo se reabre al instante (cambios sin
   * guardar; pide confirmación aparte).
   */
  onClose: () => void | false;
  /**
   * El diálogo no se puede cerrar ahora (p. ej. hay una petición en curso).
   * Bloquea `cancel` y, si el navegador cierra igual (`Esc` repetido sin
   * interacción no dispara `cancel`), lo reabre sin llamar a `onClose`.
   */
  blocked?: boolean;
  title: ReactNode;
  description?: ReactNode;
  /**
   * `closerequest` (por defecto): solo `Esc`. `any`: también clic fuera.
   * `none`: solo el desarrollador cierra (úsese con confirmación en `onCancel`).
   */
  closedBy?: ClosedBy;
  /**
   * Se dispara con `Esc`, clic fuera y `requestClose()` antes de cerrar.
   * `event.preventDefault()` mantiene el diálogo abierto (cambios sin guardar).
   */
  onCancel?: (event: SyntheticEvent<HTMLDialogElement>) => void;
  size?: keyof typeof SIZE_CLASS;
  /** Clases extra para el contenedor (relleno, ancho propio, etc.). */
  className?: string;
  titleClassName?: string;
  children?: ReactNode;
}

/** Diálogos que se cierran/reabren por dentro para reordenar la capa superior: su `close` no cuenta. */
const silentClose = new WeakSet<HTMLDialogElement>();

const FOCUSABLE =
  'button:not(:disabled), [href], input:not(:disabled):not([type="hidden"]), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])';

/**
 * Foco inicial tras abrir: el control marcado con `data-autofocus` si está
 * habilitado; si no (p. ej. un select deshabilitado mientras carga), el primer
 * control enfocable, para que el foco nunca se pierda en `<body>`.
 */
function focusInitial(dialog: HTMLDialogElement) {
  const marked = dialog.querySelector<HTMLElement>(
    "[data-autofocus]:not(:disabled)",
  );
  if (marked) {
    marked.focus();
    return;
  }
  if (dialog.contains(document.activeElement) && document.activeElement !== dialog) return;
  dialog.querySelector<HTMLElement>(FOCUSABLE)?.focus();
}

function isOutside(e: PointerEvent, dialog: HTMLDialogElement): boolean {
  const r = dialog.getBoundingClientRect();
  return (
    e.clientX < r.left ||
    e.clientX > r.right ||
    e.clientY < r.top ||
    e.clientY > r.bottom
  );
}

/**
 * Modal sobre `<dialog>` nativo (spec 105, A1). El navegador aporta página
 * inerte, foco contenido, capa superior, `Esc` y devolución del foco al
 * disparador: aquí no hay `role`, `aria-modal`, trampa de foco ni manejador de
 * `Esc`. Se abre con `showModal()` y se cierra con `close()`.
 */
export function Dialog({
  open,
  onClose,
  title,
  description,
  closedBy = "closerequest",
  onCancel,
  blocked = false,
  size = "md",
  className = "",
  titleClassName = "text-base font-semibold text-[var(--text-primary)]",
  children,
}: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descriptionId = useId();
  // `close()` por la prop `open` también dispara `close`: no se reporta de vuelta.
  const closingFromProp = useRef(false);
  const openRef = useRef(open);
  const blockedRef = useRef(blocked);

  useLayoutEffect(() => {
    openRef.current = open;
    blockedRef.current = blocked;
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      dialog.showModal();
      focusInitial(dialog);
    } else if (!open && dialog.open) {
      closingFromProp.current = true;
      dialog.close();
    }
  }, [open, blocked]);

  // Si el padre desmonta el diálogo abierto, `close()` devuelve el foco al disparador.
  useLayoutEffect(() => {
    const dialog = ref.current;
    return () => {
      if (dialog?.open) {
        closingFromProp.current = true;
        dialog.close();
      }
    };
  }, []);

  // `closedby` es Limited availability (sin Safari): atributo + fallback de clic fuera.
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    dialog.setAttribute("closedby", closedBy);
    if (closedBy !== "any" || "closedBy" in HTMLDialogElement.prototype) return;

    let pressedOutside = false;
    const onDown = (e: PointerEvent) => {
      pressedOutside = isOutside(e, dialog);
    };
    // Pulsar y soltar fuera: un arrastre de selección que termina en el fondo no cierra.
    const onUp = (e: PointerEvent) => {
      if (pressedOutside && isOutside(e, dialog)) {
        // `requestClose()` es reciente (Safari 18.4): sin él, `close()` directo.
        if (typeof dialog.requestClose === "function") dialog.requestClose();
        else dialog.close();
      }
    };
    dialog.addEventListener("pointerdown", onDown);
    dialog.addEventListener("pointerup", onUp);
    return () => {
      dialog.removeEventListener("pointerdown", onDown);
      dialog.removeEventListener("pointerup", onUp);
    };
  }, [closedBy]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      aria-describedby={description ? descriptionId : undefined}
      // `close` y `cancel` suben por React desde un diálogo anidado: solo cuenta el propio.
      onCancel={(e) => {
        if (e.target !== e.currentTarget) return;
        if (blockedRef.current) e.preventDefault();
        else onCancel?.(e);
      }}
      onClose={(e) => {
        if (e.target !== e.currentTarget) return;
        if (silentClose.delete(e.currentTarget)) return;
        if (closingFromProp.current) {
          closingFromProp.current = false;
          return;
        }
        const dialog = e.currentTarget;
        const reopen = () => {
          // Los hijos abiertos (p. ej. una confirmación) quedarían bajo el padre en la
          // capa superior: se reabren después para que vuelvan a quedar encima.
          const nested = [...dialog.querySelectorAll<HTMLDialogElement>("dialog[open]")];
          dialog.showModal();
          focusInitial(dialog);
          for (const child of nested) {
            silentClose.add(child);
            child.close();
            child.showModal();
            focusInitial(child);
          }
        };
        // `cancel` + `preventDefault()` no se respeta en un `Esc` repetido sin
        // interacción: el cierre bloqueado o vetado se revierte aquí, antes de
        // que un diálogo hijo (p. ej. una confirmación) se abra encima.
        if (blockedRef.current) {
          reopen();
          return;
        }
        if (onClose() === false) {
          reopen();
          return;
        }
        // Si el padre sigue con `open`, el diálogo se reabre.
        setTimeout(() => {
          if (openRef.current && !dialog.open && dialog.isConnected) {
            dialog.showModal();
          }
        }, 0);
      }}
      className={`m-auto max-h-[90vh] w-full ${SIZE_CLASS[size]} overflow-auto rounded-md border border-[var(--border)] bg-[var(--surface-elevated)] p-6 text-[var(--text-primary)] shadow-xl backdrop:bg-black/40 ${className}`}
    >
      {open && (
        <>
          <h1 id={titleId} className={titleClassName}>
            {title}
          </h1>
          {description && (
            <p id={descriptionId} className="mt-2 text-sm text-[var(--text-muted)]">
              {description}
            </p>
          )}
          {children}
        </>
      )}
    </dialog>
  );
}
