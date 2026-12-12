/**
 * Marca "Balanza": papel cálido y tinta en el tema claro (por defecto), carbón en el oscuro, y un
 * solo acento plano, oro (el "precio justo"), sin degradados. El verde y el rojo quedan reservados
 * para "barata" y "cara". Preferencias de Configuración, iguales en web y móvil.
 *
 * Tipografía (la misma en web y móvil):
 *  - Títulos y cifras grandes: Fraunces (serif editorial: confianza, tono de informe financiero).
 *  - Interfaz y texto: Figtree.
 *  - Números en tablas y gráficos: DM Mono.
 */

export type ModoTema = "sistema" | "claro" | "oscuro";
export type Acento = "oro" | "azul" | "menta" | "coral";

export interface Preferencias {
  tema: ModoTema;
  acento: Acento;
  divisa: string;       // código ISO: CLP (por defecto), USD o EUR
  analitica: boolean;   // enviar vistas anónimas para tendencias
  /** Versión del formato guardado. Desde la 2 la divisa por defecto es CLP. */
  v: number;
}

/** Divisas que se pueden elegir en Configuración (la primera es la de por defecto). */
export const CODIGOS_DIVISA = ["CLP", "USD", "EUR"] as const;

export const PREFERENCIAS_POR_DEFECTO: Preferencias = { tema: "claro", acento: "oro", divisa: "CLP", analitica: true, v: 2 };
export const CLAVE_PREFERENCIAS = "apj.preferencias";

export const MODOS: { id: ModoTema; nombre: string }[] = [
  { id: "claro", nombre: "Claro" }, { id: "oscuro", nombre: "Oscuro" }, { id: "sistema", nombre: "Como el sistema" },
];

/** Colores base de cada tema (los mismos valores en globals.css y en tema.ts del móvil). */
export const PALETA = {
  oscuro: {
    bg: "#0E0F11", bg2: "#16171A", card: "#1C1D21", fg: "#F4F2ED", muted: "#A4A39D", line: "#2C2D32",
    acc: "#F4F2ED", onAcc: "#16181D", good: "#4CD69A", down: "#FF7468",
  },
  claro: {
    bg: "#F7F5F0", bg2: "#EFECE4", card: "#FFFFFF", fg: "#16181D", muted: "#5A5E68", line: "#E4E0D6",
    acc: "#16181D", onAcc: "#FFFFFF", good: "#0B7A4F", down: "#C2362A",
  },
};

/**
 * Acento: `accent` (marca y resaltes de texto), `mint` (relleno de botones, chips activos y
 * barras), `onMint` (texto sobre ese relleno), `band` (banda de valor del gráfico) y `link`.
 * El nombre `mint` se mantiene por compatibilidad: ya no es menta, es el relleno del acento.
 * Contrastes revisados (AA) sobre los fondos de cada tema.
 */
interface ColoresAcento { accent: string; mint: string; onMint: string; band: string; link: string }
export const ACENTOS: Record<Acento, { nombre: string; oscuro: ColoresAcento; claro: ColoresAcento }> = {
  oro: { nombre: "Oro",
    oscuro: { accent: "#F5C15A", mint: "#F2B33D", onMint: "#261A00", band: "#3A2E14", link: "#F5C15A" },
    claro: { accent: "#8A5A00", mint: "#F2B33D", onMint: "#261A00", band: "#F6E7C4", link: "#8A5A00" } },
  azul: { nombre: "Azul",
    oscuro: { accent: "#7DB0FF", mint: "#5B9BFF", onMint: "#061A3A", band: "#14284A", link: "#7DB0FF" },
    claro: { accent: "#1E5BC6", mint: "#2F6FDE", onMint: "#FFFFFF", band: "#DCE7FB", link: "#1E5BC6" } },
  menta: { nombre: "Menta",
    oscuro: { accent: "#5FE0C0", mint: "#3ECFAE", onMint: "#04221A", band: "#123A30", link: "#5FE0C0" },
    claro: { accent: "#0C7A64", mint: "#3ECFAE", onMint: "#04221A", band: "#D5F3EA", link: "#0C7A64" } },
  coral: { nombre: "Coral",
    oscuro: { accent: "#FF9A7A", mint: "#FF8A65", onMint: "#3A1205", band: "#3A2018", link: "#FFA88C" },
    claro: { accent: "#B8461F", mint: "#FF8A65", onMint: "#3A1205", band: "#FCE3D8", link: "#B8461F" } },
};

/** Lee preferencias guardadas (JSON) aceptando solo valores conocidos. */
export function leerPreferencias(texto: string | null | undefined): Preferencias {
  let g: any = null;
  try { g = texto ? JSON.parse(texto) : null; } catch { g = null; }
  const p = { ...PREFERENCIAS_POR_DEFECTO };
  if (g && typeof g === "object") {
    if (MODOS.some((m) => m.id === g.tema)) p.tema = g.tema;
    if (g.acento in ACENTOS) p.acento = g.acento;
    // Antes de la versión 2 se guardaba "USD" aunque nadie lo eligiera: esas pasan a CLP.
    if (g.v >= 2 && (CODIGOS_DIVISA as readonly string[]).includes(g.divisa)) p.divisa = g.divisa;
    if (typeof g.analitica === "boolean") p.analitica = g.analitica;
  }
  return p;
}
