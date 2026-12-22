import { useEffect, useState } from "react";
import { ActivityIndicator, Modal, Pressable, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import AsyncStorage from "@react-native-async-storage/async-storage";
import Svg, { Path } from "react-native-svg";
import { diferencia, ETIQUETA } from "@ancla/valoracion";
import { caidaDesdeMaximo } from "@ancla/valoracion/ficha";
import { peg, proyecciones } from "@ancla/valoracion/estimaciones";
import { uso } from "@ancla/valoracion/uso";
import { fuentes } from "./tema";
import { dinero, fechaCorta, nombreCorto, porcentaje, porcentajeConSigno } from "@ancla/valoracion/formato";
import {
  ADICIONALES, CLAVE_GUARDADO, CLAVE_ORDEN, EXTRA_POR_DEFECTO, mostrar, mover, ordenar, porId, type Contexto, type Formato, type Metrica,
} from "@ancla/valoracion/metricas";
import { colorSector, sectorDe } from "@ancla/valoracion/sectores";
import { TIPOS } from "@ancla/valoracion/recomendaciones";
import { api, type Ficha, type Resumen } from "./api";
import type { Estilos } from "./estilos";
import { Logo, Rejilla } from "./componentes";
import { MaquinaTiempo, PanelSimular } from "./simulacion";
import { GraficoPer, GraficoValor } from "./GraficoValor";
import { Formula } from "./Formula";
import { ModalListas } from "./Listas";
import { SobreEmpresa } from "./SobreEmpresa";
import { BotonObjetivo } from "./Avisos";
import { useSesion } from "./sesion";
import { useConfig } from "./config";
import { Apartado, FilaMetrica, Pilares, PrecioValor, usePeriodo } from "./Pilares";
import { BuscadorEmpresas } from "./Gancho";
import type { Tema } from "./tema";

/**
 * Ficha de empresa en tres niveles: el veredicto y los 7 pilares a la vista; el gráfico y las métricas
 * relacionadas al abrir un pilar; y el resto (valor, PER, análisis, empresa, simulador) en apartados cerrados.
 */
export function Detalle({ ticker, s, tema, volver, abrir }: {
  ticker: string; s: Estilos; tema: Tema; volver: () => void; abrir: (t: string) => void;
}) {
  const { registrarVista } = useConfig();
  const [tambien, setTambien] = useState<Resumen[]>([]);
  useEffect(() => {
    registrarVista(ticker);
    api.tambien(ticker).then((x) => setTambien(x.map((t) => t.empresa))).catch(() => setTambien([]));
  }, [ticker]);
  const [f, setF] = useState<Ficha | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [extra, setExtra] = useState<string[]>(EXTRA_POR_DEFECTO);
  const [selector, setSelector] = useState(false);
  const [formula, setFormula] = useState(false);
  const [listas, setListas] = useState(false);
  const sesion = useSesion();
  const enListas = (sesion.yo?.listas ?? []).filter((l) => l.tickers.includes(ticker));

  useEffect(() => {
    api.ficha(ticker).then(setF).catch(() => setError("No pudimos cargar esta empresa."));
  }, [ticker]);

  useEffect(() => {
    if (sesion.yo) { setExtra(sesion.yo.metricasExtra.filter((id) => porId(id))); return; }
    AsyncStorage.getItem(CLAVE_GUARDADO)
      .then((g) => {
        const ids = g ? JSON.parse(g) : null;
        if (Array.isArray(ids)) setExtra(ids.filter((id: string) => porId(id)));
      })
      .catch(() => { /* sin almacenamiento: las de por defecto */ });
  }, [sesion.yo?.usuario.id]);

  const alternar = (id: string) => {
    const ids = extra.includes(id) ? extra.filter((x) => x !== id) : [...extra, id];
    uso(extra.includes(id) ? "metrica_quitar" : "metrica_agregar", { metrica: id, ticker });
    setExtra(ids);
    if (sesion.yo) { sesion.guardarMetricas(ids).catch(() => {}); return; }
    AsyncStorage.setItem(CLAVE_GUARDADO, JSON.stringify(ids)).catch(() => {});
  };

  const periodo = usePeriodo();
  const [abiertaExtra, setAbiertaExtra] = useState<string | null>(null);
  const [orden, setOrden] = useState<string[]>([]);
  const [ordenando, setOrdenando] = useState(false);
  useEffect(() => {
    AsyncStorage.getItem(CLAVE_ORDEN).then((g) => {
      const ids = g ? JSON.parse(g) : null;
      if (Array.isArray(ids)) setOrden(ids.filter((id: unknown) => typeof id === "string"));
    }).catch(() => {});
  }, []);
  const visibles = ordenar(extra, orden);
  const moverMetrica = (id: string, paso: -1 | 1) => {
    const nuevo = mover(visibles, id, paso);
    setOrden(nuevo);
    AsyncStorage.setItem(CLAVE_ORDEN, JSON.stringify(nuevo)).catch(() => {});
  };

  const sec = sectorDe(f?.sector);
  const ctx: Contexto | null = f ? { trimestres: f.trimestres, precio: f.precio } : null;
  const ultimo = f?.trimestres.at(-1);
  const caida = f ? caidaDesdeMaximo(f.precios, f.precio) : null;
  const colorEstado = f?.estado === "barata" ? tema.good : f?.estado === "cara" ? tema.down : tema.fg;
  const nombre = f ? nombreCorto(f.nombre) : "";
  const per = f?.perActual ?? null;
  const perForward = f?.adelante?.per ?? null;

  return (
    <SafeAreaView style={s.pantalla} edges={["top"]}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[s.contenido, { maxWidth: 920, gap: 0 }]}>
        {/* El buscador va siempre arriba: de una empresa se salta a otra sin volver a Inicio. */}
        <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 4 }}>
          <Pressable onPress={volver} accessibilityRole="button" accessibilityLabel="Volver" hitSlop={8}
            style={({ pressed }) => [{ marginLeft: -10, width: 44, height: 60, alignItems: "center", justifyContent: "center" },
              pressed && { opacity: 0.6 }]}>
            <Svg width={24} height={24} viewBox="0 0 24 24" fill="none" stroke={tema.fg} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
              <Path d="M15 5l-7 7 7 7" />
            </Svg>
          </Pressable>
          <View style={{ flex: 1 }}><BuscadorEmpresas s={s} tema={tema} abrir={abrir} origen="ficha" /></View>
        </View>
        {error && <Text style={[s.ui, { color: tema.down }]}>{error}</Text>}
        {!f && !error && <ActivityIndicator color={tema.link} style={{ marginTop: 40 }} />}

        {f && ctx && (
          <>
            {/* Lo primero: quién es y el veredicto, con el precio y el valor en dos barras. */}
            <View style={{ marginTop: 16, borderRadius: 26, overflow: "hidden", backgroundColor: tema.card, borderWidth: 1, borderColor: tema.line }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 14, padding: 18, backgroundColor: colorSector(f.sector) }}>
                <Logo ticker={f.ticker} sector={f.sector} size={60} s={s} />
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text accessibilityRole="header" style={{ fontFamily: fuentes.head, fontSize: 26, lineHeight: 31, color: "#FFFFFF" }} numberOfLines={2}>{nombre}</Text>
                  <Text style={[s.ui, { fontSize: 14, color: "#FFFFFF" }]}>{f.ticker} · {sec.nombre}</Text>
                </View>
              </View>
              <View style={{ padding: 20 }}>
                <Text style={{ fontFamily: fuentes.head, fontSize: 48, lineHeight: 54, letterSpacing: -1, color: colorEstado }}>
                  {f.precio && f.valor && f.estado ? `${ETIQUETA[f.estado]} ${diferencia(f.precio, f.valor)}` : f.precio ? dinero(f.precio) : "Sin precio"}
                </Text>
                {f.precio && f.valor ? (
                  <>
                    <PrecioValor precio={f.precio} valor={f.valor} color={colorEstado} s={s} tema={tema} />
                    <Pressable onPress={() => setFormula(true)} accessibilityRole="button" hitSlop={8} style={{ alignSelf: "flex-start", marginTop: 14 }}>
                      <Text style={[s.uiB, { fontSize: 14.5, color: tema.link }]}>¿Cómo se calcula?</Text>
                    </Pressable>
                  </>
                ) : (
                  <Text style={[s.ui, s.muted, { fontSize: 15, lineHeight: 22, marginTop: 4 }]}>{f.precio ? "Es su precio de hoy, sin valor estimado. " : ""}{f.sinModelo ?? "Todavía no podemos estimar su valor."}</Text>
                )}
              </View>
            </View>

            <View style={{ marginTop: 32 }}>
              <Text accessibilityRole="header" style={[s.hd, { fontSize: 28, marginBottom: 8 }]}>Los 7 pilares</Text>
              <Pilares f={f} s={s} tema={tema} periodo={periodo} />
            </View>

            {sesion.yo && (
              <View style={{ marginTop: 22 }}>
                <Pressable onPress={() => setListas(true)} accessibilityRole="button"
                  style={({ pressed }) => [{ height: 48, borderRadius: 999, alignItems: "center", justifyContent: "center",
                    backgroundColor: enListas.length ? tema.good : tema.acc }, pressed && { transform: [{ scale: 0.97 }] }]}>
                  <Text style={[s.uiB, { fontSize: 15, color: tema.onAcc }]} numberOfLines={1}>
                    {enListas.length ? `Guardada en ${enListas.length === 1 ? `«${enListas[0].nombre}»` : `${enListas.length} listas`}` : "Guardar en lista"}
                  </Text>
                </Pressable>
                <BotonObjetivo s={s} tema={tema} ticker={f.ticker} precioActual={f.precio} />
              </View>
            )}

            <Text accessibilityRole="header" style={[s.hd, { fontSize: 24, marginTop: 40, marginBottom: 6 }]}>Más sobre {nombre}</Text>
            <Apartado s={s} tema={tema} ticker={f.ticker} primero titulo="Precio y valor en el tiempo"
              pista={typeof f.cambio1a === "number" ? `El precio cambió ${porcentajeConSigno(f.cambio1a, 0)} en el año` : undefined}>
              {caida && (
                <Text style={[s.ui, s.muted, { fontSize: 14 }]}>
                  {caida.caida < -0.005
                    ? `Está ${porcentajeConSigno(caida.caida, 0)} desde su máximo de ${dinero(caida.maximo)}, el ${fechaCorta(caida.fecha)}.`
                    : "Está en máximos de los últimos 10 años."}
                </Text>
              )}
              <GraficoValor s={s} tema={tema} ticker={f.ticker} sector={f.sector} trimestres={f.trimestres} precios={f.precios} precio={f.precio} />
              {f.valoracion && (
                <Text style={[s.ui, s.muted, { fontSize: 12.5, lineHeight: 18 }]}>
                  Supuestos: crecimiento {porcentaje(f.valoracion.supuestos.crecimiento)} anual · rentabilidad exigida{" "}
                  {porcentaje(f.valoracion.supuestos.descuento)} · recompra neta {porcentaje(f.valoracion.supuestos.recompraNeta)}.
                </Text>
              )}
            </Apartado>
            <Apartado s={s} tema={tema} ticker={f.ticker} titulo="PER y proyecciones"
              pista={`${per !== null ? `PER ${mostrar(per, "veces")}` : f.perActual === null ? "Con pérdidas" : "PER sin datos"} · ${perForward !== null ? `${mostrar(perForward, "veces")} esperado a 12 meses` : f.adelante ? "se esperan pérdidas" : "sin estimación de analistas"}`}>
              <GraficoPer s={s} tema={tema} ticker={f.ticker} trimestres={f.trimestres} precios={f.precios} precio={f.precio} />
              <TablaProyecciones f={f} s={s} tema={tema} />
              {f.consenso && <BloqueConsenso c={f.consenso} perForward={perForward} s={s} tema={tema} />}
            </Apartado>
            <Apartado s={s} tema={tema} ticker={f.ticker} titulo="Análisis prudente"
              pista={`Calidad ${f.analisis.calidad}/100${f.analisis.sugerida ? " · idea prudente" : ""}`}>
              <View style={[s.metrica, { gap: 6 }, f.analisis.sugerida && { borderColor: tema.mint, borderWidth: 2 }]}>
                <Text style={[s.uiB, { fontSize: 14.5 }]}>{f.analisis.motivo}</Text>
                {f.analisis.precioCompra && (
                  <Text style={[s.ui, { fontSize: 14 }]}>
                    Precio de compra prudente: <Text style={s.uiB}>{dinero(f.analisis.precioCompra)}</Text>
                    <Text style={s.muted}> (valor estimado − {Math.round(TIPOS[f.analisis.tipo].margen * 100)} %)</Text>
                  </Text>
                )}
                {f.razones.map((r) => (
                  <Text key={r} style={[s.ui, s.muted, { fontSize: 12.5 }]}><Text style={{ color: tema.good }}>✓ </Text>{r}</Text>
                ))}
                {f.alertas.map((r) => (
                  <Text key={r} style={[s.ui, s.muted, { fontSize: 12.5 }]}><Text style={{ color: tema.down }}>! </Text>{r}</Text>
                ))}
              </View>
            </Apartado>
            <Apartado s={s} tema={tema} ticker={f.ticker} titulo="Sobre la empresa"
              pista={f.proximosResultados
                ? `Próximos resultados: ${fechaCorta(f.proximosResultados.fecha)}${f.proximosResultados.estimada ? " (fecha estimada)" : ""}`
                : f.industria ?? sec.nombre}>
              <SobreEmpresa s={s} tema={tema} nombre={nombre} perfil={f.perfil} clave={f.clave} industria={f.industria} />
              <Text style={[s.ui, s.muted, { fontSize: 12.5 }]}>
                {f.indice ? `Índice o bolsa: ${f.indice}. ` : ""}{ultimo ? `Último trimestre reportado: cierre del ${fechaCorta(ultimo.periodo)}.` : ""}
              </Text>
            </Apartado>
            <Apartado s={s} tema={tema} ticker={f.ticker} titulo="Tus métricas"
              pista={extra.length ? `${extra.length} ${extra.length === 1 ? "añadida" : "añadidas"}` : `Elige entre ${ADICIONALES.length} para tenerlas a mano`}>
              {visibles.length > 0 && (
                <View>
                  {visibles.map((id) => porId(id)).filter((m): m is Metrica => !!m).map((m, i, todas) => (
                    <FilaMetrica key={m.id} m={m} f={f} s={s} tema={tema} periodo={periodo} menor primera={i === 0}
                      abierta={abiertaExtra === m.id} alternar={() => setAbiertaExtra(abiertaExtra === m.id ? null : m.id)}
                      onQuitar={() => alternar(m.id)}
                      orden={ordenando ? { subir: i > 0 ? () => moverMetrica(m.id, -1) : undefined,
                        bajar: i < todas.length - 1 ? () => moverMetrica(m.id, 1) : undefined } : undefined} />
                  ))}
                </View>
              )}
              <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 18 }}>
                <Pressable style={({ pressed }) => [s.chip, pressed && { opacity: 0.7 }]} onPress={() => setSelector(true)} accessibilityRole="button">
                  <Text style={[s.uiB, { fontSize: 14 }]}>Agregar métricas</Text>
                </Pressable>
                {(visibles.length > 1 || ordenando) && (
                  <Pressable hitSlop={8} onPress={() => { if (!ordenando) uso("metricas_ordenar"); setOrdenando(!ordenando); }} accessibilityRole="button">
                    <Text style={[s.uiB, { fontSize: 14, color: tema.link }]}>{ordenando ? "Listo" : "Ordenar"}</Text>
                  </Pressable>
                )}
              </View>
            </Apartado>
            <Apartado s={s} tema={tema} ticker={f.ticker} titulo="Probar una inversión" pista="Con dinero ficticio, desde hoy o desde el pasado">
              <PanelSimular s={s} tema={tema} ticker={f.ticker} nombre={nombre} precio={f.precio} />
              <MaquinaTiempo s={s} tema={tema} ticker={f.ticker} nombre={nombre} />
            </Apartado>
            {tambien.length > 0 && (
              <Apartado s={s} tema={tema} ticker={f.ticker} titulo="Otras empresas que miraron" pista={`Quienes vieron ${nombre}, últimos 30 días`}>
                <Rejilla s={s} tema={tema} empresas={tambien.slice(0, 4)} abrir={abrir} />
              </Apartado>
            )}
          </>
        )}
      </ScrollView>

      {f && (
        <Formula s={s} tema={tema} visible={formula} cerrar={() => setFormula(false)} nombre={nombre}
          trimestres={f.trimestres} valoracion={f.valoracion} precio={f.precio} />
      )}
      {f && sesion.yo && (
        <ModalListas s={s} tema={tema} visible={listas} cerrar={() => setListas(false)} ticker={f.ticker} nombre={nombre} />
      )}

      <Modal visible={selector} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => setSelector(false)}>
        <SafeAreaView style={s.pantalla} edges={["top", "bottom"]}>
          <View style={[s.fila, { padding: 16, alignItems: "center" }]}>
            <Text style={[s.hd, { fontSize: 22 }]}>Agregar métricas</Text>
            <Pressable onPress={() => setSelector(false)} accessibilityRole="button">
              <Text style={[s.uiB, { color: tema.link, fontSize: 16 }]}>Listo</Text>
            </Pressable>
          </View>
          <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 32, gap: 8 }}>
            {ADICIONALES.map((m) => {
              const on = extra.includes(m.id);
              return (
                <Pressable key={m.id} onPress={() => alternar(m.id)}
                  style={[s.opcion, on && { borderColor: tema.mint, borderWidth: 2 }]}
                  accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={m.nombre}>
                  <View style={[s.casilla, on && { backgroundColor: tema.acc, borderColor: tema.acc }]}>
                    {on && (
                      <Svg width={14} height={14} viewBox="0 0 24 24" fill="none" stroke={tema.onAcc} strokeWidth={3}
                        strokeLinecap="round" strokeLinejoin="round"><Path d="M5 12.5l4.5 4.5L19 7.5" /></Svg>
                    )}
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[s.uiB, { fontSize: 14.5 }]}>{m.nombre}</Text>
                    <Text style={[s.ui, s.muted, { fontSize: 12.5 }]}>{m.descripcion}</Text>
                  </View>
                  {ctx && <Text style={[s.mono, { fontSize: 12.5 }]}>{mostrar(m.valor(ctx), m.formato)}</Text>}
                </Pressable>
              );
            })}
          </ScrollView>
        </SafeAreaView>
      </Modal>
    </SafeAreaView>
  );
}

/** «Lo que esperan los analistas»: último año real frente a este y el próximo (estimados). */
function BloqueConsenso({ c, perForward, s, tema }: {
  c: NonNullable<Ficha["consenso"]>; perForward: number | null; s: Estilos; tema: Tema;
}) {
  const p = peg(perForward, c);
  const filas: [string, Formato, typeof c.ventas][] = [["Ventas", "dinero", c.ventas], ["Beneficio por acción", "dineroAccion", c.bpa]];
  const crec = (a: number | null, b: number | null) => (a !== null && b !== null && a > 0 ? b / a - 1 : null);
  const celda = (v: number | null, f: Formato, previo: number | null, estimado: boolean) => {
    const g = crec(previo, v);
    return (
      <View style={{ flex: 1, alignItems: "flex-end" }}>
        <Text style={[s.mono, { fontSize: 13.5, color: estimado ? tema.fg : tema.muted, fontStyle: estimado ? "italic" : "normal" }]}>
          {mostrar(v, f)}
        </Text>
        {g !== null && (
          <Text style={[s.ui, { fontSize: 11.5, color: g >= 0 ? tema.good : tema.down }]}>{porcentajeConSigno(g, 1)}</Text>
        )}
      </View>
    );
  };
  return (
    <View style={[s.metrica, { gap: 10 }]}>
      <View>
        <Text style={[s.hd, { fontSize: 16 }]}>Lo que esperan los analistas</Text>
        <Text style={[s.ui, s.muted, { fontSize: 12.5 }]}>
          Último año fiscal reportado frente a la estimación promedio{c.analistas ? ` de ${c.analistas} analistas` : ""} para este año y el próximo.
        </Text>
      </View>
      <View style={{ flexDirection: "row" }}>
        <View style={{ flex: 1.4 }} />
        {[`${c.anios[0]} real`, `${c.anios[1]} est.`, `${c.anios[2]} est.`].map((t) => (
          <Text key={t} style={[s.uiB, s.muted, { flex: 1, fontSize: 12, textAlign: "right" }]}>{t}</Text>
        ))}
      </View>
      {filas.map(([nombre, formato, fila]) => (
        <View key={nombre} style={{ flexDirection: "row", alignItems: "flex-start", borderTopWidth: 1, borderColor: tema.line, paddingTop: 8 }}>
          <Text style={[s.uiB, { flex: 1.4, fontSize: 13.5 }]}>{nombre}</Text>
          {celda(fila.real, formato, null, false)}
          {/* El BPA real es contable y el estimado suele ser ajustado: no se calcula variación entre ellos. */}
          {celda(fila.actual, formato, formato === "dineroAccion" ? null : fila.real, true)}
          {celda(fila.siguiente, formato, fila.actual, true)}
        </View>
      ))}
      {p !== null && (
        <View style={{ borderTopWidth: 1, borderColor: tema.line, paddingTop: 8, gap: 2 }}>
          <View style={[s.fila, { alignItems: "baseline" }]}>
            <Text style={[s.uiB, { fontSize: 13.5 }]}>PEG</Text>
            <Text style={[s.mono, { fontSize: 13.5 }]}>{mostrar(p, "veces").replace("x", "")}</Text>
          </View>
          <Text style={[s.ui, s.muted, { fontSize: 12 }]}>
            PER forward dividido por el crecimiento esperado del beneficio por acción. Cerca de 1: el precio va en línea con
            el crecimiento; muy por encima, se paga caro ese crecimiento.
          </Text>
        </View>
      )}
      <Text style={[s.ui, s.muted, { fontSize: 11 }]}>
        Las estimaciones (en cursiva) son el promedio de los analistas y suelen usar el beneficio ajustado, que puede diferir
        del contable. Fuente: consenso de Yahoo Finance.
      </Text>
    </View>
  );
}

/** «Proyecciones de los analistas»: PER forward de los próximos 12 meses y de cada año fiscal con estimación. */
function TablaProyecciones({ f, s, tema }: { f: Ficha; s: Estilos; tema: Tema }) {
  const filas = proyecciones(f.consenso, f.adelante, f.precio);
  const actual = f.perActual ?? null;
  return (
    <View style={[s.metrica, { gap: 10 }]}>
      <View>
        <Text style={[s.hd, { fontSize: 18 }]}>Proyecciones de los analistas</Text>
        <Text style={[s.ui, s.muted, { fontSize: 12.5 }]}>
          PER forward: el precio de hoy dividido por el beneficio por acción que esperan los analistas
          {f.adelante?.analistas ? ` (${f.adelante.analistas} analistas)` : ""}. Más bajo que el PER actual: se espera que los beneficios crezcan.
        </Text>
      </View>
      {filas.length === 0 ? (
        <Text style={[s.ui, s.muted, { fontSize: 14 }]}>Sin estimaciones de analistas para esta empresa.</Text>
      ) : (
        <>
          <View style={{ flexDirection: "row" }}>
            <Text style={[s.uiB, s.muted, { flex: 1.6, fontSize: 12 }]}>Periodo</Text>
            <Text style={[s.uiB, s.muted, { flex: 1, fontSize: 12, textAlign: "right" }]}>BPA esperado</Text>
            <Text style={[s.uiB, s.muted, { flex: 1, fontSize: 12, textAlign: "right" }]}>PER forward</Text>
          </View>
          {actual !== null && (
            <View style={{ flexDirection: "row", alignItems: "center", borderTopWidth: 1, borderColor: tema.line, paddingTop: 8 }}>
              <View style={{ flex: 1.6 }}>
                <Text style={[s.ui, s.muted, { fontSize: 13.5 }]}>Hoy (últimos 12 meses)</Text>
              </View>
              <Text style={[s.mono, s.muted, { flex: 1, fontSize: 13.5, textAlign: "right" }]}>—</Text>
              <Text style={[s.mono, s.muted, { flex: 1, fontSize: 13.5, textAlign: "right" }]}>{mostrar(actual, "veces")}</Text>
            </View>
          )}
          {filas.map((p) => (
            <View key={p.periodo} style={{ flexDirection: "row", alignItems: "center", borderTopWidth: 1, borderColor: tema.line, paddingTop: 8 }}>
              <View style={{ flex: 1.6 }}>
                <Text style={[s.uiB, { fontSize: 13.5 }]}>{p.periodo}</Text>
                {p.cierre && <Text style={[s.ui, s.muted, { fontSize: 11.5 }]}>cierra el {fechaCorta(p.cierre)}</Text>}
              </View>
              <Text style={[s.mono, { flex: 1, fontSize: 13.5, textAlign: "right" }]}>{mostrar(p.bpa, "dineroAccion")}</Text>
              <Text style={[s.mono, { flex: 1, fontSize: 15, textAlign: "right",
                color: p.per === null ? tema.muted : actual !== null && p.per < actual ? tema.good : tema.fg }]}>
                {p.per === null ? "Pérdidas" : mostrar(p.per, "veces")}
              </Text>
            </View>
          ))}
          <Text style={[s.ui, s.muted, { fontSize: 11 }]}>
            Consenso de Yahoo Finance. Las fuentes gratuitas solo tienen estimaciones del año fiscal en curso y del siguiente.
          </Text>
        </>
      )}
    </View>
  );
}
