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
