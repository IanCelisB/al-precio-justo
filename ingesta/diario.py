"""Carga diaria: parte de la base ya cargada y solo agrega lo nuevo.

La carga general (`ejecutar --todas`, `precios --todas`, `perfil --todas`) arma la base desde cero y
se lanza a mano. Esta, en cambio, corre cada día hábil sobre la base guardada:

1. Reportes nuevos: recorre el índice diario de EDGAR desde el último día revisado y recarga solo
   las empresas del universo que presentaron un 10-Q / 10-K (o una enmienda) y las extranjeras que
   presentaron un 20-F, 40-F o 6-K.
2. Empresas nuevas en la lista (ingesta/universo.json): las carga completas.
3. Precios: los de los últimos 5 días para todas (más, si la base lleva días sin actualizarse, para
   no dejar huecos), y 10 años para las que aún no tenían.
4. Tipos de cambio del día.
5. Perfiles de las empresas que aún no lo tienen.
6. Estimaciones de analistas (PER forward), renovadas cada pocos días.
7. Relectura gradual: si la lectura de los reportes ganó cifras nuevas (metricas.VERSION_LECTURA),
   relee hasta RELEER_POR_DIA empresas por día (y no más de RELEER_MINUTOS) hasta ponerlas al día.
8. Traducción al español de los perfiles nuevos o pendientes (ingesta/traducir.py, sin conexión).

Uso:
    py -m ingesta.diario                      # desde el último día revisado
    py -m ingesta.diario --desde 2026-12-01   # vuelve a mirar desde una fecha
"""
from __future__ import annotations

import argparse
import sys
import time
import traceback
from datetime import date, timedelta
from pathlib import Path

from . import db, divisas, ejecutar, estimaciones, perfil, precios, traducir, universo
from .actualizar import SCHEMA as SCHEMA_ESTADO, guardar_estado, indice_del_dia, leer_estado
from .metricas import FORMS, FORMS_EXTRANJERAS
from .sec import SecClient, SecError

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data"
CLAVE = "diario_indice_ultimo_dia"
# Sin registro de la última vez (base recién creada): se miran los últimos días por si acaso.
RELEER_POR_DIA = 1200   # ~5.200 empresas: unos 4-5 días hábiles para releerlas todas
RELEER_MINUTOS = 75
VENTANA_INICIAL = 7


def dias_pendientes(ultimo: str | None, hoy: date, desde: date | None = None) -> list[date]:
    """Días hábiles del índice de EDGAR por revisar: desde el siguiente al último revisado hasta hoy."""
    dia = desde or (date.fromisoformat(ultimo) + timedelta(days=1) if ultimo else hoy - timedelta(days=VENTANA_INICIAL))
    out = []
    while dia <= hoy:
        if dia.weekday() < 5:
            out.append(dia)
        dia += timedelta(days=1)
    return out


def rango_precios(ultimo_cierre: str | None, hoy: date) -> str:
    """Cuánto historial de precios pedir para no dejar huecos si la base lleva días sin actualizarse."""
    if not ultimo_cierre:
        return "10y"
    dias = (hoy - date.fromisoformat(ultimo_cierre)).days
    for limite, rango in ((4, "5d"), (25, "1mo"), (80, "3mo"), (350, "1y")):
        if dias <= limite:
            return rango
    return "10y"


def con_cifras(filas: list[dict], por_cik: dict[int, dict]) -> dict[str, list[dict]]:
    """Presentaciones con cifras de empresas del universo, por ticker: 10-Q / 10-K y, de las
    extranjeras, 20-F / 40-F y 6-K (algunas publican ahí sus cifras semestrales o trimestrales)."""
    out: dict[str, list[dict]] = {}
    for f in filas:
        c = por_cik.get(f["cik"])
        if not c:
            continue
        extranjera = c.get("reporte") in ("20-F", "40-F")
        if f["form"] in FORMS or (extranjera and f["form"] in FORMS_EXTRANJERAS):
            out.setdefault(c["ticker"], []).append(f)
    return out


def reportes_nuevos(con, client: SecClient, empresas: list[dict], desde: date | None = None) -> dict:
    """Recarga las empresas con reportes nuevos, día por día, y deja anotado hasta dónde llegó."""
    por_cik = {}
    for c in empresas:
        for k in universo.PREDECESSOR_CIKS.get(c["ticker"], []) + [c["cik"]]:
            por_cik[k] = c
    hoy = date.today()
    r = {"dias": 0, "empresas": 0, "error": 0}
    for dia in dias_pendientes(leer_estado(con, CLAVE), hoy, desde):
        filas = indice_del_dia(client, dia)
        if filas is None:
            if dia >= hoy - timedelta(days=1):
                break  # el índice de hoy (o de anoche) aún no está publicado: se mira la próxima vez
            filas = []  # festivo: no hubo índice
        grupos = con_cifras(filas, por_cik)
        print(f"{dia}: {sum(len(v) for v in grupos.values())} reportes de {len(grupos)} empresas del universo", flush=True)
        for t, fs in sorted(grupos.items()):
            try:
                ejecutar.cargar(con, client, por_cik[fs[0]["cik"]], refresh=True)
                r["empresas"] += 1
                print(f"  {t:<7} {', '.join(f['form'] for f in fs)}")
            except (SecError, ValueError, KeyError) as e:  # una empresa con problemas no detiene a las demás
                r["error"] += 1
                print(f"  {t:<7} ERROR: {e}")
        guardar_estado(con, CLAVE, dia.isoformat())
        r["dias"] += 1
    return r


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="Carga diaria: solo lo nuevo sobre la base ya cargada")
    ap.add_argument("--desde", type=date.fromisoformat, help="Primer día del índice de EDGAR a revisar (AAAA-MM-DD)")
    ap.add_argument("--db", type=Path, default=DATA / "ancla.db")
    args = ap.parse_args(argv)
    sys.stdout.reconfigure(encoding="utf-8")

    client = SecClient(DATA / "raw")
    con = db.connect(args.db)
    con.executescript(SCHEMA_ESTADO)
    empresas = universo.lista(client)
    t0 = time.monotonic()

    print("== 1. Reportes nuevos (índice diario de EDGAR)", flush=True)
    try:
        r = reportes_nuevos(con, client, empresas, args.desde)
        print(f"{r['dias']} días revisados: {r['empresas']} empresas actualizadas, {r['error']} con error.\n", flush=True)
    except SecError as e:  # sin índice de la SEC igual se actualizan precios y lo demás; se reintenta mañana
        r = {"dias": 0, "empresas": 0, "error": 1}
        print(f"  ⚠ No se pudo leer el índice de EDGAR ({e}); se reintenta en la próxima carga.\n", flush=True)

    fallos: list[str] = []

    def paso(titulo: str, fn) -> None:
        """Cada paso por separado: si uno se cae (red, Yahoo, Wikidata…), los demás igual se hacen."""
        print(f"\n== {titulo}", flush=True)
        try:
            fn()
        except Exception:  # noqa: BLE001 — se informa y se sigue; se reintenta en la próxima carga
            fallos.append(titulo)
            print(f"  ✗ Falló «{titulo}»; se sigue con lo demás y se reintenta en la próxima carga:", flush=True)
            traceback.print_exc(file=sys.stdout)

    def empresas_nuevas() -> None:
        nuevas = universo.faltan(con, empresas, "companies")
        print(f"{len(nuevas)} empresas sin datos todavía.", flush=True)
        if nuevas:
            ejecutar.cargar_lista(con, client, nuevas, db_path=args.db)

    def releer() -> None:
        viejas = db.leidas_antes(con)
        pendientes = [c for c in empresas if c["ticker"] in viejas][:RELEER_POR_DIA]
        print(f"{len(viejas)} empresas leídas con una versión anterior; hoy se releen hasta {len(pendientes)}.", flush=True)
        inicio, hechas, errores = time.monotonic(), 0, 0
        for c in pendientes:
            if time.monotonic() - inicio > RELEER_MINUTOS * 60:
                print("  Tiempo del día agotado; se sigue mañana.", flush=True)
                break
            try:
                ejecutar.cargar(con, client, c)
                hechas += 1
            except (SecError, ValueError, KeyError) as e:
                errores += 1
                print(f"  {c['ticker']}: {e}", flush=True)
        print(f"  {hechas} releídas, {errores} con error, en {time.monotonic() - inicio:.0f} s.", flush=True)

    def precios_del_dia() -> None:
        precios.main(["--pendientes", "--rango", "10y", "--db", str(args.db)])
        con.executescript(precios.SCHEMA)
        ultimo = con.execute("SELECT MAX(day) FROM prices_daily WHERE ticker = 'SPY'").fetchone()[0]
        rango = rango_precios(ultimo, date.today())
        print(f"Último cierre guardado: {ultimo or '—'} → se piden los precios de {rango}.", flush=True)
        precios.main(["--todas", "--rango", rango, "--db", str(args.db)])

    paso("2. Empresas nuevas en la lista", empresas_nuevas)
    paso("3. Precios", precios_del_dia)
    paso("4. Tipos de cambio", lambda: divisas.main(["--db", str(args.db)]))
    paso("5. Perfiles que faltan", lambda: perfil.main(["--pendientes", "--db", str(args.db)]))
    paso("6. Estimaciones de analistas (PER forward)",
         lambda: estimaciones.main(["--pendientes", "--db", str(args.db)]))
    paso("7. Relectura con las cifras nuevas", releer)
    paso("8. Traducción de los perfiles", lambda: traducir.main(["--pendientes", "--minutos", "30", "--db", str(args.db)]))
    if fallos:
        print(f"\n⚠ Pasos con fallo: {', '.join(fallos)}.")

    print(f"\nCarga diaria terminada en {time.monotonic() - t0:.0f} s.")
    return 0 if not r["error"] and not fallos else 1


if __name__ == "__main__":
    raise SystemExit(main())
