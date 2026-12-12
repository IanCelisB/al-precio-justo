/**
 * Lo primero que ve la persona en Inicio: qué resolvemos y en cuánto tiempo, y un solo paso para
 * avanzar (escribir una empresa). Sin registro: el primer resultado llega en un toque.
 */
import { useEffect, useMemo, useState } from "react";
import { buscadorConPausa, normalizarBusqueda, uso } from "@ancla/valoracion/uso";
import { ActivityIndicator, Platform, Pressable, Text, TextInput, View, useWindowDimensions } from "react-native";
import Svg, { Circle, Path } from "react-native-svg";
import { diferencia, ETIQUETA } from "@ancla/valoracion";
import { nombreCorto } from "@ancla/valoracion/formato";
import { api, type Resumen } from "./api";
import { Logo, type Abrir } from "./componentes";
import type { Estilos } from "./estilos";
import { fuentes, type Tema } from "./tema";

/** Empresas conocidas para probar con un toque. */
const PRUEBA = [
  { ticker: "AAPL", nombre: "Apple" }, { ticker: "NVDA", nombre: "NVIDIA" }, { ticker: "KO", nombre: "Coca-Cola" },
  { ticker: "MELI", nombre: "MercadoLibre" }, { ticker: "MSFT", nombre: "Microsoft" },
];

const PASOS: [string, string][] = [
  ["Escribe la empresa", "por nombre o ticker."],
  ["Mira el veredicto", "barata, justa o cara, y cuánto."],
  ["Entiende el porqué", "la cuenta paso a paso, con sus números."],
];

export function Gancho({ s, tema, abrir }: { s: Estilos; tema: Tema; abrir: Abrir }) {
  const [q, setQ] = useState("");
  const [res, setRes] = useState<Resumen[] | null>(null);
  const [buscando, setBuscando] = useState(false);
  const { width } = useWindowDimensions();
  const ancha = width >= 700;

  useEffect(() => {
    const t0 = q.trim();
    if (!t0) { setRes(null); setBuscando(false); return; }
    let vigente = true;
    setBuscando(true);
    const t = setTimeout(() => {
      api.buscar({ q: t0, limite: 6 })
        .then((r) => { if (vigente) setRes(r.resultados); })
        .catch(() => {})
        .finally(() => { if (vigente) setBuscando(false); });
    }, 150);
    return () => { vigente = false; clearTimeout(t); };
  }, [q]);

  const anotar = useMemo(() => buscadorConPausa("inicio"), []);
  useEffect(() => { if (!buscando) anotar(q, res?.length ?? null); }, [res, buscando]);   // eslint-disable-line
  const abrirDesde = (ticker: string, posicion: number) => {
    if (q.trim()) uso("busqueda_abrir", { texto: normalizarBusqueda(q), ticker, posicion, origen: "inicio" });
    abrir(ticker);
  };
  const primera = () => { if (res?.[0]) abrirDesde(res[0].ticker, 1); };

  return (
    <View style={{ gap: 14, paddingTop: 8, maxWidth: 760 }}>
      <Text style={[s.ui, s.muted, { fontSize: 13 }]}>
        <Text style={[s.uiB, { color: tema.fg }]}>Gratis</Text> · sin registrarte · ~1.000 empresas de la bolsa de EE. UU.
      </Text>
      <Text accessibilityRole="header" style={{ fontFamily: fuentes.head, color: tema.fg, fontSize: ancha ? 56 : 36,
        lineHeight: ancha ? 60 : 40, letterSpacing: -0.6 }}>
        ¿Está cara o barata?{" "}
        <Text style={{ fontFamily: fuentes.headMedio, fontStyle: "italic", color: tema.accent }}>Descúbrelo en 10 segundos.</Text>
      </Text>
      <Text style={[s.ui, s.muted, { fontSize: 16, lineHeight: 23 }]}>
        Escribe una empresa y te decimos si su precio de hoy está{" "}
        <Text style={[s.uiB, { color: tema.fg }]}>por encima o por debajo de lo que valen sus resultados</Text>, con los números que
        ella misma reporta a la SEC.
      </Text>

      <View style={[s.buscador, { borderColor: tema.fg, borderWidth: 2, borderRadius: 999, paddingVertical: 6, paddingRight: 6, paddingLeft: 16 }]}>
        <Svg width={20} height={20} viewBox="0 0 24 24" fill="none" stroke={tema.muted} strokeWidth={2} strokeLinecap="round">
          <Circle cx={11} cy={11} r={7} /><Path d="m20 20-4-4" />
        </Svg>
        <TextInput nativeID="ph-buscador-inicio" value={q} onChangeText={setQ} placeholder={ancha ? "Escribe una empresa: Apple, KO…" : "Empresa o ticker"} placeholderTextColor={tema.muted}
          style={[s.entrada, { fontSize: 17, paddingVertical: 8 }, Platform.OS === "web" && ({ outlineStyle: "none" } as any)]} autoCorrect={false} autoCapitalize="none" returnKeyType="search"
          onSubmitEditing={primera} accessibilityLabel="Empresa o ticker" />
        <Pressable onPress={primera} accessibilityRole="button" accessibilityLabel="Ver si está barata"
          style={({ pressed }) => [{ height: 44, paddingHorizontal: ancha ? 20 : 14, borderRadius: 999, backgroundColor: tema.mint,
            justifyContent: "center" }, pressed && { transform: [{ scale: 0.96 }] }]}>
          <Text style={[s.uiB, { color: tema.onMint, fontSize: 15 }]}>{ancha ? "Ver si está barata" : "Ver"}</Text>
        </Pressable>
      </View>

      {buscando && !res && <ActivityIndicator color={tema.link} />}
      {res && (
        <View style={{ backgroundColor: tema.card, borderRadius: 18, borderWidth: 1, borderColor: tema.line, padding: 6 }}>
          {res.length === 0 && <Text style={[s.ui, s.muted, { padding: 12 }]}>No encontramos «{q.trim()}». Prueba con el ticker.</Text>}
          {res.map((e, i) => (
            <Pressable key={e.ticker} onPress={() => abrirDesde(e.ticker, i + 1)} accessibilityRole="button"
              accessibilityLabel={`${nombreCorto(e.nombre)}${e.estado ? `, ${ETIQUETA[e.estado]}` : ""}`}
              style={({ pressed, hovered }: any) => [{ flexDirection: "row", alignItems: "center", gap: 12, padding: 10, borderRadius: 12 },
                (pressed || hovered) && { backgroundColor: tema.bg2 }]}>
              <Logo ticker={e.ticker} sector={e.sector} size={34} s={s} />
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={[s.uiB, { fontSize: 15 }]} numberOfLines={1}>{nombreCorto(e.nombre)}</Text>
                <Text style={[s.ui, s.muted, { fontSize: 12.5 }]}>{e.ticker}</Text>
              </View>
              <Text style={[s.uiB, { fontSize: 14, color: e.estado === "barata" ? tema.good : e.estado === "cara" ? tema.down : tema.muted }]}>
                {e.estado && e.precio && e.valor ? `${ETIQUETA[e.estado]} ${diferencia(e.precio, e.valor)}` : "Sin valor"}
              </Text>
            </Pressable>
          ))}
        </View>
      )}

      {!res && (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
          <Text style={[s.ui, s.muted, { fontSize: 14 }]}>Prueba con:</Text>
          {PRUEBA.map((p) => (
            <Pressable key={p.ticker} onPress={() => abrir(p.ticker)} accessibilityRole="button" style={s.chip}>
              <Text style={[s.uiB, { fontSize: 14 }]}>{p.nombre}</Text>
            </Pressable>
          ))}
        </View>
      )}

      <View style={{ flexDirection: ancha ? "row" : "column", gap: ancha ? 16 : 8, marginTop: 4 }}>
        {PASOS.map(([t, d], k) => (
          <View key={t} style={{ flex: ancha ? 1 : undefined, flexDirection: ancha ? "column" : "row", gap: ancha ? 2 : 10, alignItems: ancha ? "flex-start" : "baseline" }}>
            <Text style={{ fontFamily: fuentes.head, fontSize: 22, color: tema.accent }}>{k + 1}</Text>
            <Text style={[s.ui, s.muted, { fontSize: 13.5, lineHeight: 19, flexShrink: 1 }]}>
              <Text style={[s.uiB, { color: tema.fg, fontSize: 14.5 }]}>{t} </Text>{d}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}
