export interface RiskLevel {
  label: string;
  level: "low" | "medium" | "high" | "vhigh";
  color: string;
}

export interface OsmStats {
  buildingCount: number;
  greenCount: number;
  waterCount: number;
  industrialCount: number;
  parkingCount: number;
  totalElements: number;
}

export interface SolarData {
  annual: number;      // kWh/kWp/year
  norm: number;        // 0–1 normalised
  source: "pvgis" | "estimated";
}

export interface ClimateData {
  avgMaxTemp: number;       // °C
  avgDailyPrecip: number;   // mm/day
  source: string;
}

export interface Recommendation {
  icon: string;
  text: string;
  type: "heat" | "flood" | "solar" | "green";
}

export interface AnalysisResult {
  lat: number;
  lon: number;
  timestamp: string;

  // raw 0–1 scores
  heatScore: number;
  floodScore: number;
  pvScore: number;
  greenScore: number;

  // human-readable
  heatRisk: RiskLevel;
  floodRisk: RiskLevel;
  pvPotential: RiskLevel;
  greenIndex: RiskLevel;

  solarData: SolarData;
  climateData: ClimateData;
  osmStats: OsmStats;
  recommendations: Recommendation[];
  warnings?: string[];
}

export interface GeocodeSuggestion {
  lat: string;
  lon: string;
  display_name: string;
  place_id: number;
}
