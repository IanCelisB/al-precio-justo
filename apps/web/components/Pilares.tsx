"use client";

import { useEffect, useState } from "react";
import { porcentajeConSigno } from "@ancla/valoracion/formato";
import {
  ADICIONALES, CLAVE_GUARDADO, CLAVE_PERIODO, EXTRA_POR_DEFECTO, PERIODO_POR_DEFECTO, PERIODOS_METRICAS,
  geometriaLinea, mostrar, porId, serieMetrica, type Metrica, type PeriodoMetricas, type PuntoMetrica,
} from "@ancla/valoracion/metricas";
import { barrasPilar, lecturaPilar, PILARES, resumenPilares } from "@ancla/valoracion/pilares";
import { uso } from "@ancla/valoracion/uso";
import { Flecha } from "./Flecha";
import type { Ficha } from "@/lib/api";

export type DatosFicha = Pick<Ficha, "ticker" | "trimestres" | "precios" | "precio">;

/** Los 7 pilares: tarjetas con su pregunta, la respuesta y su gráfico. Al tocar una se abre el detalle. */
export function Pilares({ f }: { f: DatosFicha }) {
  const [abierto, setAbierto] = useState<string | null>(null);
  const r = resumenPilares(f);
  return (
    <>
      <p className="pilares-resumen">
        {r.bien > 0 && <span className="bien">{r.bien} a favor</span>}
        {r.mal > 0 && <span className="mal">{r.mal} en contra</span>}
        {r.neutro > 0 && <span className="neutro">{r.neutro} {r.neutro === 1 ? "neutro" : "neutros"}</span>}
      </p>
      <div className="pilares">
        {PILARES.map(({ metrica: m, pregunta, relacionadas }) => {
          const abierta = abierto === m.id;
          const l = lecturaPilar(m, f);
          const valor = m.valor(f);
          return (
            <div key={m.id} className={abierta ? `pilar ${l.tono} on` : `pilar ${l.tono}`}>
              <button type="button" className="pilar-cab" aria-expanded={abierta} onClick={() => {
                if (!abierta) uso("pilar_abrir", { pilar: m.id, ticker: f.ticker, origen: "ficha" });
                setAbierto(abierta ? null : m.id);
              }}>
                <span className="pilar-pregunta"><span><b>{pregunta}</b><small>{m.nombre}</small></span><Flecha abierta={abierta} /></span>
                <span className="pilar-respuesta"><b>{l.texto}</b>{valor !== null && <span>{mostrar(valor, m.formato)}</span>}</span>
                {!abierta && <Barras m={m} f={f} />}
              </button>
              {abierta && <Cuerpo m={m} f={f} relacionadas={relacionadas} />}
            </div>
          );
        })}
      </div>
    </>
  );
}

/** Una barra por año; la de hoy, a todo color. */
function Barras({ m, f }: { m: Metrica; f: DatosFicha }) {
  const barras = barrasPilar(m, f);
  if (!barras.length) return null;
  return (
    <span className="pilar-barras" role="img" aria-label={barras.map((b) => `${b.etiqueta}: ${mostrar(b.valor, m.formato)}`).join("; ")}>
      {barras.map((b) => (
        <span key={b.etiqueta} title={`${b.etiqueta}: ${mostrar(b.valor, m.formato)}`}>
          <i>{b.valor !== null && <em style={{ top: `${b.arriba}%`, height: `${b.alto}%` }} />}</i>
          <small>{b.etiqueta === "Hoy" ? "Hoy" : `’${b.etiqueta.slice(2)}`}</small>
        </span>
      ))}
    </span>
  );
}

/** Fila compacta que se abre en su sitio (métricas relacionadas y las del usuario). */
function FilaMetrica({ m, f, abierta, alternar, onQuitar }: {
  m: Metrica; f: DatosFicha; abierta: boolean; alternar: () => void; onQuitar?: () => void;
}) {
  return (
    <div className="paso menor">
      <button type="button" className="paso-cab" onClick={alternar} aria-expanded={abierta}>
        <span className="paso-texto"><b>{m.nombre}</b></span>
        <span className="paso-cifra">{mostrar(m.valor(f), m.formato)}</span>
        <Flecha abierta={abierta} />
      </button>
      {abierta && <Cuerpo m={m} f={f} onQuitar={onQuitar} />}
    </div>
  );
}

function Cuerpo({ m, f, relacionadas = [], onQuitar }: { m: Metrica; f: DatosFicha; relacionadas?: Metrica[]; onQuitar?: () => void }) {
  const [anios, setAnios] = useState<PeriodoMetricas>(PERIODO_POR_DEFECTO);
  const [mas, setMas] = useState(false);
  const [sub, setSub] = useState<string | null>(null);
  useEffect(() => {
    try {
      const g = Number(localStorage.getItem(CLAVE_PERIODO));
      if ((PERIODOS_METRICAS as readonly number[]).includes(g)) setAnios(g as PeriodoMetricas);
    } catch { /* sin almacenamiento */ }
  }, []);
  const elegir = (a: PeriodoMetricas) => {
    setAnios(a);
    try { localStorage.setItem(CLAVE_PERIODO, String(a)); } catch { /* ignorar */ }
  };
  const s = serieMetrica(m, f.trimestres, anios, { precios: f.precios, precio: f.precio });
  const puntos = s.puntos.some((p) => p.valor !== null) ? s.puntos : [];
  // Un múltiplo (PER, EV/EBITDA…) que sube no es bueno ni malo por sí solo: sin color.
  const tono = m.formato === "veces" ? "muted" : ((s.cambio ?? 0) >= 0) !== !!m.menosEsMejor ? "sube" : "baja";
  return (
    <div className="paso-cuerpo">
      <p className="muted">{m.descripcion}</p>
      {puntos.length > 1 && (
        <>
          <div className="periodos" role="group" aria-label="Periodo del gráfico">
            {PERIODOS_METRICAS.filter((a) => a <= 2 || a <= Math.ceil(f.trimestres.length / 4)).map((a) => (
              <button type="button" key={a} className={anios === a ? "chip on" : "chip"} onClick={() => elegir(a)} aria-pressed={anios === a}>
                {a} {a === 1 ? "año" : "años"}
              </button>
            ))}
          </div>
          <Linea puntos={puntos} m={m} anual={s.modo === "anual"} />
          {s.cambio !== null && (
            <p className={`paso-cambio ${tono}`}>{porcentajeConSigno(s.cambio, Math.abs(s.cambio) >= 1 ? 0 : 1)} en el periodo del gráfico</p>
          )}
        </>
      )}
      {(relacionadas.length > 0 || onQuitar) && (
        <div className="paso-enlaces">
          {relacionadas.length > 0 && (
            <button type="button" className="enlace" onClick={() => setMas(!mas)} aria-expanded={mas}>
              {mas ? "Ocultar métricas relacionadas" : `Ver ${relacionadas.length} métricas relacionadas`}
            </button>
          )}
          {onQuitar && <button type="button" className="enlace" onClick={onQuitar}>Quitar de mis métricas</button>}
        </div>
      )}
      {mas && (
        <div className="paso-sub">
          {relacionadas.map((r) => (
            <FilaMetrica key={r.id} m={r} f={f} abierta={sub === r.id} alternar={() => setSub(sub === r.id ? null : r.id)} />
          ))}
        </div>
      )}
    </div>
  );
}

/** Las métricas que el usuario decide añadir (en su cuenta o, sin sesión, en este navegador). */
export function TusMetricas({ f, conSesion = false, inicial }: { f: DatosFicha; conSesion?: boolean; inicial?: string[] }) {
  const [extra, setExtra] = useState<string[]>(inicial ?? EXTRA_POR_DEFECTO);
  const [eligiendo, setEligiendo] = useState(false);
  const [abierta, setAbierta] = useState<string | null>(null);
  useEffect(() => {
    if (conSesion) return; // vienen de la cuenta
    try {
      const g = JSON.parse(localStorage.getItem(CLAVE_GUARDADO) ?? "null");
      if (Array.isArray(g)) setExtra(g.filter((id) => porId(id)));
    } catch { /* sin almacenamiento: se usan las de por defecto */ }
  }, [conSesion]);
  const alternar = (id: string) => {
    const ids = extra.includes(id) ? extra.filter((x) => x !== id) : [...extra, id];
    setExtra(ids);
    if (conSesion) {
      fetch("/api/yo/metricas", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ids }) }).catch(() => {});
      return;
    }
    try { localStorage.setItem(CLAVE_GUARDADO, JSON.stringify(ids)); } catch { /* ignorar */ }
  };
  return (
    <>
      {extra.length > 0 && (
        <div>
          {extra.map((id) => porId(id)).filter((m): m is Metrica => !!m).map((m) => (
            <FilaMetrica key={m.id} m={m} f={f} abierta={abierta === m.id}
              alternar={() => setAbierta(abierta === m.id ? null : m.id)} onQuitar={() => alternar(m.id)} />
          ))}
        </div>
      )}
      <button type="button" className="chip" style={{ alignSelf: "flex-start" }} onClick={() => setEligiendo(!eligiendo)} aria-expanded={eligiendo}>
        {eligiendo ? "Listo" : "Agregar métricas"}
      </button>
      {eligiendo && (
        <div className="selector" role="group" aria-label="Métricas disponibles">
          {ADICIONALES.map((m) => {
            const on = extra.includes(m.id);
            return (
              <label key={m.id} className={on ? "opcion on" : "opcion"}>
                <input type="checkbox" checked={on} onChange={() => alternar(m.id)} aria-label={m.nombre} />
                <span><b>{m.nombre}</b><small>{m.descripcion}</small></span>
                <em className="mono">{mostrar(m.valor(f), m.formato)}</em>
              </label>
            );
          })}
        </div>
      )}
    </>
  );
}

/**
 * Gráfico de línea de los últimos trimestres. La línea es un SVG que se estira al
 * ancho; los puntos son elementos aparte para que sigan siendo redondos. Cada punto
 * queda centrado sobre su etiqueta. Un punto negativo va en rojo solo si negativo es malo
 * (caja, beneficios); en la deuda neta, negativo significa que sobra caja.
 */
function Linea({ puntos, m, anual }: { puntos: PuntoMetrica[]; m: Metrica; anual: boolean }) {
  const g = geometriaLinea(puntos.map((p) => p.valor));
  const ultimo = puntos.length - 1;
  return (
    <div className="grafico" aria-label={`${m.nombre} por ${anual ? "año" : "trimestre"}`}>
      <div className="linea">
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
          {g.cero !== null && <line x1="0" x2="100" y1={g.cero} y2={g.cero} className="linea-cero" />}
          {g.areas.map((d, i) => <path key={`a${i}`} d={d} className="linea-area" />)}
          {g.tramos.map((d, i) => <path key={`t${i}`} d={d} className="linea-trazo" />)}
        </svg>
        {g.puntos.map((p, i) => p && (
          <span key={puntos[i].etiqueta}
            className={`linea-punto${i === ultimo ? " ultimo" : ""}${(puntos[i].valor ?? 0) < 0 && !m.menosEsMejor ? " neg" : ""}`}
            style={{ left: `${p.x}%`, top: `${p.y}%` }}
            title={`${puntos[i].etiqueta}: ${mostrar(puntos[i].valor, m.formato)}`} />
        ))}
      </div>
      <div className="barras-etiquetas" aria-hidden>
        {puntos.map((p) => <small key={p.etiqueta}>{p.visible ? p.etiqueta : ""}</small>)}
      </div>
    </div>
  );
}
