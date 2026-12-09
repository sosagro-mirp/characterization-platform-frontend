"use client";

import { useRef, useState } from "react";
import { flushSync } from "react-dom";
import { useRouter, useSearchParams } from "next/navigation";
import { Eye, EyeOff } from "lucide-react";
import { login } from "@/services/auth.service";
import { ApiError } from "@/lib/apiClient";
import { isSafeRedirectPath } from "@/lib/safeRedirect";
import { defaultRouteForRole } from "@/lib/roleRouting";
import { focusFirstInvalid } from "@/lib/forms/focusFirstInvalid";
import { FieldError } from "@/components/ui/FieldError";

type FieldErrors = { email?: string; password?: string };

export default function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const from = searchParams.get("from");

  const registered = searchParams.get("registered") === "true";

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const formRef = useRef<HTMLFormElement>(null);
  const [loading, setLoading] = useState(false);

  function validate(): FieldErrors {
    const errors: FieldErrors = {};
    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      errors.email = "Ingresa tu correo electrónico.";
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      errors.email = "El correo electrónico no tiene un formato válido.";
    }
    if (!password) {
      errors.password = "Ingresa tu contraseña.";
    } else if (password.length < 8) {
      errors.password = "La contraseña debe tener al menos 8 caracteres.";
    }
    return errors;
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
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
      const { user } = await login({ email: email.trim(), password });
      if (user.mustChangePassword) {
        router.replace("/change-password");
        return;
      }
      const target = isSafeRedirectPath(from) ? from : defaultRouteForRole(user.role);
      router.replace(target);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        setError("Credenciales inválidas. Verifica tu correo y contraseña.");
      } else if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError("No fue posible iniciar sesión. Intenta de nuevo.");
      }
      setLoading(false);
    }
  }

  const inputClass =
    "w-full box-border border-0 border-b border-[var(--border)] bg-transparent px-0.5 py-2 font-mono text-[13.5px] text-text-primary outline-none placeholder:text-text-muted focus:border-brand disabled:opacity-60";

  return (
    <form ref={formRef} onSubmit={handleSubmit} className="flex flex-col" noValidate>
      {registered && (
        <p
          role="status"
          className="mb-6 rounded-md border border-brand/30 bg-brand-subtle-bg px-3 py-2 text-sm text-brand-subtle-fg"
        >
          Cuenta creada exitosamente. Ya puedes iniciar sesión.
        </p>
      )}

      {error && (
        <p
          role="alert"
          className="mb-6 rounded-md border border-[var(--danger-fg)]/30 bg-[var(--danger-bg)] px-3.5 py-3 text-xs leading-relaxed text-[var(--danger-fg)]"
        >
          {error}
        </p>
      )}

      <div className="mb-6">
      <label htmlFor="login-email" className="block">
        <div className="mb-1.5 text-[11.5px] text-text-muted">Correo electrónico</div>
        <input
          id="login-email"
          type="email"
          required
          autoComplete="email"
          placeholder="nombre@correo.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          disabled={loading}
          aria-invalid={fieldErrors.email ? true : undefined}
          aria-describedby={fieldErrors.email ? "login-email-error" : undefined}
          className={inputClass}
        />
      </label>
      <FieldError id="login-email-error" message={fieldErrors.email} />
      </div>

      <div className="mb-8">
      <label htmlFor="login-password" className="block">
        <div className="mb-1.5 flex items-baseline justify-between gap-2.5">
          <span className="text-[11.5px] text-text-muted">Contraseña</span>
          <button
            type="button"
            onClick={() => setShowPassword((v) => !v)}
            disabled={loading}
            aria-pressed={showPassword}
            aria-label={showPassword ? "Ocultar contraseña" : "Mostrar contraseña"}
            className="flex items-center gap-1 text-[11px] font-medium text-brand hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2 rounded disabled:opacity-60"
          >
            {showPassword ? <EyeOff size={14} /> : <Eye size={14} />}
            {showPassword ? "ocultar" : "mostrar"}
          </button>
        </div>
        <input
          id="login-password"
          type={showPassword ? "text" : "password"}
          required
          minLength={8}
          autoComplete="current-password"
          placeholder="••••••••"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          disabled={loading}
          aria-invalid={fieldErrors.password ? true : undefined}
          aria-describedby={fieldErrors.password ? "login-password-error" : undefined}
          className={inputClass}
        />
      </label>
      <FieldError id="login-password-error" message={fieldErrors.password} />
      </div>

      <button
        type="submit"
        disabled={loading}
        className="w-full rounded-md bg-brand py-3.5 text-[13.5px] font-semibold text-brand-foreground transition-colors hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2"
      >
        {loading ? "Verificando…" : "Ingresar"}
      </button>
    </form>
  );
}
