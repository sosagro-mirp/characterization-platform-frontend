"use client";

import { useRef, useState } from "react";
import { flushSync } from "react-dom";
import { changePassword } from "@/services/auth.service";
import { useAuthStore } from "@/store/useAuthStore";
import { ApiError } from "@/lib/apiClient";
import { defaultRouteForRole } from "@/lib/roleRouting";
import { focusFirstInvalid } from "@/lib/forms/focusFirstInvalid";
import { FieldError } from "@/components/ui/FieldError";

type FieldErrors = {
  currentPassword?: string;
  newPassword?: string;
  confirmPassword?: string;
};

export default function ChangePasswordForm() {
  const user = useAuthStore((s) => s.user);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const formRef = useRef<HTMLFormElement>(null);
  const [loading, setLoading] = useState(false);

  function validate(): FieldErrors {
    const errors: FieldErrors = {};
    if (!currentPassword) errors.currentPassword = "Ingresa tu contraseña actual.";
    if (!newPassword) {
      errors.newPassword = "Ingresa la nueva contraseña.";
    } else if (newPassword.length < 8) {
      errors.newPassword = "La nueva contraseña debe tener al menos 8 caracteres.";
    } else if (newPassword === currentPassword) {
      errors.newPassword = "La nueva contraseña debe ser diferente a la actual.";
    }
    if (newPassword && newPassword !== confirmPassword) {
      errors.confirmPassword = "Las contraseñas no coinciden.";
    }
    return errors;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const errors = validate();
    // flushSync: el foco necesita que `aria-invalid` ya esté en el DOM.
    flushSync(() => setFieldErrors(errors));
    if (Object.keys(errors).length > 0) {
      focusFirstInvalid(formRef.current);
      return;
    }
    setLoading(true);
    try {
      await changePassword({ currentPassword, newPassword });
      window.location.href = defaultRouteForRole(user?.role);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        setError("La contraseña actual es incorrecta.");
      } else if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError("No fue posible cambiar la contraseña. Intenta de nuevo.");
      }
      setLoading(false);
    }
  }

  return (
    <div className="w-full max-w-md">
      <div className="mb-6 rounded-xl border border-[var(--brand)]/30 bg-[var(--brand)]/5 px-4 py-3 text-sm text-[var(--text-primary)]">
        Por seguridad, debes establecer una contraseña personal antes de continuar.
        Tu contraseña temporal fue asignada por el administrador.
      </div>

      <form ref={formRef} onSubmit={handleSubmit} className="space-y-4" noValidate>
        <div>
          <label htmlFor="change-current-password" className="block text-sm font-medium text-[var(--text-primary)] mb-1">
            Contraseña actual <span className="text-[var(--danger-fg)]">*</span>
          </label>
          <input
            id="change-current-password"
            type="password"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            disabled={loading}
            aria-invalid={fieldErrors.currentPassword ? true : undefined}
            aria-describedby={fieldErrors.currentPassword ? "change-current-password-error" : undefined}
            autoComplete="current-password"
            className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text-primary)] focus:outline-none focus:ring-2 focus:ring-[var(--brand)] disabled:opacity-60"
          />
          <FieldError id="change-current-password-error" message={fieldErrors.currentPassword} />
        </div>

        <div>
          <label htmlFor="change-new-password" className="block text-sm font-medium text-[var(--text-primary)] mb-1">
            Nueva contraseña <span className="text-[var(--danger-fg)]">*</span>
          </label>
          <input
            id="change-new-password"
            type="password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            disabled={loading}
            aria-invalid={fieldErrors.newPassword ? true : undefined}
            aria-describedby={fieldErrors.newPassword ? "change-new-password-error" : undefined}
            autoComplete="new-password"
            placeholder="Mínimo 8 caracteres"
            className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--brand)] disabled:opacity-60"
          />
          <FieldError id="change-new-password-error" message={fieldErrors.newPassword} />
        </div>

        <div>
          <label htmlFor="change-confirm-password" className="block text-sm font-medium text-[var(--text-primary)] mb-1">
            Confirmar nueva contraseña <span className="text-[var(--danger-fg)]">*</span>
          </label>
          <input
            id="change-confirm-password"
            type="password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            disabled={loading}
            aria-invalid={fieldErrors.confirmPassword ? true : undefined}
            aria-describedby={fieldErrors.confirmPassword ? "change-confirm-password-error" : undefined}
            autoComplete="new-password"
            placeholder="Repite la nueva contraseña"
            className="w-full rounded-lg border border-[var(--border)] bg-[var(--surface)] px-3 py-2 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:ring-2 focus:ring-[var(--brand)] disabled:opacity-60"
          />
          <FieldError id="change-confirm-password-error" message={fieldErrors.confirmPassword} />
        </div>

        {error && (
          <p
            role="alert"
            className="text-sm text-[var(--danger-fg)] rounded-lg bg-[var(--danger-bg)] px-3 py-2"
          >
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={loading}
          className="w-full rounded-xl bg-[var(--brand)] px-4 py-2.5 text-sm font-medium text-[var(--brand-foreground)] hover:bg-[var(--brand-hover)] transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {loading ? "Guardando…" : "Establecer nueva contraseña"}
        </button>
      </form>
    </div>
  );
}
