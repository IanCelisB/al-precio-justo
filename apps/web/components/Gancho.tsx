"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { buscadorConPausa } from "@ancla/valoracion/uso";
import { diferencia, ETIQUETA } from "@ancla/valoracion";
import { nombreCorto } from "@ancla/valoracion/formato";
import type { Resumen } from "@/lib/api";
import { Logo } from "./Logo";

const API = process.env.NEXT_PUBLIC_ANCLA_API ?? "http://localhost:4000";

/** Empresas conocidas para probar con un toque (el primer resultado sin escribir nada). */
export const PRUEBA = [
  { ticker: "AAPL", nombre: "Apple" }, { ticker: "NVDA", nombre: "NVIDIA" }, { ticker: "KO", nombre: "Coca-Cola" },
  { ticker: "MELI", nombre: "MercadoLibre" }, { ticker: "MSFT", nombre: "Microsoft" },
];

/**
 * Lo primero que ve la persona: qué resolvemos y en cuánto tiempo, y un solo paso para avanzar
 * (escribir una empresa). Sin registro: el primer resultado llega en un toque.
 */
export function Gancho({ universo }: { universo?: number }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [res, setRes] = useState<Resumen[]>([]);
  const [sel, setSel] = useState(0);
  const [abierta, setAbierta] = useState(false);

  useEffect(() => {
    const t0 = q.trim();
    if (!t0) { setRes([]); return; }
    const ctl = new AbortController();
    const t = setTimeout(async () => {
      try {
        const r = await fetch(`${API}/buscar?${new URLSearchParams({ q: t0, limite: "6" })}`, { signal: ctl.signal });
        if (r.ok) { setRes((await r.json()).resultados ?? []); setSel(0); setAbierta(true); }
      } catch { /* búsqueda cancelada */ }
    }, 150);
    return () => { clearTimeout(t); ctl.abort(); };
  }, [q]);

  const ir = (ticker: string) => router.push(`/empresa/${ticker}`);
  const enviar = (ev: React.FormEvent) => {
    ev.preventDefault();
    const elegida = res[sel] ?? res[0];
    if (elegida) ir(elegida.ticker);
    else if (q.trim()) router.push(`/buscar?q=${encodeURIComponent(q.trim())}`);
  };
  const teclas = (ev: React.KeyboardEvent) => {
    if (!res.length) return;
    if (ev.key === "ArrowDown") { ev.preventDefault(); setSel((x) => (x + 1) % res.length); setAbierta(true); }
    if (ev.key === "ArrowUp") { ev.preventDefault(); setSel((x) => (x - 1 + res.length) % res.length); }
    if (ev.key === "Escape") setAbierta(false);
  };

  const anotar = useMemo(() => buscadorConPausa("inicio"), []);
  useEffect(() => { if (q.trim()) anotar(q, res.length); }, [res]);   // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <section className="gancho" aria-labelledby="gancho-titulo">
      <span className="gancho-kicker"><b>Gratis</b> · sin registrarte · {universo ? `${universo.toLocaleString("es")} empresas` : "~1.000 empresas"} de la bolsa de EE. UU.</span>
      <h1 id="gancho-titulo">¿Está cara o barata? <em>Descúbrelo en 10 segundos.</em></h1>
      <p className="gancho-sub">
        Escribe una empresa y te decimos si su precio de hoy está <b>por encima o por debajo de lo que valen sus resultados</b>,
        con los números que ella misma reporta a la SEC. Sin jerga y sin abrir un solo balance.
      </p>

      <form className="gancho-buscar" role="search" onSubmit={enviar}>
        <label className="buscador">
          <svg viewBox="0 0 24 24" aria-hidden><circle cx="11" cy="11" r="7" /><path d="m20 20-4-4" /></svg>
          <input id="ph-buscador-inicio" type="search" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={teclas} autoComplete="off"
            onFocus={() => setAbierta(true)} onBlur={() => setTimeout(() => setAbierta(false), 150)}
            placeholder="Escribe una empresa: Apple, Coca-Cola, NVDA…" aria-label="Empresa o ticker"
            role="combobox" aria-expanded={abierta && res.length > 0} aria-controls="gancho-lista" aria-autocomplete="list" />
          <button type="submit" className="gancho-ir" aria-label="Ver si está barata"><span className="largo">Ver si está barata</span><span className="corto">Ver</span></button>
        </label>
        {abierta && res.length > 0 && (
          <ul className="gancho-lista" id="gancho-lista" role="listbox">
            {res.map((e, k) => (
              <li key={e.ticker}>
                <Link href={`/empresa/${e.ticker}`} role="option" aria-selected={k === sel}>
                  <Logo ticker={e.ticker} sector={e.sector} size={34} />
                  <span className="nombre"><b>{nombreCorto(e.nombre)}</b><small>{e.ticker}</small></span>
                  {e.estado && e.precio && e.valor
                    ? <span className={`veredicto ${e.estado}`}>{ETIQUETA[e.estado]} {diferencia(e.precio, e.valor)}</span>
                    : <span className="veredicto muted">Sin valor</span>}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </form>

      <div className="gancho-prueba">
        <span>Prueba con:</span>
        {PRUEBA.map((p) => <Link key={p.ticker} href={`/empresa/${p.ticker}`}>{p.nombre}</Link>)}
      </div>

      <ol className="gancho-pasos">
        <li><b>Escribe la empresa</b> por nombre o ticker.</li>
        <li><b>Mira el veredicto</b> barata, justa o cara, y cuánto.</li>
        <li><b>Entiende el porqué</b> la cuenta paso a paso, con sus números.</li>
      </ol>
    </section>
  );
}
