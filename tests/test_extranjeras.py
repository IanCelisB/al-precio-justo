import unittest
from datetime import date

from ingesta.extranjeras import acciones_portada, elegir_ratio, ratio_adr, taxonomia_y_moneda, tasa_en
from ingesta.metricas import FORMS_EXTRANJERAS, build_quarters, repartir


def hecho(start, end, val, form="20-F", filed="2025-04-01"):
    return {"start": start, "end": end, "val": val, "form": form, "filed": filed}


class RepartirTest(unittest.TestCase):
    def test_solo_anual_se_reparte_en_cuatro(self):
        r = repartir([hecho("2024-01-01", "2024-12-31", 400.0)], {})
        self.assertEqual(sorted(r), [date(2024, 3, 31), date(2024, 6, 30), date(2024, 9, 30), date(2024, 12, 31)])
        self.assertTrue(all(v == (100.0, True) for v in r.values()))

    def test_con_semestre_cada_mitad_por_separado(self):
        facts = [hecho("2024-01-01", "2024-12-31", 400.0), hecho("2024-01-01", "2024-06-30", 100.0, "6-K")]
        r = repartir(facts, {})
        self.assertEqual(r[date(2024, 3, 31)][0], 50.0)
        self.assertEqual(r[date(2024, 6, 30)][0], 50.0)
        self.assertEqual(r[date(2024, 9, 30)][0], 150.0)
        self.assertEqual(r[date(2024, 12, 31)][0], 150.0)

    def test_respeta_los_trimestres_que_ya_hay_y_cuadra_el_anio(self):
        facts = [hecho("2024-01-01", "2024-12-31", 400.0)]
        r = repartir(facts, {date(2024, 3, 31): (40.0, False)})
        self.assertEqual(r[date(2024, 3, 31)], (40.0, False))
        self.assertAlmostEqual(sum(v for v, _ in r.values()), 400.0)

    def test_cierre_fiscal_en_marzo(self):
        r = repartir([hecho("2024-04-01", "2025-03-31", 4.0)], {})
        self.assertEqual(sorted(r)[0], date(2024, 6, 30))
        self.assertEqual(sorted(r)[-1], date(2025, 3, 31))


class BuildQuartersIfrsTest(unittest.TestCase):
    def test_ifrs_en_euros_con_saldos_arrastrados(self):
        facts = {"facts": {"ifrs-full": {
            "Revenue": {"units": {"EUR": [hecho("2024-01-01", "2024-12-31", 800.0)]}},
            "ProfitLoss": {"units": {"EUR": [hecho("2024-01-01", "2024-12-31", 80.0)]}},
            "CashAndCashEquivalents": {"units": {"EUR": [{"end": "2023-12-31", "val": 50.0, "form": "20-F",
                                                         "filed": "2024-04-01"}]}},
        }}}
        qs = build_quarters(facts, taxonomia="ifrs-full", moneda="EUR", forms=FORMS_EXTRANJERAS, completar=True)
        self.assertEqual(len(qs), 4)
        self.assertEqual(qs[0].metrics["revenue"].value, 200.0)
        self.assertEqual(qs[0].metrics["cash"].value, 50.0)   # saldo del cierre anterior


class AdrTest(unittest.TestCase):
    def test_proporciones_habituales(self):
        self.assertEqual(ratio_adr(25_930_000_000, 5_186_000_000), 5)      # TSMC
        self.assertEqual(ratio_adr(19_200_000_000, 2_489_000_000), 8)      # Alibaba
        self.assertEqual(ratio_adr(2_451_000_000, 2_153_000_000), 1)       # Unilever (recompras)
        self.assertIsNone(ratio_adr(1_858_000_000, 2_489_000_000))         # no encaja: mejor no publicar

    def test_fraccion_solo_si_no_hay_otra(self):
        self.assertEqual(elegir_ratio([0.1, 8]), 8)        # Baidu
        self.assertEqual(elegir_ratio([0.5, 0.5]), 0.5)    # Takeda
        self.assertEqual(elegir_ratio([None, 2]), 2)
        self.assertIsNone(elegir_ratio([None, None]))

    def test_portada_suma_clases(self):
        facts = {"facts": {"dei": {"EntityCommonStockSharesOutstanding": {"units": {"shares": [
            {"end": "2025-01-31", "val": 100.0, "filed": "2025-03-01"},
            {"end": "2025-01-31", "val": 30.0, "filed": "2025-03-01"},
            {"end": "2024-01-31", "val": 90.0, "filed": "2024-03-01"}]}}}}}
        self.assertEqual(acciones_portada(facts), 130.0)


class MonedaTest(unittest.TestCase):
    def test_conversion_de_conveniencia_no_engana(self):
        # Último año en TWD y en USD (conversión de conveniencia): gana TWD, que tiene más historia.
        twd = [hecho(f"{y}-01-01", f"{y}-12-31", 1.0) for y in (2022, 2023, 2024)]
        facts = {"facts": {"ifrs-full": {"ProfitLoss": {"units": {
            "USD": [hecho("2024-01-01", "2024-12-31", 1.0)], "TWD": twd}}}}}
        self.assertEqual(taxonomia_y_moneda(facts), ("ifrs-full", "TWD"))

    def test_tasa_del_mes_o_la_anterior(self):
        serie = {"2024-01": 30.0, "2024-03": 32.0}
        self.assertEqual(tasa_en(serie, date(2024, 3, 31)), 32.0)
        self.assertEqual(tasa_en(serie, date(2024, 2, 29)), 30.0)


if __name__ == "__main__":
    unittest.main()
