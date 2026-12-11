import io
import json
import unittest
from unittest import mock

from ingesta import precios


def respuesta(doc):
    r = io.BytesIO(json.dumps(doc).encode())
    r.__enter__ = lambda s=r: s
    r.__exit__ = lambda *a: None
    return r


DOC = {"chart": {"result": [{"meta": {"regularMarketPrice": 10.0, "regularMarketTime": 1765400000},
                             "timestamp": [1765400000], "indicators": {"quote": [{"close": [10.0]}]}}]}}


class RedTest(unittest.TestCase):
    def setUp(self):
        self.prov = precios.YahooPrices()
        self.prov.MIN_INTERVAL = 0

    @mock.patch("ingesta.precios.time.sleep")
    def test_reintenta_si_se_corta_la_conexion(self, _):
        with mock.patch("urllib.request.urlopen", side_effect=[TimeoutError("lento"), respuesta(DOC)]):
            serie, quote = self.prov.history("AAPL", "5d")
        self.assertEqual(quote["price"], 10.0)
        self.assertEqual(len(serie), 1)

    @mock.patch("ingesta.precios.time.sleep")
    def test_si_sigue_fallando_es_error_de_precio_no_caida(self, _):
        with mock.patch("urllib.request.urlopen", side_effect=ConnectionResetError("cortada")):
            with self.assertRaises(precios.PriceError):
                self.prov.history("AAPL", "5d")


if __name__ == "__main__":
    unittest.main()
