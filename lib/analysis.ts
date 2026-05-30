import type {
  AnalysisResult,
  RiskLevel,
  OsmStats,
  SolarData,
  ClimateData,
  Recommendation,
} from "./types";

// ──────────────────────────────────────────────
// HELPERS
// ──────────────────────────────────────────────
function clamp(v: number, min = 0, max = 1) {
  return Math.min(max, Math.max(min, v));
}
function lerp(a: number, b: number, t: number) {
  return a + (b - a) * t;
}

function scoreToRisk(score: number): RiskLevel {
  if (score < 0.3)  return { label: "Niskie",         level: "low",    color: "#22c55e" };
  if (score < 0.55) return { label: "Umiarkowane",    level: "medium", color: "#f59e0b" };
  if (score < 0.75) return { label: "Wysokie",        level: "high",   color: "#ef4444" };
  return              { label: "Bardzo wysokie", level: "vhigh",  color: "#dc2626" };
}
function scoreToSolar(score: number): RiskLevel {
  if (score > 0.75) return { label: "Doskonały",   level: "low",    color: "#22c55e" };
  if (score > 0.5)  return { label: "Dobry",       level: "medium", color: "#f59e0b" };
  if (score > 0.25) return { label: "Umiarkowany", level: "high",   color: "#ef4444" };
  return              { label: "Słaby",        level: "vhigh",  color: "#dc2626" };
}
function greenLabel(score: number): RiskLevel {
  if (score > 0.65) return { label: "Wysoki",      level: "low",    color: "#22c55e" };
  if (score > 0.4)  return { label: "Umiarkowany", level: "medium", color: "#f59e0b" };
  if (score > 0.2)  return { label: "Niski",       level: "high",   color: "#ef4444" };
  return              { label: "Bardzo niski", level: "vhigh",  color: "#dc2626" };
}

// ──────────────────────────────────────────────
// OSM via Overpass — with fallback
// ──────────────────────────────────────────────
async function fetchOsmStats(lat: number, lon: number): Promise<OsmStats & { error?: string }> {
  const deg = 0.005; // ~500 m
  const bbox = `${lat - deg},${lon - deg},${lat + deg},${lon + deg}`;

  // Use "out body" instead of "out count" — more reliable
  const query = `[out:json][timeout:25];
(
  way["building"](${bbox});
  way["landuse"~"grass|forest|park|meadow|orchard|village_green"](${bbox});
  way["natural"~"wood|scrub|grassland"](${bbox});
  way["leisure"~"park|garden|nature_reserve"](${bbox});
  way["natural"~"water|wetland"](${bbox});
  way["waterway"](${bbox});
  way["landuse"="industrial"](${bbox});
  node["amenity"="parking"](${bbox});
  way["amenity"="parking"](${bbox});
);
out body;`;

  // Try multiple Overpass mirrors
  const mirrors = [
    "https://overpass-api.de/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter",
    "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
  ];

  for (const mirror of mirrors) {
    try {
      console.log(`[OSM] trying ${mirror}`);
      const res = await fetch(mirror, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: "data=" + encodeURIComponent(query),
        signal: AbortSignal.timeout(28000),
      });

      if (!res.ok) {
        console.warn(`[OSM] ${mirror} returned ${res.status}`);
        continue;
      }

      const data = await res.json();
      const elements: { tags?: Record<string, string> }[] = data.elements || [];
      console.log(`[OSM] got ${elements.length} elements from ${mirror}`);

      let buildingCount = 0, greenCount = 0, waterCount = 0;
      let industrialCount = 0, parkingCount = 0;

      for (const el of elements) {
        const t = el.tags || {};
        if (t.building) buildingCount++;
        if (
          ["grass","forest","park","meadow","orchard","village_green"].includes(t.landuse ?? "") ||
          ["wood","scrub","grassland"].includes(t.natural ?? "") ||
          ["park","garden","nature_reserve"].includes(t.leisure ?? "")
        ) greenCount++;
        if (t.natural === "water" || t.natural === "wetland" || t.waterway) waterCount++;
        if (t.landuse === "industrial") industrialCount++;
        if (t.amenity === "parking") parkingCount++;
      }

      const totalElements = Math.max(buildingCount + greenCount + waterCount + industrialCount + parkingCount, 1);
      return { buildingCount, greenCount, waterCount, industrialCount, parkingCount, totalElements };

    } catch (err) {
      console.warn(`[OSM] ${mirror} failed:`, err);
    }
  }

  // All mirrors failed — return neutral fallback so analysis still works
  console.error("[OSM] all mirrors failed, using geographic estimate");
  return {
    buildingCount: 5, greenCount: 3, waterCount: 0,
    industrialCount: 0, parkingCount: 1, totalElements: 9,
    error: "OSM unavailable — using estimates",
  };
}

// ──────────────────────────────────────────────
// PVGIS — EU JRC
// ──────────────────────────────────────────────
async function fetchSolarData(lat: number, lon: number): Promise<SolarData> {
  const url =
    `https://re.jrc.ec.europa.eu/api/v5_3/PVcalc` +
    `?lat=${lat}&lon=${lon}&peakpower=1&loss=14&outputformat=json&angle=35&aspect=0`;

  try {
    console.log("[PVGIS] fetching...");
    const res = await fetch(url, { signal: AbortSignal.timeout(15000) });
    if (!res.ok) throw new Error(`PVGIS HTTP ${res.status}`);
    const data = await res.json();
    const annual: number = data?.outputs?.totals?.fixed?.E_y;
    if (annual && annual > 0) {
      console.log(`[PVGIS] annual=${annual} kWh/kWp`);
      return { annual: Math.round(annual), norm: clamp((annual - 850) / 350), source: "pvgis" };
    }
    throw new Error("PVGIS: no E_y in response");
  } catch (err) {
    console.warn("[PVGIS] failed:", err);
  }

  // Latitude-based fallback (Poland 49–55°N)
  const norm = clamp((55 - lat) / 6);
  const annual = Math.round(lerp(940, 1080, norm));
  console.log(`[PVGIS] using lat estimate: ${annual}`);
  return { annual, norm: clamp((annual - 850) / 350), source: "estimated" };
}

// ──────────────────────────────────────────────
// Open-Meteo — free, no key
// ──────────────────────────────────────────────
async function fetchClimateData(lat: number, lon: number): Promise<ClimateData> {
  const url =
    `https://api.open-meteo.com/v1/forecast` +
    `?latitude=${lat}&longitude=${lon}` +
    `&daily=temperature_2m_max,precipitation_sum` +
    `&forecast_days=7&timezone=Europe%2FWarsaw`;

  try {
    console.log("[Open-Meteo] fetching...");
    const res = await fetch(url, { signal: AbortSignal.timeout(12000) });
    if (!res.ok) throw new Error(`Open-Meteo HTTP ${res.status}`);
    const data = await res.json();
    const maxTemps: number[] = data?.daily?.temperature_2m_max ?? [];
    const precip:   number[] = data?.daily?.precipitation_sum  ?? [];
    const avgMaxTemp     = maxTemps.length ? maxTemps.reduce((a, b) => a + b) / maxTemps.length : 22;
    const avgDailyPrecip = precip.length   ? precip.reduce((a, b) => a + b)   / precip.length   : 2;
    console.log(`[Open-Meteo] avgMax=${avgMaxTemp.toFixed(1)}°C precip=${avgDailyPrecip.toFixed(1)}mm`);
    return { avgMaxTemp, avgDailyPrecip, source: "open-meteo" };
  } catch (err) {
    console.warn("[Open-Meteo] failed:", err);
    return { avgMaxTemp: 22, avgDailyPrecip: 2, source: "fallback" };
  }
}

// ──────────────────────────────────────────────
// SCORING
// ──────────────────────────────────────────────
function computeScores(osm: OsmStats, solar: SolarData, climate: ClimateData) {
  const t = osm.totalElements;
  const buildingRatio   = clamp(osm.buildingCount   / t);
  const greenRatio      = clamp(osm.greenCount      / t);
  const waterProximity  = clamp(osm.waterCount      / Math.max(1, t * 0.2));
  const industrialRatio = clamp(osm.industrialCount / t);
  const parkingRatio    = clamp(osm.parkingCount    / t);
  const tempFactor      = clamp((climate.avgMaxTemp  - 15) / 20);
  const rainFactor      = clamp(climate.avgDailyPrecip / 12);

  const heatScore  = clamp(buildingRatio * 0.40 + (1 - greenRatio) * 0.25 + industrialRatio * 0.15 + parkingRatio * 0.10 + tempFactor * 0.10);
  const floodScore = clamp(waterProximity * 0.35 + buildingRatio * 0.30 + rainFactor * 0.20 + industrialRatio * 0.15);
  const pvScore    = solar.norm;
  const greenScore = clamp(greenRatio * 0.70 + waterProximity * 0.10 + (1 - buildingRatio) * 0.20);

  return { heatScore, floodScore, pvScore, greenScore };
}

// ──────────────────────────────────────────────
// RECOMMENDATIONS
// ──────────────────────────────────────────────
function buildRecommendations(
  scores: ReturnType<typeof computeScores>,
  solar: SolarData,
  osm: OsmStats
): Recommendation[] {
  const { heatScore, floodScore, pvScore, greenScore } = scores;
  const recs: Recommendation[] = [];

  if (heatScore > 0.6)
    recs.push({ icon: "🌳", type: "heat", text: "Nasadzenia drzew i zielone dachy mogą obniżyć temperaturę o 2–4 °C." });
  else if (heatScore < 0.3)
    recs.push({ icon: "✅", type: "heat", text: "Teren dobrze zazieleniony — niskie ryzyko przegrzania latem." });

  if (floodScore > 0.55)
    recs.push({ icon: "⚠️", type: "flood", text: "Zalecane ogrody deszczowe lub przepuszczalne nawierzchnie — teren zagrożony podtopieniami." });
  else if (floodScore < 0.25)
    recs.push({ icon: "💧", type: "flood", text: "Dobre odwodnienie terenu. Ryzyko podtopień niskie." });

  if (pvScore > 0.6)
    recs.push({ icon: "☀️", type: "solar", text: `Doskonałe nasłonecznienie (~${solar.annual} kWh/kWp/rok). Instalacja PV jest opłacalna.` });
  else if (pvScore < 0.35)
    recs.push({ icon: "🌤️", type: "solar", text: "Niższy potencjał PV — sprawdź zacienienie budynków i kierunek dachu." });

  if (greenScore < 0.25)
    recs.push({ icon: "🌿", type: "green", text: "Bardzo niska zieleń. Warto rozważyć eko-renowację przestrzeni wokół." });
  else if (greenScore > 0.65)
    recs.push({ icon: "🌲", type: "green", text: "Wysoki indeks zieleni — korzystny mikroklimat i bioróżnorodność." });

  if (osm.industrialCount > 3)
    recs.push({ icon: "🏭", type: "heat", text: "Teren w pobliżu zabudowy przemysłowej — wyższe ryzyko zanieczyszczenia." });

  return recs;
}

// ──────────────────────────────────────────────
// MAIN EXPORT
// ──────────────────────────────────────────────
export async function analyzeLocation(lat: number, lon: number): Promise<AnalysisResult & { warnings?: string[] }> {
  console.log(`[analyze] starting for lat=${lat} lon=${lon}`);

  const [osmResult, solarData, climateData] = await Promise.all([
    fetchOsmStats(lat, lon),
    fetchSolarData(lat, lon),
    fetchClimateData(lat, lon),
  ]);

  const warnings: string[] = [];
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  if ((osmResult as any).error) warnings.push((osmResult as any).error);

  const scores = computeScores(osmResult, solarData, climateData);
  const { heatScore, floodScore, pvScore, greenScore } = scores;

  console.log(`[analyze] done: heat=${heatScore.toFixed(2)} flood=${floodScore.toFixed(2)} pv=${pvScore.toFixed(2)} green=${greenScore.toFixed(2)}`);

  return {
    lat, lon,
    timestamp: new Date().toISOString(),
    heatScore, floodScore, pvScore, greenScore,
    heatRisk:    scoreToRisk(heatScore),
    floodRisk:   scoreToRisk(floodScore),
    pvPotential: scoreToSolar(pvScore),
    greenIndex:  greenLabel(greenScore),
    solarData,
    climateData,
    osmStats:    osmResult,
    recommendations: buildRecommendations(scores, solarData, osmResult),
    warnings,
  };
}
