import { test } from "node:test";
import assert from "node:assert/strict";
import { ADICIONALES, porId } from "../src/metricas.ts";
import { barrasPilar, lecturaPilar, PILARES, resumenPilares } from "../src/pilares.ts";
import type { Trimestre } from "../src/index.ts";

/** Trimestres de `anios` años completos hasta 2025; `f` da las cifras según el año (0 = el primero). */
const historia = (anios: number, f: (a: number) => Partial<Trimestre>): Trimestre[] =>
  Array.from({ length: anios * 4 }, (_, i) => ({
    periodo: `${2026 - anios + Math.floor(i / 4)}-${["03-31", "06-30", "09-30", "12-31"][i % 4]}`, ...f(Math.floor(i / 4)),
  }) as Trimestre);
const lee = (id: string, trimestres: Trimestre[]) => lecturaPilar(porId(id)!, { trimestres, precio: 10 });

test("son 7 pilares y cada métrica adicional cuelga de uno solo", () => {
  assert.equal(PILARES.length, 7);
  const ids = PILARES.flatMap((p) => p.relacionadas.map((m) => m.id));
  assert.deepEqual([...ids].sort(), ADICIONALES.map((m) => m.id).sort());
});

test("lectura: sube, baja, estable y se multiplica, con los años que hay", () => {
  assert.deepEqual(lee("ventas", historia(6, (a) => ({ ventas: 100 + a * 10 }))), { texto: "Sube 50 % en 5 años", tono: "bien" });
  assert.deepEqual(lee("ventas", historia(3, (a) => ({ ventas: 100 - a * 10 }))), { texto: "Baja 20 % en 2 años", tono: "mal" });
  assert.deepEqual(lee("ventas", historia(2, () => ({ ventas: 100 }))), { texto: "Estable en 1 año", tono: "neutro" });
  assert.deepEqual(lee("ventas", historia(6, (a) => ({ ventas: 100 * (a + 1) }))), { texto: "Se multiplicó por 6 en 5 años", tono: "bien" });
});

test("lectura: en deuda y emisión, subir es malo", () => {
  assert.equal(lee("deudaNeta", historia(6, (a) => ({ deudaNeta: 100 + a * 10 }))).tono, "mal");
  assert.equal(lee("emision", historia(6, (a) => ({ emision: 100 - a * 10 }))).tono, "bien");
});

test("lectura: signos y ceros se explican en palabras", () => {
  assert.equal(lee("beneficios", historia(2, () => ({ beneficios: -5 }))).texto, "Tiene pérdidas");
  assert.equal(lee("fcf", historia(2, () => ({ fcf: -5 }))).tono, "mal");
  assert.deepEqual(lee("deudaNeta", historia(2, () => ({ deudaNeta: -5 }))), { texto: "Tiene más caja que deuda", tono: "bien" });
  assert.equal(lee("dividendos", historia(2, (a) => ({ dividendos: a === 0 ? 1 : 0 }))).texto, "No reparte");
  assert.equal(lee("dividendos", historia(2, () => ({}))).texto, "No lo informa");
  // De pérdidas a ganancias no hay porcentaje con sentido.
  assert.equal(lee("beneficios", historia(3, (a) => ({ beneficios: a === 0 ? -5 : 5 }))).texto, "Últimos 12 meses");
});

test("barras: un valor por año, el cero a la vista y los negativos hacia abajo", () => {
  const b = barrasPilar(porId("beneficios")!, { trimestres: historia(3, (a) => ({ beneficios: [-5, 0, 15][a] })), precio: 10 });
  assert.deepEqual(b.map((x) => [x.arriba, x.alto]), [[75, 25], [75, 0], [0, 75]]);
  assert.equal(b.at(-1)!.etiqueta, "Hoy");
  assert.deepEqual(barrasPilar(porId("dividendos")!, { trimestres: historia(3, () => ({})), precio: 10 }), []);
});

test("resumen: cuenta los 7 pilares por tono, y cada uno tiene su pregunta", () => {
  const r = resumenPilares({ trimestres: historia(6, (a) => ({ ventas: 100 + a * 10, beneficios: -5 })), precio: 10 });
  assert.deepEqual(r, { bien: 1, mal: 1, neutro: 5 });
  assert.ok(PILARES.every((p) => p.pregunta));
});
