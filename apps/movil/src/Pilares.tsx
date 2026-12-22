/**
 * Los 7 pilares en tarjetas con gráfico y el detalle que se abre paso a paso: qué significa, su gráfico
 * completo y las métricas relacionadas. También los apartados plegables de la ficha.
 */
import { useEffect, useState, type ReactNode } from "react";
import { Pressable, Text, View } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import Svg, { Path } from "react-native-svg";
import { textoEje } from "@ancla/valoracion/ejes";
import { dinero, divisaActual, porcentajeConSigno } from "@ancla/valoracion/formato";
import {
  CLAVE_PERIODO, CLAVE_VISTA, comparables, mostrar, PERIODO_POR_DEFECTO, PERIODOS_METRICAS, serieMetrica, VISTA_POR_DEFECTO,
  type Formato, type Metrica, type PeriodoMetricas, type PuntoMetrica, type VistaMetricas,
} from "@ancla/valoracion/metricas";
import { barrasPilar, lecturaPilar, PILARES, resumenPilares, type Lectura } from "@ancla/valoracion/pilares";
import { uso } from "@ancla/valoracion/uso";
import type { Ficha } from "./api";
import type { Estilos } from "./estilos";
import { Grafico } from "./Grafico";
import { fuentes, type Tema } from "./tema";

type DatosFicha = Pick<Ficha, "ticker" | "trimestres" | "precios" | "precio">;

function Flecha({ color, abierta }: { color: string; abierta?: boolean }) {
  return (
    <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <Path d={abierta ? "M5 15l7-7 7 7" : "M5 9l7 7 7-7"} />
    </Svg>
  );
}

const colorTono = (t: Lectura["tono"], tema: Tema) => (t === "bien" ? tema.good : t === "mal" ? tema.down : tema.muted);

/** Periodo de los gráficos de métricas: uno solo para toda la ficha, guardado en el dispositivo. */
export interface PeriodoGraficos {
  anios: PeriodoMetricas; vista: VistaMetricas; elegirAnios: (a: PeriodoMetricas) => void; elegirVista: (v: VistaMetricas) => void;
}
export function usePeriodo(): PeriodoGraficos {
  const [anios, setAnios] = useState<PeriodoMetricas>(PERIODO_POR_DEFECTO);
  const [vista, setVista] = useState<VistaMetricas>(VISTA_POR_DEFECTO);
  useEffect(() => {
    AsyncStorage.getItem(CLAVE_PERIODO).then((g) => {
      const n = Number(g);
      if ((PERIODOS_METRICAS as readonly number[]).includes(n)) setAnios(n as PeriodoMetricas);
    }).catch(() => {});
    AsyncStorage.getItem(CLAVE_VISTA).then((g) => { if (g === "anual" || g === "trimestral") setVista(g); }).catch(() => {});
  }, []);
  return {
    anios, vista,
    elegirAnios: (a) => { setAnios(a); uso("metricas_periodo", { anios: a }); AsyncStorage.setItem(CLAVE_PERIODO, String(a)).catch(() => {}); },
    elegirVista: (v) => { setVista(v); uso("metricas_vista", { vista: v }); AsyncStorage.setItem(CLAVE_VISTA, v).catch(() => {}); },
  };
}

/** Nombre y lectura a la izquierda, cifra a la derecha. */
function Linea1({ m, f, s, tema, menor }: { m: Metrica; f: DatosFicha; s: Estilos; tema: Tema; menor?: boolean }) {
  const valor = m.valor(f);
  const l = menor ? null : lecturaPilar(m, f);
  return (
    <>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={[menor ? s.ui : s.uiB, { fontSize: menor ? 14.5 : 16 }]}>{m.nombre}</Text>
        {l && <Text style={[s.ui, { fontSize: 13.5, lineHeight: 19, color: colorTono(l.tono, tema) }]}>{l.texto}</Text>}
      </View>
      <Text style={menor ? [s.uiB, { fontSize: 14.5 }] : { fontFamily: fuentes.headMedio, fontSize: 19, color: valor === null ? tema.muted : tema.fg }}>
        {mostrar(valor, m.formato)}
      </Text>
    </>
  );
}

const fila = (tema: Tema, primera: boolean, menor = false) => ({
  flexDirection: "row" as const, alignItems: "center" as const, gap: 12, minHeight: menor ? 46 : 64, paddingVertical: menor ? 8 : 10,
  borderTopWidth: primera ? 0 : 1, borderColor: tema.line,
});

/** Fila que se abre en su sitio: al abrirla aparece el gráfico y, si las tiene, sus métricas relacionadas. */
export function FilaMetrica({ m, f, s, tema, periodo, relacionadas, abierta, alternar, primera = false, menor, onQuitar, orden }: {
  m: Metrica; f: DatosFicha; s: Estilos; tema: Tema; periodo: PeriodoGraficos; relacionadas?: Metrica[];
  abierta: boolean; alternar: () => void; primera?: boolean; menor?: boolean; onQuitar?: () => void;
  /** Modo ordenar: botones para subir y bajar la fila. */
  orden?: { subir?: () => void; bajar?: () => void };
}) {
  const contenido = <Linea1 m={m} f={f} s={s} tema={tema} menor={menor} />;
  if (orden) {
    const boton = (accion: (() => void) | undefined, sube: boolean) => (
      <Pressable onPress={accion} disabled={!accion} accessibilityRole="button" accessibilityLabel={`${sube ? "Subir" : "Bajar"} ${m.nombre}`}
        style={({ pressed }) => [{ width: 40, height: 40, borderRadius: 20, borderWidth: 1, borderColor: tema.line,
          alignItems: "center", justifyContent: "center", opacity: accion ? 1 : 0.3 }, pressed && { opacity: 0.6 }]}>
        <Flecha color={tema.fg} abierta={sube} />
      </Pressable>
    );
    return <View style={fila(tema, primera, menor)}>{contenido}{boton(orden.subir, true)}{boton(orden.bajar, false)}</View>;
  }
  return (
    <View>
      <Pressable onPress={alternar} accessibilityRole="button" aria-expanded={abierta} accessibilityState={{ expanded: abierta }}
        style={({ pressed }) => [fila(tema, primera, menor), pressed && { opacity: 0.6 }]}>
        {contenido}
        <Flecha color={tema.muted} abierta={abierta} />
      </Pressable>
      {abierta && <Cuerpo m={m} f={f} s={s} tema={tema} periodo={periodo} relacionadas={relacionadas} onQuitar={onQuitar} />}
    </View>
  );
}

function Cuerpo({ m, f, s, tema, periodo, relacionadas = [], onQuitar }: {
  m: Metrica; f: DatosFicha; s: Estilos; tema: Tema; periodo: PeriodoGraficos; relacionadas?: Metrica[]; onQuitar?: () => void;
}) {
  const { anios, vista } = periodo;
  const serieDe = (x: Metrica) => serieMetrica(x, f.trimestres, anios, { precios: f.precios, precio: f.precio, vista });
  const s0 = serieDe(m);
  const puntos = s0.puntos.some((p) => p.valor !== null) ? s0.puntos : [];
  const hayGrafico = puntos.length > 1;
  const [comparar, setComparar] = useState<Metrica | null>(null);
  const [eligiendo, setEligiendo] = useState(false);
  const [mas, setMas] = useState(false);
  const [sub, setSub] = useState<string | null>(null);
  const enlace = (texto: string, accion: () => void, abierto?: boolean) => (
    <Pressable onPress={accion} accessibilityRole="button" aria-expanded={abierto} hitSlop={8}
      style={({ pressed }) => [{ paddingVertical: 6 }, pressed && { opacity: 0.6 }]}>
      <Text style={[s.uiB, { fontSize: 13.5, color: tema.link }]}>{texto}</Text>
    </Pressable>
  );
  const chip = (texto: string, on: boolean, accion: () => void) => (
    <Pressable key={texto} onPress={accion} accessibilityRole="button" accessibilityState={{ selected: on }} aria-pressed={on}
      style={[s.chip, on && s.chipOn, { paddingHorizontal: 11, paddingVertical: 6 }]}>
      <Text style={[s.uiB, { fontSize: 12.5, color: on ? tema.onAcc : tema.fg }]}>{texto}</Text>
    </Pressable>
  );
  return (
    <View style={{ gap: 10, paddingBottom: 18 }}>
      <Text style={[s.ui, s.muted, { fontSize: 14.5, lineHeight: 21, maxWidth: 600 }]}>{m.descripcion}</Text>
      {hayGrafico && (
        <>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, alignItems: "center" }}>
            {PERIODOS_METRICAS.filter((a) => a <= 2 || a <= Math.ceil(f.trimestres.length / 4))
              .map((a) => chip(`${a} ${a === 1 ? "año" : "años"}`, a === anios, () => periodo.elegirAnios(a)))}
            <View style={{ width: 1, height: 20, backgroundColor: tema.line, marginHorizontal: 4 }} />
            {(["anual", "trimestral"] as const).map((v) => chip(v === "anual" ? "Anual" : "Trimestral", v === vista, () => periodo.elegirVista(v)))}
          </View>
          <Linea puntos={puntos} m={m} s={s} tema={tema} anual={s0.modo === "anual"}
            otra={comparar ? { m: comparar, puntos: serieDe(comparar).puntos } : undefined} />
          {s0.cambio !== null && (
            // Un múltiplo (PER, EV/EBITDA…) que sube no es bueno ni malo por sí solo: sin color.
            <Text style={[s.uiB, { fontSize: 13, color: m.formato === "veces" ? tema.muted : (s0.cambio >= 0) !== !!m.menosEsMejor ? tema.good : tema.down }]}>
              {porcentajeConSigno(s0.cambio, Math.abs(s0.cambio) >= 1 ? 0 : 1)} en el periodo del gráfico
            </Text>
          )}
          {comparar && (
            <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 6 }}>
              <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: tema.link }} />
              <Text style={[s.ui, s.muted, { fontSize: 12.5 }]}>{m.nombre}</Text>
              <View style={{ width: 14, height: 0, borderTopWidth: 2, borderStyle: "dashed", borderColor: tema.fg, marginLeft: 6 }} />
              <Text style={[s.ui, s.muted, { fontSize: 12.5 }]}>{comparar.nombre}</Text>
            </View>
          )}
        </>
      )}
      <View style={{ flexDirection: "row", flexWrap: "wrap", columnGap: 22 }}>
        {relacionadas.length > 0 && enlace(mas ? "Ocultar métricas relacionadas" : `Ver ${relacionadas.length} métricas relacionadas`, () => {
          if (!mas) uso("pilar_profundizar", { metrica: m.id, ticker: f.ticker });
          setMas(!mas);
        }, mas)}
        {hayGrafico && (comparar ? enlace("Quitar comparación", () => setComparar(null))
          : enlace(eligiendo ? "Cerrar" : "Comparar con…", () => setEligiendo(!eligiendo), eligiendo))}
        {onQuitar && enlace("Quitar de mis métricas", onQuitar)}
      </View>
      {eligiendo && !comparar && (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
          {comparables(m).map((o) => chip(o.nombre, false, () => {
            setComparar(o); setEligiendo(false); uso("metrica_comparar", { metrica: m.id, con: o.id });
          }))}
        </View>
      )}
      {mas && (
        <View style={{ paddingHorizontal: 14, borderRadius: 16, backgroundColor: tema.bg2 }}>
          {relacionadas.map((r, i) => (
            <FilaMetrica key={r.id} m={r} f={f} s={s} tema={tema} periodo={periodo} menor primera={i === 0}
              abierta={sub === r.id} alternar={() => setSub(sub === r.id ? null : r.id)} />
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
    <Grafico s={s} tema={tema} tiempo={false} alto={170} puntos xs={puntos.map((_, i) => i)} etiquetas={puntos.map((p) => p.etiqueta)}
      marcasX={puntos.map((p, i) => ({ i, texto: p.visible ? p.etiqueta : "" })).filter((x) => x.texto)}
      series={[{ id: m.id, nombre: m.nombre, color: tema.link, valores: puntos.map((p) => p.valor), area: !otra },
        ...(otra ? [{ id: otra.m.id, nombre: otra.m.nombre, color: tema.fg, punteada: true, valores: otra.puntos.map((p) => p.valor) }] : [])]}
      desdeCero={[...puntos, ...(otra?.puntos ?? [])].some((p) => (p.valor ?? 0) < 0)}
      formatoEje={ejeMetrica(m.formato)} formatoValor={(v) => mostrar(v, m.formato)}
      descripcion={`${m.nombre} por ${anual ? "año" : "trimestre"}`} />
  );
}

/** Barras de un pilar, una por año; la de hoy, a todo color. */
function Barras({ m, f, tema, color, alto = 64 }: { m: Metrica; f: DatosFicha; tema: Tema; color: string; alto?: number }) {
  const barras = barrasPilar(m, f);
  if (!barras.length) return null;
  return (
    <View accessible accessibilityLabel={barras.map((b) => `${b.etiqueta}: ${mostrar(b.valor, m.formato)}`).join("; ")}>
      <View style={{ flexDirection: "row", gap: 5, height: alto }}>
        {barras.map((b, i) => (
          <View key={b.etiqueta} style={{ flex: 1 }}>
            <View style={{ position: "absolute", left: 0, right: 0, top: `${b.arriba}%`, height: `${b.alto}%`, minHeight: b.valor === null ? 0 : 3,
              borderRadius: 4, backgroundColor: color, opacity: i === barras.length - 1 ? 1 : 0.35 }} />
          </View>
        ))}
      </View>
      <View style={{ flexDirection: "row", gap: 5, marginTop: 5 }}>
        {barras.map((b, i) => (
          <Text key={b.etiqueta} style={{ flex: 1, textAlign: "center", fontSize: 11, color: i === barras.length - 1 ? tema.fg : tema.muted,
            fontFamily: i === barras.length - 1 ? fuentes.uiBold : fuentes.ui }}>{b.etiqueta === "Hoy" ? "Hoy" : `’${b.etiqueta.slice(2)}`}</Text>
        ))}
      </View>
    </View>
  );
}

const colorBarras = (t: Lectura["tono"], tema: Tema) => (t === "neutro" ? tema.mint : colorTono(t, tema));

/** Los 7 pilares de la ficha: tarjetas con su pregunta, la respuesta y su gráfico. Al tocar una se abre el detalle. */
export function Pilares({ f, s, tema, periodo }: { f: DatosFicha; s: Estilos; tema: Tema; periodo: PeriodoGraficos }) {
  const [abierto, setAbierto] = useState<string | null>(null);
  const [ancho, setAncho] = useState(0);
  const dos = ancho >= 620;
  const r = resumenPilares(f);
  return (
    <View style={{ gap: 12 }} onLayout={(ev) => setAncho(ev.nativeEvent.layout.width)}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", columnGap: 16, rowGap: 4 }}>
        {([["bien", "a favor"], ["mal", "en contra"], ["neutro", r.neutro === 1 ? "neutro" : "neutros"]] as const).filter(([k]) => r[k] > 0).map(([k, texto]) => (
          <View key={k} style={{ flexDirection: "row", alignItems: "center", gap: 7 }}>
            <View style={{ width: 11, height: 11, borderRadius: 6, backgroundColor: colorBarras(k, tema) }} />
            <Text style={[s.uiB, { fontSize: 15 }]}>{r[k]} {texto}</Text>
          </View>
        ))}
      </View>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12 }}>
        {PILARES.map(({ metrica: m, pregunta, relacionadas }) => {
          const abierta = abierto === m.id;
          const l = lecturaPilar(m, f);
          const valor = m.valor(f);
          return (
            <View key={m.id} style={{ flexGrow: 1, flexBasis: dos && !abierta ? "46%" : "100%", backgroundColor: tema.card, borderRadius: 20,
              borderWidth: 1, borderColor: abierta ? tema.fg : tema.line, paddingHorizontal: 18 }}>
              <Pressable accessibilityRole="button" aria-expanded={abierta} accessibilityState={{ expanded: abierta }}
                onPress={() => {
                  if (!abierta) uso("pilar_abrir", { pilar: m.id, ticker: f.ticker, origen: "ficha" });
                  setAbierto(abierta ? null : m.id);
                }}
                style={({ pressed }) => [{ paddingVertical: 16, gap: 12 }, pressed && { opacity: 0.7 }]}>
                <View style={{ flexDirection: "row", alignItems: "flex-start", gap: 10 }}>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={[s.uiB, { fontSize: 17 }]}>{pregunta}</Text>
                    <Text style={[s.ui, s.muted, { fontSize: 13.5 }]}>{m.nombre}</Text>
                  </View>
                  <Flecha color={tema.muted} abierta={abierta} />
                </View>
                <View>
                  <Text style={[s.uiB, { fontSize: 15.5, color: colorTono(l.tono, tema) }]}>{l.texto}</Text>
                  {valor !== null && <Text style={{ fontFamily: fuentes.headMedio, fontSize: 24, color: tema.fg }}>{mostrar(valor, m.formato)}</Text>}
                </View>
                {!abierta && <Barras m={m} f={f} tema={tema} color={colorBarras(l.tono, tema)} />}
              </Pressable>
              {abierta && <Cuerpo m={m} f={f} s={s} tema={tema} periodo={periodo} relacionadas={relacionadas} />}
            </View>
          );
        })}
      </View>
    </View>
  );
}

/** Precio de hoy frente a lo que valen sus resultados: dos barras a la misma escala. */
export function PrecioValor({ precio, valor, color, s, tema }: { precio: number; valor: number; color: string; s: Estilos; tema: Tema }) {
  const max = Math.max(precio, valor);
  return (
    <View style={{ gap: 12, marginTop: 16 }}>
      {([["Lo que cuesta hoy", precio, color], ["Lo que valen sus resultados", valor, tema.mint]] as const).map(([k, v, c]) => (
        <View key={k} style={{ gap: 5 }}>
          <View style={[s.fila, { alignItems: "baseline", gap: 10 }]}>
            <Text style={[s.ui, { fontSize: 15, flex: 1 }]}>{k}</Text>
            <Text style={{ fontFamily: fuentes.headMedio, fontSize: 20, color: tema.fg }}>{dinero(v)}</Text>
          </View>
          <View style={{ height: 16, borderRadius: 8, backgroundColor: tema.bg2, overflow: "hidden" }}>
            <View style={{ height: 16, borderRadius: 8, backgroundColor: c, width: `${Math.max(3, (v / max) * 100)}%` }} />
          </View>
        </View>
      ))}
    </View>
  );
}

/** Apartado plegable de la ficha: título y una pista; el contenido se monta al abrirlo. */
export function Apartado({ s, tema, titulo, pista, ticker, primero = false, children }: {
  s: Estilos; tema: Tema; titulo: string; pista?: string; ticker: string; primero?: boolean; children: ReactNode;
}) {
  const [abierto, setAbierto] = useState(false);
  return (
    <View>
      <Pressable accessibilityRole="button" aria-expanded={abierto} accessibilityState={{ expanded: abierto }}
        onPress={() => { if (!abierto) uso("apartado_abrir", { apartado: titulo, ticker }); setAbierto(!abierto); }}
        style={({ pressed }) => [fila(tema, primero), pressed && { opacity: 0.6 }]}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={[s.uiB, { fontSize: 16 }]}>{titulo}</Text>
          {pista && <Text style={[s.ui, s.muted, { fontSize: 13.5, lineHeight: 19 }]}>{pista}</Text>}
        </View>
        <Flecha color={tema.muted} abierta={abierto} />
      </Pressable>
      {abierto && <View style={{ gap: 12, paddingBottom: 20 }}>{children}</View>}
    </View>
  );
}
