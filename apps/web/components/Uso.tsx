"use client";

import { useEffect } from "react";
import { iniciarUso } from "@ancla/valoracion/uso";

/** Arranca PostHog (clics, mapas de calor, búsquedas) si hay clave y el usuario no desactivó el uso anónimo. */
export function Uso({ permitido }: { permitido: boolean }) {
  useEffect(() => {
    iniciarUso({ clave: process.env.NEXT_PUBLIC_POSTHOG_KEY, host: process.env.NEXT_PUBLIC_POSTHOG_HOST }, permitido);
  }, [permitido]);
  return null;
}
