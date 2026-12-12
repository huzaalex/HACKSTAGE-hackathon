
import pandas as pd
import requests
import time
import json
import random
from pathlib import Path

# ==========================================
# CONFIGURARE
# ==========================================

BASE_DIR = Path(__file__).resolve().parent
DATA_DIR = BASE_DIR / "data"

INPUT_FILE = DATA_DIR / "songs_by_country.csv"
OUTPUT_FILE = DATA_DIR / "artists_origins.csv"

SPARQL_URL = "https://query.wikidata.org/sparql"

BATCH_SIZE = 20
DELAY = 3
MAX_RETRIES = 6

HEADERS = {
    "User-Agent": "MusicMarketAnalytics/1.0 (educational research)",
    "Accept": "application/sparql-results+json"
}

session = requests.Session()
session.headers.update(HEADERS)


# ==========================================
# CONSTRUIRE QUERY SPARQL
# ==========================================

def build_query(artists):

    values = " ".join(
        json.dumps(artist, ensure_ascii=False)
        for artist in artists
    )

    query = f"""
    SELECT DISTINCT
        ?name
        ?artist
        ?artistLabel
        ?birthCountryLabel
        ?citizenshipLabel
    WHERE {{

        VALUES ?name {{ {values} }}

        ?artist rdfs:label ?label .

        FILTER(
            LCASE(STR(?label)) = LCASE(STR(?name))
        )

        OPTIONAL {{
            ?artist wdt:P19/wdt:P17 ?birthCountry .
        }}

        OPTIONAL {{
            ?artist wdt:P27 ?citizenship .
        }}

        SERVICE wikibase:label {{
            bd:serviceParam wikibase:language "en".
        }}
    }}
    """

    return query


# ==========================================
# EXECUTARE QUERY CU RETRY
# ==========================================

def execute_query(query):

    for attempt in range(MAX_RETRIES):

        try:

            response = session.post(
                SPARQL_URL,
                data={"query": query},
                timeout=120
            )

            if response.status_code == 429:

                retry_after = response.headers.get("Retry-After")

                try:
                    wait = float(retry_after)
                except (TypeError, ValueError):
                    wait = min(30 * (2 ** attempt), 300)

                wait += random.uniform(1, 5)

                print(f"Rate limit! Asteptam {wait:.0f} secunde...")

                time.sleep(wait)
                continue

            if response.status_code in (500, 502, 503, 504):

                wait = min(15 * (2 ** attempt), 180)

                print(f"Server error! Retry in {wait}s...")

                time.sleep(wait)
                continue

            response.raise_for_status()

            return response.json()["results"]["bindings"]

        except requests.RequestException as error:

            wait = min(15 * (2 ** attempt), 180)

            print(f"Request failed: {error}")
            print(f"Retry in {wait}s...")

            time.sleep(wait)

    raise RuntimeError("Query failed after maximum retries.")


# ==========================================
# PROCESARE REZULTATE
# ==========================================

def process_results(artists, bindings):

    grouped = {}

    for artist in artists:
        grouped[artist] = {}

    for item in bindings:

        name = item["name"]["value"]

        artist_id = item["artist"]["value"].split("/")[-1]

        artist_label = item.get(
            "artistLabel", {}
        ).get("value", "")

        birth_country = item.get(
            "birthCountryLabel", {}
        ).get("value", "")

        citizenship = item.get(
            "citizenshipLabel", {}
        ).get("value", "")

        if artist_id not in grouped[name]:

            grouped[name][artist_id] = {
                "label": artist_label,
                "birth_countries": set(),
                "citizenships": set()
            }

        if birth_country:
            grouped[name][artist_id]["birth_countries"].add(
                birth_country
            )

        if citizenship:
            grouped[name][artist_id]["citizenships"].add(
                citizenship
            )

    results = []

    for artist in artists:

        matches = grouped[artist]

        origin = ""
        wikidata_id = ""
        status = "REVIEW"

        # Acceptam doar un singur rezultat Wikidata.
        if len(matches) == 1:

            wikidata_id, info = next(iter(matches.items()))

            birth = info["birth_countries"]
            citizenship = info["citizenships"]

            # Prioritate pentru tara locului nasterii.
            if len(birth) == 1:

                origin = next(iter(birth))
                status = "FOUND"

            # Daca nu exista tara nasterii,
            # folosim cetatenia, doar daca este unica.
            elif len(birth) == 0 and len(citizenship) == 1:

                origin = next(iter(citizenship))
                status = "FOUND"

            # Mai multe tari sau date ambigue:
            # verificare manuala.
            elif len(birth) > 1:
                status = "REVIEW"

            elif len(citizenship) > 1:
                status = "REVIEW"

        results.append({
            "artist": artist,
            "origin_country": origin,
            "wikidata_id": wikidata_id,
            "status": status
        })

    return results


# ==========================================
# MAIN
# ==========================================

def main():

    if not INPUT_FILE.exists():
        raise FileNotFoundError(INPUT_FILE)

    songs = pd.read_csv(INPUT_FILE)

    # Colaborarile Spotify vin ca "A, B": cautam fiecare artist separat.
    artists = sorted(
        songs["artist"]
        .dropna()
        .astype(str)
        .str.split(", ")
        .explode()
        .str.strip()
        .unique()
    )

    # Eliminam eventualele nume goale.
    artists = [a for a in artists if a]

    # Incarcam progresul anterior.
    if OUTPUT_FILE.exists():

        old = pd.read_csv(OUTPUT_FILE).fillna("")

        old_results = {
            row["artist"]: row.to_dict()
            for _, row in old.iterrows()
            if row["status"] == "FOUND"
        }

    else:
        old_results = {}

    remaining = [
        artist for artist in artists
        if artist not in old_results
    ]

    results = list(old_results.values())

    print("\nWIKIDATA ARTIST ORIGIN DETECTOR")
    print("=" * 50)
    print(f"Total artists: {len(artists)}")
    print(f"Already completed: {len(old_results)}")
    print(f"Remaining: {len(remaining)}")

    for start in range(0, len(remaining), BATCH_SIZE):

        batch = remaining[start:start + BATCH_SIZE]

        batch_number = start // BATCH_SIZE + 1

        print(
            f"\nBatch {batch_number}: "
            f"{len(batch)} artists"
        )

        try:

            query = build_query(batch)

            bindings = execute_query(query)

            batch_results = process_results(
                batch,
                bindings
            )

            results.extend(batch_results)

            # Salvam dupa fiecare batch.
            df = pd.DataFrame(results)

            df.to_csv(
                OUTPUT_FILE,
                index=False,
                encoding="utf-8-sig"
            )

            found = sum(
                row["status"] == "FOUND"
                for row in batch_results
            )

            print(f"Found: {found}/{len(batch)}")

        except Exception as error:

            print(f"Batch failed: {error}")

            # Salvam progresul deja obtinut.
            pd.DataFrame(results).to_csv(
                OUTPUT_FILE,
                index=False,
                encoding="utf-8-sig"
            )

            print("Progres salvat. Poti relua scriptul.")

            return

        time.sleep(DELAY)

    # ======================================
    # RAPORT FINAL
    # ======================================

    df = pd.DataFrame(results)

    df = df.drop_duplicates(
        subset=["artist"],
        keep="last"
    )

    df.to_csv(
        OUTPUT_FILE,
        index=False,
        encoding="utf-8-sig"
    )

    print("\n" + "=" * 50)
    print("FINAL REPORT")

    print(f"Total: {len(df)}")
    print(f"Found: {(df.status == 'FOUND').sum()}")
    print(f"Review: {(df.status == 'REVIEW').sum()}")

    print(f"\nOutput: {OUTPUT_FILE}")


if __name__ == "__main__":
    main()
