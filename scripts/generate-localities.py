"""Normalize official GeoNames extracts; stdlib only, deterministic UTF-8 chunks."""
import argparse, collections, hashlib, json, pathlib, re, unicodedata, zipfile

def name(value):
    value = unicodedata.normalize("NFC", value.strip())
    return value if value and len(value.encode("utf-16-le")) // 2 <= 100 and not any(unicodedata.category(c).startswith("C") for c in value) else None

def generate(source, target):
    target.mkdir(parents=True, exist_ok=True)
    countries, regions, cities = {}, collections.defaultdict(dict), collections.defaultdict(set)
    skipped = 0
    for line in (source / "countryInfo.txt").read_text().splitlines():
        if not line or line.startswith("#"): continue
        row = line.split("\t")
        if re.fullmatch("[A-Z]{2}", row[0]) and name(row[4]): countries[row[0]] = name(row[4])
    countries["BR"] = "Brasil"
    for line in (source / "admin1CodesASCII.txt").read_text().splitlines():
        row = line.split("\t"); country, code = row[0].split(".", 1)
        if country in countries and re.fullmatch("[A-Za-z0-9-]+", code) and name(row[1]): regions[country][code] = name(row[1])
    records = 0
    with zipfile.ZipFile(source / "cities500.zip") as archive:
        with archive.open("cities500.txt") as stream:
            for raw in stream:
                row = raw.decode("utf-8").rstrip("\n").split("\t")
                if len(row) != 19 or row[8] not in countries or not name(row[1]): skipped += 1; continue
                country, code = row[8], row[10]
                # Unknown subdivisions remain explicitly unassigned, never fabricated.
                code = code if code in regions[country] else "_"
                cities[(country, code)].add(name(row[1])); records += 1
    sizes = []
    def write(path, data):
        payload = json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n"
        (target / path).parent.mkdir(parents=True, exist_ok=True)
        (target / path).write_text(payload, encoding="utf-8"); sizes.append(len(payload.encode()))
    write("countries.json", [{"code": c, "name": n} for c, n in sorted(countries.items())])
    for country in sorted(countries):
        entries = [{"code": c, "name": n} for c, n in sorted(regions[country].items())]
        if (country, "_") in cities: entries.append({"code": "_", "name": "Sem região informada na base"})
        write(f"{country}/regions.json", entries)
        for code in sorted(set(regions[country]) | {code for cc, code in cities if cc == country}):
            write(f"{country}/{code}.json", sorted(cities.get((country, code), set())))
    stats = dict(countries=len(countries), regions=sum(map(len, regions.values())), records=records, skipped=skipped, files=len(sizes), bytes=sum(sizes), maxchunk=max(sizes), cities500_sha256=hashlib.sha256((source / "cities500.zip").read_bytes()).hexdigest())
    write("manifest.json", stats)
    return stats

if __name__ == "__main__":
    p = argparse.ArgumentParser(); p.add_argument("source", type=pathlib.Path); p.add_argument("target", type=pathlib.Path)
    args = p.parse_args(); print(json.dumps(generate(args.source, args.target), indent=2))
