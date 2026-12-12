"""Estimaciones de los analistas (consenso de Yahoo Finance): beneficio por acción esperado del
año fiscal en curso y del siguiente, con los que la app calcula el PER forward (precio / BPA
esperado de los próximos 12 meses). Se guarda también la próxima fecha de resultados y la
industria, que vienen en la misma consulta.

Ojo con los ADR: Yahoo a veces da el BPA en dólares y a veces en la moneda de los reportes
(yuanes, coronas…). Se guarda esa moneda (`moneda`) y la API elige la versión que cuadra con el
BPA real de la empresa (packages/valoracion/src/estimaciones.ts).

    py -m ingesta.estimaciones --tickers UNH,TSM
    py -m ingesta.estimaciones --todas            # todo el universo
    py -m ingesta.estimaciones --pendientes       # sin estimación o con más de DIAS_VIGENCIA días
"""
from __future__ import annotations

import argparse
import sqlite3
import sys
import time
from datetime import datetime, timezone
from pathlib import Path

from . import db, universo
from . import extranjeras
from .extranjeras import Yahoo

DATA = Path(__file__).resolve().parent.parent / "data"
DIAS_VIGENCIA = 3  # el consenso cambia poco: basta con renovarlo cada pocos días

SCHEMA = """
CREATE TABLE IF NOT EXISTS estimaciones (
    ticker            TEXT PRIMARY KEY,
    actualizado       TEXT NOT NULL,
    bpa_actual        REAL,     -- BPA esperado del año fiscal en curso
    fin_actual        TEXT,     -- cierre de ese año fiscal
    bpa_siguiente     REAL,     -- BPA esperado del año fiscal siguiente
    fin_siguiente     TEXT,
    analistas         INTEGER,  -- analistas en el consenso del año siguiente
    proximos_resultados TEXT,   -- próxima presentación de resultados (fecha)
    fecha_estimada    INTEGER,  -- 1 si Yahoo marca esa fecha como estimada
    industria         TEXT,     -- en inglés, tal como la publica Yahoo
    moneda            TEXT,     -- moneda de los reportes (financialCurrency)
    por_usd           REAL,     -- unidades de esa moneda por 1 USD (último mes); NULL si es USD
    ventas_actual     REAL,     -- ventas esperadas del año fiscal en curso
    ventas_siguiente  REAL      -- y del siguiente (misma moneda que el BPA)
);
"""


def _raw(x):
    return x.get("raw") if isinstance(x, dict) else None


def leer(y: Yahoo, ticker: str) -> dict | None:
    """Estimación de una empresa, o None si Yahoo no tiene consenso."""
    url = (f"https://query2.finance.yahoo.com/v10/finance/quoteSummary/{ticker.replace('.', '-')}"
           f"?modules=earningsTrend,calendarEvents,assetProfile,financialData&crumb={y._crumb()}")
    res = (y._get(url).get("quoteSummary") or {}).get("result") or []
    if not res:
        return None
    r = res[0]
    por_periodo = {t.get("period"): t for t in (r.get("earningsTrend") or {}).get("trend", [])}
    actual, siguiente = por_periodo.get("0y") or {}, por_periodo.get("+1y") or {}
    eps = lambda t: _raw((t.get("earningsEstimate") or {}).get("avg"))
    ventas = lambda t: _raw((t.get("revenueEstimate") or {}).get("avg"))
    fechas = ((r.get("calendarEvents") or {}).get("earnings") or {})
    proxima = [_raw(f) for f in fechas.get("earningsDate") or [] if _raw(f)]
    dia = lambda ts: datetime.fromtimestamp(ts, timezone.utc).date().isoformat()
    return {
        "bpa_actual": eps(actual), "fin_actual": actual.get("endDate"),
        "bpa_siguiente": eps(siguiente), "fin_siguiente": siguiente.get("endDate"),
        "analistas": _raw((siguiente.get("earningsEstimate") or {}).get("numberOfAnalysts")),
        "proximos_resultados": dia(min(proxima)) if proxima else None,
        "fecha_estimada": 1 if fechas.get("isEarningsDateEstimate") else 0,
        "industria": (r.get("assetProfile") or {}).get("industry"),
        "moneda": (r.get("financialData") or {}).get("financialCurrency"),
        "ventas_actual": ventas(actual), "ventas_siguiente": ventas(siguiente),
    }


def guardar(con: sqlite3.Connection, ticker: str, e: dict) -> None:
    with con:
        con.execute(
            "INSERT OR REPLACE INTO estimaciones VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
            (ticker, datetime.now(timezone.utc).isoformat(timespec="seconds"), e["bpa_actual"], e["fin_actual"],
             e["bpa_siguiente"], e["fin_siguiente"], e["analistas"], e["proximos_resultados"],
             e["fecha_estimada"], e["industria"], e["moneda"], e.get("por_usd"),
             e["ventas_actual"], e["ventas_siguiente"]))


def pendientes(con: sqlite3.Connection, tickers: list[str]) -> list[str]:
    al_dia = {t for (t,) in con.execute(
        "SELECT ticker FROM estimaciones WHERE actualizado >= datetime('now', ?)", (f"-{DIAS_VIGENCIA} days",))}
    return [t for t in tickers if t not in al_dia]


def cargar(con: sqlite3.Connection, tickers: list[str], y: Yahoo | None = None) -> tuple[int, int, list[str]]:
    """Devuelve (guardadas, sin consenso, errores)."""
    con.executescript(SCHEMA)
    con.executescript(extranjeras.SCHEMA)
    y = y or Yahoo()
    ok = sin = 0
    errores: list[str] = []
    inicio = time.time()
    for i, t in enumerate(tickers, 1):
        try:
            e = leer(y, t)
        except Exception as ex:  # red o Yahoo: se sigue con las demás
            errores.append(f"{t}: {ex}")
            continue
        if e is None:
            sin += 1
            continue
        if e["moneda"] and e["moneda"] != "USD":
            try:  # serie mensual compartida con extranjeras.py (se pide una vez por moneda y mes)
                serie = extranjeras.tasas(con, y, e["moneda"])
                e["por_usd"] = serie[max(serie)] if serie else None
            except Exception:
                e["por_usd"] = None
        guardar(con, t, e)
        ok += 1
        if i % 250 == 0:
            print(f"  {i}/{len(tickers)} · {time.time() - inicio:.0f} s", flush=True)
    return ok, sin, errores


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="Estimaciones de analistas (PER forward)")
    g = ap.add_mutually_exclusive_group(required=True)
    g.add_argument("--tickers", help="Lista separada por comas")
    g.add_argument("--todas", action="store_true", help="Todo el universo (ingesta/universo.json)")
    g.add_argument("--pendientes", action="store_true", help=f"Sin estimación o con más de {DIAS_VIGENCIA} días")
    ap.add_argument("--db", type=Path, default=DATA / "ancla.db")
    args = ap.parse_args(argv)
    sys.stdout.reconfigure(encoding="utf-8")
    con = db.connect(args.db)
    con.executescript(SCHEMA)
    if args.tickers:
        tickers = [t.strip().upper() for t in args.tickers.split(",") if t.strip()]
    else:
        tickers = [c["ticker"] for c in universo.lista()]
        if args.pendientes:
            tickers = pendientes(con, tickers)
    print(f"Estimaciones: {len(tickers)} empresas")
    ok, sin, errores = cargar(con, tickers)
    print(f"  {ok} con consenso · {sin} sin consenso · {len(errores)} errores")
    for e in errores[:10]:
        print("  ⚠", e)
    # Muchos errores = Yahoo caído o bloqueando; unos pocos son normales.
    return 1 if tickers and len(errores) > len(tickers) / 4 else 0


if __name__ == "__main__":
    raise SystemExit(main())
