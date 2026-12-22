import Link from "next/link";
import { notFound } from "next/navigation";
import { diferencia, ETIQUETA } from "@ancla/valoracion";
import { dinero, fechaCorta, nombreCorto, porcentaje, porcentajeConSigno } from "@ancla/valoracion/formato";
import { sectorDe } from "@ancla/valoracion/sectores";
import { Logo } from "@/components/Logo";
import { Apartado } from "@/components/Apartado";
import { Pilares, TusMetricas } from "@/components/Pilares";
import { PanelSimular } from "@/components/PanelSimular";
import { MaquinaTiempo } from "@/components/MaquinaTiempo";
import { GraficoValor } from "@/components/GraficoValor";
import { SobreEmpresa } from "@/components/SobreEmpresa";
import { RegistrarVista } from "@/components/Preferencias";
import { Tarjeta } from "@/components/Tarjeta";
import { preferencias } from "@/lib/preferencias";
import { BotonSeguir } from "@/components/BotonSeguir";
import { PrecioObjetivo } from "@/components/Avisos";
import { TIPOS } from "@ancla/valoracion/recomendaciones";
import { api, type Ficha } from "@/lib/api";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ ticker: string }> }) {
  const { ticker } = await params;
  return { title: `${ticker.toUpperCase()} · valor real según sus resultados · Al Precio Justo` };
}

/** Ficha por niveles: veredicto y 7 pilares a la vista; el resto, en apartados que se abren. */
export default async function Empresa({ params, searchParams }: {
  params: Promise<{ ticker: string }>; searchParams: Promise<{ pilar?: string }>;
}) {
  const { ticker } = await params;
  const { pilar } = await searchParams;
  let f: Ficha;
  try {
    f = await api.ficha(ticker);
  } catch {
    notFound();
  }
  const [yo, cartera, tambien, { pref }, objetivos] = await Promise.all([
    api.yo(), api.simulador(), api.tambien(f.ticker), preferencias(), api.objetivos(),
  ]);
  const objetivo = objetivos.find((o) => o.ticker === f.ticker) ?? null;
  const posicion = cartera?.posiciones.find((p) => p.ticker === f.ticker) ?? null;
  const nombre = nombreCorto(f.nombre);
  const a = f.analisis;
  const t = f.trimestres;
  const ultimo = t.at(-1);
  const v = f.valoracion;
  const sec = sectorDe(f.sector);

  const datos = { ticker: f.ticker, trimestres: t, precios: f.precios, precio: f.precio };
  const per = f.clave?.per ?? null;

  return (
    <main className="wrap ficha">
      <RegistrarVista ticker={f.ticker} activo={pref.analitica} />
      <header>
        <Link href="/" className="ficha-volver" aria-label="Volver al inicio">
          <svg viewBox="0 0 24 24" aria-hidden><path d="M15 5l-7 7 7 7" /></svg>
        </Link>
        <div className="ficha-empresa">
          <Logo ticker={f.ticker} sector={f.sector} size={44} />
          <div><h1>{nombre}</h1><small className="muted">{f.ticker} · {sec.nombre}</small></div>
        </div>
        {/* Lo primero: el veredicto. */}
        <p className={`ficha-veredicto ${f.estado ?? ""}`}>
          {f.precio && f.valor && f.estado ? `${ETIQUETA[f.estado]} ${diferencia(f.precio, f.valor)}` : f.precio ? dinero(f.precio) : "Sin precio"}
        </p>
        <p className="ficha-frase">
          {f.precio && f.valor
            ? <>Cuesta <b>{dinero(f.precio)}</b> y sus resultados valen <b>{dinero(f.valor)}</b>.</>
            : `${f.precio ? "Es su precio de hoy, sin valor estimado. " : ""}${f.sinModelo ?? "Todavía no podemos estimar su valor."}`}
        </p>
      </header>

      <section aria-labelledby="pilares">
        <h2 className="ficha-titulo" id="pilares">Los 7 pilares</h2>
        <Pilares f={datos} inicial={pilar} />
      </section>

      <div className="ficha-acciones">
        <BotonSeguir ticker={f.ticker} seguida={!!yo?.seguidas.includes(f.ticker)} conSesion={!!yo} />
        <PrecioObjetivo ticker={f.ticker} precioActual={f.precio} conSesion={!!yo}
          inicial={objetivo ? { precio: objetivo.precio, cumplido: objetivo.cumplido } : null} />
      </div>

      <section aria-labelledby="mas">
        <h2 className="ficha-titulo" id="mas">Más sobre {nombre}</h2>
        <Apartado titulo="Precio y valor en el tiempo"
          pista={typeof f.cambio1a === "number" ? `El precio cambió ${porcentajeConSigno(f.cambio1a, 0)} en el año` : undefined}>
          <GraficoValor ticker={f.ticker} sector={f.sector} trimestres={t} precios={f.precios} precio={f.precio} />
          {f.bandaMin && f.bandaMax && <p className="nota">Rango de valor: {dinero(f.bandaMin)} – {dinero(f.bandaMax)}.</p>}
          {v && (
            <p className="nota">
              Supuestos: crecimiento {porcentaje(v.supuestos.crecimiento)} anual · rentabilidad exigida{" "}
              {porcentaje(v.supuestos.descuento)} · recompra neta {porcentaje(v.supuestos.recompraNeta)} · crecimiento a
              perpetuidad {porcentaje(v.supuestos.crecimientoTerminal)}. Flujo de caja libre por acción (promedio de{" "}
              {v.aniosBase === 3 ? "3 años" : "12 meses"}): {dinero(v.fcfPorAccion)}.
            </p>
          )}
        </Apartado>
        <Apartado titulo="Análisis prudente" pista={`Calidad ${a.calidad}/100${a.sugerida ? " · idea prudente" : ""}`}>
          <div className={a.sugerida ? "analisis sugerida" : "analisis"}>
          <p className="analisis-motivo">{a.motivo}</p>
          {a.precioCompra && f.precio && (
            <p>Precio de compra prudente: <b>{dinero(a.precioCompra)}</b>{" "}
              <span className="muted">(valor estimado − {Math.round(TIPOS[a.tipo].margen * 100)} %). {TIPOS[a.tipo].explicacion}</span></p>
          )}
          {(f.razones.length > 0 || f.alertas.length > 0) && (
            <ul className="idea-razones">
              {f.razones.map((r) => <li key={r} className="a-favor">{r}</li>)}
              {f.alertas.map((r) => <li key={r} className="en-contra">{r}</li>)}
            </ul>
          )}
          </div>
        </Apartado>
        <Apartado titulo="Sobre la empresa" pista={per !== null ? `PER ${per.toLocaleString("es", { maximumFractionDigits: 1 })}x, de dónde vienen sus ingresos` : "Datos y de dónde vienen sus ingresos"}>
          <SobreEmpresa nombre={nombre} perfil={f.perfil} clave={f.clave} />
          <p className="nota">{f.indice ? `Índice o bolsa: ${f.indice}. ` : ""}{ultimo && `Último trimestre reportado: cierre del ${fechaCorta(ultimo.periodo)}.`}</p>
        </Apartado>
        <Apartado titulo="Tus métricas" pista="Las que quieras tener a mano">
          <TusMetricas f={datos} conSesion={!!yo} inicial={yo?.metricasExtra} />
        </Apartado>
        <Apartado titulo="Probar una inversión" pista="Con dinero ficticio, desde hoy o desde el pasado">
          <PanelSimular ticker={f.ticker} nombre={nombre} precio={f.precio} conSesion={!!yo}
            efectivo={cartera?.efectivo ?? null} posicion={posicion} />
          <MaquinaTiempo ticker={f.ticker} nombre={nombre} />
        </Apartado>
        {tambien.length > 0 && (
          <Apartado titulo="Otras empresas que miraron" pista={`Quienes vieron ${nombre}, últimos 30 días`}>
            <div className="tarjetas">{tambien.slice(0, 4).map((x) => <Tarjeta key={x.ticker} e={x.empresa} />)}</div>
          </Apartado>
        )}
      </section>
    </main>
  );
}
