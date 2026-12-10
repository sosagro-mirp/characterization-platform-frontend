import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { MUST_CHANGE_COOKIE, ROLE_COOKIE, SESSION_COOKIE } from "@/lib/sessionCookie";
import { isSafeRedirectPath } from "@/lib/safeRedirect";
import {
  defaultRouteForRole,
  isProtectedPath,
  legacyCampaignRedirect,
  PANEL_ROLES,
} from "@/lib/roleRouting";
import {
  buildContentSecurityPolicy,
  buildReportingEndpointsHeader,
  generateNonce,
} from "@/lib/security/csp";

// Spec 106 — la CSP estricta se sirve en Report-Only mientras la laxa sigue
// aplicada desde un <meta> de `app/layout.tsx`. El nonce se propaga a Next por
// la cabecera de la petición, y el layout lo lee de `x-nonce` para el script
// anti-FOUC.
const apiOrigin = (
  process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:3000"
).replace(/\/$/, "");
const mediaOrigin = (process.env.NEXT_PUBLIC_MEDIA_ORIGIN ?? "").replace(
  /\/$/,
  "",
);

function nextWithCsp(request: NextRequest) {
  const nonce = generateNonce();
  const isDev = process.env.NODE_ENV !== "production";
  const csp = buildContentSecurityPolicy({
    nonce,
    isDev,
    apiOrigin,
    mediaOrigin: mediaOrigin || undefined,
  });
  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-nonce", nonce);
  requestHeaders.set("Content-Security-Policy-Report-Only", csp);
  // Next toma el nonce de `content-security-policy` antes que de la versión
  // Report-Only. Sin esto, en producción sus scripts salían sin nonce
  // (bug/frontend-csp-nonce-prod). Es una cabecera de la petición: no llega al
  // navegador, que solo recibe la política en Report-Only.
  requestHeaders.set("Content-Security-Policy", csp);
  const response = NextResponse.next({ request: { headers: requestHeaders } });
  // No se pone aquí ninguna CSP *aplicada*: Next copia a la petición las
  // cabeceras de respuesta del middleware y pisaría la estricta. La laxa va en
  // un <meta> de `app/layout.tsx` (bug/frontend-csp-nonce-prod).
  // DEBT: las respuestas que no son HTML (estáticos, imágenes, API) y la 500
  // por defecto de Next (`_global-error`, con su propio <html>) ya no reciben
  // CSP aplicada; antes la ponía `next.config.ts` en todas las rutas.
  response.headers.set("Content-Security-Policy-Report-Only", csp);
  response.headers.set(
    "Reporting-Endpoints",
    buildReportingEndpointsHeader(request.nextUrl.origin),
  );
  return response;
}

export function middleware(request: NextRequest) {
  // --- MAINTENANCE MODE ---
  const isMaintenanceMode = process.env.NEXT_PUBLIC_MAINTENANCE_MODE === "true";
  if (isMaintenanceMode && request.nextUrl.pathname !== "/maintenance") {
    return NextResponse.redirect(new URL("/maintenance", request.url));
  }
  // --- END MAINTENANCE MODE ---

  const { pathname } = request.nextUrl;
  const hasSession = request.cookies.get(SESSION_COOKIE)?.value === "1";
  const role = request.cookies.get(ROLE_COOKIE)?.value
    ? decodeURIComponent(request.cookies.get(ROLE_COOKIE)!.value)
    : null;

  // Spec 104 — rutas de campañas retiradas.
  const legacyTarget = legacyCampaignRedirect(pathname);
  if (legacyTarget) {
    return NextResponse.redirect(new URL(legacyTarget, request.url));
  }

  const isProtected = isProtectedPath(pathname);

  if (isProtected) {
    if (!hasSession) {
      const loginUrl = new URL("/login", request.url);
      // Solo el pathname (sin `search`): evita que un `?from=` existente quede
      // anidado dentro del nuevo `from` y dispare el crecimiento exponencial de
      // la URL en el bucle de redirección.
      loginUrl.searchParams.set("from", pathname);
      return NextResponse.redirect(loginUrl);
    }

    const mustChange = request.cookies.get(MUST_CHANGE_COOKIE)?.value === "1";
    if (mustChange && pathname !== "/change-password") {
      return NextResponse.redirect(new URL("/change-password", request.url));
    }

    if (pathname.startsWith("/admin")) {
      if (!role || !PANEL_ROLES.has(role)) {
        return NextResponse.redirect(
          new URL(defaultRouteForRole(role), request.url),
        );
      }
      if (
        role === "researcher" &&
        (pathname === "/admin/users" || pathname.startsWith("/admin/users/"))
      ) {
        return NextResponse.redirect(
          new URL("/admin/instruments", request.url),
        );
      }
    }

    return nextWithCsp(request);
  }

  if (pathname === "/login" && hasSession) {
    const from = request.nextUrl.searchParams.get("from");
    const target = isSafeRedirectPath(from) ? from : defaultRouteForRole(role);
    return NextResponse.redirect(new URL(target, request.url));
  }

  return nextWithCsp(request);
}

export const config = {
  matcher: [
    /*
     * Applies middleware to all routes except:
     * - Next.js static files (_next/static, _next/image, favicon.ico)
     * - Files with an extension (images, fonts, etc.)
     */
    "/((?!_next/static|_next/image|favicon.ico|.*\\..*).*)",
  ],
};
