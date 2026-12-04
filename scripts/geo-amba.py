#!/usr/bin/env python3
"""Writes backend/apps/stabileo_auth/priv/geo/amba.json: the 40 partidos around the City of Buenos
Aires and every locality and settlement in them, from Georef (datos.gob.ar, CC BY 4.0).

    scripts/geo-amba.py
"""
import json
import pathlib
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / "backend/apps/stabileo_auth/priv/geo/amba.json"
API = "https://apis.datos.gob.ar/georef/api"
PARTIDOS = [
    "Almirante Brown", "Avellaneda", "Berazategui", "Berisso", "Brandsen", "Campana", "Cañuelas",
    "Ensenada", "Escobar", "Esteban Echeverría", "Exaltación de la Cruz", "Ezeiza",
    "Florencio Varela", "General Las Heras", "General Rodríguez", "General San Martín",
    "Hurlingham", "Ituzaingó", "José C. Paz", "La Matanza", "Lanús", "La Plata",
    "Lomas de Zamora", "Luján", "Marcos Paz", "Malvinas Argentinas", "Moreno", "Merlo", "Morón",
    "Pilar", "Presidente Perón", "Quilmes", "San Fernando", "San Isidro", "San Miguel",
    "San Vicente", "Tigre", "Tres de Febrero", "Vicente López", "Zárate",
]


def get(kind, fields):
    url = f"{API}/{kind}?provincia=06&max=5000&campos={fields}"
    with urllib.request.urlopen(url, timeout=60) as response:
        body = json.load(response)
    if body["cantidad"] != body["total"]:
        raise SystemExit(f"{kind}: Georef sent {body['cantidad']} of {body['total']}")
    return body[kind]


def point(row):
    return [round(row["centroide"]["lat"], 3), round(row["centroide"]["lon"], 3)]


def main():
    partidos = {d["id"]: d for d in get("departamentos", "id,nombre,centroide") if d["nombre"] in PARTIDOS}
    missing = set(PARTIDOS) - {d["nombre"] for d in partidos.values()}
    if missing:
        raise SystemExit(f"not in Georef: {sorted(missing)}")

    fields = "nombre,departamento.id,centroide"
    rows = get("localidades", fields) + get("asentamientos", fields)
    places = sorted(
        {(r["nombre"], partidos[r["departamento"]["id"]]["nombre"], *point(r))
         for r in rows if (r.get("departamento") or {}).get("id") in partidos}
    )
    seats = {name: [lat, lon] for name, partido, lat, lon in places if name == partido}
    centers = {
        d["nombre"]: [round(v, 2) for v in seats.get(d["nombre"], point(d))]
        for d in sorted(partidos.values(), key=lambda d: d["nombre"])
    }

    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps({
        "source": "Georef, datos.gob.ar (CC BY 4.0)",
        "partidos": centers,
        "places": [list(p) for p in places],
    }, ensure_ascii=False, separators=(",", ":")) + "\n")
    print(f"{OUT.relative_to(ROOT)}: {len(centers)} partidos, {len(places)} places")


if __name__ == "__main__":
    main()
