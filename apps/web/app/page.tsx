import Link from "next/link";
import { FILTROS, type FiltroPortada } from "@ancla/valoracion/portada";
import { Apartado } from "@/components/Apartado";
import { Carril } from "@/components/Portada";
import { Gancho } from "@/components/Gancho";
import { PilaresDestacada } from "@/components/PilaresDestacada";
import { Poster } from "@/components/Poster";
import { api } from "@/lib/api";

export const dynamic = "force-dynamic";

/** Inicio: la búsqueda y los 7 pilares de una empresa real; los carruseles quedan en «Explorar empresas». */
export default async function Inicio({ searchParams }: { searchParams: Promise<{ filtro?: string }> }) {
  const { filtro: f } = await searchParams;
  const filtro = (FILTROS.some((x) => x.id === f) ? f : "todo") as FiltroPortada;
  const p = await api.portada(filtro);

  return (
    <main className="cine">
      <div className="inicio">
        <Gancho />
        {p.destacadas[0] && <PilaresDestacada etiqueta={p.destacadas[0].etiqueta} empresa={p.destacadas[0].empresa} />}
      </div>

      {/* Con un filtro en la dirección ya se está explorando: queda abierto. */}
      <Apartado titulo="Explorar empresas" pista="Las más grandes, oportunidades, por sector y por tamaño" abierto={!!f}>
        <nav className="filtros-cine" aria-label="Filtros de la portada">
          {FILTROS.map((x) => (
            <Link key={x.id} href={`/?filtro=${x.id}`} scroll={false}
              className="chip-cine" aria-current={x.id === filtro ? "page" : undefined}>{x.nombre}</Link>
          ))}
        </nav>

        {(filtro === "tamano" || filtro === "descubre") && (
          <div className="explica-ciclo">
            <div><b>Grandes</b><span>Más de US$1.000 millones en bolsa: suelen ser negocios consolidados.</span></div>
            <div><b>Pequeñas</b><span>Menos de US$1.000 millones: más espacio para crecer y más riesgo.</span></div>
          </div>
        )}

        {p.filas.map((fila) => (
          <Carril key={fila.id} titulo={fila.titulo} sub={fila.sub}>
            {fila.empresas.map((e, k) => <Poster key={e.ticker} e={e} puesto={fila.ranking ? k + 1 : undefined} />)}
          </Carril>
        ))}
      </Apartado>

      <p className="nota pie-cine">
        Valor estimado con flujo de caja libre descontado a 5 años, a partir de los reportes 10-Q y 10-K presentados a la
        SEC. El porcentaje de cada póster es el cambio del precio en 12 meses. No es una recomendación de inversión.
      </p>
    </main>
  );
}
