/**
 * Medición de uso con PostHog (clics, mapas de calor, búsquedas y acciones), común a la app y la web.
 *
 * - La clave y el host vienen de variables de entorno (EXPO_PUBLIC_POSTHOG_KEY / NEXT_PUBLIC_POSTHOG_KEY y
 *   *_POSTHOG_HOST): cambiar de cuenta es cambiar esas variables. Sin clave no se envía nada.
 * - Respeta «Uso anónimo» de Configuración: desactivado, PostHog no captura nada.
 * - Sin datos personales: no se identifica a la persona; las grabaciones ocultan lo que se escribe,
 *   salvo en los buscadores (con id que empieza por `ph-buscador`), porque lo buscado es lo que se mide.
 */
import type { PostHog } from "posthog-js";

let ph: PostHog | null = null;
let cargando: Promise<PostHog | null> | null = null;
let activo = true;

export interface OpcionesUso { clave?: string; host?: string }

async function cargar(o: OpcionesUso): Promise<PostHog | null> {
  if (!o.clave || typeof window === "undefined") return null;
  const { default: posthog } = await import("posthog-js");
  posthog.init(o.clave, {
    api_host: o.host || "https://us.i.posthog.com",
    person_profiles: "identified_only",   // nunca identificamos: todo queda anónimo
    capture_pageview: "history_change",
    autocapture: true,
    enable_heatmaps: true,
    disable_session_recording: !activo,
    session_recording: { maskAllInputs: true, maskInputFn: (texto, el) => (el?.id?.startsWith("ph-buscador") ? texto : "*".repeat(texto.length)) },
    opt_out_capturing_by_default: !activo,
  });
  ph = posthog;
  return posthog;
}

/** Arranca PostHog (una vez) o lo pausa/reanuda según la preferencia de uso anónimo. */
export function iniciarUso(o: OpcionesUso, permitido: boolean) {
  activo = permitido;
  if (!cargando) cargando = cargar(o).catch(() => null);
  cargando.then((p) => {
    if (!p) return;
    if (permitido) { p.opt_in_capturing(); p.startSessionRecording(); }
    else { p.stopSessionRecording(); p.opt_out_capturing(); }
  });
}

/** Evento propio, p. ej. `uso("busqueda", { texto: "apple", resultados: 3 })`. */
export function uso(nombre: string, props: Record<string, unknown> = {}) {
  if (activo && ph) ph.capture(nombre, props);
}

/** Texto de búsqueda normalizado para agrupar (minúsculas, sin espacios repetidos, máx. 60). */
export function normalizarBusqueda(q: string): string {
  return q.trim().toLowerCase().replace(/\s+/g, " ").slice(0, 60);
}

/**
 * Registra una búsqueda cuando la persona deja de escribir (`espera` ms), para contar «apple» y no
 * «a», «ap», «app»… Devuelve la función que se llama en cada cambio de texto/resultados.
 */
export function buscadorConPausa(origen: string, espera = 1200) {
  let t: ReturnType<typeof setTimeout> | null = null;
  let ultimo = "";
  return (q: string, resultados: number | null) => {
    if (t) clearTimeout(t);
    const texto = normalizarBusqueda(q);
    if (texto.length < 2 || resultados === null) return;
    t = setTimeout(() => {
      if (texto === ultimo) return;
      ultimo = texto;
      uso("busqueda", { texto, resultados, sin_resultados: resultados === 0, origen });
    }, espera);
  };
}
