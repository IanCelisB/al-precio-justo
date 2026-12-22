"use client";

import { useRef } from "react";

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
