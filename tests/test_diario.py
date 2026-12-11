import sqlite3
import unittest
from datetime import date

from ingesta.diario import VENTANA_INICIAL, dias_pendientes, rango_precios
from ingesta.universo import faltan


class DiasPendientesTest(unittest.TestCase):
    def test_desde_el_dia_siguiente_al_ultimo_y_sin_fines_de_semana(self):
        # Último revisado: jueves 3; hoy: martes 8 → viernes 4, lunes 7 y martes 8 (sábado 5 y domingo 6 no).
        self.assertEqual(dias_pendientes("2026-12-03", date(2026, 12, 8)),
                         [date(2026, 12, 4), date(2026, 12, 7), date(2026, 12, 8)])

    def test_al_dia_no_hay_nada_pendiente(self):
        self.assertEqual(dias_pendientes("2026-12-09", date(2026, 12, 9)), [])

    def test_sin_registro_mira_los_ultimos_dias(self):
        dias = dias_pendientes(None, date(2026, 12, 9))
        self.assertTrue(dias)
        self.assertGreaterEqual(dias[0], date(2026, 12, 9 - VENTANA_INICIAL))
        self.assertTrue(all(d.weekday() < 5 for d in dias))

    def test_desde_manda_sobre_el_registro(self):
        self.assertEqual(dias_pendientes("2026-12-08", date(2026, 12, 10), desde=date(2026, 12, 7)),
                         [date(2026, 12, 7), date(2026, 12, 8), date(2026, 12, 9), date(2026, 12, 10)])


class RangoPreciosTest(unittest.TestCase):
    def test_segun_los_dias_sin_actualizar(self):
        hoy = date(2026, 12, 10)
        self.assertEqual(rango_precios("2026-12-09", hoy), "5d")
        self.assertEqual(rango_precios("2026-12-05", hoy), "1mo")   # fin de semana largo con retraso
        self.assertEqual(rango_precios("2026-11-06", hoy), "3mo")   # más de un mes sin actualizar
        self.assertEqual(rango_precios("2026-03-01", hoy), "1y")
        self.assertEqual(rango_precios("2020-01-01", hoy), "10y")
        self.assertEqual(rango_precios(None, hoy), "10y")


class FaltanTest(unittest.TestCase):
    def test_solo_las_que_no_estan_en_la_tabla(self):
        con = sqlite3.connect(":memory:")
        con.execute("CREATE TABLE quotes (ticker TEXT)")
        con.execute("INSERT INTO quotes VALUES ('AAPL')")
        lista = [{"ticker": "AAPL"}, {"ticker": "SQM"}]
        self.assertEqual(faltan(con, lista, "quotes"), [{"ticker": "SQM"}])

    def test_sin_tabla_faltan_todas(self):
        con = sqlite3.connect(":memory:")
        lista = [{"ticker": "AAPL"}]
        self.assertEqual(faltan(con, lista, "perfiles"), lista)


if __name__ == "__main__":
    unittest.main()
