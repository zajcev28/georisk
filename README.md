# GeoRisk — Geo-analizator ryzyka klimatycznego dla Polski

Analizuje ryzyko klimatyczne dla dowolnego adresu w Polsce na podstawie darmowych danych publicznych.

## Szybki start (lokalnie)

```bash
cd georisk
npm run dev
# Otwórz http://localhost:3000
```

## Wskaźniki

| Wskaźnik | Źródło danych | Typ |
|---|---|---|
| Ryzyko upału | OSM (Overpass) + Open-Meteo | Proxy model |
| Ryzyko podtopień | OSM + Open-Meteo opady | Proxy model |
| Potencjał PV | PVGIS (EU JRC / Sentinel-2) | Rzeczywiste dane |
| Indeks zieleni | OSM (Overpass) | Proxy model |

## Darmowe API

- **Nominatim** — geokodowanie (OSM)
- **Overpass API** — dane geograficzne OSM
- **PVGIS** — nasłonecznienie EU JRC
- **Open-Meteo** — dane klimatyczne

## Architektura

```
app/
├── api/geocode/route.ts   ← Nominatim proxy + cache
├── api/analyze/route.ts   ← Analysis endpoint + cache
├── page.tsx               ← UI (client)
components/
├── GeoMap.tsx             ← Leaflet mapa (dynamic import)
├── IndicatorCard.tsx      ← Karta wskaźnika
├── ScoreGauge.tsx         ← Gauge SVG
lib/
├── analysis.ts            ← Silnik analizy (OSM + PVGIS + Open-Meteo)
├── cache.ts               ← In-memory cache
└── types.ts               ← TypeScript typy
```

## Upgrade path

Po MVP można dodać:
- Redis (Upstash) jako cache produkcyjny
- Prawdziwe NDVI z Sentinel-2 via Copernicus Data Space API
- Sentinel-3 LST (temperatura powierzchni terenu)
- Historia zmian zieleni (multi-temporal NDVI)
