import { useEffect, useState } from "react";
import { ActivityIndicator, Modal, Pressable, ScrollView, Text, View } from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import AsyncStorage from "@react-native-async-storage/async-storage";
import Svg, { Path } from "react-native-svg";
import { diferencia, ETIQUETA } from "@ancla/valoracion";
import { divisaActual } from "@ancla/valoracion/formato";
import { textoEje } from "@ancla/valoracion/ejes";
import { caidaDesdeMaximo } from "@ancla/valoracion/ficha";
import { peg, proyecciones } from "@ancla/valoracion/estimaciones";
import { uso } from "@ancla/valoracion/uso";
import { fuentes } from "./tema";
import { dinero, fechaCorta, nombreCorto, porcentaje, porcentajeConSigno } from "@ancla/valoracion/formato";
import {
  ADICIONALES, CLAVE_GUARDADO, CLAVE_ORDEN, CLAVE_PERIODO, CLAVE_VISTA, comparables, EXTRA_POR_DEFECTO, mover, ordenar,
  PERIODO_POR_DEFECTO, PERIODOS_METRICAS, PRINCIPALES, VISTA_POR_DEFECTO,
  mostrar, porId, serieMetrica, type Contexto, type Formato, type Metrica, type PeriodoMetricas, type PuntoMetrica,
  type VistaMetricas,
} from "@ancla/valoracion/metricas";
import { colorSector, sectorDe } from "@ancla/valoracion/sectores";
import { TIPOS } from "@ancla/valoracion/recomendaciones";
import { api, type Ficha, type Resumen } from "./api";
import type { Estilos } from "./estilos";
import { Logo } from "./componentes";
import { MaquinaTiempo, PanelSimular } from "./simulacion";
import { GraficoPer, GraficoValor } from "./GraficoValor";
import { Grafico } from "./Grafico";
import { Formula } from "./Formula";
import { ModalListas } from "./Listas";
import { SobreEmpresa } from "./SobreEmpresa";
import { BotonObjetivo } from "./Avisos";
import { useSesion } from "./sesion";
import { useConfig } from "./config";
import { Rejilla } from "./componentes";
import type { Tema } from "./tema";

/** Montos largos (p. ej. en pesos chilenos) en letra más chica para que quepan en la caja. */
const tamano = (x: number | null) => { const n = x ? dinero(x).length : 0; return n > 12 ? 18 : n > 9 ? 22 : 26; };

/** Ficha de empresa: precio frente a valor, las 7 métricas clave y las que el usuario añada. */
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

  const [anios, setAnios] = useState<PeriodoMetricas>(PERIODO_POR_DEFECTO);
  useEffect(() => {
    AsyncStorage.getItem(CLAVE_PERIODO).then((g) => {
      const n = Number(g);
      if ((PERIODOS_METRICAS as readonly number[]).includes(n)) setAnios(n as PeriodoMetricas);
    }).catch(() => {});
  }, []);
  const elegirPeriodo = (a: PeriodoMetricas) => { setAnios(a); uso("metricas_periodo", { anios: a }); AsyncStorage.setItem(CLAVE_PERIODO, String(a)).catch(() => {}); };

  const [vista, setVista] = useState<VistaMetricas>(VISTA_POR_DEFECTO);
  const [orden, setOrden] = useState<string[]>([]);
  const [ordenando, setOrdenando] = useState(false);
  useEffect(() => {
    AsyncStorage.getItem(CLAVE_VISTA).then((g) => { if (g === "anual" || g === "trimestral") setVista(g); }).catch(() => {});
    AsyncStorage.getItem(CLAVE_ORDEN).then((g) => {
      const ids = g ? JSON.parse(g) : null;
      if (Array.isArray(ids)) setOrden(ids.filter((id: unknown) => typeof id === "string"));
    }).catch(() => {});
  }, []);
  const elegirVista = (v: VistaMetricas) => { setVista(v); uso("metricas_vista", { vista: v }); AsyncStorage.setItem(CLAVE_VISTA, v).catch(() => {}); };
  const visibles = ordenar([...PRINCIPALES.map((m) => m.id), ...extra], orden);
  const moverMetrica = (id: string, paso: -1 | 1) => {
    const nuevo = mover(visibles, id, paso);
    setOrden(nuevo);
    AsyncStorage.setItem(CLAVE_ORDEN, JSON.stringify(nuevo)).catch(() => {});
  };

  const sec = sectorDe(f?.sector);
  const ctx: Contexto | null = f ? { trimestres: f.trimestres, precio: f.precio } : null;
  const serieDe = (m: Metrica) => serieMetrica(m, f!.trimestres, anios, { precios: f!.precios, precio: f!.precio, vista });
  const ultimo = f?.trimestres.at(-1);
  const caida = f ? caidaDesdeMaximo(f.precios, f.precio) : null;

  return (
    <SafeAreaView style={s.pantalla} edges={["top"]}>
      <ScrollView contentContainerStyle={s.contenido}>
        {error && (
          <>
            <Pressable onPress={volver} accessibilityRole="button"><Text style={[s.uiB, s.enlace, { fontSize: 15 }]}>‹ Volver</Text></Pressable>
            <Text style={[s.ui, { color: tema.down }]}>{error}</Text>
          </>
        )}
        {!f && !error && <ActivityIndicator color={tema.link} style={{ marginTop: 40 }} />}

        {f && ctx && (
          <>
            {/* Cabecera tipo panel: degradado del tono de la empresa, logo, etiquetas y precio */}
            <View style={{ marginHorizontal: -16, marginTop: -16, backgroundColor: tema.bg2, borderBottomLeftRadius: 28,
              borderBottomRightRadius: 28, borderWidth: 1, borderTopWidth: 0, borderColor: tema.line, overflow: "hidden" }}>
              <View style={{ height: 130, backgroundColor: colorSector(f.sector) }}>
                <Pressable onPress={volver} accessibilityRole="button" accessibilityLabel="Volver"
                  style={{ position: "absolute", left: 12, top: 12, width: 40, height: 40, borderRadius: 20,
                    backgroundColor: "rgba(7,8,12,0.5)", alignItems: "center", justifyContent: "center" }}>
                  <Text style={{ color: "#FFFFFF", fontSize: 22, lineHeight: 24, marginTop: -2 }}>‹</Text>
                </Pressable>
              </View>
              <View style={{ paddingHorizontal: 20, paddingBottom: 20, marginTop: -48, gap: 4 }}>
                <Logo ticker={f.ticker} sector={f.sector} size={92} s={s} />
                <Text style={{ fontFamily: fuentes.head, fontSize: 36, color: tema.fg, letterSpacing: -1.2, marginTop: 12 }} numberOfLines={2}>
                  {nombreCorto(f.nombre)}{" "}
                  <Text style={{ fontFamily: fuentes.headMedio, fontSize: 30, color: tema.muted, letterSpacing: -0.6 }}>({f.ticker})</Text>
                </Text>
                <View style={{ flexDirection: "row", flexWrap: "wrap", columnGap: 16, rowGap: 2, marginTop: 4 }}>
                  <Text style={[s.ui, s.muted, { fontSize: 13 }]}>Sector <Text style={[s.uiB, { color: tema.fg }]}>{sec.nombre}</Text></Text>
                  {f.industria && (
                    <Text style={[s.ui, s.muted, { fontSize: 13 }]}>Industria <Text style={[s.uiB, { color: tema.fg }]}>{f.industria}</Text></Text>
                  )}
                </View>
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 6 }}>
                  {[...(f.indice ? [[f.indice, false]] : []),
                    ...(f.analisis.sugerida ? [["Idea prudente", true]] : [])].map(([t, cy]) => (
                    <View key={t as string} style={{ paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, borderWidth: 1,
                      borderColor: cy ? tema.accent : tema.line, backgroundColor: tema.card }}>
                      <Text style={[s.ui, { fontSize: 12.5, color: cy ? tema.accent : tema.muted }]}>{t as string}</Text>
                    </View>
                  ))}
                </View>
                <View style={{ flexDirection: "row", alignItems: "baseline", gap: 12, marginTop: 16, flexWrap: "wrap" }}>
                  <Text style={{ fontFamily: fuentes.headMedio, fontSize: tamano(f.precio) + 16, color: tema.fg, letterSpacing: -1 }}>
                    {f.precio ? dinero(f.precio) : "—"}
                  </Text>
                  {typeof f.cambio1a === "number" && (
                    <Text style={[s.uiB, { fontSize: 15, color: f.cambio1a >= 0 ? tema.good : tema.down }]}>
                      {porcentajeConSigno(f.cambio1a, 0)} en el año
                    </Text>
                  )}
                </View>
                {caida && (
                  <Text style={[s.ui, { fontSize: 14, color: tema.muted }]}>
                    {caida.caida < -0.005 ? (
                      <>Caída desde máximos: <Text style={[s.uiB, { color: caida.caida <= -0.2 ? tema.down : tema.fg }]}>{porcentajeConSigno(caida.caida, 0)}</Text>
                        {" "}(máximo de {dinero(caida.maximo)} el {fechaCorta(caida.fecha)})</>
                    ) : <Text style={[s.uiB, { color: tema.good }]}>En máximos de los últimos 10 años</Text>}
                  </Text>
                )}
                <View style={{ flexDirection: "row", gap: 10, marginTop: 12 }}>
                  {[["Valor estimado", f.valor ? dinero(f.valor) : "—", tema.fg],
                    ["Frente a su valor", f.precio && f.valor && f.estado ? `${ETIQUETA[f.estado]} ${diferencia(f.precio, f.valor)}` : "—",
                      f.estado === "barata" ? tema.good : f.estado === "cara" ? tema.down : tema.fg]].map(([k, v, col], i) => (
                    <View key={k} style={{ flex: 1, borderRadius: 16, padding: 12, backgroundColor: tema.card, borderWidth: 1, borderColor: tema.line }}>
                      <Text style={[s.ui, s.muted, { fontSize: 12 }]}>{k}</Text>
                      <Text style={{ fontFamily: fuentes.headMedio, fontSize: 19, color: col }} numberOfLines={1} adjustsFontSizeToFit>{v}</Text>
                      {i === 0 && (
                        <Pressable onPress={() => setFormula(true)} accessibilityRole="button" accessibilityLabel="Ver cómo se calcula el valor estimado"
                          style={({ pressed }) => [{ marginTop: 6, alignSelf: "flex-start", flexDirection: "row", alignItems: "center", gap: 5 }, pressed && { opacity: 0.6 }]}>
                          <View style={{ width: 16, height: 16, borderRadius: 8, borderWidth: 1.5, borderColor: tema.link, alignItems: "center", justifyContent: "center" }}>
                            <Text style={[s.uiB, { fontSize: 10, lineHeight: 12, color: tema.link }]}>i</Text>
                          </View>
                          <Text style={[s.uiB, { fontSize: 12.5, color: tema.link }]}>¿Cómo se calcula?</Text>
                        </Pressable>
                      )}
                    </View>
                  ))}
                </View>
                <View style={{ flexDirection: "row", gap: 10, marginTop: 10 }}>
                  {[["PER", "últimos 12 meses", f.perActual ?? null, f.perActual === null ? "Con pérdidas" : "—"],
                    ["PER forward", f.adelante?.analistas ? `próximos 12 meses · ${f.adelante.analistas} analistas` : "próximos 12 meses",
                      f.adelante?.per ?? null, f.adelante && f.adelante.per === null ? "Pérdidas esperadas" : "Sin estimación"]].map(([k, sub, v, vacio]) => (
                    <View key={k as string} style={{ flex: 1, borderRadius: 16, padding: 12, backgroundColor: tema.card, borderWidth: 1, borderColor: tema.line }}>
                      <Text style={[s.ui, s.muted, { fontSize: 12 }]}>{k as string}</Text>
                      <Text style={{ fontFamily: fuentes.headMedio, fontSize: 19, color: typeof v === "number" ? tema.fg : tema.muted }} numberOfLines={1} adjustsFontSizeToFit>
                        {typeof v === "number" ? mostrar(v, "veces") : vacio as string}
                      </Text>
                      <Text style={[s.ui, s.muted, { fontSize: 11 }]} numberOfLines={2}>{sub as string}</Text>
                    </View>
                  ))}
                </View>
                {f.proximosResultados && (() => {
                  const dias = Math.round((Date.parse(`${f.proximosResultados.fecha}T12:00:00Z`) - Date.now()) / 86_400_000);
                  return (
                    <View style={{ flexDirection: "row", alignItems: "center", gap: 10, marginTop: 10, borderRadius: 16, padding: 12,
                      backgroundColor: tema.card, borderWidth: 1, borderColor: tema.line }}>
                      <Text style={{ fontSize: 18 }} accessibilityElementsHidden importantForAccessibility="no">📅</Text>
                      <View style={{ flex: 1 }}>
                        <Text style={[s.ui, s.muted, { fontSize: 12 }]}>Próxima presentación de resultados</Text>
                        <Text style={[s.uiB, { fontSize: 15 }]}>
                          {fechaCorta(f.proximosResultados.fecha)}
                          <Text style={[s.ui, s.muted, { fontSize: 13 }]}>
                            {dias <= 0 ? " · hoy" : dias === 1 ? " · mañana" : ` · en ${dias} días`}
                            {f.proximosResultados.estimada ? " (fecha estimada)" : ""}
                          </Text>
                        </Text>
                      </View>
                    </View>
                  );
                })()}
                {!f.valor && <Text style={[s.ui, s.muted, { fontSize: 13.5, marginTop: 8 }]}>{f.sinModelo ?? "Todavía no podemos estimar su valor."}</Text>}
                {sesion.yo && (
                  <Pressable onPress={() => setListas(true)} accessibilityRole="button"
                    style={({ pressed }) => [{ marginTop: 16, height: 48, borderRadius: 999, alignItems: "center", justifyContent: "center",
                      backgroundColor: enListas.length ? tema.good : tema.acc }, pressed && { transform: [{ scale: 0.97 }] }]}>
                    <Text style={[s.uiB, { fontSize: 15, color: enListas.length ? "#04221A" : tema.onAcc }]} numberOfLines={1}>
                      {enListas.length ? `✓ En ${enListas.length === 1 ? `«${enListas[0].nombre}»` : `${enListas.length} listas`}` : "+ Guardar en lista"}
                    </Text>
                  </Pressable>
                )}
                <BotonObjetivo s={s} tema={tema} ticker={f.ticker} precioActual={f.precio} />
              </View>
            </View>

            <GraficoValor s={s} tema={tema} ticker={f.ticker} sector={f.sector} trimestres={f.trimestres} precios={f.precios}
              precio={f.precio} />
            <GraficoPer s={s} tema={tema} ticker={f.ticker} trimestres={f.trimestres} precios={f.precios} precio={f.precio} />
            <TablaProyecciones f={f} s={s} tema={tema} />

            <View style={[s.metrica, { gap: 6 }, f.analisis.sugerida && { borderColor: tema.mint, borderWidth: 2 }]}>
              <View style={[s.fila, { alignItems: "center" }]}>
                <Text style={[s.hd, { fontSize: 16 }]}>Análisis prudente</Text>
                <Text style={[s.mono, { fontSize: 12.5 }]}>Calidad {f.analisis.calidad}/100</Text>
              </View>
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

            {tambien.length > 0 && (
              <>
                <Cabecera s={s} titulo={`Quienes vieron ${nombreCorto(f.nombre)} también vieron`} extra="últimos 30 días" />
                <Rejilla s={s} tema={tema} empresas={tambien.slice(0, 4)} abrir={abrir} />
              </>
            )}

            <SobreEmpresa s={s} tema={tema} nombre={nombreCorto(f.nombre)} perfil={f.perfil} clave={f.clave} industria={f.industria} />

            <Cabecera s={s} titulo="Métricas clave" extra="últimos 12 meses" />
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, alignItems: "center" }}>
              {PERIODOS_METRICAS.filter((a) => a <= 2 || a <= Math.ceil(f.trimestres.length / 4)).map((a) => {
                const on = anios === a;
                return (
                  <Pressable key={a} onPress={() => elegirPeriodo(a)} accessibilityRole="button" accessibilityState={{ selected: on }}
                    style={[s.chip, on && s.chipOn, { paddingHorizontal: 10, paddingVertical: 5 }]}>
                    <Text style={[s.uiB, { fontSize: 12.5, color: on ? tema.onAcc : tema.fg }]}>{a} {a === 1 ? "año" : "años"}</Text>
                  </Pressable>
                );
              })}
              <View style={{ width: 1, height: 20, backgroundColor: tema.line, marginHorizontal: 4 }} />
              {(["anual", "trimestral"] as const).map((v) => {
                const on = vista === v;
                return (
                  <Pressable key={v} onPress={() => elegirVista(v)} accessibilityRole="button" accessibilityState={{ selected: on }}
                    style={[s.chip, on && s.chipOn, { paddingHorizontal: 10, paddingVertical: 5 }]}>
                    <Text style={[s.uiB, { fontSize: 12.5, color: on ? tema.onAcc : tema.fg }]}>{v === "anual" ? "Anual" : "Trimestral"}</Text>
                  </Pressable>
                );
              })}
              <Pressable onPress={() => { if (!ordenando) uso("metricas_ordenar"); setOrdenando(!ordenando); }} accessibilityRole="button" accessibilityState={{ selected: ordenando }}
                style={({ pressed }) => [{ marginLeft: "auto", paddingVertical: 5 }, pressed && { opacity: 0.6 }]}>
                <Text style={[s.uiB, { fontSize: 13, color: tema.link }]}>{ordenando ? "Listo" : "↕ Ordenar"}</Text>
              </Pressable>
            </View>
            {ordenando && (
              <Text style={[s.ui, s.muted, { fontSize: 12.5 }]}>Sube o baja cada métrica. El orden queda guardado en este dispositivo.</Text>
            )}
            {visibles.map((id) => porId(id)).filter((m): m is Metrica => !!m).map((m, i, todas) => (
              <TarjetaMetrica key={m.id} m={m} ctx={ctx} s={s} tema={tema} serieDe={serieDe} anios={anios}
                onQuitar={extra.includes(m.id) ? () => alternar(m.id) : undefined}
                orden={ordenando ? { subir: i > 0 ? () => moverMetrica(m.id, -1) : undefined,
                  bajar: i < todas.length - 1 ? () => moverMetrica(m.id, 1) : undefined } : undefined} />
            ))}
            <Pressable style={({ pressed }) => [s.agregar, pressed && { opacity: 0.7 }]} onPress={() => setSelector(true)}
              accessibilityRole="button">
              <Text style={[s.uiB, { color: tema.link, fontSize: 15 }]}>+ Agregar métricas</Text>
            </Pressable>

            {f.consenso && <BloqueConsenso c={f.consenso} perForward={f.adelante?.per ?? null} s={s} tema={tema} />}

            {ultimo && (
              <Text style={[s.ui, s.muted, { fontSize: 11 }]}>Último trimestre reportado: cierre del {fechaCorta(ultimo.periodo)}.</Text>
            )}
            {f.valoracion && (
              <Text style={[s.ui, s.muted, { fontSize: 11 }]}>
                Supuestos: crecimiento {porcentaje(f.valoracion.supuestos.crecimiento)} anual · rentabilidad exigida{" "}
                {porcentaje(f.valoracion.supuestos.descuento)} · recompra neta {porcentaje(f.valoracion.supuestos.recompraNeta)}.
              </Text>
            )}

            <PanelSimular s={s} tema={tema} ticker={f.ticker} nombre={nombreCorto(f.nombre)} precio={f.precio} />
            <MaquinaTiempo s={s} tema={tema} ticker={f.ticker} nombre={nombreCorto(f.nombre)} />
          </>
        )}
      </ScrollView>

      {f && (
        <Formula s={s} tema={tema} visible={formula} cerrar={() => setFormula(false)} nombre={nombreCorto(f.nombre)}
          trimestres={f.trimestres} valoracion={f.valoracion} precio={f.precio} />
      )}
      {f && sesion.yo && (
        <ModalListas s={s} tema={tema} visible={listas} cerrar={() => setListas(false)} ticker={f.ticker} nombre={nombreCorto(f.nombre)} />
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

function Cabecera({ s, titulo, extra }: { s: Estilos; titulo: string; extra: string }) {
  return (
    <View style={[s.fila, { alignItems: "baseline", marginTop: 6 }]}>
      <Text style={[s.uiB, { fontSize: 16 }]}>{titulo}</Text>
      <Text style={[s.ui, s.muted, { fontSize: 12 }]}>{extra}</Text>
    </View>
  );
}

function TarjetaMetrica({ m, ctx, s, tema, serieDe, anios, onQuitar, orden }: {
  m: Metrica; ctx: Contexto; s: Estilos; tema: Tema; serieDe: (m: Metrica) => ReturnType<typeof serieMetrica>;
  anios: PeriodoMetricas; onQuitar?: () => void;
  /** Modo ordenar: botones para subir y bajar la tarjeta. */
  orden?: { subir?: () => void; bajar?: () => void };
}) {
  const valor = m.valor(ctx);
  const s0 = serieDe(m);
  const puntos = s0.puntos.some((p) => p.valor !== null) ? s0.puntos : [];
  const cambio = s0.cambio;
  const [comparar, setComparar] = useState<Metrica | null>(null);
  const [eligiendo, setEligiendo] = useState(false);
  const otra = comparar ? serieDe(comparar).puntos : null;
  const flecha = (texto: string, accion: (() => void) | undefined, etiqueta: string) => (
    <Pressable onPress={accion} disabled={!accion} accessibilityRole="button" accessibilityLabel={etiqueta}
      style={({ pressed }) => [{ width: 34, height: 34, borderRadius: 17, borderWidth: 1, borderColor: tema.line,
        alignItems: "center", justifyContent: "center", opacity: accion ? 1 : 0.3 }, pressed && { opacity: 0.6 }]}>
      <Text style={[s.uiB, { fontSize: 15, color: tema.fg }]}>{texto}</Text>
    </Pressable>
  );
  return (
    <View style={s.metrica}>
      <View style={[s.fila, { alignItems: "center" }]}>
        <Text style={[s.ui, s.muted, { fontSize: 13 }]}>{m.nombre}</Text>
        {orden && (
          <View style={{ flexDirection: "row", gap: 6 }}>
            {flecha("↑", orden.subir, `Subir ${m.nombre}`)}
            {flecha("↓", orden.bajar, `Bajar ${m.nombre}`)}
          </View>
        )}
        {!orden && onQuitar && (
          <Pressable style={s.quitar} onPress={onQuitar} accessibilityRole="button" accessibilityLabel={`Quitar ${m.nombre}`}>
            <Text style={[s.uiB, s.muted, { fontSize: 15 }]}>×</Text>
          </Pressable>
        )}
      </View>
      {valor === null
        ? <Text style={[s.ui, s.muted, { fontSize: 16, paddingVertical: 4 }]}>No lo informa</Text>
        : <Text style={[s.hd, { fontSize: 24 }]}>{mostrar(valor, m.formato)}</Text>}
      <Text style={[s.ui, s.muted, { fontSize: 12.5, lineHeight: 17 }]}>{m.descripcion}</Text>
      {cambio !== null && puntos.length > 1 && (
        <Text style={[s.uiB, { fontSize: 12.5, color: (cambio >= 0) !== !!m.menosEsMejor ? tema.good : tema.down }]}>
          {porcentajeConSigno(cambio, Math.abs(cambio) >= 1 ? 0 : 1)} en {anios} {anios === 1 ? "año" : "años"}
        </Text>
      )}
      {puntos.length > 1 && <Linea puntos={puntos} m={m} s={s} tema={tema} anual={s0.modo === "anual"}
        otra={comparar && otra ? { m: comparar, puntos: otra } : undefined} />}
      {puntos.length > 1 && !orden && (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, alignItems: "center" }}>
          {comparar ? (
            <>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: tema.link }} />
                <Text style={[s.ui, s.muted, { fontSize: 12 }]}>{m.nombre}</Text>
                <View style={{ width: 14, height: 0, borderTopWidth: 2, borderStyle: "dashed", borderColor: tema.fg, marginLeft: 6 }} />
                <Text style={[s.ui, s.muted, { fontSize: 12 }]}>{comparar.nombre}</Text>
              </View>
              <Pressable onPress={() => setComparar(null)} accessibilityRole="button" style={{ marginLeft: "auto" }}>
                <Text style={[s.uiB, { fontSize: 12.5, color: tema.link }]}>Quitar comparación</Text>
              </Pressable>
            </>
          ) : (
            <Pressable onPress={() => setEligiendo(!eligiendo)} accessibilityRole="button" accessibilityState={{ expanded: eligiendo }}>
              <Text style={[s.uiB, { fontSize: 12.5, color: tema.link }]}>{eligiendo ? "Cerrar" : "+ Comparar con…"}</Text>
            </Pressable>
          )}
        </View>
      )}
      {eligiendo && !comparar && (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
          {comparables(m).map((o) => (
            <Pressable key={o.id} onPress={() => { setComparar(o); setEligiendo(false); uso("metrica_comparar", { metrica: m.id, con: o.id }); }} accessibilityRole="button"
              style={[s.chip, { paddingHorizontal: 10, paddingVertical: 5 }]}>
              <Text style={[s.ui, { fontSize: 12.5, color: tema.fg }]}>{o.nombre}</Text>
            </Pressable>
          ))}
        </View>
      )}
    </View>
  );
}

/** Etiquetas del eje vertical según el formato de la métrica. */
function ejeMetrica(f: Formato) {
  return (v: number, paso: number) => {
    const d = divisaActual();
    if (f === "porcentaje") return textoEje(v * 100, paso * 100, "", " %");
    if (f === "veces") return textoEje(v, paso, "", "x");
    if (f === "acciones") return textoEje(v, paso);
    return textoEje(v * d.porUsd, paso * d.porUsd, d.simbolo);
  };
}

/** Gráfico de la métrica por trimestre o por año, con ejes y cursor. */
function Linea({ puntos, m, s, tema, anual, otra }: {
  puntos: PuntoMetrica[]; m: Metrica; s: Estilos; tema: Tema; anual: boolean;
  /** Segunda métrica superpuesta (misma unidad), con los mismos periodos. */
  otra?: { m: Metrica; puntos: PuntoMetrica[] };
}) {
  return (
    <View style={{ marginTop: 10 }}>
      <Grafico s={s} tema={tema} tiempo={false} alto={170} puntos xs={puntos.map((_, i) => i)} etiquetas={puntos.map((p) => p.etiqueta)}
        marcasX={puntos.map((p, i) => ({ i, texto: p.visible ? p.etiqueta : "" })).filter((x) => x.texto)}
        series={[{ id: m.id, nombre: m.nombre, color: tema.link, valores: puntos.map((p) => p.valor), area: !otra },
          ...(otra ? [{ id: otra.m.id, nombre: otra.m.nombre, color: tema.fg, punteada: true, valores: otra.puntos.map((p) => p.valor) }] : [])]}
        desdeCero={[...puntos, ...(otra?.puntos ?? [])].some((p) => (p.valor ?? 0) < 0)}
        formatoEje={ejeMetrica(m.formato)} formatoValor={(v) => mostrar(v, m.formato)}
        descripcion={`${m.nombre} por ${anual ? "año" : "trimestre"}`} />
    </View>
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
