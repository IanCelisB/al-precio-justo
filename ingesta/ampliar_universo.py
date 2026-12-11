"""Amplía ingesta/universo.json a todas las empresas que cotizan en NYSE y Nasdaq.

Fuentes (SEC, requiere SEC_USER_AGENT con nombre y email):
  - www.sec.gov/files/company_tickers_exchange.json: ticker, CIK y bolsa de cada empresa registrada.
  - data.sec.gov/submissions/CIK….json: código SIC (para el sector) y qué reporte presenta
    (10-K: estadounidense; 20-F / 40-F: extranjera, se leen en otra fase).

Conserva tal cual las empresas que ya estaban (con su sector e índice revisados) y agrega las
nuevas con indice = "NYSE" o "Nasdaq". Deja fuera warrants, units, derechos, acciones preferentes,
SPAC (SIC 6770) y fondos o fideicomisos sin actividad propia.

    py -m ingesta.ampliar_universo              # escribe ingesta/universo.json
    py -m ingesta.ampliar_universo --prueba     # solo cuenta, no escribe
"""
from __future__ import annotations

import argparse
import json
import re
import sys
import time
from pathlib import Path

from .sec import SecClient, SecError
from .universo import ARCHIVO

BOLSAS = {"NYSE": "NYSE", "Nasdaq": "Nasdaq"}
RAW = Path(__file__).resolve().parent.parent / "data" / "raw"
CACHE_SIC = RAW / "submissions_resumen.json"

# Acciones comunes: letras y, como mucho, una clase (BRK-B, BF-B). Fuera: AAPLW, XYZU, ABC-WT, ABC-PA…
TICKER_COMUN = re.compile(r"^[A-Z]{1,5}(-[A-Z])?$")
# Nasdaq usa una quinta letra para lo que no es la acción común: W warrant, U unit, R derecho, …
QUINTA_LETRA_NO_COMUN = set("WURPZ")
# Fideicomisos y fondos: no tienen resultados propios que valorar.
SIC_FUERA = {6770, 6221, 6189, 6792, 6795}  # SPAC, materias primas, emisores de ABS, regalías, patentes
# Cotizan, pero la SEC no tiene sus datos XBRL (companyfacts responde 404): filiales que solo emiten
# deuda y fideicomisos de regalías.
SIN_DATOS_SEC = {"ENO", "VOC"}
NOMBRE_FUERA = re.compile(r"\b(TRUST UNITS?|ETF|FUND|ACQUISITION CORP|ROYALTY TRUST)\b", re.I)


BDC = re.compile(r"\b(BDC|CAPITAL|FINANC|LENDING|CREDIT|INVESTMENT)", re.I)


def sector_de(sic: int | None, nombre: str) -> str | None:
    """Sector por SIC; sin SIC, las sociedades de crédito (BDC) van a Financials."""
    return sector_por_sic(sic) or ("Financials" if not sic and BDC.search(nombre) else None)


def sector_por_sic(sic: int | None) -> str | None:
    """Código SIC de la SEC → sector al estilo GICS (los nombres que ya usa el universo)."""
    if not sic:
        return None
    s = int(sic)
    tablas = [
        # Excepciones antes de los rangos amplios.
        ((2833, 2836), "Health Care"), ((3841, 3851), "Health Care"), ((5047, 5047), "Health Care"),
        ((5122, 5122), "Health Care"), ((8000, 8099), "Health Care"), ((8731, 8731), "Health Care"),
        ((2840, 2844), "Consumer Staples"), ((2000, 2199), "Consumer Staples"), ((5140, 5199), "Consumer Staples"),
        ((5400, 5499), "Consumer Staples"), ((5912, 5912), "Consumer Staples"),
        ((1300, 1399), "Energy"), ((2900, 2999), "Energy"), ((4610, 4619), "Energy"), ((5171, 5172), "Energy"),
        ((1000, 1099), "Materials"), ((1400, 1499), "Materials"), ((2400, 2499), "Materials"),
        ((2600, 2699), "Materials"), ((2800, 2829), "Materials"), ((2850, 2899), "Materials"),
        ((3200, 3299), "Materials"), ((3300, 3399), "Materials"), ((1200, 1299), "Materials"),
        ((3570, 3579), "Information Technology"), ((3600, 3699), "Information Technology"),
        ((3820, 3829), "Information Technology"), ((7370, 7379), "Information Technology"),
        ((5045, 5045), "Information Technology"), ((3661, 3669), "Information Technology"),
        ((4800, 4899), "Communication Services"), ((2700, 2799), "Communication Services"),
        ((7810, 7841), "Communication Services"), ((7900, 7999), "Consumer Discretionary"),
        ((4900, 4949), "Utilities"), ((4950, 4999), "Utilities"),
        ((6500, 6553), "Real Estate"), ((6798, 6798), "Real Estate"),
        ((6000, 6799), "Financials"),
        ((3710, 3716), "Consumer Discretionary"), ((3750, 3751), "Consumer Discretionary"),
        ((2200, 2399), "Consumer Discretionary"), ((2500, 2599), "Consumer Discretionary"),
        ((3100, 3199), "Consumer Discretionary"), ((3630, 3652), "Consumer Discretionary"),
        ((3900, 3949), "Consumer Discretionary"), ((5000, 5099), "Industrials"),
        ((5200, 5399), "Consumer Discretionary"), ((5500, 5999), "Consumer Discretionary"),
        ((7000, 7099), "Consumer Discretionary"), ((8200, 8299), "Consumer Discretionary"),
        ((7200, 7299), "Consumer Discretionary"), ((5800, 5899), "Consumer Discretionary"),
        ((1500, 1799), "Industrials"), ((3400, 3569), "Industrials"), ((3580, 3599), "Industrials"),
        ((3700, 3799), "Industrials"), ((3800, 3899), "Industrials"), ((4000, 4799), "Industrials"),
        ((7300, 7369), "Industrials"), ((7380, 7389), "Industrials"), ((8700, 8799), "Industrials"),
        ((100, 999), "Consumer Staples"),
        ((3011, 3011), "Consumer Discretionary"), ((3021, 3021), "Consumer Discretionary"),
        ((3000, 3099), "Materials"), ((3950, 3999), "Industrials"), ((7500, 7549), "Industrials"),
        ((7600, 7699), "Industrials"), ((8100, 8199), "Industrials"), ((8300, 8399), "Consumer Discretionary"),
    ]
    for (desde, hasta), sector in tablas:
        if desde <= s <= hasta:
            return sector
    return None


def tipo_de_reporte(formas: list[str]) -> str | None:
    """Qué reporte anual presenta la empresa según sus últimas presentaciones."""
    for f in formas:
        if f in ("10-K", "10-Q", "10-K/A", "10-Q/A"):
            return "10-K"
        if f in ("20-F", "20-F/A"):
            return "20-F"
        if f in ("40-F", "40-F/A"):
            return "40-F"
    return None


def candidatas(listado: dict) -> list[dict]:
    """Una fila por empresa (CIK) de NYSE / Nasdaq con su acción común principal."""
    campos = listado["fields"]
    vistas: dict[int, dict] = {}
    for fila in listado["data"]:
        r = dict(zip(campos, fila))
        bolsa = BOLSAS.get(r.get("exchange") or "")
        t = (r.get("ticker") or "").upper()
        if not bolsa or not TICKER_COMUN.match(t):
            continue
        if len(t) == 5 and "-" not in t and t[-1] in QUINTA_LETRA_NO_COMUN:
            continue
        cik = int(r["cik"])
        if cik in vistas:  # el listado de la SEC trae primero la clase principal
            continue
        vistas[cik] = {"ticker": t, "name": r["name"], "cik": cik, "bolsa": bolsa}
    return list(vistas.values())


def resumen_presentaciones(client: SecClient, cik: int) -> dict:
    sub = client.submissions(cik)
    formas = sub.get("filings", {}).get("recent", {}).get("form", [])
    return {"sic": int(sub["sic"]) if str(sub.get("sic") or "").isdigit() else None,
            "sic_desc": sub.get("sicDescription"), "reporte": tipo_de_reporte(formas),
            "nombre": sub.get("name")}


def entra(c: dict, r: dict) -> bool:
    if r.get("reporte") is None:          # no presenta reportes periódicos (fondos, ETF, emisores de deuda)
        return False
    if r.get("sic") in SIC_FUERA or NOMBRE_FUERA.search(c["name"]) or c["ticker"] in SIN_DATOS_SEC:
        return False
    return True


def construir(actual: list[dict], cands: list[dict], resumenes: dict[int, dict]) -> tuple[list[dict], dict]:
    """El universo nuevo: las de siempre intactas + las nuevas que pasan el filtro."""
    ya_t = {c["ticker"] for c in actual}
    ya_cik = {c["cik"] for c in actual}
    nuevas, fuera = [], {"sin_reporte": 0, "fondos_spac": 0}
    for c in cands:
        if c["ticker"] in ya_t or c["cik"] in ya_cik:
            continue
        r = resumenes.get(c["cik"])
        if r is None:
            continue
        if not entra(c, r):
            fuera["sin_reporte" if r.get("reporte") is None else "fondos_spac"] += 1
            continue
        nuevas.append({"ticker": c["ticker"], "name": c["name"], "sector": sector_de(r.get("sic"), c["name"]),
                       "cik": c["cik"], "indice": c["bolsa"], "reporte": r["reporte"]})
    nuevas.sort(key=lambda x: x["name"].lower())
    return actual + nuevas, fuera


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="Amplía el universo a todo NYSE y Nasdaq (SEC)")
    ap.add_argument("--prueba", action="store_true", help="solo contar, no escribir universo.json")
    args = ap.parse_args(argv)

    client = SecClient(RAW)
    listado = client.get_json("https://www.sec.gov/files/company_tickers_exchange.json",
                              "company_tickers_exchange")
    actual = json.loads(ARCHIVO.read_text(encoding="utf-8"))
    cands = candidatas(listado)
    ya = {c["cik"] for c in actual}
    pendientes = [c for c in cands if c["cik"] not in ya]
    print(f"{len(cands)} empresas en NYSE + Nasdaq; {len(pendientes)} no están en el universo.", flush=True)

    # Resumen de presentaciones (SIC y tipo de reporte), guardado para no repetir ~6.000 peticiones.
    resumenes: dict[int, dict] = {}
    if CACHE_SIC.exists():
        resumenes = {int(k): v for k, v in json.loads(CACHE_SIC.read_text(encoding="utf-8")).items()}
    faltan = [c for c in pendientes if c["cik"] not in resumenes]
    t0, errores = time.monotonic(), 0
    for i, c in enumerate(faltan, 1):
        try:
            resumenes[c["cik"]] = resumen_presentaciones(client, c["cik"])
        except SecError as e:
            errores += 1
            if "403" in str(e):
                print(f"✗ {e}", file=sys.stderr)
                break
        if i % 250 == 0 or i == len(faltan):
            CACHE_SIC.write_text(json.dumps(resumenes), encoding="utf-8")
            print(f"  {i}/{len(faltan)} revisadas ({time.monotonic() - t0:.0f} s)", flush=True)

    universo, fuera = construir(actual, cands, resumenes)
    nuevas = universo[len(actual):]
    por = lambda k: {v: sum(1 for x in nuevas if x.get(k) == v) for v in sorted({str(x.get(k)) for x in nuevas})}
    print(f"\nNuevas: {len(nuevas)} (por reporte: {por('reporte')}; por bolsa: {por('indice')}).")
    print(f"Sin sector: {sum(1 for x in nuevas if not x['sector'])}. Fuera: {fuera}. Errores: {errores}.")
    print(f"Universo: {len(actual)} → {len(universo)} empresas.")
    if not args.prueba:
        ARCHIVO.write_text(json.dumps(universo, ensure_ascii=False, indent=0) + "\n", encoding="utf-8")
        print(f"Escrito {ARCHIVO}.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
