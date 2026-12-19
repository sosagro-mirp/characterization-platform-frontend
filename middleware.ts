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

// Spec 106 — la CSP estricta se sirve aplicada, con un nonce por petición. El
// nonce se propaga a Next por la cabecera de la petición, y el layout lo lee de
// `x-nonce` para el script anti-FOUC.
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
  // De esta cabecera de la petición saca Next el nonce para sus scripts.
  requestHeaders.set("Content-Security-Policy", csp);
  const response = NextResponse.next({ request: { headers: requestHeaders } });
  // Next copia a la petición las cabeceras de respuesta del middleware. Debe ser
  // la misma política, con el mismo nonce: otra CSP aquí o en `next.config.ts`
  // dejaría sus scripts sin nonce (bug/frontend-csp-nonce-prod).
  // DEBT: el `matcher` excluye toda ruta con un punto, no solo los archivos: una
  // página como `/encuesta/a.b` o un 404 como `/no.existe` salen sin CSP.
  // `_global-error` (la 500 por defecto de Next) es estática y no lleva nonce: si
  // la recibe, sus scripts se bloquean y generan reportes, pero el texto se ve.
  response.headers.set("Content-Security-Policy", csp);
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
