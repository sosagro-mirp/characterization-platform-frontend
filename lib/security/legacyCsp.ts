// Spec 106 (bug/frontend-csp-nonce-prod) — CSP laxa aplicada de la etapa A, a
// partir de las variables de entorno. La usa `app/layout.tsx` en un
// `<meta http-equiv>`; ver `buildLegacyContentSecurityPolicy`.
import { buildLegacyContentSecurityPolicy } from "@/lib/security/csp";

const stripSlash = (value: string) => value.replace(/\/$/, "");

export function legacyCspFromEnv(): string {
  const mediaOrigin = stripSlash(process.env.NEXT_PUBLIC_MEDIA_ORIGIN ?? "");
  return buildLegacyContentSecurityPolicy({
    isDev: process.env.NODE_ENV !== "production",
    apiOrigin: stripSlash(
      process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:3000",
    ),
    mediaOrigin: mediaOrigin || undefined,
  });
}
