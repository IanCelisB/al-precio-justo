import test from "node:test";
import assert from "node:assert/strict";
import { bpaProximos12m, enDolares, perForward, type Estimacion } from "../src/estimaciones.ts";

const base: Estimacion = {
  bpaActual: 20, finActual: "2026-12-31", bpaSiguiente: 24, finSiguiente: "2027-12-31", analistas: 27,
  proximosResultados: "2027-01-12", fechaEstimada: true, industria: "Healthcare Plans", moneda: "USD", porUsd: null,
};

test("BPA de los próximos 12 meses: mezcla el año en curso y el siguiente", () => {
  // A medio año del cierre: mitad y mitad.
  const medio = bpaProximos12m(base, new Date("2026-07-02T12:00:00Z"))!;
  assert.ok(Math.abs(medio - 22) < 0.05);
  // Año en curso ya cerrado: todo el siguiente.
  assert.equal(bpaProximos12m(base, new Date("2027-01-05T12:00:00Z")), 24);
  assert.equal(bpaProximos12m({ ...base, bpaSiguiente: null }), null);
});

test("ADR: elige la moneda del BPA que cuadra con el beneficio real", () => {
  const baba: Estimacion = { ...base, moneda: "CNY", porUsd: 6.67 };
  assert.ok(Math.abs(enDolares(60.6, baba, 7.5)! - 60.6 / 6.67) < 1e-9); // venía en yuanes
  const tsm: Estimacion = { ...base, moneda: "TWD", porUsd: 33 };
  assert.equal(enDolares(23.4, tsm, 15.4), 23.4);                      // venía en dólares
  assert.equal(enDolares(23.4, tsm, null), null);                      // sin BPA real no se arriesga
  assert.equal(enDolares(23.4, tsm, 500), null);                       // ninguna cuadra
});

test("PER forward: precio / BPA esperado; sin número si se esperan pérdidas", () => {
  const p = perForward(base, 480, 17.5, new Date("2027-01-05T12:00:00Z"))!;
  assert.equal(p.per, 20);
  assert.equal(p.analistas, 27);
  assert.equal(perForward({ ...base, bpaActual: -1, bpaSiguiente: -2 }, 50, null)!.per, null);
  assert.equal(perForward(null, 50, 1), null);
});

test("consenso: último año real frente a las estimaciones, en dólares", async () => {
  const { consenso } = await import("../src/estimaciones.ts");
  const t = ["2025-03-31", "2025-06-30", "2025-09-30", "2025-12-31", "2026-03-31"].map((periodo) =>
    ({ periodo, ventas: 100e9, beneficios: 4e9, acciones: 1e9 })) as any;
  const c = consenso({ ...base, ventasActual: 450e9, ventasSiguiente: 470e9 }, t, 400e9, 16)!;
  assert.deepEqual(c.anios, [2025, 2026, 2027]);
  assert.equal(c.ventas.real, 400e9);
  assert.equal(c.bpa.real, 16);
  assert.equal(c.ventas.siguiente, 470e9);
  // ADR con ventas en moneda local: se convierten.
  const tw = consenso({ ...base, moneda: "TWD", porUsd: 33, ventasActual: 450e9 * 33, bpaActual: 20, bpaSiguiente: 24 }, t, 400e9, 16)!;
  assert.ok(Math.abs(tw.ventas.actual! - 450e9) < 1);
  assert.equal(tw.bpa.actual, 20);
  assert.equal(consenso(null, t, null, null), null);
});

test("PEG: PER forward / crecimiento esperado del BPA", async () => {
  const { peg } = await import("../src/estimaciones.ts");
  const c = { anios: [2025, 2026, 2027], ventas: { real: null, actual: null, siguiente: null },
    bpa: { real: 18, actual: 20, siguiente: 24 }, analistas: 10 } as any;
  assert.ok(Math.abs(peg(20, c)! - 1) < 1e-9);        // crece 20 %, PER 20
  assert.equal(peg(20, { ...c, bpa: { ...c.bpa, siguiente: 19 } }), null);
  assert.equal(peg(null, c), null);
});

test("proyecciones: PER forward de los próximos 12 meses y de cada año con estimación", async () => {
  const { proyecciones } = await import("../src/estimaciones.ts");
  const c = { anios: [2025, 2026, 2027], fines: ["2026-12-31", "2027-12-31"], ventas: { real: null, actual: null, siguiente: null },
    bpa: { real: 13, actual: 20, siguiente: 25 }, analistas: 27 } as any;
  const filas = proyecciones(c, { bpa: 24, per: 15, analistas: 27 }, 400, new Date("2026-12-12T12:00:00Z"));
  assert.deepEqual(filas.map((f) => [f.periodo, f.per]), [["Próximos 12 meses", 400 / 24], ["Año fiscal 2026", 20], ["Año fiscal 2027", 16]]);
  // Año en curso ya cerrado: solo quedan los que siguen.
  assert.equal(proyecciones(c, null, 400, new Date("2027-01-10T12:00:00Z")).length, 1);
  // Pérdidas esperadas: sin PER.
  assert.equal(proyecciones({ ...c, bpa: { ...c.bpa, actual: -2 } }, null, 400, new Date("2026-06-01T12:00:00Z"))[0].per, null);
});
