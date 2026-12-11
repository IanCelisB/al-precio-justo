"""Empresas extranjeras que cotizan en EE. UU. (presentan 20-F o, las canadienses, 40-F).

Diferencias con las estadounidenses (10-K / 10-Q) y cómo se resuelven:
- Etiquetas: muchas reportan con las NIIF (taxonomía ifrs-full); otras con US GAAP. Se usa la
  que tiene las cifras más recientes.
- Frecuencia: el 20-F es anual; algunas publican además cifras semestrales o trimestrales en
  6-K. Los trimestres que faltan se reparten desde el año o el semestre (metricas.repartir).
- Moneda: reportan en la suya (EUR, JPY, TWD…). Cada trimestre se pasa a dólares con el tipo
  de cambio de fin de su mes (Yahoo Finance, serie mensual "<MONEDA>=X").
- ADR: en EE. UU. cotiza un certificado (ADR) que puede representar varias acciones locales
  (TSMC: 5; Alibaba: 8). Las acciones se expresan en ADR comparando las de la SEC con las que
  Yahoo da en ADR equivalentes, para que precio × acciones sea el valor real en bolsa.

    py -m ingesta.extranjeras --tickers TSM,NVS,SAP     # prueba con algunas
"""
from __future__ import annotations

import argparse
import http.cookiejar
import json
import sqlite3
import sys
import time
import urllib.error
import urllib.request
from datetime import date
from pathlib import Path

from . import db
from .metricas import FORMS, FORMS_EXTRANJERAS, Quarter, Value, build_quarters, validate
from .sec import SecClient

DATA = Path(__file__).resolve().parent.parent / "data"
NO_MONETARIAS = {"shares_outstanding", "diluted_shares"}
# Todos los informes con cifras: también 10-K / 10-Q (extranjeras que pasaron a presentarlos, o
# estadounidenses que reportan en otra moneda, como Enbridge en dólares canadienses).
FORMULARIOS = FORMS | FORMS_EXTRANJERAS
NETO = {"ifrs-full": ["ProfitLossAttributableToOwnersOfParent", "ProfitLoss"],
        "us-gaap": ["NetIncomeLoss", "ProfitLoss"]}
# Proporciones habituales de un ADR (acciones locales por ADR).
RATIOS = [1 / 10, 1 / 5, 1 / 4, 1 / 2, 1, 2, 3, 4, 5, 6, 8, 10, 15, 20, 25, 30, 40, 50, 100, 200, 500, 1000]

SCHEMA = """
CREATE TABLE IF NOT EXISTS divisas_mes (
    codigo  TEXT NOT NULL,
    mes     TEXT NOT NULL,     -- AAAA-MM
    por_usd REAL NOT NULL,     -- unidades de la moneda por 1 USD al cierre del mes
    PRIMARY KEY (codigo, mes)
);
CREATE TABLE IF NOT EXISTS extranjeras (
    ticker      TEXT PRIMARY KEY,
    taxonomia   TEXT NOT NULL,
    moneda      TEXT NOT NULL,
    ratio_adr   REAL NOT NULL,   -- acciones locales por ADR
    actualizado TEXT NOT NULL
);
"""


class ExtranjeraError(ValueError):
    pass


# --- qué etiquetas y qué moneda --------------------------------------------------------------
def taxonomia_y_moneda(facts: dict) -> tuple[str, str]:
    """La taxonomía y la moneda del beneficio neto más reciente de un 20-F / 40-F / 6-K."""
    # Muchas repiten el último año en dólares como «conversión de conveniencia» (TSMC: TWD y USD con
    # la misma fecha): a igualdad de fecha gana la moneda con más historia, que es la de sus cuentas.
    mejor = None
    for tax, tags in NETO.items():
        for tag in tags:
            node = facts.get("facts", {}).get(tax, {}).get(tag)
            if not node:
                continue
            for unidad, fs in node.get("units", {}).items():
                if "/" in unidad or len(unidad) != 3:
                    continue
                validos = [f for f in fs if f.get("form") in FORMULARIOS and "start" in f]
                if not validos:
                    continue
                ultimo = max(f["end"] for f in validos)
                k = (ultimo[:7], len(validos))
                if mejor is None or k > mejor[0]:
                    mejor = (k, tax, unidad)
    if not mejor:
        raise ExtranjeraError("sin beneficio neto en sus 20-F / 40-F (no hay datos XBRL utilizables)")
    return mejor[1], mejor[2]


# --- Yahoo: tipos de cambio y acciones en ADR --------------------------------------------------
class Yahoo:
    H = {"User-Agent": "Mozilla/5.0 (AlPrecioJusto prototipo)"}
    MIN_INTERVAL = 0.35

    def __init__(self):
        self.op = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
        self.crumb: str | None = None
        self._last = 0.0

    def _get(self, url: str) -> dict:
        for intento in range(3):
            wait = self.MIN_INTERVAL - (time.monotonic() - self._last)
            if wait > 0:
                time.sleep(wait)
            self._last = time.monotonic()
            try:
                with self.op.open(urllib.request.Request(url, headers=self.H), timeout=30) as r:
                    return json.loads(r.read())
            except urllib.error.HTTPError as e:
                if e.code in (401, 429, 500, 502, 503, 504) and intento < 2:
                    if e.code == 401:
                        self.crumb = None
                        url = url.split("&crumb=")[0] + f"&crumb={self._crumb()}"
                    time.sleep(2 ** (intento + 1))
                    continue
                raise ExtranjeraError(f"Yahoo: HTTP {e.code}") from e
            except (OSError, ValueError) as e:
                if intento < 2:
                    time.sleep(2 ** (intento + 1))
                    continue
                raise ExtranjeraError(f"Yahoo: {type(e).__name__}: {e}") from e
        raise ExtranjeraError("Yahoo: fallaron los reintentos")

    def _crumb(self) -> str:
        if self.crumb is None:
            try:
                self.op.open(urllib.request.Request("https://fc.yahoo.com", headers=self.H), timeout=20)
            except (OSError, urllib.error.HTTPError):
                pass  # solo hace falta la cookie que deja
            with self.op.open(urllib.request.Request("https://query1.finance.yahoo.com/v1/test/getcrumb",
                                                     headers=self.H), timeout=20) as r:
                self.crumb = r.read().decode()
        return self.crumb

    def acciones_adr(self, ticker: str) -> float | None:
        """Acciones en circulación expresadas en ADR (o en la acción que cotiza en EE. UU.)."""
        url = (f"https://query2.finance.yahoo.com/v10/finance/quoteSummary/{ticker.replace('.', '-')}"
               f"?modules=defaultKeyStatistics&crumb={self._crumb()}")
        res = (self._get(url).get("quoteSummary") or {}).get("result") or []
        if not res:
            return None
        k = res[0].get("defaultKeyStatistics") or {}
        v = (k.get("impliedSharesOutstanding") or {}).get("raw") or (k.get("sharesOutstanding") or {}).get("raw")
        return float(v) if v else None

    def divisa_mensual(self, codigo: str) -> dict[str, float]:
        """Unidades de `codigo` por 1 USD al cierre de cada mes, desde 2008."""
        d = self._get(f"https://query1.finance.yahoo.com/v8/finance/chart/{codigo}=X?interval=1mo&range=max")
        res = ((d.get("chart") or {}).get("result") or [None])[0]
        if not res:
            raise ExtranjeraError(f"sin tipo de cambio para {codigo}")
        closes = (res.get("indicators", {}).get("quote") or [{}])[0].get("close") or []
        out = {}
        for t, c in zip(res.get("timestamp") or [], closes):
            if c:
                out[time.strftime("%Y-%m", time.gmtime(t))] = float(c)
        return out


def tasas(con: sqlite3.Connection, yahoo: Yahoo, codigo: str) -> dict[str, float]:
    """Serie mensual guardada; se pide a Yahoo si falta o tiene más de un mes."""
    if codigo == "USD":
        return {}
    filas = dict(con.execute("SELECT mes, por_usd FROM divisas_mes WHERE codigo = ?", (codigo,)).fetchall())
    if not filas or max(filas) < date.today().strftime("%Y-%m"):
        serie = yahoo.divisa_mensual(codigo)
        with con:
            con.executemany("INSERT OR REPLACE INTO divisas_mes VALUES (?,?,?)",
                            [(codigo, m, v) for m, v in serie.items()])
        filas.update(serie)
    return filas


def tasa_en(serie: dict[str, float], d: date) -> float:
    """Tasa del mes de `d` o, si falta, la del último mes anterior conocido."""
    mes = d.strftime("%Y-%m")
    if mes in serie:
        return serie[mes]
    previos = [m for m in serie if m <= mes]
    if previos:
        return serie[max(previos)]
    raise ExtranjeraError(f"sin tipo de cambio para {mes}")


def a_dolares(quarters: list[Quarter], serie: dict[str, float], moneda: str) -> None:
    if moneda == "USD":
        return
    for q in quarters:
        r = tasa_en(serie, q.end)
        for m, v in list(q.metrics.items()):
            if m not in NO_MONETARIAS:
                q.metrics[m] = Value(v.value / r, f"{v.tag} ({moneda}→USD)", True)


def ratio_adr(acciones_sec: float, acciones_yahoo: float) -> float | None:
    """Acciones locales por ADR, ajustada a una proporción habitual. Las dos cifras pueden ser de
    fechas distintas (recompras, ampliaciones): se tolera un 20 %. None si no encaja."""
    if not acciones_sec or not acciones_yahoo:
        return None
    bruto = acciones_sec / acciones_yahoo
    r = min(RATIOS, key=lambda x: abs(bruto / x - 1))
    return r if abs(bruto / r - 1) <= 0.20 else None


def elegir_ratio(ratios: list[float | None]) -> float | None:
    """Entre las proporciones posibles, la primera de 1 o más. Un ADR que vale una fracción de
    acción existe (Takeda, Fresenius: ½) pero es raro; suele delatar que una de las cifras cuenta
    otra clase de acciones (Baidu: la portada da 0,1; el balance, 8, que es la real)."""
    validas = [r for r in ratios if r]
    return next((r for r in validas if r >= 1), validas[0] if validas else None)


def acciones_portada(facts: dict) -> float | None:
    """Acciones en circulación de la portada del último informe (dei), sumando sus clases."""
    node = facts.get("facts", {}).get("dei", {}).get("EntityCommonStockSharesOutstanding")
    fs = (node or {}).get("units", {}).get("shares", [])
    if not fs:
        return None
    ultimo = max(f["end"] for f in fs)
    del_ultimo = [f for f in fs if f["end"] == ultimo]
    presentado = max(f.get("filed", "") for f in del_ultimo)
    return sum(float(f["val"]) for f in del_ultimo if f.get("filed", "") == presentado) or None


def en_adr(quarters: list[Quarter], ratio: float) -> None:
    if ratio == 1:
        return
    for q in quarters:
        for m in NO_MONETARIAS & q.metrics.keys():
            v = q.metrics[m]
            q.metrics[m] = Value(v.value / ratio, f"{v.tag} ÷ {ratio:g} (por ADR)", True)


def ultimas_acciones(quarters: list[Quarter]) -> float | None:
    """Acciones del balance más reciente, solo si son de hace menos de un año respecto del último
    trimestre: una cifra vieja puede ser de antes de un split o de un cambio en la proporción del
    ADR (Baidu pasó de 1 acción = 10 ADR a 1 ADR = 8 acciones en 2021)."""
    if not quarters:
        return None
    limite = quarters[-1].end
    for q in reversed(quarters):
        if (limite - q.end).days > 400:
            return None
        for m in ("shares_outstanding", "diluted_shares"):
            if m in q.metrics and q.metrics[m].value > 0:
                return q.metrics[m].value
    return None


# --- carga ----------------------------------------------------------------------------------
_yahoo: Yahoo | None = None


def yahoo() -> Yahoo:
    global _yahoo
    if _yahoo is None:
        _yahoo = Yahoo()
    return _yahoo


def cargar(con: sqlite3.Connection, client: SecClient, c: dict, refresh: bool = False, facts: dict | None = None):
    """Trimestres en dólares y acciones en ADR de una extranjera, guardados en la base."""
    con.executescript(SCHEMA)
    facts = facts or client.company_facts(c["cik"], refresh)
    tax, moneda = taxonomia_y_moneda(facts)
    quarters = build_quarters(facts, taxonomia=tax, moneda=moneda, forms=FORMULARIOS, completar=True)
    if not quarters:
        raise ExtranjeraError(f"sin cifras reconocibles ({tax}, {moneda})")
    # Dos cifras de acciones de la SEC (portada del informe y balance): sirve la primera que encaje
    # con una proporción de ADR habitual (p. ej. Rio Tinto da en la portada solo las de su plc).
    candidatas = [a for a in (acciones_portada(facts), ultimas_acciones(quarters)) if a]
    acc_y = yahoo().acciones_adr(c["ticker"])
    ratio = elegir_ratio([ratio_adr(a, acc_y) for a in candidatas]) if acc_y else None
    if ratio is None:
        raise ExtranjeraError(f"no se pudo saber cuántas acciones representa cada ADR "
                              f"(SEC {', '.join(f'{a:,.0f}' for a in candidatas) or '—'}; Yahoo {acc_y or 0:,.0f})")
    a_dolares(quarters, tasas(con, yahoo(), moneda), moneda)
    en_adr(quarters, ratio)
    issues = validate(quarters)
    if moneda != "USD" or ratio != 1:
        issues.append(f"Cifras de {tax} en {moneda} pasadas a USD; {ratio:g} acciones locales por ADR")
    db.save_company(con, c, quarters, issues)
    with con:
        con.execute("INSERT OR REPLACE INTO extranjeras VALUES (?,?,?,?,?)",
                    (c["ticker"], tax, moneda, ratio, db.now()))
    return quarters, issues


def main(argv: list[str] | None = None) -> int:
    from . import ejecutar, universo
    ap = argparse.ArgumentParser(description="Carga de empresas extranjeras (20-F / 40-F)")
    ap.add_argument("--tickers", required=True)
    ap.add_argument("--db", type=Path, default=DATA / "ancla.db")
    args = ap.parse_args(argv)
    sys.stdout.reconfigure(encoding="utf-8")
    client = SecClient(DATA / "raw")
    con = db.connect(args.db)
    return ejecutar.cargar_lista(con, client, universo.by_tickers(client, args.tickers.split(",")), db_path=args.db)


if __name__ == "__main__":
    raise SystemExit(main())
