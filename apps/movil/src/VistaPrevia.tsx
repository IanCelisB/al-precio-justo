/**
 * Vista previa de una empresa: al dejar el cursor sobre su tarjeta (o mantenerla pulsada en el
 * teléfono) se despliega encima un panel más grande con lo esencial, sin salir de la página.
 * Se dibuja en la raíz de la app para que ningún carrusel la recorte.
 */
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AccessibilityInfo, Animated, Easing, Platform, Pressable, Text, View, useWindowDimensions } from "react-native";
import Svg, { Path } from "react-native-svg";
import { ETIQUETA, diferencia } from "@ancla/valoracion";
import { dinero, nombreCorto, porcentajeConSigno } from "@ancla/valoracion/formato";
import { colorSector, sectorDe } from "@ancla/valoracion/sectores";
import { api, type Resumen } from "./api";
import { Logo, type Abrir } from "./componentes";
import type { Estilos } from "./estilos";
import { ModalListas } from "./Listas";
import { useSesion } from "./sesion";
import { fuentes, type Tema } from "./tema";

export interface Caja { x: number; y: number; w: number; h: number }
interface Previa { mostrar: (e: Resumen, caja: Caja, tactil?: boolean) => void; cerrar: () => void }
const Ctx = createContext<Previa>({ mostrar: () => {}, cerrar: () => {} });
export const usePrevia = () => useContext(Ctx);

const ANCHO = 340;

// Cierres del último año ya pedidos (la ficha completa pesa; solo se baja al abrir la vista previa).
const cierres = new Map<string, number[]>();
async function ultimoAnio(t: string): Promise<number[]> {
  if (!cierres.has(t)) {
    const desde = new Date(Date.now() - 365 * 86_400_000).toISOString().slice(0, 10);
    cierres.set(t, (await api.ficha(t)).precios.filter((p) => p.fecha >= desde).map((p) => p.cierre));
  }
  return cierres.get(t)!;
}

function Linea({ ticker, tema }: { ticker: string; tema: Tema }) {
  const [p, setP] = useState<number[]>(cierres.get(ticker) ?? []);
  useEffect(() => {
    let vigente = true;
    ultimoAnio(ticker).then((x) => { if (vigente) setP(x); }).catch(() => {});
    return () => { vigente = false; };
  }, [ticker]);
  const w = 140, h = 48;
  if (p.length < 2) return <View style={{ width: w, height: h }} />;
  const lo = Math.min(...p), hi = Math.max(...p);
  const d = p.map((v, i) => `${i ? "L" : "M"}${((i / (p.length - 1)) * w).toFixed(1)} ${(4 + (1 - (v - lo) / (hi - lo || 1)) * (h - 8)).toFixed(1)}`).join("");
  const color = p.at(-1)! >= p[0] ? tema.good : tema.down;
  return (
    <Svg width={w} height={h} accessibilityLabel="Precio del último año">
      <Path d={`${d}L${w} ${h}L0 ${h}z`} fill={color} fillOpacity={0.12} />
      <Path d={d} fill="none" stroke={color} strokeWidth={2} strokeLinejoin="round" />
    </Svg>
  );
}

/** Dónde está el precio frente al valor: la franja es el rango justo (±15 %); el punto, el precio de hoy. */
function Medidor({ e, tema }: { e: Resumen; tema: Tema }) {
  const pos = Math.min(98, Math.max(2, (e.precio! / e.valor!) * 50));
  return (
    <View style={{ height: 8, borderRadius: 4, backgroundColor: tema.line }}>
      <View style={{ position: "absolute", left: "42.5%", width: "15%", height: 8, backgroundColor: tema.good, opacity: 0.55 }} />
      <View style={{ position: "absolute", left: `${pos}%`, top: -4, width: 16, height: 16, marginLeft: -8, borderRadius: 8,
        backgroundColor: tema.fg, borderWidth: 3, borderColor: tema.card }} />
    </View>
  );
}

export function ProveedorPrevia({ s, tema, abrir, irAPerfil, children }: {
  s: Estilos; tema: Tema; abrir: Abrir; irAPerfil: () => void; children: ReactNode;
}) {
  const { yo } = useSesion();
  const { width, height } = useWindowDimensions();
  const [v, setV] = useState<{ e: Resumen; caja: Caja; tactil: boolean } | null>(null);
  const [listas, setListas] = useState<Resumen | null>(null);
  const [alto, setAlto] = useState(440);
  const [quieto, setQuieto] = useState(false);       // "reducir movimiento" del sistema
  const anim = useRef(new Animated.Value(0)).current;
  const panel = useRef<React.ComponentRef<typeof View>>(null);

  useEffect(() => { AccessibilityInfo.isReduceMotionEnabled().then(setQuieto).catch(() => {}); }, []);
  const cerrar = useCallback(() => setV(null), []);
  const mostrar = useCallback((e: Resumen, caja: Caja, tactil = false) => setV({ e, caja, tactil }), []);
  const ctx = useMemo(() => ({ mostrar, cerrar }), [mostrar, cerrar]);

  useEffect(() => {
    if (!v) return;
    anim.setValue(quieto ? 1 : 0);
    if (!quieto) Animated.timing(anim, { toValue: 1, duration: 220, easing: Easing.out(Easing.cubic), useNativeDriver: Platform.OS !== "web" }).start();
    if (Platform.OS !== "web") return;
    // Con ratón: se cierra al sacar el cursor del panel, al girar la rueda o con Escape.
    const fuera = (ev: PointerEvent) => {
      if (v.tactil || ev.pointerType !== "mouse") return;
      const r = (panel.current as unknown as HTMLElement | null)?.getBoundingClientRect();
      if (r && (ev.clientX < r.left - 6 || ev.clientX > r.right + 6 || ev.clientY < r.top - 6 || ev.clientY > r.bottom + 6)) cerrar();
    };
    const tecla = (ev: KeyboardEvent) => { if (ev.key === "Escape") cerrar(); };
    document.addEventListener("pointermove", fuera);
    document.addEventListener("wheel", cerrar, { passive: true });
    document.addEventListener("keydown", tecla);
    return () => {
      document.removeEventListener("pointermove", fuera);
      document.removeEventListener("wheel", cerrar);
      document.removeEventListener("keydown", tecla);
    };
  }, [v, quieto]);

  const e = v?.e;
  const w = Math.min(ANCHO, width - 16);
  const limite = (x: number, tam: number, max: number) => Math.max(8, Math.min(x, max - tam - 8));
  const left = v ? limite(v.caja.x + v.caja.w / 2 - w / 2, w, width) : 0;
  const top = v ? limite(v.caja.y + v.caja.h / 2 - alto / 2, alto, height) : 0;
  const color = e?.estado === "barata" ? tema.good : e?.estado === "cara" ? tema.down : tema.fg;

  return (
    <Ctx.Provider value={ctx}>
      {children}
      {v && e && (
        <>
          {v.tactil && <Pressable onPress={cerrar} accessibilityRole="button" accessibilityLabel="Cerrar vista previa"
            style={{ position: "absolute", left: 0, right: 0, top: 0, bottom: 0, backgroundColor: "rgba(7,8,12,0.55)" }} />}
          <Animated.View style={{ position: "absolute", left, top, width: w, zIndex: 50, opacity: anim,
            transform: [{ scale: anim.interpolate({ inputRange: [0, 1], outputRange: [0.8, 1] }) }] }}>
            <View ref={panel} onLayout={(ev) => setAlto(ev.nativeEvent.layout.height)}
              style={[{ borderRadius: 18, overflow: "hidden", backgroundColor: tema.card, borderWidth: 1, borderColor: tema.line },
                Platform.OS === "web" ? ({ boxShadow: "0 24px 60px rgba(6,8,16,0.4)" } as any) : { elevation: 14 }]}>
              <Pressable onPress={() => { cerrar(); abrir(e.ticker); }} accessibilityRole="button" accessibilityLabel={`Abrir ${nombreCorto(e.nombre)}`}
                style={{ height: 140, backgroundColor: colorSector(e.sector), alignItems: "center", justifyContent: "center" }}>
                <Logo ticker={e.ticker} sector={e.sector} size={92} s={s} />
              </Pressable>
              <View style={{ padding: 16, gap: 12 }}>
                <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontFamily: fuentes.head, fontSize: 21, lineHeight: 25, color: tema.fg, letterSpacing: -0.5 }} numberOfLines={2}>{nombreCorto(e.nombre)}</Text>
                    <Text style={[s.ui, s.muted, { fontSize: 13 }]} numberOfLines={1}>{e.ticker}, {sectorDe(e.sector).nombre.toLowerCase()}</Text>
                  </View>
                  <Pressable onPress={() => { cerrar(); if (yo) setListas(e); else irAPerfil(); }} accessibilityRole="button"
                    accessibilityLabel={`Guardar ${nombreCorto(e.nombre)} en una lista`}
                    style={({ hovered }: any) => ({ width: 44, height: 44, borderRadius: 22, borderWidth: 1.5, alignItems: "center", justifyContent: "center",
                      borderColor: hovered ? tema.fg : tema.line })}>
                    <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={tema.fg} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round">
                      <Path d={yo?.seguidas.includes(e.ticker) ? "M5 12.5l4.5 4.5L19 7.5" : "M12 5v14M5 12h14"} />
                    </Svg>
                  </Pressable>
                </View>
                <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
                  <View>
                    <Text style={{ fontFamily: fuentes.headMedio, fontSize: 23, color: tema.fg, letterSpacing: -0.5 }}>{e.precio ? dinero(e.precio) : "—"}</Text>
                    {typeof e.cambio1a === "number" && (
                      <Text style={[s.uiB, { fontSize: 13, color: e.cambio1a >= 0 ? tema.good : tema.down }]}>{porcentajeConSigno(e.cambio1a, 0)} en el año</Text>
                    )}
                  </View>
                  <Linea ticker={e.ticker} tema={tema} />
                </View>
                {e.precio && e.valor && e.estado ? (
                  <View style={{ gap: 8 }}>
                    <View style={{ flexDirection: "row", justifyContent: "space-between" }}>
                      <Text style={[s.uiB, { fontSize: 13, color }]}>{ETIQUETA[e.estado]} {diferencia(e.precio, e.valor)}</Text>
                      <Text style={[s.ui, s.muted, { fontSize: 13 }]}>Valor estimado {dinero(e.valor)}</Text>
                    </View>
                    <Medidor e={e} tema={tema} />
                  </View>
                ) : <Text style={[s.ui, s.muted, { fontSize: 13 }]}>{e.sinModelo ?? "Sin valor estimado."}</Text>}
                <Text style={[s.ui, s.muted, { fontSize: 13, lineHeight: 18 }]} numberOfLines={3}>Calidad {e.analisis.calidad}/100. {e.analisis.motivo}</Text>
                <Pressable onPress={() => { cerrar(); abrir(e.ticker); }} accessibilityRole="button"
                  style={({ pressed }) => [{ height: 44, borderRadius: 22, backgroundColor: tema.acc, alignItems: "center", justifyContent: "center" }, pressed && { opacity: 0.8 }]}>
                  <Text style={[s.uiB, { fontSize: 15, color: tema.onAcc }]}>Ver empresa</Text>
                </Pressable>
              </View>
            </View>
          </Animated.View>
        </>
      )}
      {listas && yo && <ModalListas s={s} tema={tema} visible cerrar={() => setListas(null)} ticker={listas.ticker} nombre={nombreCorto(listas.nombre)} />}
    </Ctx.Provider>
  );
}
