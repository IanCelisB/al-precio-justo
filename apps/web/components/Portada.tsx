"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { diferencia, ETIQUETA } from "@ancla/valoracion";
import { dinero, nombreCorto, porcentajeConSigno } from "@ancla/valoracion/formato";
import { tono } from "@ancla/valoracion/portada";
import { sectorDe } from "@ancla/valoracion/sectores";
import type { Resumen } from "@/lib/api";
import { Ilustracion } from "./Ilustracion";

const DURACION = 7000;

/**
 * Destacadas que rotan (se pausa al pasar el ratón; se desliza con el dedo). Jerarquía: primero el
 * veredicto (barata / cara frente a su valor), luego el nombre y, al final, precio y cambio en el año.
 */
export function Portada({ destacadas }: { destacadas: { etiqueta: string; empresa: Resumen }[] }) {
  const [i, setI] = useState(0);
  const [pausa, setPausa] = useState(false);
  const inicioDedo = useRef<number | null>(null);
  const n = destacadas.length;
  const d = destacadas[i % Math.max(1, n)];
  const h = d ? tono(d.empresa.ticker, d.empresa.sector) : 40;

  // Rotación automática.
  useEffect(() => {
    if (pausa || n < 2 || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const t = setTimeout(() => setI((x) => (x + 1) % n), DURACION);
    return () => clearTimeout(t);
  }, [i, pausa, n]);

  if (!d) return null;
  const e = d.empresa;
  const sector = sectorDe(e.sector);
  const c = e.cambio1a;
  return (
    <section className={pausa ? "portada pausada" : "portada"} aria-roledescription="carrusel" aria-label="Empresas destacadas hoy"
      style={{ "--h": h } as React.CSSProperties}
      onPointerEnter={(ev) => ev.pointerType === "mouse" && setPausa(true)}
      onPointerLeave={(ev) => ev.pointerType === "mouse" && setPausa(false)}
      onPointerDown={(ev) => { inicioDedo.current = ev.clientX; }}
      onPointerUp={(ev) => {
        if (inicioDedo.current === null) return;
        const dx = ev.clientX - inicioDedo.current; inicioDedo.current = null;
        if (Math.abs(dx) > 50) setI((x) => (x + (dx < 0 ? 1 : -1) + n) % n);
      }}>
      <p className="portada-titulo">Hoy destacamos</p>
      <div className="portada-in">
        <div className="portada-glifo" aria-hidden key={`g${i}`}><Ilustracion formas={sector.icono} size={340} /></div>
        <div className="portada-texto" key={`t${i}`}>
          <span className="portada-kicker">{d.etiqueta}</span>
          <h2>{nombreCorto(e.nombre)}</h2>
          <p>{sector.nombre} · {e.ticker}{e.indice ? ` · ${e.indice}` : ""}</p>
          <div className="portada-datos">
            {e.estado && e.precio && e.valor && (
              <div className="veredicto"><b className={`mono ${e.estado}`}>{ETIQUETA[e.estado]} {diferencia(e.precio, e.valor)}</b>
                <span>frente a lo que valen sus resultados</span></div>
            )}
            <div><b className="mono">{e.precio ? dinero(e.precio) : "—"}</b><span>Precio hoy</span></div>
            {typeof c === "number" && (
              <div><b className={`mono ${c >= 0 ? "sube" : "baja"}`}>{porcentajeConSigno(c, 0)}</b><span>En el último año</span></div>
            )}
          </div>
        </div>
        <div className="portada-cta">
          <Link className="btn-pri" href={`/empresa/${e.ticker}`}>
            Ver por qué <svg viewBox="0 0 24 24" aria-hidden><path d="M5 12h14M13 6l6 6-6 6" /></svg>
          </Link>
        </div>
        <div className="portada-puntos" role="tablist" aria-label="Elegir destacada">
          {destacadas.map((x, k) => (
            <button key={x.empresa.ticker} role="tab" aria-selected={k === i} aria-label={`${x.etiqueta}: ${nombreCorto(x.empresa.nombre)}`}
              className={k === i ? "on" : k < i ? "hecho" : ""} onClick={() => setI(k)}>
              <i key={k === i ? `on${i}` : "x"} style={{ "--dur": `${DURACION}ms` } as React.CSSProperties} />
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}

/** Fila de carrusel deslizable con flechas en pantallas con ratón. */
export function Carril({ titulo, sub, children }: { titulo: string; sub: string; children: React.ReactNode }) {
  const carril = useRef<HTMLDivElement>(null);
  const mover = (dir: number) => carril.current?.scrollBy({ left: dir * carril.current.clientWidth * 0.85, behavior: "smooth" });
  return (
    <section className="fila">
      <div className="fila-cab">
        <h2>{titulo}</h2>
        <span>{sub}</span>
        <div className="fila-flechas">
          <button type="button" onClick={() => mover(-1)} aria-label="Anteriores"><svg viewBox="0 0 24 24"><path d="M15 5l-7 7 7 7" /></svg></button>
          <button type="button" onClick={() => mover(1)} aria-label="Siguientes"><svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7" /></svg></button>
        </div>
      </div>
      <div className="carril" ref={carril}>{children}</div>
    </section>
  );
}
