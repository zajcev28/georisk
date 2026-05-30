"use client";
import { useEffect, useRef } from "react";
import type { AnalysisResult } from "@/lib/types";

const LAYER_COLORS: Record<string, string> = {
  heat:  "#ef4444",
  flood: "#3b82f6",
  solar: "#f59e0b",
  green: "#22c55e",
};

interface Props {
  lat: number;
  lon: number;
  result: AnalysisResult;
  activeLayer: string;
}

export default function GeoMap({ lat, lon, result, activeLayer }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef       = useRef<L.Map | null>(null);
  const overlaysRef  = useRef<L.Layer[]>([]);

  // Init map once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    // Leaflet is loaded via CDN in layout; wait a tick for safety
    const init = () => {
      if (typeof window === "undefined" || !window.L) return;
      const L = window.L;

      mapRef.current = L.map(containerRef.current!, {
        center: [lat, lon],
        zoom: 15,
        zoomControl: true,
        attributionControl: true,
      });

      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: "© <a href='https://www.openstreetmap.org/copyright'>OpenStreetMap</a>",
        maxZoom: 19,
      }).addTo(mapRef.current);
    };

    if (window.L) init();
    else {
      const t = setInterval(() => { if (window.L) { init(); clearInterval(t); } }, 100);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Update overlays when result / layer changes
  useEffect(() => {
    if (!mapRef.current || !window.L) return;
    const L = window.L;
    const map = mapRef.current;

    // Remove previous overlays
    overlaysRef.current.forEach(l => map.removeLayer(l));
    overlaysRef.current = [];

    const color = LAYER_COLORS[activeLayer] ?? "#6366f1";

    const scoreMap: Record<string, number> = {
      heat:  result.heatScore,
      flood: result.floodScore,
      solar: result.pvScore,
      green: result.greenScore,
    };
    const labelMap: Record<string, string> = {
      heat:  `Ryzyko upału: ${result.heatRisk.label}`,
      flood: `Ryzyko podtopień: ${result.floodRisk.label}`,
      solar: `Potencjał PV: ${result.pvPotential.label} (~${result.solarData.annual} kWh/kWp/r)`,
      green: `Indeks zieleni: ${result.greenIndex.label}`,
    };

    // Heatmap-style filled circle — radius proportional to score
    const score = scoreMap[activeLayer] ?? 0.5;
    const radius = 150 + score * 350; // 150–500 m

    const fillCircle = L.circle([lat, lon], {
      radius,
      fillColor: color,
      fillOpacity: 0.13,
      color,
      weight: 2,
      dashArray: "6 4",
    }).addTo(map);

    // Central marker
    const marker = L.circleMarker([lat, lon], {
      radius: 13,
      fillColor: color,
      color: "#fff",
      weight: 3,
      fillOpacity: 0.9,
    })
      .addTo(map)
      .bindPopup(`<b>${labelMap[activeLayer]}</b><br/>${lat.toFixed(5)}, ${lon.toFixed(5)}`)
      .openPopup();

    overlaysRef.current.push(fillCircle, marker);
    map.setView([lat, lon], 15);
  }, [lat, lon, result, activeLayer]);

  return <div ref={containerRef} style={{ height: "100%", width: "100%" }} />;
}

// Extend Window for Leaflet CDN
declare global {
  interface Window { L: typeof import("leaflet"); }
}
