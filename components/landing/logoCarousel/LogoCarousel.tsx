"use client";

import { useState } from "react";
import { Pause, Play } from "lucide-react";

const logos = [
  { src: "/logos-institucionales/logo-itm-vertical.png", alt: "ITM" },
  { src: "/logos-institucionales/logo-minciencias.png",  alt: "Minciencias", scale: 1.2 },
  { src: "/logos-institucionales/logo-envigado-sello.png", alt: "Institución Universitaria de Envigado", scale: 1.15 },
  { src: "/logos-institucionales/logo-ufps.png",         alt: "Universidad Francisco de Paula Santander Ocaña", scale: 1.15 },
  { src: "/logos-institucionales/logo-ufro.png",         alt: "Universidad de la Frontera" },
  { src: "/logos-institucionales/logo-uni-amazonia.png", alt: "Universidad de la Amazonia", scale: 1.15 },
  { src: "/logos-institucionales/logo-uni-choco.png",    alt: "Universidad Tecnológica del Chocó", scale: 1.15 },
  { src: "/logos-institucionales/logo-natucafe.png",     alt: "Natucafé" },
  { src: "/logos-institucionales/logo-terracan-colombia.png", alt: "Terra Cann Colombia", scale: 1.15 },
  { src: "/logos-institucionales/logo-gentech.png",      alt: "Gentech Biosciences" },
];

export function LogoCarousel() {
  const [paused, setPaused] = useState(false);

  return (
    <section
      aria-label="Entidades aliadas"
      className="w-full border-y border-gray-100 dark:border-white/10 bg-white dark:bg-transparent py-5"
    >
      <div className="overflow-hidden">
        {/*
          Two identical copies of the logo strip, each with symmetric px padding.
          This guarantees that -50% translateX == exactly one strip width,
          eliminating the gap-boundary jump that occurs when using flex gap.
          The second copy is decoration only: aria-hidden so screen readers
          announce each logo once. With prefers-reduced-motion the strip is
          static, so the copy is hidden and the logos wrap.
        */}
        <div
          data-paused={paused}
          className="flex animate-marquee motion-reduce:justify-center"
        >
          {[0, 1].map((setIndex) => (
            <div
              key={setIndex}
              aria-hidden={setIndex === 1}
              className="flex flex-shrink-0 items-center motion-reduce:flex-shrink motion-reduce:flex-wrap motion-reduce:justify-center motion-reduce:data-[copy=true]:hidden"
              data-copy={setIndex === 1}
            >
              {logos.map((logo) => (
                <div key={logo.src} className="flex-shrink-0 px-6 md:px-8">
                  {/*
                    Fixed-size box (not h-* w-auto): every logo occupies the same
                    footprint regardless of its own aspect ratio, so a wide lockup
                    (ITM) and a narrow/portrait mark (Gentech, UFPS) read as the
                    same "size" in the row instead of the wide one dominating it.
                  */}
                  <div className="flex h-14 w-28 md:h-16 md:w-32 items-center justify-center">
                    <img
                      src={logo.src}
                      alt={setIndex === 1 ? "" : logo.alt}
                      style={logo.scale ? { transform: `scale(${logo.scale})` } : undefined}
                      className="max-h-full max-w-full object-contain grayscale opacity-60 dark:invert dark:opacity-70"
                    />
                  </div>
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>

      {/* WCAG 2.2.2: movimiento automático de más de 5 s necesita un control de pausa. */}
      <div className="mt-2 flex justify-end px-4 motion-reduce:hidden">
        <button
          type="button"
          onClick={() => setPaused((p) => !p)}
          aria-pressed={paused}
          className="inline-flex items-center gap-1.5 rounded-md border border-brand px-2.5 py-1 text-xs font-medium text-brand hover:bg-brand-subtle-bg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
        >
          {paused ? (
            <Play className="size-3.5" aria-hidden="true" />
          ) : (
            <Pause className="size-3.5" aria-hidden="true" />
          )}
          {paused ? "Reanudar" : "Pausar"}
          <span className="sr-only"> el desplazamiento de logos</span>
        </button>
      </div>
    </section>
  );
}
