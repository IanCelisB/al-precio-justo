/**
 * Marca "Balanza" de Al Precio Justo: papel y tinta en claro (por defecto), carbón en oscuro, acento oro
 * plano. Los mismos valores que packages/valoracion/src/apariencia.ts y apps/web/app/globals.css.
 */
import { ACENTOS, PALETA } from "@ancla/valoracion/apariencia";

const a = ACENTOS.oro;

export const oscuro = {
  ...PALETA.oscuro,
  ...a.oscuro,
  barra: "#3A3B42",
  pastel: ["#1B2130", "#142620", "#211D2A", "#2A2417", "#1C1F26"], cFg: "#F4F2ED", borde: "rgba(255,255,255,0.08)",
};

export const claro: typeof oscuro = {
  ...PALETA.claro,
  ...a.claro,
  barra: "#16181D",
  pastel: ["#ECEFF5", "#E4F2EB", "#F0ECF2", "#F6EEDD", "#EEF0F2"], cFg: "#16181D", borde: "rgba(22,24,29,0.07)",
};

export type Tema = typeof oscuro;

/** Jerarquía: Fraunces para lo que se mira primero (titulares, veredicto, precios); Figtree para leer. */
export const fuentes = {
  head: "Fraunces_700Bold",
  headMedio: "Fraunces_600SemiBold",
  ui: "Figtree_400Regular",
  uiBold: "Figtree_600SemiBold",
  mono: "DMMono_400Regular",
};
