/**
 * PER forward: precio de hoy / beneficio por acción (BPA) que esperan los analistas para los
 * próximos 12 meses. Lo guarda `ingesta/estimaciones.py` (consenso de Yahoo Finance).
 *
 * Los próximos 12 meses mezclan el año fiscal en curso y el siguiente según el tiempo que
 * queda del actual: a 3 meses del cierre, 1/4 del año en curso y 3/4 del siguiente.
 */

/** Fila de la tabla `estimaciones`, como la entrega la API. */
export interface Estimacion {
  bpaActual: number | null;
  finActual: string | null;
  bpaSiguiente: number | null;
  finSiguiente: string | null;
  analistas: number | null;
  proximosResultados: string | null;
  fechaEstimada: boolean;
  industria: string | null;
  /** Moneda de los reportes y su tasa (unidades por 1 USD); null si es USD. */
  moneda: string | null;
  porUsd: number | null;
}

const DIA = 86_400_000;
const fecha = (s: string) => new Date(`${s}T12:00:00Z`).getTime();

/** BPA esperado de los próximos 12 meses, en la moneda de la estimación. */
export function bpaProximos12m(e: Estimacion, hoy: Date = new Date()): number | null {
  const { bpaActual: a, bpaSiguiente: b, finActual } = e;
  if (b === null) return null;
  if (a === null || !finActual) return b;
  const queda = (fecha(finActual) - hoy.getTime()) / (365.25 * DIA);
  if (queda <= 0) return b;                 // el año en curso ya cerró (aún sin publicar)
  const w = Math.min(1, queda);
  return w * a + (1 - w) * b;
}

/**
 * Yahoo da el BPA de algunos ADR en la moneda de los reportes (yuanes, coronas…) y el de otros
 * en dólares, sin decir cuál. Se elige la versión más cercana al BPA real de los últimos 12
 * meses (`bpaReal`, en dólares por acción cotizada); si ninguna cuadra (más de 4 veces de
 * diferencia) no se arriesga un número.
 */
export function enDolares(bpa: number, e: Estimacion, bpaReal: number | null): number | null {
  if (!e.moneda || e.moneda === "USD") return bpa;
  const opciones = e.porUsd && e.porUsd > 0 ? [bpa, bpa / e.porUsd] : [bpa];
  if (opciones.length === 1) return null;   // sin tasa no se puede saber
  if (bpaReal === null || !(bpaReal > 0)) return null;
  const distancia = (x: number) => (x > 0 ? Math.abs(Math.log(x / bpaReal)) : Infinity);
  const mejor = opciones.reduce((m, x) => (distancia(x) < distancia(m) ? x : m));
  return distancia(mejor) <= Math.log(4) ? mejor : null;
}

export interface Adelante {
  /** BPA esperado de los próximos 12 meses (dólares por acción). */
  bpa: number;
  /** Precio / ese BPA; null si el beneficio esperado es negativo o cero. */
  per: number | null;
  analistas: number | null;
}

/** PER forward con su BPA, o null si no hay consenso utilizable. */
export function perForward(e: Estimacion | null, precio: number | null, bpaReal: number | null,
  hoy: Date = new Date()): Adelante | null {
  if (!e) return null;
  const crudo = bpaProximos12m(e, hoy);
  if (crudo === null) return null;
  const bpa = enDolares(crudo, e, bpaReal);
  if (bpa === null) return null;
  return { bpa, per: precio && bpa > 0 ? precio / bpa : null, analistas: e.analistas };
}
