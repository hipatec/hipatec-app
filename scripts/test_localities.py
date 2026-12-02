import importlib.util, json, pathlib, unittest, hashlib, collections, zipfile
ROOT = pathlib.Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('generator', ROOT / 'scripts/generate-localities.py')
generator = importlib.util.module_from_spec(spec); spec.loader.exec_module(generator)

class LocalitiesTest(unittest.TestCase):
    def test_unicode_and_controls(self):
        self.assertEqual(generator.name('  Montréal '), 'Montréal')
        for value in ['a'*101, 'A\x00B', 'A\nB', 'A\u202eB', '']:
            self.assertIsNone(generator.name(value))
        self.assertEqual(generator.name('é'*100), 'é'*100)
    def test_assets_coverage_sizes_and_real_countries(self):
        root = ROOT / 'src/assets/localidades'
        countries = json.loads((root/'countries.json').read_text())
        self.assertEqual(len(countries), 252)
        sizes = [p.stat().st_size for p in root.rglob('*.json') if p.name != 'manifest.json']
        manifest = json.loads((root/'manifest.json').read_text())
        self.assertEqual(len(sizes), manifest['files'])
        self.assertEqual(sum(sizes), manifest['bytes'])
        self.assertLessEqual(max(sizes), 56000)
        self.assertEqual(manifest['records'], 237315)
        for cc, city in [('PT','Lisbon'), ('CA','Montréal'), ('BR','São Paulo')]:
            all_cities = [name for p in (root/cc).glob('*.json') if p.name != 'regions.json' for name in json.loads(p.read_text())]
            self.assertIn(city, all_cities)
        for p in root.rglob('*.json'):
            if p.name in ['manifest.json', 'regions.json', 'countries.json']: continue
            cities = json.loads(p.read_text())
            self.assertEqual(cities, sorted(set(cities)))
            self.assertTrue(all(generator.name(n) == n for n in cities))
        self.assertEqual(json.loads((root/'VA/regions.json').read_text()), [{'code':'_', 'name':'Sem região informada na base'}])

if __name__ == '__main__': unittest.main()
