"use client";

import { useRef, useState } from "react";
import { flushSync } from "react-dom";
import { useRouter } from "next/navigation";
import { register } from "@/services/auth.service";
import { ApiError } from "@/lib/apiClient";
import { focusFirstInvalid } from "@/lib/forms/focusFirstInvalid";
import { FieldError } from "@/components/ui/FieldError";

type FieldErrors = {
  name?: string;
  lastName?: string;
  email?: string;
  password?: string;
  validationCode?: string;
};

export default function RegisterForm() {
  const router = useRouter();

  const [name, setName] = useState("");
  const [lastName, setLastName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [validationCode, setValidationCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const formRef = useRef<HTMLFormElement>(null);
  const [loading, setLoading] = useState(false);

  function validate(): FieldErrors {
    const errors: FieldErrors = {};
    if (!name.trim()) errors.name = "Ingresa tu nombre.";
    if (!lastName.trim()) errors.lastName = "Ingresa tu apellido.";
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
    if (!validationCode.trim()) errors.validationCode = "Ingresa el código de validación.";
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
      await register({
        name: name.trim(),
        lastName: lastName.trim(),
        email: email.trim(),
        password,
        validationCode: validationCode.trim(),
      });
      router.replace("/login?registered=true");
    } catch (err) {
      if (err instanceof ApiError && err.status === 403) {
        setError("Código de validación incorrecto.");
      } else if (err instanceof ApiError && err.status === 409) {
        setError("Este correo ya está registrado. Intenta iniciar sesión.");
      } else if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError("No fue posible completar el registro. Intenta de nuevo.");
      }
      setLoading(false);
    }
  }

  const inputClass =
    "w-full box-border border-0 border-b border-[var(--border)] bg-transparent px-0.5 py-2 font-mono text-[13.5px] text-text-primary outline-none placeholder:text-text-muted focus:border-brand disabled:opacity-60";

  return (
    <form ref={formRef} onSubmit={handleSubmit} className="flex flex-col" noValidate>
      {error && (
        <p
          role="alert"
          className="mb-6 rounded-md border border-[var(--danger-fg)]/30 bg-[var(--danger-bg)] px-3.5 py-3 text-xs leading-relaxed text-[var(--danger-fg)]"
        >
          {error}
        </p>
      )}

      <div className="mb-6 grid grid-cols-1 gap-6 sm:grid-cols-2">
        <label htmlFor="register-name" className="block">
          <div className="mb-1.5 text-[11.5px] text-text-muted">Nombre</div>
          <input
            id="register-name"
            type="text"
            required
            autoComplete="given-name"
            placeholder="Nombre"
            value={name}
            onChange={(e) => setName(e.target.value)}
            disabled={loading}
            aria-invalid={fieldErrors.name ? true : undefined}
            aria-describedby={fieldErrors.name ? "register-name-error" : undefined}
            className={inputClass}
          />
          <FieldError id="register-name-error" message={fieldErrors.name} />
        </label>
        <label htmlFor="register-last-name" className="block">
          <div className="mb-1.5 text-[11.5px] text-text-muted">Apellido</div>
          <input
            id="register-last-name"
            type="text"
            required
            autoComplete="family-name"
            placeholder="Apellido"
            value={lastName}
            onChange={(e) => setLastName(e.target.value)}
            disabled={loading}
            aria-invalid={fieldErrors.lastName ? true : undefined}
            aria-describedby={fieldErrors.lastName ? "register-last-name-error" : undefined}
            className={inputClass}
          />
          <FieldError id="register-last-name-error" message={fieldErrors.lastName} />
        </label>
      </div>

      <label htmlFor="register-email" className="block mb-6">
        <div className="mb-1.5 text-[11.5px] text-text-muted">Correo electrónico</div>
        <input
          id="register-email"
          type="email"
          required
          autoComplete="email"
          placeholder="nombre@correo.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          disabled={loading}
          aria-invalid={fieldErrors.email ? true : undefined}
          aria-describedby={fieldErrors.email ? "register-email-error" : undefined}
          className={inputClass}
        />
        <FieldError id="register-email-error" message={fieldErrors.email} />
      </label>

      <label htmlFor="register-password" className="block mb-6">
        <div className="mb-1.5 text-[11.5px] text-text-muted">Contraseña</div>
        <input
          id="register-password"
          type="password"
          required
          minLength={8}
          autoComplete="new-password"
          placeholder="••••••••"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          disabled={loading}
          aria-invalid={fieldErrors.password ? true : undefined}
          aria-describedby={fieldErrors.password ? "register-password-error" : undefined}
          className={inputClass}
        />
        <FieldError id="register-password-error" message={fieldErrors.password} />
      </label>

      <label htmlFor="register-validation-code" className="block mb-8">
        <div className="mb-1.5 text-[11.5px] text-text-muted">Código de validación</div>
        <input
          id="register-validation-code"
          type="text"
          required
          autoComplete="off"
          placeholder="Código compartido en la presentación"
          value={validationCode}
          onChange={(e) => setValidationCode(e.target.value)}
          disabled={loading}
          aria-invalid={fieldErrors.validationCode ? true : undefined}
          aria-describedby={fieldErrors.validationCode ? "register-validation-code-error" : undefined}
          className={inputClass}
        />
        <FieldError id="register-validation-code-error" message={fieldErrors.validationCode} />
      </label>

      <button
        type="submit"
        disabled={loading}
        className="w-full rounded-md bg-brand py-3.5 text-[13.5px] font-semibold text-brand-foreground transition-colors hover:bg-brand-hover disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand focus-visible:ring-offset-2"
      >
        {loading ? "Creando cuenta…" : "Crear cuenta"}
      </button>
    </form>
  );
}
