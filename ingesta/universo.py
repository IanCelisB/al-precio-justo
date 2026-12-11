"""Lista de empresas a seguir.

Universo: todas las empresas de NYSE y Nasdaq (ingesta/ampliar_universo.py). Las primeras
~1.000 (S&P 500, S&P 400 y populares) tienen sector e índice revisados a mano; el resto, el
sector según su código SIC de la SEC. Las extranjeras (20-F / 40-F) están marcadas con
"reporte" y se leen con ingesta/extranjeras.py.

La lista está fija en ingesta/universo.json (versionada) para que no cambie sola de un
día a otro. En producción debe venir de una fuente con licencia.
"""
from __future__ import annotations

import json
from pathlib import Path

from .sec import SecClient

ARCHIVO = Path(__file__).resolve().parent / "universo.json"

# Empresas que cambiaron de CIK (nueva sociedad matriz, fusión): su historia
# está repartida entre varios registros de la SEC. Ticker -> CIK anteriores.
PREDECESSOR_CIKS: dict[str, list[int]] = {
    "XOM": [34088],  # Exxon Mobil Corp -> ExxonMobil Holdings Corp
}


def lista(client: SecClient | None = None, extranjeras: bool = True) -> list[dict]:
    """El universo (ingesta/universo.json). Las extranjeras (20-F / 40-F) llevan "reporte" y se leen
    con ingesta/extranjeras.py; extranjeras=False deja solo las que presentan 10-K / 10-Q."""
    todas = json.loads(ARCHIVO.read_text(encoding="utf-8"))
    return todas if extranjeras else [c for c in todas if c.get("reporte", "10-K") == "10-K"]


def faltan(con, empresas: list[dict], tabla: str) -> list[dict]:
    """Empresas de la lista que aún no tienen fila en `tabla` (companies, quotes, perfiles…): las recién agregadas."""
    try:
        hay = {r[0] for r in con.execute(f"SELECT ticker FROM {tabla}")}
    except Exception:  # la tabla todavía no existe: faltan todas
        hay = set()
    return [c for c in empresas if c["ticker"] not in hay]


def by_tickers(client: SecClient, tickers: list[str]) -> list[dict]:
    """Empresas concretas. Busca primero en el universo (trae CIK y sector) y,
    si no está, en el listado oficial de la SEC (requiere SEC_USER_AGENT con email)."""
    index = {c["ticker"]: c for c in lista()}
    tmap = None
    out = []
    for t in tickers:
        key = t.strip().upper()
        if key in index:
            out.append(index[key])
            continue
        if tmap is None:
            tmap = client.ticker_map()
        found = tmap.get(key) or tmap.get(key.replace(".", "-"))
        if not found:
            raise ValueError(f"Ticker desconocido para la SEC: {t}")
        out.append({"ticker": key, "name": found[1], "sector": None, "cik": found[0]})
    return out
