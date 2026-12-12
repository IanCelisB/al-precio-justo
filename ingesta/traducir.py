"""Traducción automática al español de los perfiles: «A qué se dedica» (del 10-K, en inglés) y los
nombres de los segmentos de ingresos que vienen en inglés («China And Hong Kong» → «China y Hong Kong»).

Usa Argos Translate (modelo libre inglés→español, ~88 MB) sin conexión, con ctranslate2 y
sentencepiece: sin costo ni límites. El modelo se descarga una vez en data/modelos. Cada texto se
traduce una sola vez: la tabla `traducciones` guarda el original y su traducción.

    py -m pip install ctranslate2 sentencepiece
    py -m ingesta.traducir --pendientes          # perfiles aún sin traducir (hasta --minutos)
    py -m ingesta.traducir --tickers UNH,AAPL
"""
from __future__ import annotations

import argparse
import json
import re
import sqlite3
import sys
import time
import urllib.request
import zipfile
from pathlib import Path

from . import db
from .perfil import NOMBRES, PAISES, SCHEMA as SCHEMA_PERFILES

DATA = Path(__file__).resolve().parent.parent / "data"
MODELOS = DATA / "modelos"
MODELO = MODELOS / "en_es"
URL_MODELO = "https://argos-net.com/v1/translate-en_es-1_0.argosmodel"
UA = "AlPrecioJusto/0.1 (https://github.com/IanCelisB/al-precio-justo)"

SCHEMA = """
CREATE TABLE IF NOT EXISTS traducciones (
    original TEXT PRIMARY KEY,
    es       TEXT NOT NULL
);
"""
# Nombres que la ingesta ya escribe en español: no se traducen.
YA_EN_ESPANOL = set(NOMBRES.values()) | set(PAISES.values())
# Términos que el modelo traduce mal: se reescriben antes de traducir.
GLOSARIO = [(re.compile(r"\bwearables\b", re.I), "wearable devices")]
# Frases: se corta tras . ! ? seguido de espacio y mayúscula, comilla o paréntesis.
FRASES = re.compile(r"(?<=[.!?])\s+(?=[A-Z\"“(])")


def descargar_modelo() -> Path:
    """Descarga y descomprime el modelo si falta. Solo se aceptan rutas dentro de en_es/."""
    if (MODELO / "model" / "model.bin").exists():
        return MODELO
    destino = MODELOS / "descarga" / "translate-en_es-1_0.argosmodel"
    destino.parent.mkdir(parents=True, exist_ok=True)
    if not destino.exists():
        print(f"Descargando el modelo de traducción ({URL_MODELO})…", flush=True)
        req = urllib.request.Request(URL_MODELO, headers={"User-Agent": UA})
        with urllib.request.urlopen(req, timeout=600) as r, open(destino, "wb") as f:
            while bloque := r.read(1 << 20):
                f.write(bloque)
    with zipfile.ZipFile(destino) as z:
        nombres = z.namelist()
        if any(n.startswith("/") or ".." in n or not n.startswith("en_es/") for n in nombres):
            raise ValueError("el archivo del modelo tiene rutas inesperadas")
        z.extractall(MODELOS)
    return MODELO


class Traductor:
    def __init__(self, con: sqlite3.Connection):
        import ctranslate2
        import sentencepiece

        base = descargar_modelo()
        self.sp = sentencepiece.SentencePieceProcessor(model_file=str(base / "sentencepiece.model"))
        self.tr = ctranslate2.Translator(str(base / "model"), device="cpu", intra_threads=4)
        self.con = con
        con.executescript(SCHEMA)

    def _modelo(self, frases: list[str]) -> list[str]:
        if not frases:
            return []
        for patron, reemplazo in GLOSARIO:
            frases = [patron.sub(reemplazo, f) for f in frases]
        r = self.tr.translate_batch([self.sp.encode(f, out_type=str) for f in frases], beam_size=2,
                                    max_decoding_length=400)
        return [self.sp.decode(x.hypotheses[0]) for x in r]

    def traducir(self, textos: list[str]) -> list[str]:
        """Traducción de cada texto (con caché). Los textos largos se traducen frase a frase."""
        guardadas = {}
        for t in set(textos):
            fila = self.con.execute("SELECT es FROM traducciones WHERE original = ?", (t,)).fetchone()
            if fila:
                guardadas[t] = fila[0]
        faltan = [t for t in dict.fromkeys(textos) if t not in guardadas]
        partes = [FRASES.split(t) for t in faltan]
        planas = self._modelo([f for p in partes for f in p])
        k = 0
        with self.con:
            for t, p in zip(faltan, partes):
                es = " ".join(planas[k:k + len(p)])
                k += len(p)
                guardadas[t] = es
                self.con.execute("INSERT OR REPLACE INTO traducciones VALUES (?,?)", (t, es))
        return [guardadas[t] for t in textos]


def _nombres(datos: dict) -> list[dict]:
    """Partes de ingresos (dicts con «nombre») del último año y de la historia."""
    out = []
    for lista in (datos.get("ingresos") or {}).values():
        out.extend(p for p in lista if isinstance(p, dict) and "nombre" in p)
    for anios in (datos.get("ingresosHistoria") or {}).values():
        for a in anios:
            out.extend(p for p in (a.get("partes") or []) if isinstance(p, dict) and "nombre" in p)
    return out


def necesita(datos: dict) -> bool:
    return not datos.get("traducido")


def traducir_perfil(t: Traductor, datos: dict) -> dict:
    """Perfil con la descripción y los nombres en español (el original queda en «original»)."""
    act = datos.get("actividad")
    if act and act.get("idioma") == "en" and act.get("texto"):
        act["original"] = act["texto"]
        act["texto"] = t.traducir([act["texto"]])[0]
        act["idioma"] = "es"
        act["traduccion"] = "automática"
    partes = [p for p in _nombres(datos) if p["nombre"] not in YA_EN_ESPANOL and not p.get("original")]
    if partes:
        for p, es in zip(partes, t.traducir([p["nombre"] for p in partes])):
            es = es[:1].upper() + es[1:] if es else es
            if es and es != p["nombre"]:
                p["original"], p["nombre"] = p["nombre"], es
    datos["traducido"] = 1
    return datos


def traducir_pendientes(con: sqlite3.Connection, tickers: list[str] | None = None, minutos: float = 30) -> tuple[int, int]:
    """Traduce los perfiles pendientes hasta agotar `minutos`. Devuelve (traducidos, pendientes que quedan)."""
    con.executescript(SCHEMA_PERFILES)
    filas = con.execute("SELECT ticker, datos FROM perfiles" + (
        f" WHERE ticker IN ({','.join('?' * len(tickers))})" if tickers else ""), tickers or []).fetchall()
    pendientes = [(tk, json.loads(d)) for tk, d in filas]
    pendientes = [(tk, d) for tk, d in pendientes if tickers or necesita(d)]
    if not pendientes:
        return 0, 0
    t = Traductor(con)
    inicio, hechos = time.monotonic(), 0
    for tk, datos in pendientes:
        if time.monotonic() - inicio > minutos * 60:
            break
        nuevo = traducir_perfil(t, datos)
        with con:
            con.execute("UPDATE perfiles SET datos = ? WHERE ticker = ?", (json.dumps(nuevo, ensure_ascii=False), tk))
        hechos += 1
        if hechos % 200 == 0:
            print(f"  {hechos}/{len(pendientes)} perfiles traducidos ({time.monotonic() - inicio:.0f} s)", flush=True)
    return hechos, len(pendientes) - hechos


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="Traduce al español la descripción y los segmentos de los perfiles")
    g = ap.add_mutually_exclusive_group(required=True)
    g.add_argument("--tickers", help="Lista separada por comas (se vuelven a traducir)")
    g.add_argument("--pendientes", action="store_true", help="Perfiles aún sin traducir")
    ap.add_argument("--minutos", type=float, default=30, help="Tiempo máximo (el resto sigue en la próxima carga)")
    ap.add_argument("--db", type=Path, default=DATA / "ancla.db")
    args = ap.parse_args(argv)
    sys.stdout.reconfigure(encoding="utf-8")
    try:
        import ctranslate2  # noqa: F401
        import sentencepiece  # noqa: F401
    except ImportError:
        print("Falta el traductor: py -m pip install ctranslate2 sentencepiece. No se traduce nada.")
        return 1
    con = db.connect(args.db)
    tickers = [x.strip().upper() for x in args.tickers.split(",")] if args.tickers else None
    hechos, quedan = traducir_pendientes(con, tickers, args.minutos)
    print(f"Traducción: {hechos} perfiles traducidos; quedan {quedan} para la próxima carga.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
