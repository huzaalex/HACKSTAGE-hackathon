"""
Construieste data/songs_by_country.csv din topurile saptamanale descarcate
manual de pe https://charts.spotify.com (butonul "Download CSV").

Kworb nu are arhiva pe date: parametrul ?date= era ignorat si scriptul vechi
salva aceeasi saptamana de 52 de ori.

Pune fisierele, cu numele lor originale, in data/spotify_raw/, de exemplu:
    regional-de-weekly-2025-01-02.csv
    regional-gb-weekly-2025-01-02.csv
"""

import re
from pathlib import Path

import pandas as pd

# ==========================================
# CONFIGURARE
# ==========================================

COUNTRIES = {
    "ro": "Romania",
    "bg": "Bulgaria",
    "hu": "Hungary",
    "gb": "United Kingdom",
    "de": "Germany",
    "it": "Italy",
    "pl": "Poland",
    "il": "Israel",
    "fr": "France",
    "es": "Spain",
    "nl": "Netherlands",
    "at": "Austria",
    "gr": "Greece",
    "cz": "Czech Republic",
    "tr": "Turkey"
}

BASE_DIR = Path(__file__).resolve().parent
DATA_DIR = BASE_DIR / "data"
RAW_DIR = DATA_DIR / "spotify_raw"

OUTPUT_FILE = DATA_DIR / "songs_by_country.csv"

# Numele fisierului descarcat: regional-<tara>-weekly-<data>.csv
FILE_PATTERN = re.compile(
    r"regional-([a-z]{2})-weekly-(\d{4}-\d{2}-\d{2})\.csv$"
)

# Coloanele din CSV-ul Spotify Charts.
REQUIRED_COLUMNS = {"artist_names", "track_name", "streams"}


# ==========================================
# CITIRE UN FISIER
# ==========================================

def read_chart(path, country_code, chart_date):

    chart = pd.read_csv(path)

    missing = REQUIRED_COLUMNS - set(chart.columns)

    if missing:
        raise ValueError(
            f"{path.name}: lipsesc coloanele {sorted(missing)}. "
            f"Coloane gasite: {list(chart.columns)}"
        )

    chart["streams"] = pd.to_numeric(
        chart["streams"].astype(str).str.replace(",", "", regex=False),
        errors="coerce"
    )

    chart = chart.dropna(
        subset=["artist_names", "track_name", "streams"]
    )

    return pd.DataFrame({
        "country_code": country_code,
        "country": COUNTRIES[country_code],
        "chart_date": chart_date,
        # Toti artistii piesei, separati prin ", " (format Spotify).
        "artist": chart["artist_names"].astype(str).str.strip(),
        "title": chart["track_name"].astype(str).str.strip(),
        "streams": chart["streams"]
    })


# ==========================================
# MAIN
# ==========================================

def main():

    if not RAW_DIR.exists():
        RAW_DIR.mkdir(parents=True)
        print(f"Am creat {RAW_DIR}. Pune acolo CSV-urile de pe charts.spotify.com.")
        return

    charts = []
    skipped = []

    for path in sorted(RAW_DIR.glob("*.csv")):

        match = FILE_PATTERN.search(path.name)

        if not match or match.group(1) not in COUNTRIES:
            skipped.append(path.name)
            continue

        charts.append(read_chart(path, match.group(1), match.group(2)))

    if skipped:
        print(f"[WARN] Fisiere ignorate (nume sau tara necunoscuta): {skipped}")

    if not charts:
        print(f"Nu am gasit topuri in {RAW_DIR}.")
        return

    songs = pd.concat(charts, ignore_index=True)

    songs = songs.sort_values(
        ["country_code", "chart_date", "streams"],
        ascending=[True, True, False]
    )

    songs.to_csv(OUTPUT_FILE, index=False, encoding="utf-8-sig")

    print(f"Fisiere citite: {len(charts)}")
    print(f"Randuri: {len(songs)}")
    print("Saptamani per tara:")

    weeks = songs.groupby("country")["chart_date"].nunique()

    for country, count in weeks.items():
        print(f"  {country:<16} {count}")

    print(f"Fisier salvat: {OUTPUT_FILE}")


if __name__ == "__main__":
    main()
