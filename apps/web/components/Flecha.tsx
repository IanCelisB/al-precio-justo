/** Flecha de lo que se abre y se cierra. */
export function Flecha({ abierta }: { abierta?: boolean }) {
  return <svg className="flecha" viewBox="0 0 24 24" aria-hidden><path d={abierta ? "M5 15l7-7 7 7" : "M5 9l7 7 7-7"} /></svg>;
}
