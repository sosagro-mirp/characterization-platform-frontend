import type { Metadata, Viewport } from "next";
import { JetBrains_Mono } from "next/font/google";
import { headers } from "next/headers";
import { legacyCspFromEnv } from "@/lib/security/legacyCsp";
import "./globals.css";

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-jetbrains-mono",
  subsets: ["latin"],
  weight: ["100", "200", "300", "400", "500", "600", "700", "800"],
});

export const metadata: Metadata = {
  metadataBase: new URL("https://sosagro.vercel.app"),
  title: {
    default: "SOS Agro 4C",
    template: "%s — SOS Agro 4C",
  },
  description:
    "Plataforma del proyecto SIGP 108927: fortalecimiento de capacidades científico-tecnológicas para café, cacao, cannabis y cáñamo en seis departamentos de Colombia.",
};

export const viewport: Viewport = {
  themeColor: "#14532d",
  colorScheme: "light dark",
};

/**
 * Anti-FOUC (spec 63): lee la preferencia de tema de localStorage y aplica la
 * clase `dark` en <html> antes del primer paint. No puede importar
 * lib/theme/resolveTheme.ts porque corre como script inline sin bundlear;
 * replica su lógica mínima a propósito.
 */
const THEME_INIT_SCRIPT = `
(function () {
  try {
    var raw = localStorage.getItem("sosagro.theme");
    var preference = "system";
    if (raw) {
      var parsed = JSON.parse(raw);
      var stored = parsed && parsed.state && parsed.state.preference;
      if (stored === "light" || stored === "dark" || stored === "system") {
        preference = stored;
      }
    }
    var systemPrefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
    var effective = preference === "system" ? (systemPrefersDark ? "dark" : "light") : preference;
    if (effective === "dark") {
      document.documentElement.classList.add("dark");
    }
  } catch (e) {}
})();
`;

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  // Spec 106 — leer la cabecera obliga a renderizar cada petición (el nonce es
  // distinto en cada una). `middleware.ts` lo fija en `x-nonce`.
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  return (
    <html lang="es" suppressHydrationWarning>
      <head>
        {/* Spec 106 — CSP laxa aplicada (etapa A). Va en <meta> y no en cabecera:
            una CSP en cabecera pisa la estricta que lee Next y deja sus scripts
            sin nonce (bug/frontend-csp-nonce-prod). */}
        <meta httpEquiv="Content-Security-Policy" content={legacyCspFromEnv()} />
        <script
          nonce={nonce}
          // El navegador oculta el valor del nonce en el DOM (`nonce=""`), y React lo marca como diferencia.
          suppressHydrationWarning
          dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body
        className={`${jetbrainsMono.variable} ${jetbrainsMono.className} antialiased`}
      >
        {children}
      </body>
    </html>
  );
}
