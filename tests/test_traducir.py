import unittest

from ingesta import traducir


class TraductorFalso:
    """Sustituye al modelo: antepone «ES:» y recuerda qué se le pidió."""
    def __init__(self):
        self.pedidos = []

    def traducir(self, textos):
        self.pedidos.extend(textos)
        return [f"es: {t}" for t in textos]


class TraducirPerfil(unittest.TestCase):
    def perfil(self):
        return {
            "actividad": {"texto": "The company makes phones.", "idioma": "en", "fuente": "x", "fecha": "2026-01-01"},
            "ingresos": {"regiones": [{"nombre": "Estados Unidos", "valor": 1}, {"nombre": "China And Hong Kong", "valor": 2}]},
            "ingresosHistoria": {"productos": [{"anio": "2025", "partes": [{"nombre": "Services", "valor": 3}]}]},
        }

    def test_traduce_descripcion_y_nombres_en_ingles(self):
        t = TraductorFalso()
        d = traducir.traducir_perfil(t, self.perfil())
        self.assertEqual(d["actividad"]["texto"], "es: The company makes phones.")
        self.assertEqual(d["actividad"]["original"], "The company makes phones.")
        self.assertEqual(d["actividad"]["traduccion"], "automática")
        nombres = [p["nombre"] for p in d["ingresos"]["regiones"]]
        self.assertEqual(nombres, ["Estados Unidos", "Es: China And Hong Kong"])  # lo ya en español no se toca
        self.assertEqual(d["ingresosHistoria"]["productos"][0]["partes"][0]["original"], "Services")
        self.assertNotIn("Estados Unidos", t.pedidos)
        self.assertFalse(traducir.necesita(d))

    def test_no_traduce_dos_veces(self):
        t = TraductorFalso()
        d = traducir.traducir_perfil(t, self.perfil())
        n = len(t.pedidos)
        traducir.traducir_perfil(t, d)
        self.assertEqual(len(t.pedidos), n)

    def test_frases(self):
        self.assertEqual(traducir.FRASES.split("One. Two (x). \"Three\" ok"), ["One.", "Two (x).", "\"Three\" ok"])


if __name__ == "__main__":
    unittest.main()
