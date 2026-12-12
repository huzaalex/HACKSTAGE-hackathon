
import pandas as pd
from pathlib import Path

# ==========================================
# CONFIGURARE
# ==========================================

YEAR = 2025

BASE_DIR = Path(__file__).resolve().parent
DATA_DIR = BASE_DIR / "data"

INPUT_FILE = DATA_DIR / "songs_by_country.csv"

# ==========================================
# INCARCARE DATE
# ==========================================

if not INPUT_FILE.exists():
    raise FileNotFoundError(
        f"Nu exista fisierul: {INPUT_FILE}\n"
        "Ruleaza mai intai fetch_charts.py."
    )

songs = pd.read_csv(INPUT_FILE)

if songs.empty:
    raise ValueError("CSV-ul nu contine date.")

required_columns = {
    "country_code",
    "country",
    "chart_date",
    "artist",
    "title",
    "streams"
}

missing = required_columns - set(songs.columns)

if missing:
    raise ValueError(f"Lipsesc coloanele: {missing}")

songs["chart_date"] = pd.to_datetime(
    songs["chart_date"],
    errors="coerce"
)

songs["streams"] = pd.to_numeric(
    songs["streams"],
    errors="coerce"
)

songs = songs.dropna(
    subset=["artist", "title", "streams", "chart_date"]
)

# Pastram numai anul selectat.
songs = songs[songs["chart_date"].dt.year == YEAR].copy()

if songs.empty:
    raise ValueError(f"Nu exista date pentru anul {YEAR}.")

# ==========================================
# VERIFICARI: SAPTAMANI LIPSA SAU DUPLICATE
# ==========================================

weekly_totals = (
    songs.groupby(["country_code", "chart_date"])["streams"]
    .sum()
    .reset_index()
)

# Doua saptamani cu exact acelasi total = acelasi top salvat de doua ori.
duplicates = weekly_totals[
    weekly_totals.duplicated(["country_code", "streams"], keep=False)
]

if not duplicates.empty:
    raise ValueError(
        "Saptamani identice (acelasi top salvat de mai multe ori):\n"
        f"{duplicates.to_string(index=False)}"
    )

weeks_per_country = weekly_totals.groupby("country_code")["chart_date"].nunique()

for country_code, weeks in weeks_per_country.items():
    if weeks < 52:
        print(f"[WARN] {country_code}: doar {weeks} saptamani din 52")

# Spotify scrie colaborarile ca "A, B": fiecare artist primeste streamurile piesei.
# shortcut: numele care contin ", " (ex. "Tyler, The Creator") se rup gresit; corecteaza manual daca apar in top.
artist_songs = songs.assign(
    artist=songs["artist"].str.split(", ")
).explode("artist")

artist_songs["artist"] = artist_songs["artist"].str.strip()

country_totals = songs.groupby("country_code")["streams"].sum()

# ==========================================
# 1. ANNUAL TOP ARTISTS - PER COUNTRY
# ==========================================

annual_artists = (
    artist_songs.groupby(
        ["country_code", "country", "artist"],
        as_index=False
    )
    .agg(
        annual_streams=("streams", "sum"),
        weeks_present=("chart_date", "nunique"),
        tracks_count=("title", "nunique")
    )
)

annual_artists = annual_artists.sort_values(
    ["country_code", "annual_streams"],
    ascending=[True, False]
)

annual_artists["rank"] = (
    annual_artists.groupby("country_code")
    ["annual_streams"]
    .rank(method="first", ascending=False)
    .astype(int)
)

# Procent din streamurile topului 200 al tarii, nu din toata piata.
# Colaborarile se numara la fiecare artist, deci suma pe tara poate trece de 100%.
annual_artists["market_share_pct"] = (
    annual_artists["annual_streams"]
    /
    annual_artists["country_code"].map(country_totals)
    * 100
)

annual_artists.to_csv(
    DATA_DIR / f"annual_top_artists_{YEAR}.csv",
    index=False,
    encoding="utf-8-sig"
)

# ==========================================
# 2. TOP 20 ARTISTS - PER COUNTRY
# ==========================================

top20 = annual_artists[
    annual_artists["rank"] <= 20
].copy()

top20.to_csv(
    DATA_DIR / f"annual_top20_artists_{YEAR}.csv",
    index=False,
    encoding="utf-8-sig"
)

# ==========================================
# 3. ANNUAL TOP SONGS - PER COUNTRY
# ==========================================

annual_songs = (
    songs.groupby(
        ["country_code", "country", "artist", "title"],
        as_index=False
    )
    .agg(
        annual_streams=("streams", "sum"),
        weeks_present=("chart_date", "nunique")
    )
)

annual_songs = annual_songs.sort_values(
    ["country_code", "annual_streams"],
    ascending=[True, False]
)

annual_songs["rank"] = (
    annual_songs.groupby("country_code")
    ["annual_streams"]
    .rank(method="first", ascending=False)
    .astype(int)
)

annual_songs.to_csv(
    DATA_DIR / f"annual_top_songs_{YEAR}.csv",
    index=False,
    encoding="utf-8-sig"
)

# ==========================================
# 4. GLOBAL TOP ARTISTS - ALL MARKETS
# ==========================================

global_artists = (
    artist_songs.groupby("artist", as_index=False)
    .agg(
        total_streams=("streams", "sum"),
        countries_count=("country_code", "nunique"),
        tracks_count=("title", "nunique")
    )
    .sort_values("total_streams", ascending=False)
)

global_artists["rank"] = range(1, len(global_artists) + 1)

global_artists.to_csv(
    DATA_DIR / f"global_top_artists_{YEAR}.csv",
    index=False,
    encoding="utf-8-sig"
)

# ==========================================
# 5. AFISARE REZULTATE
# ==========================================

print(f"\nANNUAL MUSIC REPORT - {YEAR}")
print("=" * 55)

for country_code, group in top20.groupby("country_code"):

    country_name = group["country"].iloc[0]

    print(f"\n{country_name.upper()}")
    print("-" * 45)

    for _, row in group.head(10).iterrows():

        print(
            f"{row['rank']:>2}. "
            f"{row['artist']:<25} "
            f"{row['annual_streams']:>15,.0f} streams"
        )

print("\nGLOBAL TOP 10 ARTISTS")
print("-" * 45)

for _, row in global_artists.head(10).iterrows():

    print(
        f"{row['rank']:>2}. "
        f"{row['artist']:<25} "
        f"{row['total_streams']:>15,.0f} streams"
    )

print("\nAnaliza anuala a fost finalizata!")
