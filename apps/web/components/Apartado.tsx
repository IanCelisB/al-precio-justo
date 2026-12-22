import type { ReactNode } from "react";
import { Flecha } from "./Flecha";

/** Apartado plegable: título, una pista y el contenido solo al abrirlo. */
export function Apartado({ titulo, pista, abierto, children }: { titulo: string; pista?: string; abierto?: boolean; children: ReactNode }) {
  return (
    <details className="paso apartado" open={abierto}>
      <summary className="paso-cab">
        <span className="paso-texto"><b>{titulo}</b>{pista && <small>{pista}</small>}</span>
        <Flecha />
      </summary>
      <div className="paso-cuerpo">{children}</div>
    </details>
  );
}
