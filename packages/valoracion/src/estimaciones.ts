/**
 * PER forward: precio de hoy / beneficio por acción (BPA) que esperan los analistas para los
 * próximos 12 meses. Lo guarda `ingesta/estimaciones.py` (consenso de Yahoo Finance).
 *
 * Los próximos 12 meses mezclan el año fiscal en curso y el siguiente según el tiempo que
 * queda del actual: a 3 meses del cierre, 1/4 del año en curso y 3/4 del siguiente.
 */

import type { Trimestre } from "./index.ts";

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
  ventasActual?: number | null;
  ventasSiguiente?: number | null;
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

/** Una fila del bloque «Lo que esperan los analistas»: último año real frente a este y el próximo. */
export interface FilaConsenso { real: number | null; actual: number | null; siguiente: number | null }

export interface Consenso {
  /** Años fiscales: [último cerrado, en curso, siguiente] (año en que terminan). */
  anios: [number, number, number];
  /** Cierre del año fiscal en curso y del siguiente (AAAA-MM-DD). */
  fines?: [string | null, string | null];
  ventas: FilaConsenso;
  bpa: FilaConsenso;
  analistas: number | null;
}

const num = (x: unknown): number | null => (typeof x === "number" && Number.isFinite(x) ? x : null);

/**
 * Último año fiscal cerrado con 4 trimestres: el que termina ~1 año antes del año en curso.
 * Ventas y beneficio por acción (beneficios / acciones del último trimestre de ese año).
 */
export function anioReal(t: Trimestre[], finActual: string): { ventas: number | null; bpa: number | null } | null {
  const objetivo = fecha(finActual) - 365.25 * DIA;
  const i = t.findIndex((q) => Math.abs(fecha(q.periodo) - objetivo) <= 25 * DIA);
  if (i < 3) return null;
  const cuatro = t.slice(i - 3, i + 1);
  const suma = (k: keyof Trimestre) => {
    const v = cuatro.map((q) => num(q[k]));
    return v.every((x) => x !== null) ? v.reduce((a, b) => a! + b!, 0)! : null;
  };
  const ventas = suma("ventas"), beneficios = suma("beneficios");
  const acciones = num(t[i].acciones);
  return { ventas, bpa: beneficios !== null && acciones ? beneficios / acciones : null };
}

/** Bloque de analistas, con las estimaciones pasadas a dólares (ver `enDolares`); null si no hay consenso. */
export function consenso(e: Estimacion | null, t: Trimestre[], ventasTtm: number | null, bpaTtm: number | null): Consenso | null {
  if (!e || !e.finActual || (e.bpaActual === null && e.bpaSiguiente === null && e.ventasActual == null)) return null;
  const real = anioReal(t, e.finActual);
  // Referencia para elegir la moneda: el año real o, si falta, los últimos 12 meses.
  const refVentas = real?.ventas ?? ventasTtm, refBpa = real?.bpa ?? bpaTtm;
  const conv = (x: number | null | undefined, ref: number | null) => (x == null ? null : enDolares(x, e, ref));
  const fin = new Date(`${e.finActual}T12:00:00Z`).getUTCFullYear();
  const c: Consenso = {
    anios: [fin - 1, fin, fin + 1],
    fines: [e.finActual, e.finSiguiente],
    ventas: { real: real?.ventas ?? null, actual: conv(e.ventasActual, refVentas), siguiente: conv(e.ventasSiguiente, refVentas) },
    bpa: { real: real?.bpa ?? null, actual: conv(e.bpaActual, refBpa), siguiente: conv(e.bpaSiguiente, refBpa) },
    analistas: e.analistas,
  };
  const vacio = (f: FilaConsenso) => f.actual === null && f.siguiente === null;
  return vacio(c.ventas) && vacio(c.bpa) ? null : c;
}

/**
 * PEG: PER forward dividido por el crecimiento esperado del beneficio por acción (en %, del año
 * en curso al siguiente). Alrededor de 1, el precio va en línea con el crecimiento; null si no
 * se espera crecimiento (no tiene sentido).
 */
export function peg(perForward: number | null | undefined, c: Consenso | null | undefined): number | null {
  const a = c?.bpa.actual ?? null, b = c?.bpa.siguiente ?? null;
  if (!perForward || a === null || b === null || a <= 0) return null;
  const crec = (b / a - 1) * 100;
  return crec > 0 ? perForward / crec : null;
}

/** Fila de la tabla «Proyecciones de los analistas». */
export interface Proyeccion {
  periodo: string;          // "Próximos 12 meses", "Año fiscal 2026"…
  cierre: string | null;    // fin del año fiscal
  bpa: number;
  per: number | null;       // precio de hoy / BPA esperado; null si se esperan pérdidas
}

/**
 * PER forward de cada periodo con estimación: los próximos 12 meses, el año fiscal en curso (si no
 * ha cerrado) y el siguiente. Las fuentes gratuitas no tienen estimaciones más lejanas.
 */
export function proyecciones(c: Consenso | null | undefined, adelante: Adelante | null | undefined,
  precio: number | null, hoy: Date = new Date()): Proyeccion[] {
  const per = (bpa: number) => (precio && bpa > 0 ? precio / bpa : null);
  const out: Proyeccion[] = [];
  if (adelante) out.push({ periodo: "Próximos 12 meses", cierre: null, bpa: adelante.bpa, per: per(adelante.bpa) });
  if (!c) return out;
  const [finA, finS] = c.fines ?? [null, null];
  const filas: [number | null, number, string | null][] = [[c.bpa.actual, c.anios[1], finA], [c.bpa.siguiente, c.anios[2], finS]];
  for (const [bpa, anio, cierre] of filas) {
    if (bpa === null) continue;
    if (cierre && fecha(cierre) < hoy.getTime()) continue;   // ya cerró: deja de ser proyección
    out.push({ periodo: `Año fiscal ${anio}`, cierre, bpa, per: per(bpa) });
  }
  return out;
}
