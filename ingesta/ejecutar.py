"""Ejecuta la ingesta.

Ejemplos:
    py -m ingesta.ejecutar --tickers AAPL,MSFT,JPM
    py -m ingesta.ejecutar --sp500 --limit 50
    py -m ingesta.ejecutar --sp500 --export
"""
from __future__ import annotations

import argparse
import sys
import time
from pathlib import Path

from . import db, universo
from .metricas import build_quarters, merge_company_facts, validate
from .sec import SecClient, SecError

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data"


def fmt_b(v: float | None) -> str:
    return "—" if v is None else f"{v / 1e9:,.1f}B"


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="Ingesta de reportes trimestrales de la SEC")
    src = ap.add_mutually_exclusive_group(required=True)
    src.add_argument("--tickers", help="Lista separada por comas, p. ej. AAPL,MSFT")
    src.add_argument("--todas", "--sp500", dest="todas", action="store_true",
                     help="Todo el universo (ingesta/universo.json)")
    src.add_argument("--pendientes", action="store_true",
                     help="Solo las empresas del universo que aún no están en la base (nuevas en la lista)")
    ap.add_argument("--limit", type=int, help="Procesar solo las primeras N empresas")
    ap.add_argument("--refresh", action="store_true", help="Ignorar la caché y volver a descargar")
    ap.add_argument("--export", action="store_true", help="Escribir un JSON por empresa en data/export")
    ap.add_argument("--db", type=Path, default=DATA / "ancla.db")
    args = ap.parse_args(argv)

    sys.stdout.reconfigure(encoding="utf-8")
    client = SecClient(DATA / "raw")
    con = db.connect(args.db)
    if args.pendientes:
        companies = universo.faltan(con, universo.lista(client), "companies")
        print(f"{len(companies)} empresas del universo sin datos todavía.")
    else:
        companies = universo.lista(client) if args.todas else \
            universo.by_tickers(client, args.tickers.split(","))
    if args.limit:
        companies = companies[: args.limit]
    return cargar_lista(con, client, companies, refresh=args.refresh, export=args.export, db_path=args.db)


def cargar(con, client: SecClient, c: dict, refresh: bool = False):
    """Trimestres de una empresa desde los datos XBRL de la SEC (companyfacts), guardados en la base."""
    if c.get("reporte") in ("20-F", "40-F"):
        from . import extranjeras
        return extranjeras.cargar(con, client, c, refresh)
    docs = [client.company_facts(cik, refresh) for cik in universo.PREDECESSOR_CIKS.get(c["ticker"], [])]
    docs.append(client.company_facts(c["cik"], refresh))
    quarters = build_quarters(merge_company_facts(*docs))
    if not quarters:
        # Presenta 10-K pero en otra moneda (Enbridge, en dólares canadienses) o con las NIIF: se lee
        # como extranjera, que detecta etiquetas y moneda.
        from . import extranjeras
        return extranjeras.cargar(con, client, c, refresh, facts=docs[-1])
    issues = validate(quarters)
    db.save_company(con, c, quarters, issues)
    return quarters, issues


def cargar_lista(con, client: SecClient, companies: list[dict], refresh: bool = False, export: bool = False,
                 db_path: Path | None = None) -> int:
    """Carga cada empresa de la lista; una con error no detiene a las demás. Devuelve 0 si no hubo errores."""
    ok, failed, flagged = 0, [], 0
    t0 = time.monotonic()
    print(f"{'Ticker':<7}{'Trim.':>6}  {'Último':<8}{'Ventas':>9}{'Benef.':>9}{'FCF':>9}"
          f"{'Recompra':>10}{'Div.':>8}{'Deuda n.':>10}  Avisos")
    for c in companies:
        try:
            quarters, issues = cargar(con, client, c, refresh)
            if export:
                db.export_json(c, quarters, issues, DATA / "export")
            last = quarters[-1] if quarters else None
            g = (lambda k: last.metrics[k].value if last and k in last.metrics else None)
            print(f"{c['ticker']:<7}{len(quarters):>6}  {last.label if last else '—':<8}"
                  f"{fmt_b(g('revenue')):>9}{fmt_b(g('net_income')):>9}{fmt_b(g('free_cash_flow')):>9}"
                  f"{fmt_b(g('buybacks')):>10}{fmt_b(g('dividends')):>8}{fmt_b(g('net_debt')):>10}  {len(issues)}")
            ok += 1
            flagged += bool(issues)
        except (SecError, ValueError, KeyError) as e:
            failed.append((c["ticker"], str(e)))
            print(f"{c['ticker']:<7} ERROR: {e}")

    print(f"\n{ok} empresas guardadas en {db_path or 'la base'} en {time.monotonic() - t0:.0f} s. "
          f"{flagged} con avisos de calidad, {len(failed)} con error.")
    for t, e in failed:
        print(f"  {t}: {e}")
    return 0 if not failed else 1


if __name__ == "__main__":
    raise SystemExit(main())
