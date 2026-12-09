"use client";

import { useRef, useState } from "react";
import { flushSync } from "react-dom";
import {
  CreateUserRequest,
  RoleSummary,
  UpdateUserRequest,
  UserDetail,
} from "@/app/(admin)/types";
import RoleSelect from "./RoleSelect";
import { focusFirstInvalid } from "@/lib/forms/focusFirstInvalid";
import { FieldError } from "@/components/ui/FieldError";

type FieldErrors = {
  name?: string;
  lastName?: string;
  email?: string;
  password?: string;
  roleId?: string;
};

type UserFormMode = "create" | "edit";

interface UserFormProps {
  mode: UserFormMode;
  roles: RoleSummary[];
  initial?: UserDetail;
  onSubmit: (data: CreateUserRequest | UpdateUserRequest) => Promise<void>;
  submitLabel?: string;
  emailError?: string | null;
}

export default function UserForm({
  mode,
  roles,
  initial,
  onSubmit,
  submitLabel,
  emailError,
}: UserFormProps) {
  const [name, setName] = useState(initial?.name ?? "");
  const [lastName, setLastName] = useState(initial?.lastName ?? "");
  const [email, setEmail] = useState(initial?.email ?? "");
  const [password, setPassword] = useState("");
  const [roleId, setRoleId] = useState(initial?.role?.roleId ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
  const formRef = useRef<HTMLFormElement>(null);

  function validate(): FieldErrors {
    const errors: FieldErrors = {};
    if (!name.trim()) errors.name = "Ingresa el nombre.";
    if (!lastName.trim()) errors.lastName = "Ingresa el apellido.";
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!email.trim() || !emailRegex.test(email.trim())) {
      errors.email = "Correo electrónico no válido.";
    }
    if (mode === "create" && password.length < 8) {
      errors.password = "La contraseña debe tener al menos 8 caracteres.";
    } else if (mode === "edit" && password && password.length < 8) {
      errors.password = "Si cambias la contraseña, debe tener al menos 8 caracteres.";
    }
    if (!roleId) errors.roleId = "Selecciona un rol.";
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

    setSaving(true);
    try {
      if (mode === "create") {
        const payload: CreateUserRequest = {
          name: name.trim(),
          lastName: lastName.trim(),
          email: email.trim(),
          password,
          roleId,
        };
        await onSubmit(payload);
      } else {
        const payload: UpdateUserRequest = {};
        if (name.trim() !== initial?.name) payload.name = name.trim();
        if (lastName.trim() !== initial?.lastName) payload.lastName = lastName.trim();
        if (email.trim() !== initial?.email) payload.email = email.trim();
        if (password) payload.password = password;
        if (roleId !== initial?.role?.roleId) payload.roleId = roleId;
        await onSubmit(payload);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error al guardar.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form ref={formRef} onSubmit={handleSubmit} className="space-y-5" noValidate>
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div>
          <label htmlFor="user-name" className="block text-sm font-medium text-[var(--text-primary)] mb-1">
            Nombre <span className="text-[var(--danger-fg)]">*</span>
          </label>
          <input
            id="user-name"
            type="text"
            required
            maxLength={50}
            value={name}
            onChange={(e) => setName(e.target.value)}
            aria-invalid={fieldErrors.name ? true : undefined}
            aria-describedby={fieldErrors.name ? "user-name-error" : undefined}
            className="w-full rounded-md border border-[var(--border)] px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--brand)]"
          />
          <FieldError id="user-name-error" message={fieldErrors.name} />
        </div>
        <div>
          <label htmlFor="user-last-name" className="block text-sm font-medium text-[var(--text-primary)] mb-1">
            Apellido <span className="text-[var(--danger-fg)]">*</span>
          </label>
          <input
            id="user-last-name"
            type="text"
            required
            maxLength={50}
            value={lastName}
            onChange={(e) => setLastName(e.target.value)}
            aria-invalid={fieldErrors.lastName ? true : undefined}
            aria-describedby={fieldErrors.lastName ? "user-last-name-error" : undefined}
            className="w-full rounded-md border border-[var(--border)] px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--brand)]"
          />
          <FieldError id="user-last-name-error" message={fieldErrors.lastName} />
        </div>
      </div>

      <div>
        <label htmlFor="user-email" className="block text-sm font-medium text-[var(--text-primary)] mb-1">
          Correo electrónico <span className="text-[var(--danger-fg)]">*</span>
        </label>
        <input
          id="user-email"
          type="email"
          required
          maxLength={100}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          aria-invalid={fieldErrors.email || emailError ? true : undefined}
          aria-describedby={
            fieldErrors.email ? "user-email-error" : emailError ? "user-email-server-error" : undefined
          }
          className="w-full rounded-md border border-[var(--border)] px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--brand)]"
        />
        <FieldError id="user-email-error" message={fieldErrors.email} />
        <FieldError id="user-email-server-error" message={emailError} />
      </div>

      <div>
        <label htmlFor="user-password" className="block text-sm font-medium text-[var(--text-primary)] mb-1">
          Contraseña{" "}
          {mode === "create" && (
            <span className="text-[var(--danger-fg)]">*</span>
          )}
        </label>
        <input
          id="user-password"
          type="password"
          autoComplete="new-password"
          required={mode === "create"}
          minLength={8}
          maxLength={72}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          aria-invalid={fieldErrors.password ? true : undefined}
          aria-describedby={fieldErrors.password ? "user-password-error" : undefined}
          placeholder={
            mode === "edit" ? "Dejar vacío para no cambiar" : "Mínimo 8 caracteres"
          }
          className="w-full rounded-md border border-[var(--border)] px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[var(--brand)]"
        />
        <FieldError id="user-password-error" message={fieldErrors.password} />
        {mode === "edit" && (
          <p className="mt-1 text-xs text-[var(--text-muted)]">
            Si estableces una nueva contraseña, el usuario deberá cambiarla en su próximo inicio de sesión.
          </p>
        )}
      </div>

      <div>
        <label htmlFor="user-role" className="block text-sm font-medium text-[var(--text-primary)] mb-1">
          Rol <span className="text-[var(--danger-fg)]">*</span>
        </label>
        <RoleSelect
          id="user-role"
          roles={roles}
          value={roleId}
          onChange={setRoleId}
          required
          aria-invalid={fieldErrors.roleId ? true : undefined}
          aria-describedby={fieldErrors.roleId ? "user-role-error" : undefined}
        />
        <FieldError id="user-role-error" message={fieldErrors.roleId} />
      </div>

      {error && (
        <p
          role="alert"
          className="text-sm text-[var(--danger-fg)] rounded-md bg-[var(--danger-bg)] px-3 py-2"
        >
          {error}
        </p>
      )}

      <button
        type="submit"
        disabled={saving}
        className="rounded-md bg-[var(--brand)] px-5 py-2 text-sm font-medium text-[var(--brand-foreground)] hover:bg-[var(--brand-hover)] transition-colors disabled:opacity-50"
      >
        {saving ? "Guardando…" : submitLabel ?? "Guardar"}
      </button>
    </form>
  );
}
