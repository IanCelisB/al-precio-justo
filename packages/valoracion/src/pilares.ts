/**
 * Los 7 pilares: las métricas principales como puerta de entrada a cada empresa.
 *
 * Tres niveles, igual en la web y el móvil: (1) nombre, lectura en palabras y cifra;
 * (2) al abrirlo, qué significa y su gráfico; (3) las métricas relacionadas con él.
 */
import type { Trimestre } from "./index.ts";
import type { Cierre } from "./grafico.ts";
import { porId, PRINCIPALES, serieMetrica, type Metrica } from "./metricas.ts";

/** Métricas que profundizan en cada pilar. */
const RELACIONADAS: Record<string, string[]> = {
  ventas: ["crecVentas", "margenBruto", "evVentas"],
  beneficios: ["crecBeneficios", "margenNeto", "margenOperativo", "bpa", "per", "ebitda", "evEbitda", "roe"],
  fcf: ["margenFcf", "pFcf", "flujoOperativo", "capex"],
  emision: ["dilucion", "acciones", "compAcciones"],
  recompras: ["rentRecompras", "capitalizacion"],
  deudaNeta: ["deuda", "caja", "deudaFcf", "patrimonio", "pVl"],
  dividendos: ["rentDividendo", "rentAccionista"],
};

/** La pregunta que responde cada pilar, sin jerga. */
const PREGUNTAS: Record<string, string> = {
  ventas: "¿Vende cada vez más?",
  beneficios: "¿Gana dinero?",
  fcf: "¿Le queda dinero en caja?",
  emision: "¿Crea acciones nuevas?",
  recompras: "¿Compra sus propias acciones?",
  deudaNeta: "¿Cuánto debe?",
  dividendos: "¿Reparte dinero a sus dueños?",
};

export interface Pilar { metrica: Metrica; pregunta: string; relacionadas: Metrica[] }

export const PILARES: Pilar[] = PRINCIPALES.map((metrica) => ({
  metrica,
  pregunta: PREGUNTAS[metrica.id],
  relacionadas: (RELACIONADAS[metrica.id] ?? []).map((id) => porId(id)).filter((m): m is Metrica => !!m),
}));

export interface Lectura { texto: string; tono: "bien" | "mal" | "neutro" }

interface Datos { trimestres: Trimestre[]; precio: number | null; precios?: Cierre[] }

/** Años de la lectura: no cambia con el periodo elegido en los gráficos. */
const ANIOS_LECTURA = 5;

/** Lo que dice la cifra, en pocas palabras: "Sube 45 % en 5 años", "Tiene pérdidas", "No reparte". */
export function lecturaPilar(m: Metrica, d: Datos): Lectura {
  const valor = m.valor(d);
  if (valor === null) return { texto: "No lo informa", tono: "neutro" };
  if (valor === 0) {
    if (m.id === "emision") return { texto: "No creó acciones nuevas", tono: "bien" };
    if (m.id === "recompras") return { texto: "No recompró en el último año", tono: "neutro" };
    if (m.id === "dividendos") return { texto: "No reparte", tono: "neutro" };
  }
  if (valor < 0) {
    if (m.id === "beneficios") return { texto: "Tiene pérdidas", tono: "mal" };
    if (m.id === "fcf") return { texto: "Gasta más caja de la que genera", tono: "mal" };
    if (m.id === "deudaNeta") return { texto: "Tiene más caja que deuda", tono: "bien" };
  }
  const { puntos, cambio } = serieMetrica(m, d.trimestres, ANIOS_LECTURA, { precios: d.precios, precio: d.precio, vista: "anual" });
  if (cambio === null) return { texto: m.id === "deudaNeta" ? "Al cierre del último trimestre" : "Últimos 12 meses", tono: "neutro" };
  // Una empresa joven puede tener menos historia: se dicen los años que hay.
  const conValor = puntos.map((p, i) => (p.valor === null ? -1 : i)).filter((i) => i >= 0);
  const anios = conValor.at(-1)! - conValor[0];
  const periodo = `en ${anios} ${anios === 1 ? "año" : "años"}`;
  if (Math.abs(cambio) < 0.02) return { texto: `Estable ${periodo}`, tono: "neutro" };
  const tono = (cambio > 0) !== !!m.menosEsMejor ? "bien" : "mal";
  if (cambio >= 3) return { texto: `Se multiplicó por ${Math.round(cambio + 1)} ${periodo}`, tono };
  return { texto: `${cambio > 0 ? "Sube" : "Baja"} ${Math.round(Math.abs(cambio) * 100)} % ${periodo}`, tono };
}

export interface Barra { etiqueta: string; valor: number | null; /** % del alto: dónde empieza (desde arriba) y cuánto mide. */ arriba: number; alto: number }

/** Barras de la tarjeta de un pilar: un valor por año (la última, "Hoy"), con el cero siempre a la vista. */
export function barrasPilar(m: Metrica, d: Datos): Barra[] {
  const { puntos } = serieMetrica(m, d.trimestres, ANIOS_LECTURA, { precios: d.precios, precio: d.precio, vista: "anual" });
  const valores = puntos.map((p) => p.valor).filter((v): v is number => v !== null);
  if (valores.length < 2 || valores.every((v) => v === 0)) return [];
  const hi = Math.max(0, ...valores), lo = Math.min(0, ...valores);
  const pct = (x: number) => (x / (hi - lo)) * 100;
  return puntos.map((p) => {
    const v = p.valor ?? 0;
    return { etiqueta: p.etiqueta, valor: p.valor, arriba: pct(hi - Math.max(0, v)), alto: pct(Math.abs(v)) };
  });
}

/** Cuántos pilares van a favor, en contra o ni lo uno ni lo otro. */
export function resumenPilares(d: Datos): Record<Lectura["tono"], number> {
  const n = { bien: 0, mal: 0, neutro: 0 };
  for (const p of PILARES) n[lecturaPilar(p.metrica, d).tono]++;
  return n;
}
