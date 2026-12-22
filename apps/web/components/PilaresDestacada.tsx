import Link from "next/link";
import { diferencia, ETIQUETA } from "@ancla/valoracion";
import { nombreCorto } from "@ancla/valoracion/formato";
import { PILARES } from "@ancla/valoracion/pilares";
import { api, type Resumen } from "@/lib/api";
import { Flecha } from "./Flecha";
import { Logo } from "./Logo";
import { LineaPilar } from "./LineaPilar";

/** En Inicio: la empresa destacada del día con sus 7 pilares; cada uno abre su detalle en la ficha. */
export async function PilaresDestacada({ etiqueta, empresa: e }: { etiqueta: string; empresa: Resumen }) {
  const f = await api.ficha(e.ticker).catch(() => null);
  if (!f) return null;
  const datos = { ticker: f.ticker, trimestres: f.trimestres, precios: f.precios, precio: f.precio };
  return (
    <section aria-labelledby="destacada">
      <p className="destacada-etiqueta">{etiqueta}</p>
      <Link href={`/empresa/${e.ticker}`} className="destacada-cab">
        <Logo ticker={e.ticker} sector={e.sector} size={42} />
        <h2 id="destacada">{nombreCorto(e.nombre)}</h2>
        {e.estado && e.precio && e.valor && <b className={e.estado}>{ETIQUETA[e.estado]} {diferencia(e.precio, e.valor)}</b>}
        <Flecha derecha />
      </Link>
      {PILARES.map(({ metrica: m }) => (
        <div key={m.id} className="paso">
          <Link href={`/empresa/${e.ticker}?pilar=${m.id}#pilar-${m.id}`} className="paso-cab"><LineaPilar m={m} f={datos} /><Flecha derecha /></Link>
        </div>
      ))}
    </section>
  );
}
