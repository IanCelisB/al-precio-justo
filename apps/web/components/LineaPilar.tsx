import { mostrar, type Metrica } from "@ancla/valoracion/metricas";
import { lecturaPilar } from "@ancla/valoracion/pilares";
import type { Ficha } from "@/lib/api";

export type DatosFicha = Pick<Ficha, "ticker" | "trimestres" | "precios" | "precio">;

/** Nombre y lectura a la izquierda, cifra a la derecha. */
export function LineaPilar({ m, f, menor }: { m: Metrica; f: DatosFicha; menor?: boolean }) {
  const valor = m.valor(f);
  const l = menor ? null : lecturaPilar(m, f);
  return (
    <>
      <span className="paso-texto"><b>{m.nombre}</b>{l && <small className={l.tono}>{l.texto}</small>}</span>
      <span className={valor === null ? "paso-cifra muted" : "paso-cifra"}>{mostrar(valor, m.formato)}</span>
    </>
  );
}
