#!/usr/bin/env python3
"""Extended strong-motion catalog: the frozen 149-record catalog plus new events.

The 149-record catalog (`data/real_catalog_waveforms.npz`, `data/catalog_manifest.json`) is what the submitted
papers use and is never rewritten here. This script writes a separate pair:

    data/extended_catalog_waveforms.npz
    data/extended_catalog_manifest.json

New events come from public FDSN services with no authentication. Stations are not hand-picked: for each event the
script asks the data centre for every strong-motion station (HN?/HL?) within `radius_deg` of the epicentre that was
running at the time, then keeps the strongest records. Processing, quality filters and storage are those of
`fetch_records.py`, imported unchanged.

    uv run --with obspy --with numpy --with scipy --with requests python3 earthquake-benchmark/code/fetch_extended.py

With --discover it also adds every USGS event since 2000 above a magnitude threshold in the regions listed in
REGIONS, skipping events already in the base catalog or in EVENTS.
"""
from __future__ import annotations

import json
import sys
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path

import numpy as np
from obspy import UTCDateTime
from obspy.clients.fdsn import Client

sys.path.insert(0, str(Path(__file__).resolve().parent))
import fetch_records as fr  # noqa: E402

DATA = fr.DATA_DIR

# provider, slug, name, event id, date, Mw, tectonic class, origin time (UTC), duration s, lat, lon,
# radius in degrees, max stations
EVENTS = [
    # South America: the setting of CIRSOC 103
    ("EARTHSCOPE", "maule2010", "2010 Maule (Chile)", "official20100227063411530_30", "2010-02-27", 8.8,
     "subduction", "2010-02-27T06:34:05", 200.0, -36.12, -72.90, 4.0, 10),
    ("EARTHSCOPE", "iquique2014as", "2014 Iquique aftershock (Chile)", "usc000p27i", "2014-04-03", 7.7,
     "subduction", "2014-04-03T02:43:05", 150.0, -20.57, -70.49, 2.5, 8),
    ("EARTHSCOPE", "chiloe2016", "2016 Chiloe (Chile)", "us20008aew", "2016-12-25", 7.6,
     "subduction", "2016-12-25T14:22:20", 150.0, -43.41, -73.94, 3.0, 8),
    ("EARTHSCOPE", "valparaiso2017", "2017 Valparaiso (Chile)", "us10008kce", "2017-04-24", 6.9,
     "subduction", "2017-04-24T21:38:25", 120.0, -33.04, -72.06, 2.0, 10),
    ("EARTHSCOPE", "coquimbo2019", "2019 Coquimbo (Chile)", "us60004wr9", "2019-01-20", 6.7,
     "subduction", "2019-01-20T01:32:45", 120.0, -30.04, -71.38, 2.0, 8),
    ("EARTHSCOPE", "sanjuan2021", "2021 San Juan (Argentina)", "us6000d3zh", "2021-01-19", 6.4,
     "crustal", "2021-01-19T03:46:15", 120.0, -31.83, -68.89, 3.0, 8),
    ("EARTHSCOPE", "peru2019", "2019 Northern Peru", "us600041xb", "2019-05-26", 8.0,
     "subduction", "2019-05-26T07:41:10", 200.0, -5.81, -75.27, 5.0, 8),
    # More crustal events
    ("GEONET", "christchurch2011jun", "2011 June Christchurch (NZ)", "nz3528839", "2011-06-13", 6.0,
     "crustal", "2011-06-13T02:20:45", 75.0, -43.56, 172.74, 0.4, 10),
    ("GEONET", "seddon2013", "2013 Cook Strait / Seddon (NZ)", "nz2013p543824", "2013-07-21", 6.5,
     "crustal", "2013-07-21T05:09:25", 90.0, -41.70, 174.34, 0.8, 10),
    ("GEONET", "grassmere2013", "2013 Lake Grassmere (NZ)", "nz2013p613797", "2013-08-16", 6.6,
     "crustal", "2013-08-16T02:31:00", 90.0, -41.73, 174.15, 0.8, 10),
    ("SCEDC", "ridgecrest2019fs", "2019 Ridgecrest foreshock (CA)", "ci38443183", "2019-07-04", 6.4,
     "crustal", "2019-07-04T17:33:45", 75.0, 35.71, -117.50, 0.6, 10),
    ("EARTHSCOPE", "puebla2017", "2017 Puebla (Mexico)", "us2000ar20", "2017-09-19", 7.1,
     "intraslab", "2017-09-19T18:14:35", 150.0, 18.55, -98.49, 2.5, 8),
    ("EARTHSCOPE", "kodiak2018", "2018 Kodiak (Alaska)", "us2000cmy3", "2018-01-23", 7.9,
     "strike-slip offshore", "2018-01-23T09:31:40", 165.0, 56.05, -149.07, 4.0, 6),
]


# Regions whose strong-motion networks have public FDSN services: provider, name, box, minimum magnitude.
REGIONS = [
    ("EARTHSCOPE", "Chile, Peru and Argentina", (-56.0, -3.0, -82.0, -60.0), 6.0),
    ("EARTHSCOPE", "Alaska", (50.0, 72.0, -180.0, -130.0), 6.0),
    ("GEONET", "New Zealand", (-48.0, -34.0, 165.0, 179.5), 5.8),
    ("SCEDC", "Southern California", (32.0, 36.5, -121.0, -114.0), 5.5),
    ("NCEDC", "Northern California", (36.5, 42.0, -125.0, -119.0), 5.5),
]


def discover_events(start="2000-01-01", end="2026-01-01"):
    """Every event in the USGS catalog above each region's magnitude, as EVENTS-style tuples."""
    import requests
    out = []
    for prov, region, (la0, la1, lo0, lo1), mmin in REGIONS:
        r = requests.get("https://earthquake.usgs.gov/fdsnws/event/1/query", timeout=120, params={
            "format": "text", "starttime": start, "endtime": end, "minmagnitude": mmin,
            "minlatitude": la0, "maxlatitude": la1, "minlongitude": lo0, "maxlongitude": lo1,
            "orderby": "time-asc"})
        r.raise_for_status()
        rows = [l.split("|") for l in r.text.splitlines()[1:] if l.strip()]
        for eid, t, lat, lon, depth, *_rest in rows:
            mag, place = float(_rest[5]), _rest[7]
            lat, lon, depth = float(lat), float(lon), float(depth)
            if prov in ("GEONET", "SCEDC", "NCEDC"):
                tect = "crustal" if depth < 40 else "intraslab"
            else:
                tect = "subduction" if depth < 70 else "intraslab"
            rad = min(4.0, 0.6 * 10 ** (0.5 * (mag - 6.0)))
            dur = min(250.0, 120.0 + 50.0 * (mag - 6.0))
            t0 = UTCDateTime(t) - 10
            out.append((prov, f"{eid}", f"{t[:4]} M{mag:.1f} {place}", eid, t[:10], round(mag, 1), tect,
                        t0.strftime("%Y-%m-%dT%H:%M:%S"), dur, lat, lon, rad, 8))
        print(f"  USGS: {len(rows):4d} events M>={mmin} in {region}")
    return out


def within_a_day(a, b):
    from datetime import date
    return abs((date.fromisoformat(a) - date.fromisoformat(b)).days) <= 1


def same_event(a_date, a_lat, a_lon, b_date, b_lat, b_lon):
    return a_date == b_date and abs(a_lat - b_lat) < 1.0 and abs(a_lon - b_lon) < 1.0


def station_jobs(ev):
    prov, slug, name, eid, date, mw, tect, t0, dur, lat, lon, rad, nmax = ev
    try:
        client = Client(prov, timeout=60)
    except Exception as e:
        print(f"  skip {name}: {prov} unavailable ({type(e).__name__})")
        return []
    t = UTCDateTime(t0)
    found = {}
    for cha in ("HN?", "HL?"):
        try:
            inv = client.get_stations(latitude=lat, longitude=lon, maxradius=rad, channel=cha,
                                      starttime=t, endtime=t + dur, level="station")
        except Exception:
            continue
        for net in inv:
            for sta in net:
                d = ((sta.latitude - lat) ** 2 + ((sta.longitude - lon) * np.cos(np.radians(lat))) ** 2) ** 0.5
                key = (net.code, sta.code)
                if key not in found or d < found[key][0]:
                    found[key] = (d, cha)
    nearest = sorted(found.items(), key=lambda kv: kv[1][0])[: 3 * nmax]  # fetch extra; filters drop some
    return [{
        "kind": "fdsn", "provider": prov, "event_slug": slug, "event_name": name, "event_id": eid,
        "date": date, "Mw": mw, "tectonic_class": tect, "starttime": t0, "duration_s": dur,
        "ev_lat": lat, "ev_lon": lon, "network": n, "station": s, "location": "*", "channel": cha,
        "max_components": 2, "min_pga_g": 0.02, "_limit": nmax,
    } for (n, s), (_, cha) in nearest]


def main():
    base_manifest = json.loads((DATA / "catalog_manifest.json").read_text())
    base = np.load(DATA / "real_catalog_waveforms.npz")
    print(f"Base catalog: {base_manifest['total_records']} records")

    events = list(EVENTS)
    if "--discover" in sys.argv:
        curated = [(e[4], e[9], e[10]) for e in EVENTS]
        base_events = {(m["date"], float(m["Mw"])) for m in base_manifest["records"]}
        for ev in discover_events():
            if any(same_event(ev[4], ev[9], ev[10], d, la, lo) for d, la, lo in curated):
                continue
            # Base records carry local dates and no epicentre: a base event within a day and 0.2 in magnitude is
            # taken to be the same earthquake (Christchurch 2011 is 22 Feb local, 21 Feb UTC).
            if any(within_a_day(ev[4], d) and abs(ev[5] - mw) <= 0.2 for d, mw in base_events):
                continue
            events.append(ev)
        print(f"  {len(events)} events to query")

    jobs = []
    with ThreadPoolExecutor(max_workers=6) as ex:
        for js in ex.map(station_jobs, events):
            if js and "--discover" not in sys.argv:
                print(f"  {js[0]['event_name']:34s} {len(js):3d} candidate stations")
            jobs += js

    by_event = {}
    with ThreadPoolExecutor(max_workers=10) as ex:
        futs = {ex.submit(fr.fetch_fdsn_station, j): j for j in jobs}
        for fut in as_completed(futs):
            j = futs[fut]
            try:
                recs = fut.result()
            except Exception as e:
                print(f"  ERR {j['event_slug']} {j['network']}.{j['station']}: {e}")
                continue
            if recs:
                by_event.setdefault(j["event_slug"], {"limit": j["_limit"], "stations": []})["stations"].append(recs)

    new = []
    for slug, d in by_event.items():
        stations = sorted(d["stations"], key=lambda rs: -max(r["meta"]["IA_mps"] for r in rs))[: d["limit"]]
        for rs in stations:
            new += rs
    seen = {m["record_id"] for m in base_manifest["records"]}
    new = [r for r in new if r["meta"]["record_id"] not in seen]

    for r in sorted(new, key=lambda r: (r["meta"]["date"], -r["meta"]["IA_mps"])):
        m = r["meta"]
        print(f"  NEW {m['record_id']:40s} PGA={m['PGA_g']:5.3f}g IA={m['IA_mps']:6.3f}m/s "
              f"D5-95={m['D5_95_s']:5.1f}s {m['regime']}")

    arrays = {k: base[k] for k in base.files}
    arrays.update({r["meta"]["record_id"]: r["q_i16"] for r in new})
    records = base_manifest["records"] + [r["meta"] for r in new]
    for m in records:
        m["catalog"] = "base149" if m["record_id"] in seen else "extension"
    np.savez_compressed(DATA / "extended_catalog_waveforms.npz", **arrays)

    regimes, events = {}, set()
    for m in records:
        regimes[m["regime"]] = regimes.get(m["regime"], 0) + 1
        events.add(f"{m['event']} (Mw {m['Mw']})")
    manifest = {
        **{k: base_manifest[k] for k in ("authors", "source_type", "storage_format")},
        "catalog_name": "Extended real strong-motion catalog: the 149-record base plus FDSN extension",
        "base_catalog": "catalog_manifest.json (unchanged)",
        "total_records": len(records),
        "base_records": len(seen),
        "extension_records": len(new),
        "unique_events": len(events),
        "events_list": sorted(events),
        "regime_counts": regimes,
        "waveforms_file": "extended_catalog_waveforms.npz",
        "records": records,
    }
    (DATA / "extended_catalog_manifest.json").write_text(json.dumps(manifest, indent=2) + "\n")
    print(f"\nExtended catalog: {len(records)} records ({len(new)} new) from {len(events)} events; regimes {regimes}")


if __name__ == "__main__":
    main()
