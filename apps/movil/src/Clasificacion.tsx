/**
 * Filas con ranking (Top 10): una tabla de posiciones en vez de un carrusel, para leer las diez de un vistazo.
 * En el computador, dos columnas (1–5 y 6–10); en el teléfono, una. Cada fila lleva su veredicto y una
 * balanza en miniatura, la misma de la destacada de arriba.
 */
import { useEffect, useRef, useState } from "react";
import { Pressable, Text, View } from "react-native";
import { diferencia, ETIQUETA } from "@ancla/valoracion";
import { dinero, nombreCorto } from "@ancla/valoracion/formato";
import { sectorDe } from "@ancla/valoracion/sectores";
import type { Resumen } from "./api";
import { Logo, type Abrir } from "./componentes";
import type { Estilos } from "./estilos";
import { escalaBalanza } from "./Portada";
import { fuentes, type Tema } from "./tema";
import { usePrevia } from "./VistaPrevia";

export function Clasificacion({ s, tema, titulo, sub, empresas, abrir }: {
  s: Estilos; tema: Tema; titulo: string; sub: string; empresas: Resumen[]; abrir: Abrir;
}) {
  const [ancho, setAncho] = useState(0);
  const dos = ancho >= 760;
  // Dos columnas parejas (1–5 y 6–10 con diez; si llegan menos, se reparten igual para que ninguna quede vacía).
  const lista = empresas.slice(0, 10);
  const corte = Math.ceil(lista.length / 2);
  const columnas = dos && lista.length > 1 ? [lista.slice(0, corte), lista.slice(corte)] : [lista];
  return (
    <View style={{ marginTop: 22, marginBottom: 10 }} onLayout={(ev) => setAncho(ev.nativeEvent.layout.width)}>
      <View style={{ flexDirection: "row", alignItems: "baseline", gap: 10, flexWrap: "wrap", paddingBottom: 12,
        borderBottomWidth: 2, borderBottomColor: tema.fg }}>
        <Text accessibilityRole="header" style={{ fontFamily: fuentes.head, fontSize: dos ? 32 : 26, color: tema.fg, letterSpacing: -0.6 }}>
          {titulo}
        </Text>
        <Text style={[s.ui, s.muted, { fontSize: 14 }]}>{sub}</Text>
      </View>
      <View style={{ flexDirection: dos ? "row" : "column", gap: dos ? 48 : 0 }}>
        {columnas.map((col, c) => (
          <View key={c} style={{ flex: dos ? 1 : undefined }}>
            {col.map((e, k) => (
              <Puesto key={e.ticker} s={s} tema={tema} e={e} n={c * corte + k + 1} abrir={abrir} balanza={ancho >= 420} />
            ))}
          </View>
        ))}
      </View>
    </View>
  );
}

function Puesto({ s, tema, e, n, abrir, balanza }: {
  s: Estilos; tema: Tema; e: Resumen; n: number; abrir: Abrir; balanza: boolean;
}) {
  const sector = sectorDe(e.sector);
  const hay = !!(e.estado && e.precio && e.valor);
  const tono = e.estado === "barata" ? tema.good : e.estado === "cara" ? tema.down : tema.muted;
  // Vista previa al dejar el cursor encima (o al mantener pulsado en el teléfono), como en los pósters.
  const previa = usePrevia();
  const caja = useRef<React.ComponentRef<typeof View>>(null);
  const espera = useRef<ReturnType<typeof setTimeout> | null>(null);
  const raton = useRef(false);
  const cancelar = () => { if (espera.current) clearTimeout(espera.current); espera.current = null; };
  const desplegar = (tactil: boolean) => caja.current?.measureInWindow((x, y, an, al) => previa.mostrar(e, { x, y, w: an, h: al }, tactil));
  useEffect(() => cancelar, []);
  return (
    <View ref={caja} collapsable={false}>
      <Pressable accessibilityRole="button"
        accessibilityLabel={`${n}. ${nombreCorto(e.nombre)}${hay ? `, ${ETIQUETA[e.estado!]} ${diferencia(e.precio!, e.valor!)}` : ""}`}
        onPress={() => { cancelar(); abrir(e.ticker); }} onPressIn={cancelar}
        onHoverIn={() => { raton.current = true; cancelar(); espera.current = setTimeout(() => desplegar(false), 400); }}
        onHoverOut={() => { raton.current = false; cancelar(); }}
        delayLongPress={350} onLongPress={() => { if (!raton.current) desplegar(true); }}
        style={({ pressed, hovered }: any) => [{ flexDirection: "row", alignItems: "center", gap: 14, paddingVertical: 12,
          paddingHorizontal: 6, borderBottomWidth: 1, borderBottomColor: tema.line },
          (hovered || pressed) && { backgroundColor: tema.bg2 }]}>
        <Text style={{ width: 44, fontFamily: fuentes.headMedio, fontStyle: "italic", fontSize: 34, lineHeight: 38,
          color: tema.accent, letterSpacing: -1, textAlign: "right", fontVariant: ["tabular-nums"] }}>{n}</Text>
        <Logo ticker={e.ticker} sector={e.sector} size={40} s={s} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={{ fontFamily: fuentes.headMedio, fontSize: 17, color: tema.fg, letterSpacing: -0.3 }} numberOfLines={1}>
            {nombreCorto(e.nombre)}
          </Text>
          <Text style={[s.ui, s.muted, { fontSize: 12.5 }]} numberOfLines={1}>
            {e.precio ? dinero(e.precio) : "—"} · {sector.nombre.toLowerCase()}
          </Text>
        </View>
        {balanza && hay && <MiniBalanza tema={tema} precio={e.precio!} valor={e.valor!} />}
        <View style={{ width: 76, alignItems: "flex-end" }}>
          {hay ? (
            <>
              <Text style={[s.uiB, { fontSize: 12.5, color: tono }]}>{ETIQUETA[e.estado!]}</Text>
              <Text style={{ fontFamily: fuentes.head, fontSize: 19, color: tono, letterSpacing: -0.4, fontVariant: ["tabular-nums"] }}>
                {diferencia(e.precio!, e.valor!).replace("%", " %")}
              </Text>
            </>
          ) : <Text style={[s.ui, s.muted, { fontSize: 12.5 }]}>Sin valor</Text>}
        </View>
      </Pressable>
    </View>
  );
}

/** La balanza de la destacada, en pequeño: banda oro entre el precio (punto) y lo que valen sus resultados (marca). */
function MiniBalanza({ tema, precio, valor }: { tema: Tema; precio: number; valor: number }) {
  const { pp, pv, pct } = escalaBalanza(precio, valor);
  return (
    <View style={{ width: 88, height: 16 }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <View style={{ position: "absolute", left: 0, right: 0, top: 7, height: 2, backgroundColor: tema.line }} />
      <View style={{ position: "absolute", top: 5, height: 6, borderRadius: 3, backgroundColor: tema.band,
        left: pct(Math.min(pp, pv)), width: pct(Math.abs(pp - pv)) }} />
      <View style={{ position: "absolute", left: pct(pv), top: 1, width: 2, height: 14, marginLeft: -1, borderRadius: 1, backgroundColor: tema.accent }} />
      <View style={{ position: "absolute", left: pct(pp), top: 3, width: 10, height: 10, marginLeft: -5, borderRadius: 5, backgroundColor: tema.fg }} />
    </View>
  );
}
