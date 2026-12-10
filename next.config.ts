import type { NextConfig } from "next";

// Spec 106: la CSP estricta (Report-Only) la sirve `middleware.ts` y la laxa
// aplicada va en un <meta> de `app/layout.tsx`. No se declara aquí: Next copia
// estas cabeceras también a la petición, y una CSP aquí pisaba la estricta y
// dejaba a Next sin nonce (bug/frontend-csp-nonce-prod).
const securityHeaders = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=()",
  },
];

const nextConfig: NextConfig = {
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
