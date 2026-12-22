import { uso } from "@ancla/valoracion/uso";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator, BackHandler, Pressable, RefreshControl, ScrollView, Text, View, useWindowDimensions,
} from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import { useFonts } from "expo-font";
import { Fraunces_600SemiBold, Fraunces_700Bold } from "@expo-google-fonts/fraunces";
import { Figtree_400Regular, Figtree_600SemiBold } from "@expo-google-fonts/figtree";
import { FILTROS, type FiltroPortada } from "@ancla/valoracion/portada";
import { PALETA } from "@ancla/valoracion/apariencia";
import { Carril, Poster } from "./Portada";
import { Flecha, PilaresDestacada } from "./Pilares";
import { DMMono_400Regular } from "@expo-google-fonts/dm-mono";
import Svg, { Circle, Path } from "react-native-svg";
import { api, API, type Portada } from "./api";
import { Buscar } from "./Buscar";
import { Detalle } from "./Detalle";
import { estilos, type Estilos } from "./estilos";
import { Perfil } from "./Perfil";
import { PantallaListas } from "./Listas";
import { Simulador } from "./Simulador";
import { ProveedorSesion, useSesion } from "./sesion";
import { fuentes, type Tema } from "./tema";
import { Gancho } from "./Gancho";
import { Clasificacion } from "./Clasificacion";
import { ProveedorConfig, useConfig } from "./config";
import { Configuracion } from "./Configuracion";
import { Campana, PantallaAvisos } from "./Avisos";
import { ProveedorPrevia } from "./VistaPrevia";

type Pestana = "Inicio" | "Buscar" | "Simulador" | "Listas" | "Perfil";

export default function App() {
  const [cargadas] = useFonts({ Fraunces_600SemiBold, Fraunces_700Bold, Figtree_400Regular, Figtree_600SemiBold, DMMono_400Regular });
  return (
    <SafeAreaProvider>
      <ProveedorConfig>
        <ProveedorSesion>
          <Raiz cargadas={cargadas} />
        </ProveedorSesion>
      </ProveedorConfig>
    </SafeAreaProvider>
  );
}

/** Estado de navegación fuera de Navegacion: sobrevive al repintado por cambio de divisa. */
interface EstadoNav {
  pestana: Pestana; setPestana: (p: Pestana) => void;
  empresa: string | null; setEmpresa: (t: string | null) => void;
  /** Pilar con el que se abre la ficha (al tocarlo en Inicio). */
  pilar: string | null; setPilar: (p: string | null) => void;
  config: boolean; setConfig: (v: boolean) => void;
  avisos: boolean; setAvisos: (v: boolean) => void;
}

function Raiz({ cargadas }: { cargadas: boolean }) {
  const { tema, version } = useConfig();
  const [pestana, setPestana] = useState<Pestana>("Inicio");
  const [empresa, setEmpresa] = useState<string | null>(null);
  const [pilar, setPilar] = useState<string | null>(null);
  const [config, setConfig] = useState(false);
  const [avisos, setAvisos] = useState(false);
  const nav: EstadoNav = { pestana, setPestana, empresa, setEmpresa, pilar, setPilar, config, setConfig, avisos, setAvisos };
  // La app no cambia de URL: cada pantalla se anota como evento para ver el recorrido.
  const pantalla = empresa ? "Empresa" : config ? "Configuración" : avisos ? "Avisos" : pestana;
  useEffect(() => { uso("pantalla", { pantalla, ticker: empresa ?? undefined }); }, [pantalla, empresa]);
  const oscuroActivo = tema.bg === PALETA.oscuro.bg;
  return (
    <>
      <StatusBar style={oscuroActivo ? "light" : "dark"} />
      {/* key: al cambiar la divisa se vuelven a pintar todos los montos */}
      {cargadas ? <Navegacion key={version} tema={tema} nav={nav} /> : <View style={{ flex: 1, backgroundColor: tema.bg }} />}
    </>
  );
}

function Navegacion({ tema, nav }: { tema: Tema; nav: EstadoNav }) {
  const s = useMemo(() => estilos(tema), [tema]);
  const { pestana, setPestana, empresa, setEmpresa, pilar, setPilar, config, setConfig, avisos, setAvisos } = nav;
  const abrir = (ticker: string, p?: string) => { setPilar(p ?? null); setEmpresa(ticker); };

  // Botón "atrás" de Android: de la ficha (o avisos, o configuración) vuelve atrás.
  useEffect(() => {
    if (!empresa && !config && !avisos) return;
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      if (empresa) setEmpresa(null); else { setConfig(false); setAvisos(false); }
      return true;
    });
    return () => sub.remove();
  }, [empresa, config, avisos]);

  // La barra de abajo (Inicio, Buscar, Simulador, Listas, Perfil) está siempre, también dentro de una empresa.
  const elegir = (p: Pestana) => { setEmpresa(null); setConfig(false); setAvisos(false); setPestana(p); };
  const pantalla = empresa ? <Detalle key={empresa} ticker={empresa} pilar={pilar} s={s} tema={tema} volver={() => setEmpresa(null)} abrir={abrir} />
    : config ? <Configuracion s={s} tema={tema} volver={() => setConfig(false)} />
    : avisos ? <PantallaAvisos s={s} tema={tema} volver={() => setAvisos(false)} abrir={abrir} irAPerfil={() => elegir("Perfil")} />
    : pestana === "Inicio" ? <PantallaInicio tema={tema} s={s} abrir={abrir} abrirAvisos={() => setAvisos(true)} />
    : pestana === "Buscar" ? <Buscar tema={tema} s={s} abrir={abrir} />
    : pestana === "Simulador" ? <Simulador tema={tema} s={s} abrir={abrir} irA={setPestana} />
    : pestana === "Listas" ? <PantallaListas tema={tema} s={s} abrir={abrir} irAPerfil={() => setPestana("Perfil")} />
    : <Perfil tema={tema} s={s} abrirConfig={() => setConfig(true)} abrir={abrir} />;
  return (
    <View style={{ flex: 1, backgroundColor: tema.bg }}>
      <ProveedorPrevia s={s} tema={tema} abrir={abrir} irAPerfil={() => elegir("Perfil")}>
        <View style={{ flex: 1 }}>{pantalla}</View>
        <Pestanas s={s} tema={tema} activa={empresa || config || avisos ? null : pestana} elegir={elegir} />
      </ProveedorPrevia>
    </View>
  );
}

/** Si «Explorar empresas» quedó abierto, sigue así al volver de una ficha. */
let explorarAbierto = false;

function PantallaInicio({ tema, s, abrir, abrirAvisos }: {
  tema: Tema; s: Estilos; abrir: (ticker: string, pilar?: string) => void; abrirAvisos: () => void;
}) {
  const { token, yo } = useSesion();
  const [filtro, setFiltro] = useState<FiltroPortada>("todo");
  const [p, setP] = useState<Portada | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [recargando, setRecargando] = useState(false);
  const [explorar, setExplorar] = useState(explorarAbierto);
  const alternarExplorar = () => {
    explorarAbierto = !explorar;
    if (!explorar) uso("explorar_abrir");
    setExplorar(!explorar);
  };
  const seguidasClave = yo?.seguidas.join(",") ?? "";
  const lado = useWindowDimensions().width >= 1080;

  const cargar = useCallback(async () => {
    try {
      setP(await api.portada(filtro, token));
      setError(null);
    } catch {
      setError(`No pudimos conectar con ${API}. ¿Está la API encendida?`);
    }
  }, [token, seguidasClave, filtro]);

  useEffect(() => { cargar(); }, [cargar]);

  return (
    <SafeAreaView style={s.pantalla} edges={["top"]}>
      <ScrollView
        contentContainerStyle={[s.contenido, { gap: 10 }]}
        stickyHeaderIndices={explorar ? [1] : undefined}
        refreshControl={<RefreshControl refreshing={recargando} tintColor={tema.link}
          onRefresh={async () => { setRecargando(true); await cargar(); setRecargando(false); }} />}
      >
        <View>
          <View style={{ flexDirection: "row", alignItems: "center" }}>
            <Text style={{ fontFamily: s.hd.fontFamily, fontSize: 22, color: tema.fg, letterSpacing: -0.3 }}>
              Al Precio <Text style={{ fontFamily: fuentes.headMedio, fontStyle: "italic", color: tema.accent }}>Justo</Text>
            </Text>
            <View style={{ marginLeft: "auto" }}><Campana tema={tema} onPress={abrirAvisos} /></View>
          </View>
          {/* Primero la búsqueda; al lado (o debajo, en el teléfono), los 7 pilares de una empresa real. */}
          <View style={lado ? { flexDirection: "row", alignItems: "flex-start", gap: 72, marginTop: 56 } : { gap: 36, marginTop: 20 }}>
            <View style={lado ? { flex: 1.1 } : undefined}><Gancho s={s} tema={tema} abrir={abrir} /></View>
            {p && p.destacadas.length > 0 && (
              <View style={lado ? { flex: 1 } : undefined}>
                <PilaresDestacada s={s} tema={tema} etiqueta={p.destacadas[0].etiqueta} empresa={p.destacadas[0].empresa} abrir={abrir} />
              </View>
            )}
          </View>
          {p && (
            <Pressable onPress={alternarExplorar} accessibilityRole="button" aria-expanded={explorar} accessibilityState={{ expanded: explorar }}
              style={({ pressed }) => [{ flexDirection: "row", alignItems: "center", gap: 12, minHeight: 64, marginTop: 36,
                borderTopWidth: 1, borderBottomWidth: explorar ? 0 : 1, borderColor: tema.line }, pressed && { opacity: 0.6 }]}>
              <View style={{ flex: 1 }}>
                <Text style={[s.uiB, { fontSize: 16 }]}>Explorar empresas</Text>
                <Text style={[s.ui, s.muted, { fontSize: 13.5 }]}>Las más grandes, oportunidades, por sector y por tamaño</Text>
              </View>
              <Flecha color={tema.muted} abierta={explorar} />
            </Pressable>
          )}
        </View>

        {explorar && (
          <View style={{ backgroundColor: tema.bg, marginHorizontal: -16 }}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false}
              contentContainerStyle={{ gap: 8, paddingHorizontal: 16, paddingVertical: 10 }}>
              {FILTROS.map((f) => {
                const on = f.id === filtro;
                return (
                  <Pressable key={f.id} onPress={() => setFiltro(f.id)} accessibilityRole="button" accessibilityState={{ selected: on }}
                    style={{ height: 36, paddingHorizontal: 15, borderRadius: 999, justifyContent: "center", borderWidth: 1,
                      borderColor: on ? "transparent" : tema.line, backgroundColor: on ? tema.mint : tema.card }}>
                    <Text style={[s.uiB, { fontSize: 14, color: on ? tema.onMint : tema.muted }]}>{f.nombre}</Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        )}

        {error && <Text style={[s.ui, { color: tema.down }]}>{error}</Text>}
        {!p && !error && <ActivityIndicator color={tema.link} style={{ marginTop: 40 }} />}

        {explorar && (filtro === "tamano" || filtro === "descubre") && (
          <View style={{ borderRadius: 16, padding: 14, backgroundColor: tema.bg2, borderWidth: 1, borderColor: tema.line, gap: 4 }}>
            <Text style={[s.hd, { fontSize: 17 }]}>{filtro === "tamano" ? "Grandes y pequeñas" : "Empresas pequeñas"}</Text>
            <Text style={[s.ui, s.muted, { fontSize: 13.5, lineHeight: 19 }]}>
              {filtro === "tamano"
                ? "Grandes: valen más de US$1.000 millones en bolsa; suelen ser negocios consolidados. Pequeñas: menos de US$1.000 millones; más espacio para crecer y más riesgo."
                : "Empresas de menos de US$1.000 millones en bolsa: más espacio para crecer, pero también más riesgo. La app se centra en las grandes y de calidad; aquí van las pequeñas."}
            </Text>
          </View>
        )}
        {explorar && p && filtro === "descubre" && p.filas.length === 0 && (
          <Text style={[s.ui, s.muted, { fontSize: 14 }]}>
            Todavía tenemos pocas empresas pequeñas: llegarán cuando ampliemos el universo más allá de las ~1.000 actuales.
          </Text>
        )}

        {explorar && p?.filas.map((fila) => fila.ranking ? (
          <Clasificacion key={fila.id} s={s} tema={tema} titulo={fila.titulo} sub={fila.sub} empresas={fila.empresas} abrir={abrir} />
        ) : (
          <Carril key={fila.id} s={s} titulo={fila.titulo} sub={fila.sub}>
            {fila.empresas.map((e) => <Poster key={e.ticker} s={s} tema={tema} e={e} abrir={abrir} />)}
          </Carril>
        ))}

        {p && (
          <Text style={[s.ui, s.muted, { fontSize: 12, lineHeight: 17, marginTop: 16, maxWidth: 720 }]}>
            Valor estimado con flujo de caja libre descontado a 5 años, según los reportes presentados a la SEC.
            {explorar ? " El porcentaje de cada póster es el cambio del precio en 12 meses." : ""} No es una recomendación de inversión.
          </Text>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const ICONOS: Record<Pestana, React.ReactNode> = {
  Inicio: <Path d="M3 11l9-7 9 7v9H3z" />,
  Buscar: <><Circle cx="11" cy="11" r="7" /><Path d="m20 20-4-4" /></>,
  Simulador: <><Path d="M3 17l5-5 4 4 8-8" /><Path d="M14 8h6v6" /></>,
  Listas: <><Path d="M9 6h11M9 12h11M9 18h11" /><Circle cx="4.5" cy="6" r="1.2" /><Circle cx="4.5" cy="12" r="1.2" /><Circle cx="4.5" cy="18" r="1.2" /></>,
  Perfil: <><Circle cx="12" cy="8" r="4" /><Path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" /></>,
};

function Pestanas({ s, tema, activa, elegir }: { s: Estilos; tema: Tema; activa: Pestana | null; elegir: (p: Pestana) => void }) {
  return (
    <SafeAreaView edges={["bottom"]} style={s.pestanas}>
      <View style={s.pestanasFila}>
        {(Object.keys(ICONOS) as Pestana[]).map((k) => {
          const color = k === activa ? tema.link : tema.muted;
          return (
            <Pressable key={k} onPress={() => elegir(k)} style={{ alignItems: "center", gap: 3, paddingHorizontal: 4 }}
              accessibilityRole="tab" accessibilityState={{ selected: k === activa }} accessibilityLabel={k}>
              <Svg width={22} height={22} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={1.9}
                strokeLinecap="round" strokeLinejoin="round">{ICONOS[k]}</Svg>
              <Text style={[s.uiB, { fontSize: 10, color }]}>{k}</Text>
            </Pressable>
          );
        })}
      </View>
    </SafeAreaView>
  );
}
