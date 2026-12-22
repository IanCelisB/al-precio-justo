/** Filas de carruseles y tarjetas de empresa. */
import { useEffect, useRef, useState } from "react";
import { Platform, Pressable, ScrollView, Text, View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { diferencia, ETIQUETA } from "@ancla/valoracion";
import { dinero, nombreCorto } from "@ancla/valoracion/formato";
import { colorSector, sectorDe } from "@ancla/valoracion/sectores";
import type { Resumen } from "./api";
import { Logo, type Abrir } from "./componentes";
import type { Estilos } from "./estilos";
import { fuentes, type Tema } from "./tema";
import { usePrevia } from "./VistaPrevia";

/** Posición (0 a 1) del precio y del valor en la regla de la balanza, con algo de aire a cada lado. */
export function escalaBalanza(precio: number, valor: number) {
  const bajo = Math.min(precio, valor) * 0.82;
  const alto = Math.max(precio, valor) * 1.08;
  const pos = (x: number) => (x - bajo) / (alto - bajo);
  return { pp: pos(precio), pv: pos(valor), pct: (x: number) => `${(x * 100).toFixed(2)}%` };
}

/**
 * Tarjeta de empresa: su logo sobre el color sobrio del sector y, debajo, nombre, precio y estado.
 * Con el cursor quieto encima (o manteniéndola pulsada en el teléfono) se despliega la vista previa.
 */
export function Poster({ s, tema, e, abrir, ancho }: {
  s: Estilos; tema: Tema; e: Resumen; abrir: Abrir; ancho?: number;
}) {
  const sector = sectorDe(e.sector);
  const w = ancho ?? 236;
  const angosta = w < 200;
  const previa = usePrevia();
  const caja = useRef<React.ComponentRef<typeof View>>(null);
  const espera = useRef<ReturnType<typeof setTimeout> | null>(null);
  const raton = useRef(false);
  const cancelar = () => { if (espera.current) clearTimeout(espera.current); espera.current = null; };
  const desplegar = (tactil: boolean) => caja.current?.measureInWindow((x, y, an, al) => previa.mostrar(e, { x, y, w: an, h: al }, tactil));
  useEffect(() => cancelar, []);
  const tarjeta = (
    <View ref={caja} collapsable={false} style={{ width: w }}>
      <Pressable accessibilityRole="button"
        accessibilityLabel={`${nombreCorto(e.nombre)}, ${sector.nombre}${e.estado ? `, ${ETIQUETA[e.estado]}` : ""}`}
        onPress={() => { cancelar(); abrir(e.ticker); }} onPressIn={cancelar}
        onHoverIn={() => { raton.current = true; cancelar(); espera.current = setTimeout(() => desplegar(false), 400); }}
        onHoverOut={() => { raton.current = false; cancelar(); }}
        delayLongPress={350} onLongPress={() => { if (!raton.current) desplegar(true); }}
        style={({ pressed, hovered }: any) => [{ borderRadius: 16, overflow: "hidden", backgroundColor: tema.card, borderWidth: 1,
          borderColor: hovered ? tema.muted : tema.line }, pressed && { transform: [{ scale: 0.98 }] }]}>
        <View style={{ height: Math.round(w * (angosta ? 0.62 : 0.5)), backgroundColor: colorSector(e.sector), alignItems: "center", justifyContent: "center" }}>
          <Logo ticker={e.ticker} sector={e.sector} size={angosta ? 64 : 72} s={s} />
        </View>
        <View style={{ padding: 12, gap: 4 }}>
          <Text style={{ fontFamily: fuentes.headMedio, fontSize: 17, color: tema.fg, letterSpacing: -0.3 }} numberOfLines={1}>{nombreCorto(e.nombre)}</Text>
          <View style={{ flexDirection: angosta ? "column" : "row", justifyContent: "space-between", gap: angosta ? 2 : 8 }}>
            <Text style={[s.ui, { fontSize: 14 }]}>{e.precio ? dinero(e.precio) : "—"}</Text>
            <Text style={[s.uiB, { fontSize: 13.5, color: e.estado === "barata" ? tema.good : e.estado === "cara" ? tema.down : tema.muted }]} numberOfLines={1}>
              {e.estado && e.precio && e.valor ? `${ETIQUETA[e.estado]} ${diferencia(e.precio, e.valor)}` : "Sin valor"}
            </Text>
          </View>
        </View>
      </Pressable>
    </View>
  );
  return tarjeta;
}

/** Web: barra de desplazamiento fina y discreta para los carriles (una sola vez). */
function estiloBarra() {
  if (typeof document === "undefined" || document.getElementById("estilo-carril")) return;
  const st = document.createElement("style");
  st.id = "estilo-carril";
  st.textContent = `[data-carril]{scrollbar-width:thin;scrollbar-color:rgba(128,128,140,.45) transparent;cursor:grab}
[data-carril]::-webkit-scrollbar{height:8px}
[data-carril]::-webkit-scrollbar-thumb{background:rgba(128,128,140,.45);border-radius:8px}
[data-carril]::-webkit-scrollbar-thumb:hover{background:rgba(128,128,140,.7)}
[data-carril]::-webkit-scrollbar-track{background:transparent}`;
  document.head.appendChild(st);
}

/** Fila de carrusel deslizable. */
export function Carril({ s, titulo, sub, children }: { s: Estilos; titulo: string; sub: string; children: React.ReactNode }) {
  const carril = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const [x, setX] = useState(0);
  const [visible, setVisible] = useState(0);
  const [total, setTotal] = useState(0);
  const max = Math.max(0, total - visible);
  // Con ratón (web) no hay cómo deslizar: flechas para avanzar casi una pantalla. En el teléfono se desliza con el dedo.
  const flechas = Platform.OS === "web" && max > 4;
  const mover = (dir: number) => carril.current?.scrollTo({ x: Math.min(max, Math.max(0, x + dir * visible * 0.85)), animated: true });

  // Web: arrastrar con el ratón (sin abrir la ficha al soltar después de arrastrar).
  useEffect(() => {
    if (Platform.OS !== "web") return;
    estiloBarra();
    const nodo: HTMLElement | null = (carril.current as any)?.getScrollableNode?.() ?? null;
    if (!nodo) return;
    let inicio: { x: number; scroll: number } | null = null;
    let arrastro = false;
    const bajar = (ev: PointerEvent) => {
      if (ev.pointerType !== "mouse" || ev.button !== 0) return;
      inicio = { x: ev.clientX, scroll: nodo.scrollLeft }; arrastro = false;
    };
    const mover = (ev: PointerEvent) => {
      if (!inicio) return;
      const dx = ev.clientX - inicio.x;
      if (!arrastro && Math.abs(dx) > 6) { arrastro = true; nodo.style.cursor = "grabbing"; nodo.style.scrollSnapType = "none"; }
      if (arrastro) { nodo.scrollLeft = inicio.scroll - dx; ev.preventDefault(); }
    };
    const soltar = () => {
      if (!inicio) return;
      inicio = null; nodo.style.cursor = "";
      if (arrastro) {
        const evitar = (c: Event) => { c.stopPropagation(); c.preventDefault(); };
        nodo.addEventListener("click", evitar, { capture: true, once: true });
        setTimeout(() => nodo.removeEventListener("click", evitar, { capture: true }), 50);
      }
    };
    const sinArrastreNativo = (ev: Event) => ev.preventDefault();   // imágenes y enlaces no se "arrastran" solos
    nodo.addEventListener("pointerdown", bajar);
    window.addEventListener("pointermove", mover);
    window.addEventListener("pointerup", soltar);
    nodo.addEventListener("dragstart", sinArrastreNativo);
    return () => {
      nodo.removeEventListener("pointerdown", bajar);
      window.removeEventListener("pointermove", mover);
      window.removeEventListener("pointerup", soltar);
      nodo.removeEventListener("dragstart", sinArrastreNativo);
    };
  }, []);
  const flecha = (dir: number, activa: boolean) => (
    <Pressable onPress={() => mover(dir)} disabled={!activa} accessibilityRole="button"
      accessibilityLabel={dir < 0 ? `Anteriores de ${titulo}` : `Siguientes de ${titulo}`}
      style={({ pressed, hovered }: any) => [s.chip, { width: 36, height: 36, paddingVertical: 0, paddingHorizontal: 0, alignItems: "center",
        justifyContent: "center", opacity: activa ? 1 : 0.35 }, hovered && activa && { borderColor: s.enlace.color }, pressed && { transform: [{ scale: 0.94 }] }]}>
      <Svg width={18} height={18} viewBox="0 0 24 24" fill="none" stroke={s.ui.color} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
        <Path d={dir < 0 ? "M15 5l-7 7 7 7" : "M9 5l7 7-7 7"} />
      </Svg>
    </Pressable>
  );
  return (
    <View style={{ marginTop: 6 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <Text style={{ fontFamily: fuentes.headMedio, fontSize: 20, color: s.ui.color, letterSpacing: -0.4 }}>{titulo}</Text>
        <Text style={[s.ui, s.muted, { fontSize: 12.5, flex: 1 }]} numberOfLines={1}>{sub}</Text>
        {flechas && <View style={{ flexDirection: "row", gap: 6 }}>{flecha(-1, x > 4)}{flecha(1, x < max - 4)}</View>}
      </View>
      <ScrollView ref={carril} horizontal showsHorizontalScrollIndicator={Platform.OS === "web"} style={{ marginHorizontal: -16 }}
        {...({ dataSet: { carril: "1" } } as any)}
        scrollEventThrottle={32} onScroll={(e) => setX(e.nativeEvent.contentOffset.x)}
        onLayout={(e) => setVisible(e.nativeEvent.layout.width)} onContentSizeChange={(w) => setTotal(w)}
        contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 12, paddingBottom: 8, gap: 12, alignItems: "flex-end" }}>
        {children}
      </ScrollView>
    </View>
  );
}
