import unittest

from ingesta.ampliar_universo import candidatas, construir, sector_por_sic, tipo_de_reporte


class SectorTest(unittest.TestCase):
    def test_codigos_conocidos(self):
        self.assertEqual(sector_por_sic(3674), "Information Technology")   # semiconductores
        self.assertEqual(sector_por_sic(7372), "Information Technology")   # software
        self.assertEqual(sector_por_sic(2834), "Health Care")              # farmacéuticas
        self.assertEqual(sector_por_sic(3841), "Health Care")              # instrumental médico
        self.assertEqual(sector_por_sic(6022), "Financials")               # bancos
        self.assertEqual(sector_por_sic(6798), "Real Estate")              # REIT
        self.assertEqual(sector_por_sic(1311), "Energy")                   # petróleo y gas
        self.assertEqual(sector_por_sic(4911), "Utilities")
        self.assertEqual(sector_por_sic(4813), "Communication Services")
        self.assertEqual(sector_por_sic(2086), "Consumer Staples")         # bebidas
        self.assertEqual(sector_por_sic(5812), "Consumer Discretionary")   # restaurantes
        self.assertEqual(sector_por_sic(3711), "Consumer Discretionary")   # automóviles
        self.assertEqual(sector_por_sic(3721), "Industrials")              # aeronaves
        self.assertEqual(sector_por_sic(1040), "Materials")                # oro
        self.assertIsNone(sector_por_sic(None))


class ReporteTest(unittest.TestCase):
    def test_el_mas_reciente_manda(self):
        self.assertEqual(tipo_de_reporte(["8-K", "10-Q", "20-F"]), "10-K")
        self.assertEqual(tipo_de_reporte(["6-K", "20-F"]), "20-F")
        self.assertEqual(tipo_de_reporte(["6-K", "40-F"]), "40-F")
        self.assertIsNone(tipo_de_reporte(["N-CSR", "485BPOS"]))


class CandidatasTest(unittest.TestCase):
    def test_solo_acciones_comunes_de_nyse_y_nasdaq_una_por_empresa(self):
        listado = {"fields": ["cik", "name", "ticker", "exchange"], "data": [
            [1, "Berkshire", "BRK-B", "NYSE"], [1, "Berkshire", "BRK-A", "NYSE"],
            [2, "Algo SPAC", "ALGOU", "Nasdaq"], [2, "Algo SPAC", "ALGOW", "Nasdaq"],
            [3, "Preferente", "XYZ-PA", "NYSE"], [4, "Chica", "CHIC", "OTC"],
            [5, "Bien", "BIEN", "Nasdaq"],
        ]}
        self.assertEqual([c["ticker"] for c in candidatas(listado)], ["BRK-B", "BIEN"])


class ConstruirTest(unittest.TestCase):
    def test_conserva_las_de_siempre_y_filtra_las_nuevas(self):
        actual = [{"ticker": "AAPL", "name": "Apple", "sector": "Information Technology", "cik": 10, "indice": "S&P 500"}]
        cands = [{"ticker": "AAPL", "name": "Apple", "cik": 10, "bolsa": "Nasdaq"},
                 {"ticker": "NUEV", "name": "Nueva Corp", "cik": 20, "bolsa": "NYSE"},
                 {"ticker": "SPAC", "name": "Futuro Acquisition Corp", "cik": 30, "bolsa": "Nasdaq"},
                 {"ticker": "FOND", "name": "Fondo", "cik": 40, "bolsa": "NYSE"},
                 {"ticker": "ADR", "name": "Extranjera", "cik": 50, "bolsa": "NYSE"}]
        res = {20: {"sic": 7372, "reporte": "10-K"}, 30: {"sic": 6770, "reporte": "10-K"},
               40: {"sic": None, "reporte": None}, 50: {"sic": 2834, "reporte": "20-F"}}
        universo, fuera = construir(actual, cands, res)
        self.assertEqual(universo[0], actual[0])
        self.assertEqual([c["ticker"] for c in universo], ["AAPL", "ADR", "NUEV"])
        self.assertEqual(universo[2]["sector"], "Information Technology")
        self.assertEqual(universo[2]["indice"], "NYSE")
        self.assertEqual(universo[1]["reporte"], "20-F")
        self.assertEqual(fuera, {"sin_reporte": 1, "fondos_spac": 1})


if __name__ == "__main__":
    unittest.main()
