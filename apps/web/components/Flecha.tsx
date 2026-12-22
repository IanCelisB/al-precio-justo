/** Flecha de las filas que se abren (abajo/arriba) o llevan a otra página (derecha). */
export function Flecha({ abierta, derecha }: { abierta?: boolean; derecha?: boolean }) {
  return (
    <svg className="flecha" viewBox="0 0 24 24" aria-hidden>
      <path d={derecha ? "M9 5l7 7-7 7" : abierta ? "M5 15l7-7 7 7" : "M5 9l7 7 7-7"} />
    </svg>
  );
}
