/**
 * Regenerates the SIMULATED demo datasets in data/. Deterministic (seeded): same output every run.
 * Artist and channel names are invented on purpose, so no real person gets fabricated statistics.
 *   npx tsx scripts/generate-demo-data.ts
 */
import { writeFileSync } from "node:fs";
import path from "node:path";
import { mulberry32 } from "../src/lib/domain/rng";

const rand = mulberry32(20270905);
const pick = <T>(xs: T[]) => xs[Math.floor(rand() * xs.length)];
const between = (lo: number, hi: number) => lo + rand() * (hi - lo);
const csvCell = (v: string | number) => {
  const s = String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const toCsv = (header: string[], rows: (string | number)[][]) =>
  [header.join(","), ...rows.map((r) => r.map(csvCell).join(","))].join("\n") + "\n";

const ARTISTS: Record<string, string[]> = {
  DE: ["Kalle Nebel", "Juno Rasch", "Mo Stahlberg", "Elif Vandal", "Brecher 030", "Lenny Kaltwasser", "Nox Remscheid", "Tara Blitz", "Zeki Nordlicht", "Finn Asphalt", "Yara Mondschein", "Rico Kaiserweg"],
  GB: ["Kai Marlowe", "Dex Holloway", "Nia Brookes", "Tiny Saint", "J Lockwood", "Remi Vale", "Southside Kez", "Ola Grimes", "Big Tobs", "Mara Quinn", "Zeph Okoro", "Lil Tamsin"],
  FR: ["Néo Lacoste", "Sami Ardent", "Lou Vesper", "Kenzo Pavé", "Inès Nuit", "Djibz", "Mathis Orage", "Yuna Béton", "Rafik Sept", "Lila Comète", "Tonio Marseille", "Saya Lune"],
  IT: ["Tommy Ferro", "Gaia Notte", "Baby Sciacca", "Enzo Vento", "Mira Lago", "Cico Blu", "Dario Asfalto", "Nina Stella", "Rocco Fuoco", "Luce Marea", "Gio Corsaro", "Viola Neon"],
  ES: ["Nacho Brisa", "Lúa Fuego", "Kike Sombra", "Alba Marea", "El Chamo Sur", "Iker Plata", "Duna Roja", "Bruno Calle", "Sol Vértigo", "Pau Trueno", "Mía Cobalto", "Rayo Kid"],
  NL: ["Daan Vos", "Nova Kade", "Sem Grijs", "Liv Dijkstra", "Mocro Zeno", "Joep Neon", "Fenna Storm", "Ilias Brug", "Tess Polder", "Rik Asfalt", "Noor Vlam", "Bas Lantaarn"],
  PL: ["Kuba Szary", "Ola Burza", "Miły Ziomek", "Iga Neon", "Bartek Beton", "Zosia Mgła", "Dawid Kruk", "Lena Iskra", "Szymon Szum", "Maja Wir", "Kacper Noc", "Tola Echo"],
  HU: ["Bence Vihar", "Lili Fény", "Kristóf Beton", "Dóra Hold", "Zsiga Nyolc", "Panni Szél", "Ádám Rozsda", "Réka Ég", "Marci Tűz", "Vivi Csillag", "Gergő Kő", "Noémi Hab"],
  BG: ["Niki Gromov", "Vesi Zora", "Bobo Asfalt", "Raya Mrak", "Stefcho Ritam", "Dara Luna", "Kiro Burya", "Mila Iskra", "Toni Varna", "Eli Svetla", "Pesho Neon", "Yana Vihar"],
  CZ: ["Kuba Mlha", "Tereza Bouře", "Ondra Beton", "Klára Noc", "Dan Prach", "Bára Jiskra", "Vojta Kov", "Ema Vítr", "Matěj Stín", "Nela Záře", "Filip Ozvěna", "Anna Vlna"],
  AT: ["Luki Donau", "Vali Nebel", "Moritz Gemeindebau", "Sophie Alpin", "Bene Ottakring", "Lea Glanz", "Flo Schatten", "Mia Föhn", "Jakob Beton", "Nina Kristall", "Max Schotter", "Tami Echo"],
  GR: ["Nikos Ammos", "Eleni Fos", "Stavros Ble", "Daphne Kyma", "Giorgos Beton", "Ioanna Asteri", "Manolis Notos", "Anna Lampsi", "Kostas Fotia", "Myrto Thalassa", "Tasos Vrochi", "Zoe Ilios"],
  IL: ["Noam Esh", "Maya Gal", "Itai Chol", "Shira Or", "Doron Kav", "Tamar Ruach", "Yoni Barak", "Lior Yam", "Gili Kokhav", "Eden Shemesh", "Omer Sela", "Noa Lahav"],
  TR: ["Emre Duman", "Elif Ateş", "Kaan Beton", "Defne Ay", "Mert Rüzgar", "Zeynep Yıldız", "Burak Gece", "Ece Dalga", "Onur Kara", "Selin Işık", "Can Fırtına", "İpek Bulut"],
};

// genre mix per market, hip-hop heavy (these charts skew rap/trap)
const LOCAL_GENRES: Record<string, string[]> = {
  DE: ["rap", "rap", "trap", "hip-hop", "pop", "electronic", "drill"],
  GB: ["drill", "rap", "hip-hop", "r&b", "pop", "dance"],
  FR: ["rap", "rap", "afro-trap", "trap", "pop", "r&b"],
  IT: ["trap", "rap", "pop", "indie", "hip-hop"],
  ES: ["reggaeton", "trap", "rap", "pop", "electronic"],
  NL: ["hip-hop", "rap", "drill", "dance", "electronic", "pop"],
  PL: ["rap", "hip-hop", "trap", "pop", "electronic"],
  HU: ["rap", "trap", "pop", "electronic", "rock"],
  BG: ["pop-folk", "trap", "rap", "pop", "hip-hop"],
  CZ: ["rap", "hip-hop", "trap", "pop", "indie"],
  AT: ["rap", "hip-hop", "pop", "electronic", "indie"],
  GR: ["trap", "rap", "pop", "hip-hop", "folk"],
  IL: ["hip-hop", "pop", "rap", "electronic", "r&b"],
  TR: ["rap", "trap", "pop", "hip-hop", "rock"],
};

const WEEKS = ["2026-10-19", "2026-10-26", "2026-11-02", "2026-11-09", "2026-11-16", "2026-11-23", "2026-11-30", "2026-12-07"];

const artistRows: (string | number)[][] = [];
const historyRows: (string | number)[][] = [];

for (const [cc, names] of Object.entries(ARTISTS)) {
  const sim = names.map((name) => ({
    name,
    genre: pick(LOCAL_GENRES[cc]),
    pop: between(35, 88),
    drift: between(-4, 4.5),
    series: [] as number[],
  }));
  const ranksByWeek: Map<string, number>[] = [];
  for (let w = 0; w < WEEKS.length; w++) {
    for (const a of sim) {
      if (w > 0) a.pop = Math.min(99, Math.max(5, a.pop + a.drift + between(-3, 3)));
      a.series.push(a.pop);
    }
    const ordered = [...sim].sort((x, y) => y.pop - x.pop);
    ranksByWeek.push(new Map(ordered.map((a, i) => [a.name, i + 1])));
  }
  for (const a of sim) {
    const ranks = ranksByWeek.map((m) => m.get(a.name)!);
    ranks.forEach((r, w) => historyRows.push([cc, a.name, WEEKS[w], r, "SIMULATED"]));
    const growth = (a.series[a.series.length - 1] - a.series[0]) / a.series[0];
    artistRows.push([
      cc, a.name, a.genre, ranks[ranks.length - 1], ranks[ranks.length - 2],
      Math.round(a.pop), growth.toFixed(3), "Stream Snipe demo generator", "SIMULATED",
    ]);
  }
}

const CHANNELS: Record<string, { lang: string; names: string[]; music: string; summer: string }> = {
  DE: { lang: "de", names: ["RapRadar DE", "Bassline Berlin", "Kiez Kultur", "Festivalfieber", "Straßensound"], music: "Musik", summer: "Sommer" },
  GB: { lang: "en", names: ["Grime Daily Vibes", "UK Rap Corner", "Festival Season UK", "Road Trip Reacts", "Bars & Beats London"], music: "music", summer: "summer" },
  FR: { lang: "fr", names: ["Rap Français Live", "Les Festivaliers", "Street Culture FR", "Beatmaker Sud", "Vibes de Paris"], music: "musique", summer: "été" },
  IT: { lang: "it", names: ["Rap Italia Zone", "Festival Vibes IT", "Trap Milano Daily", "Viaggi e Musica", "Strada Beat"], music: "musica", summer: "estate" },
  ES: { lang: "es", names: ["Rap Español Hoy", "Festivaleros ES", "Trap Madrid Diario", "Ruta y Ritmo", "Barrio Beats"], music: "música", summer: "verano" },
  NL: { lang: "nl", names: ["NL Rap Radar", "Festival Fanaat", "Mocro Beats TV", "Onderweg Muziek", "Straatklanken"], music: "muziek", summer: "zomer" },
  PL: { lang: "pl", names: ["Polski Rap Teraz", "Festiwalowo", "Trap Warszawa", "W Drodze z Muzyką", "Bity z Osiedla"], music: "muzyka", summer: "lato" },
  HU: { lang: "hu", names: ["Magyar Rap Most", "Fesztivál Vlog HU", "Trap Budapest", "Úton a Zenével", "Utca Ritmus"], music: "zene", summer: "nyár" },
  BG: { lang: "bg", names: ["БГ Рап Радар", "Фестивален Сезон", "Трап София", "Пътувай с Музика", "Квартален Ритъм"], music: "музика", summer: "лято" },
  CZ: { lang: "cs", names: ["Český Rap Dnes", "Festivalová Sezóna", "Trap Praha", "Na Cestě s Hudbou", "Sídlištní Beat"], music: "hudba", summer: "léto" },
  AT: { lang: "de", names: ["Austro Rap Radar", "Festivalsommer AT", "Trap Wien Daily", "Unterwegs mit Musik", "Gemeindebau Beats"], music: "Musik", summer: "Sommer" },
  GR: { lang: "el", names: ["Greek Rap Radar", "Φεστιβάλ Vibes", "Trap Athens Daily", "Ταξίδι με Μουσική", "Street Beats GR"], music: "μουσική", summer: "καλοκαίρι" },
  IL: { lang: "he", names: ["Israeli Rap Radar", "פסטיבל וייבס", "Trap TLV Daily", "Travel & Beats IL", "Street Sound TLV"], music: "מוזיקה", summer: "קיץ" },
  TR: { lang: "tr", names: ["Türkçe Rap Radar", "Festival Havası", "Trap İstanbul", "Yolda Müzik", "Sokak Ritmi"], music: "müzik", summer: "yaz" },
};

const creatorRows: (string | number)[][] = [];
for (const [cc, ch] of Object.entries(CHANNELS)) {
  ch.names.forEach((name, i) => {
    const subs = Math.round(Math.exp(between(Math.log(8_000), Math.log(1_500_000))));
    const avgViews = Math.round(subs * between(0.03, 0.4));
    const likes = Math.round(avgViews * between(0.015, 0.08));
    const comments = Math.round(avgViews * between(0.001, 0.008));
    const localArtist = pick(ARTISTS[cc]);
    const festivalish = /fest|vibes|road|travel|ruta|onderweg|drodze|úton|пътувай|cestě|unterwegs|ταξίδι|yolda|viaggi|saison|sezon|havası|φεστιβάλ|פסטיבל|фестивал|festiwal|fesztivál/i.test(name);
    const titles = [
      `${localArtist} – rap reaction`,
      festivalish ? `Festival vlog ${ch.summer} 2026` : `Top 10 trap ${ch.music} this week`,
      `Freestyle cypher #${i + 3}`,
      festivalish ? `Beach trip ${ch.summer} – travel vlog` : `Hip hop ${ch.music} news`,
    ];
    creatorRows.push([
      cc, `SIM-${cc}-${i + 1}`, name, `@${name.toLowerCase().replace(/[^a-z0-9]+/g, "") || cc.toLowerCase() + "channel"}${i + 1}`, ch.lang,
      `SIMULATED channel about ${festivalish ? "festivals, travel and " : ""}rap/hip hop ${ch.music}.`,
      subs, Math.round(avgViews * between(80, 400)), Math.round(between(60, 900)),
      avgViews, likes, comments, titles.join(" | "),
      pick(["API_COUNTRY", "API_COUNTRY", "LANGUAGE_INFERRED", "SEARCH_REGION_INFERRED"]), "SIMULATED",
    ]);
  });
}

const dir = path.join(__dirname, "..", "data");
writeFileSync(
  path.join(dir, "artists.csv"),
  toCsv(["country_code", "artist_name", "genre", "current_rank", "previous_rank", "popularity", "growth_rate", "data_source", "data_status"], artistRows),
);
writeFileSync(path.join(dir, "artist_weekly_rankings.csv"), toCsv(["country_code", "artist_name", "week_start", "rank", "data_status"], historyRows));
writeFileSync(
  path.join(dir, "creators_simulated.csv"),
  toCsv(
    ["country_code", "channel_id", "channel_name", "handle", "language", "description", "subscriber_count", "view_count", "video_count",
      "avg_recent_views", "avg_recent_likes", "avg_recent_comments", "recent_video_titles", "country_evidence", "data_status"],
    creatorRows,
  ),
);
console.log(`artists: ${artistRows.length}, history: ${historyRows.length}, creators: ${creatorRows.length}`);
