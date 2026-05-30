"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import dynamic from "next/dynamic";
import IndicatorCard from "@/components/IndicatorCard";
import type { AnalysisResult, GeocodeSuggestion } from "@/lib/types";

const GeoMap = dynamic(() => import("@/components/GeoMap"), { ssr: false });

const LAYERS = [
  { id: "heat",  icon: "🌡️", label: "Upał",   color: "#ef4444", bg: "rgba(239,68,68,0.14)"  },
  { id: "flood", icon: "💧",  label: "Woda",   color: "#3b82f6", bg: "rgba(59,130,246,0.14)" },
  { id: "solar", icon: "☀️",  label: "PV",     color: "#f59e0b", bg: "rgba(245,158,11,0.14)" },
  { id: "green", icon: "🌿",  label: "Zieleń", color: "#22c55e", bg: "rgba(34,197,94,0.14)"  },
];

function shortName(s: string) { return s.split(",").slice(0, 3).join(", "); }

// ── SearchBar ────────────────────────────────────────────────
function SearchBar({ onSelect, disabled }: {
  onSelect: (lat: number, lon: number, name: string) => void;
  disabled?: boolean;
}) {
  const [q, setQ]           = useState("");
  const [sugg, setSugg]     = useState<GeocodeSuggestion[]>([]);
  const [open, setOpen]     = useState(false);
  const [busy, setBusy]     = useState(false);
  const [apiErr, setApiErr] = useState<string | null>(null);
  const debounce  = useRef<ReturnType<typeof setTimeout> | null>(null);
  const wrapRef   = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const fn = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", fn);
    return () => document.removeEventListener("mousedown", fn);
  }, []);

  const fetchSugg = useCallback((val: string) => {
    if (debounce.current) clearTimeout(debounce.current);
    setApiErr(null);
    if (val.length < 3) { setSugg([]); setOpen(false); return; }
    debounce.current = setTimeout(async () => {
      try {
        const res  = await fetch(`/api/geocode?q=${encodeURIComponent(val)}`);
        const data = await res.json();
        if (data.error) setApiErr(`Geocode: ${data.error}`);
        setSugg(data.suggestions || []);
        setOpen((data.suggestions?.length ?? 0) > 0);
      } catch (e) {
        setApiErr(`Sieć: ${e}`);
      }
    }, 320);
  }, []);

  const pick = useCallback((s: GeocodeSuggestion) => {
    setQ(shortName(s.display_name));
    setOpen(false); setSugg([]);
    onSelect(parseFloat(s.lat), parseFloat(s.lon), shortName(s.display_name));
  }, [onSelect]);

  const search = useCallback(async () => {
    if (!q.trim() || busy) return;
    setBusy(true); setApiErr(null);
    try {
      const res  = await fetch(`/api/geocode?q=${encodeURIComponent(q)}`);
      const data = await res.json();
      if (data.error) { setApiErr(`Geocode: ${data.error}`); return; }
      if (data.suggestions?.[0]) pick(data.suggestions[0]);
      else setApiErr("Nie znaleziono adresu w Polsce. Spróbuj inaczej.");
    } catch (e) {
      setApiErr(`Błąd sieci: ${e}`);
    } finally { setBusy(false); }
  }, [q, busy, pick]);

  return (
    <div ref={wrapRef} style={{ width: "100%", maxWidth: 640, position: "relative" }}>
      <div style={{ display: "flex", gap: 10 }}>
        <input
          value={q}
          onChange={e => { setQ(e.target.value); fetchSugg(e.target.value); }}
          onKeyDown={e => e.key === "Enter" && search()}
          placeholder="Wpisz adres lub miejscowość w Polsce…"
          disabled={disabled}
          style={{
            flex: 1, padding: "15px 18px", borderRadius: 12,
            background: "rgba(255,255,255,0.07)",
            border: "1px solid rgba(255,255,255,0.14)",
            color: "#f1f1f5", fontSize: 16, outline: "none",
            opacity: disabled ? 0.5 : 1,
          }}
        />
        <button
          onClick={search} disabled={disabled || busy}
          style={{
            padding: "15px 22px", borderRadius: 12,
            background: "linear-gradient(135deg,#6366f1,#4f46e5)",
            border: "none", color: "#fff", fontSize: 15,
            fontWeight: 600, cursor: "pointer", whiteSpace: "nowrap",
            opacity: disabled || busy ? 0.6 : 1,
          }}
        >{busy ? "…" : "Analizuj →"}</button>
      </div>

      {/* API error under search */}
      {apiErr && (
        <div style={{ marginTop: 8, padding: "8px 14px", borderRadius: 8, background: "rgba(239,68,68,0.12)", border: "1px solid rgba(239,68,68,0.3)", color: "#fca5a5", fontSize: 13 }}>
          ⚠️ {apiErr}
        </div>
      )}

      {/* Autocomplete dropdown */}
      {open && sugg.length > 0 && (
        <div style={{
          position: "absolute", top: "calc(100% + 6px)", left: 0, right: 0,
          background: "#16161f", border: "1px solid rgba(255,255,255,0.12)",
          borderRadius: 12, overflow: "hidden", zIndex: 200,
          boxShadow: "0 16px 48px rgba(0,0,0,0.6)",
        }}>
          {sugg.map((s, i) => (
            <button key={s.place_id} onClick={() => pick(s)} style={{
              display: "block", width: "100%", padding: "11px 16px",
              textAlign: "left", background: "transparent", border: "none",
              color: "#f1f1f5", cursor: "pointer", fontSize: 14,
              borderBottom: i < sugg.length - 1 ? "1px solid rgba(255,255,255,0.06)" : "none",
            }}>
              📍 {shortName(s.display_name)}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// ── PAGE ─────────────────────────────────────────────────────
export default function Home() {
  const [loc,     setLoc]     = useState<{ lat: number; lon: number; name: string } | null>(null);
  const [result,  setResult]  = useState<AnalysisResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error,   setError]   = useState<string | null>(null);
  const [warnings,setWarnings]= useState<string[]>([]);
  const [layer,   setLayer]   = useState("heat");
  const [phase,   setPhase]   = useState<"search" | "result">("search");
  const [loadMsg, setLoadMsg] = useState("");

  const runAnalysis = useCallback(async (lat: number, lon: number, name: string) => {
    setLoading(true); setError(null); setWarnings([]);
    setPhase("result"); setLoc({ lat, lon, name }); setResult(null);

    const msgs = [
      "Pobieranie danych OSM (Overpass)…",
      "Zapytanie do PVGIS (EU JRC)…",
      "Dane klimatyczne (Open-Meteo)…",
      "Obliczanie wskaźników…",
    ];
    let i = 0;
    setLoadMsg(msgs[0]);
    const ticker = setInterval(() => { i = (i + 1) % msgs.length; setLoadMsg(msgs[i]); }, 2000);

    try {
      // Fetch OSM from browser — avoids server-side IP blocks on Vercel/cloud
      const { fetchOsmStatsBrowser } = await import("@/lib/analysis");
      const osmStats = await fetchOsmStatsBrowser(lat, lon);
      const osmParam = encodeURIComponent(JSON.stringify(osmStats));

      const res  = await fetch(`/api/analyze?lat=${lat}&lon=${lon}&osm=${osmParam}`);
      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || `HTTP ${res.status}`);
      }

      if (data.result.warnings?.length) setWarnings(data.result.warnings);
      setResult(data.result);
      setLayer("heat");
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      setError(msg);
    } finally {
      clearInterval(ticker);
      setLoading(false);
      setLoadMsg("");
    }
  }, []);

  const cards = result ? [
    {
      id: "heat",  icon: "🌡️", invert: false,
      title: "Ryzyko upału / wyspa ciepła",
      risk: result.heatRisk, score: result.heatScore,
      description: `Zabudowa: ${result.osmStats.buildingCount} · Zieleń: ${result.osmStats.greenCount} · Temp max ~${result.climateData.avgMaxTemp.toFixed(1)} °C`,
    },
    {
      id: "flood", icon: "💧", invert: false,
      title: "Ryzyko podtopień",
      risk: result.floodRisk, score: result.floodScore,
      description: `Woda: ${result.osmStats.waterCount} el. · Przemysł: ${result.osmStats.industrialCount} · Opady ~${result.climateData.avgDailyPrecip.toFixed(1)} mm/d`,
    },
    {
      id: "solar", icon: "☀️", invert: true,
      title: "Potencjał fotowoltaiki",
      risk: result.pvPotential, score: result.pvScore,
      description: `~${result.solarData.annual} kWh/kWp/rok · ${result.solarData.source === "pvgis" ? "PVGIS EU JRC ✓" : "Oszacowanie (PVGIS niedostępny)"}`,
    },
    {
      id: "green", icon: "🌿", invert: true,
      title: "Indeks zieleni",
      risk: result.greenIndex, score: result.greenScore,
      description: `Tereny zielone: ${result.osmStats.greenCount} · Woda: ${result.osmStats.waterCount} · Proxy NDVI (OSM)`,
    },
  ] : [];

  return (
    <div style={{ minHeight: "100vh", position: "relative" }}>
      {/* bg gradient */}
      <div style={{
        position: "fixed", inset: 0, pointerEvents: "none", zIndex: 0,
        background: "radial-gradient(ellipse 80% 50% at 50% -10%, rgba(99,102,241,0.16) 0%, transparent 60%), radial-gradient(ellipse 55% 40% at 85% 85%, rgba(34,197,94,0.07) 0%, transparent 50%)",
      }} />

      {/* NAV */}
      <nav style={{
        position: "relative", zIndex: 10, padding: "18px 24px",
        display: "flex", alignItems: "center", gap: 12,
        borderBottom: "1px solid rgba(255,255,255,0.06)",
      }}>
        <div style={{ width: 34, height: 34, borderRadius: 8, background: "linear-gradient(135deg,#6366f1,#22c55e)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 18 }}>🌍</div>
        <span style={{ fontFamily: "'DM Serif Display',serif", fontSize: 21, letterSpacing: "-0.02em" }}>GeoRisk</span>
        <span style={{ fontSize: 11, color: "rgba(255,255,255,0.3)", letterSpacing: "0.06em" }}>POLSKA · ANALIZA KLIMATYCZNA</span>
        {phase === "result" && (
          <button onClick={() => { setPhase("search"); setResult(null); setError(null); }} style={{
            marginLeft: "auto", padding: "7px 16px", borderRadius: 8,
            border: "1px solid rgba(255,255,255,0.14)", background: "rgba(255,255,255,0.05)",
            color: "rgba(255,255,255,0.65)", fontSize: 13, cursor: "pointer",
          }}>← Nowa analiza</button>
        )}
      </nav>

      {/* ── SEARCH HERO ── */}
      {phase === "search" && (
        <section style={{ position: "relative", zIndex: 5, display: "flex", flexDirection: "column", alignItems: "center", padding: "72px 24px 48px", textAlign: "center" }}>
          <div style={{ fontSize: 11, letterSpacing: "0.14em", color: "#6366f1", marginBottom: 16, textTransform: "uppercase" }}>
            Copernicus · PVGIS · OSM · Open-Meteo — bez rejestracji
          </div>
          <h1 style={{ fontFamily: "'DM Serif Display',serif", fontSize: "clamp(32px,6vw,62px)", lineHeight: 1.1, letterSpacing: "-0.03em", marginBottom: 18, maxWidth: 680 }}>
            Sprawdź ryzyko klimatyczne<br />swojej działki w Polsce
          </h1>
          <p style={{ color: "rgba(255,255,255,0.48)", fontSize: 16, maxWidth: 480, marginBottom: 44, lineHeight: 1.65 }}>
            Wyspy ciepła, podtopienia, potencjał fotowoltaiki i indeks zieleni — w kilka sekund.
          </p>
          <SearchBar onSelect={runAnalysis} />
          <div style={{ display: "flex", gap: 10, flexWrap: "wrap", justifyContent: "center", marginTop: 44 }}>
            {[["🌡️","Wyspa ciepła"],["💧","Podtopienia"],["☀️","Potencjał PV"],["🌿","Indeks zieleni"]].map(([ic,lb]) => (
              <span key={lb} style={{ padding: "7px 16px", borderRadius: 100, background: "rgba(255,255,255,0.05)", border: "1px solid rgba(255,255,255,0.1)", fontSize: 13, color: "rgba(255,255,255,0.6)" }}>{ic} {lb}</span>
            ))}
          </div>
          <div style={{ marginTop: 56, display: "flex", gap: 28, flexWrap: "wrap", justifyContent: "center" }}>
            {["Copernicus / Sentinel","PVGIS · EU JRC","OpenStreetMap","Open-Meteo"].map(s => (
              <span key={s} style={{ fontSize: 11, color: "rgba(255,255,255,0.22)", textTransform: "uppercase", letterSpacing: "0.06em" }}>{s}</span>
            ))}
          </div>
        </section>
      )}

      {/* ── LOADING ── */}
      {loading && (
        <section style={{ position: "relative", zIndex: 5, display: "flex", flexDirection: "column", alignItems: "center", padding: "80px 24px", textAlign: "center" }}>
          <div style={{ width: 58, height: 58, borderRadius: "50%", border: "3px solid rgba(99,102,241,0.15)", borderTop: "3px solid #6366f1", animation: "spin 1s linear infinite", marginBottom: 24 }} />
          <p style={{ color: "rgba(255,255,255,0.6)", fontSize: 15 }}>{loadMsg}</p>
          {loc && <p style={{ color: "rgba(255,255,255,0.28)", fontSize: 13, marginTop: 8 }}>📍 {loc.name}</p>}
          <p style={{ color: "rgba(255,255,255,0.2)", fontSize: 12, marginTop: 16 }}>Pierwsze zapytanie może trwać 10–30 s (Overpass API)</p>
        </section>
      )}

      {/* ── ERROR ── */}
      {error && !loading && (
        <section style={{ position: "relative", zIndex: 5, maxWidth: 600, margin: "40px auto", padding: "0 24px" }}>
          <div style={{ padding: "20px 24px", borderRadius: 14, background: "rgba(239,68,68,0.1)", border: "1px solid rgba(239,68,68,0.3)" }}>
            <div style={{ color: "#ef4444", fontWeight: 700, marginBottom: 8 }}>⚠️ Błąd analizy</div>
            <div style={{ color: "#fca5a5", fontSize: 14, fontFamily: "monospace", wordBreak: "break-all" }}>{error}</div>
            <div style={{ marginTop: 16, fontSize: 13, color: "rgba(255,255,255,0.5)" }}>
              Sprawdź logi w terminalu gdzie działa <code>npm run dev</code>
            </div>
          </div>
          <button onClick={() => { setPhase("search"); setError(null); }} style={{ marginTop: 12, color: "rgba(255,255,255,0.5)", background: "none", border: "none", cursor: "pointer", fontSize: 13 }}>
            ← Wróć do wyszukiwania
          </button>
        </section>
      )}

      {/* ── RESULTS ── */}
      {phase === "result" && !loading && result && (
        <main style={{ position: "relative", zIndex: 5, maxWidth: 1180, margin: "0 auto", padding: "28px 20px 60px" }}>

          {/* Location header */}
          <header style={{ marginBottom: 24 }}>
            <div style={{ fontSize: 11, color: "rgba(255,255,255,0.35)", letterSpacing: "0.06em", marginBottom: 6 }}>
              ANALIZA · {new Date(result.timestamp).toLocaleString("pl-PL")}
            </div>
            <h2 style={{ fontFamily: "'DM Serif Display',serif", fontSize: "clamp(20px,4vw,32px)", letterSpacing: "-0.02em" }}>
              📍 {loc?.name}
            </h2>
            <div style={{ fontSize: 12, color: "rgba(255,255,255,0.32)", marginTop: 4 }}>
              {result.lat.toFixed(5)} °N, {result.lon.toFixed(5)} °E
            </div>
          </header>

          {/* Warnings (e.g. OSM fallback) */}
          {warnings.length > 0 && (
            <div style={{ marginBottom: 16, padding: "10px 16px", borderRadius: 10, background: "rgba(245,158,11,0.08)", border: "1px solid rgba(245,158,11,0.25)", fontSize: 13, color: "rgba(245,158,11,0.85)" }}>
              ⚠️ {warnings.join(" · ")}
            </div>
          )}

          {/* Two-column grid */}
          <div className="results-grid" style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 22 }}>

            {/* LEFT: cards */}
            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              {cards.map(c => (
                <IndicatorCard key={c.id} {...c} active={layer === c.id} onClick={() => setLayer(c.id)} />
              ))}
            </div>

            {/* RIGHT: map + tabs + recs */}
            <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
              <div style={{ height: 320, borderRadius: 14, overflow: "hidden", border: "1px solid rgba(255,255,255,0.09)", background: "#1a1a2e" }}>
                <GeoMap lat={result.lat} lon={result.lon} result={result} activeLayer={layer} />
              </div>

              {/* Layer tabs */}
              <div className="layer-tabs" style={{ display: "grid", gridTemplateColumns: "repeat(4,1fr)", gap: 8 }}>
                {LAYERS.map(l => {
                  const active = layer === l.id;
                  return (
                    <button key={l.id} onClick={() => setLayer(l.id)} style={{
                      padding: "10px 6px", borderRadius: 10, cursor: "pointer",
                      border: `1px solid ${active ? l.color : "rgba(255,255,255,0.09)"}`,
                      background: active ? l.bg : "rgba(255,255,255,0.03)",
                      color: active ? l.color : "rgba(255,255,255,0.55)",
                      fontSize: 12, fontWeight: 600, transition: "all 0.18s",
                    }}>
                      <div style={{ fontSize: 20, marginBottom: 4 }}>{l.icon}</div>
                      {l.label}
                    </button>
                  );
                })}
              </div>

              {/* Recommendations */}
              <div style={{ background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.09)", borderRadius: 14, padding: 16 }}>
                <div style={{ fontSize: 11, letterSpacing: "0.07em", color: "rgba(255,255,255,0.35)", textTransform: "uppercase", marginBottom: 12 }}>Rekomendacje</div>
                {result.recommendations.length === 0 && (
                  <p style={{ color: "rgba(255,255,255,0.4)", fontSize: 13 }}>Brak specjalnych zaleceń.</p>
                )}
                {result.recommendations.map((r, i) => (
                  <div key={i} style={{ display: "flex", gap: 10, marginBottom: 10, fontSize: 13, lineHeight: 1.55 }}>
                    <span style={{ flexShrink: 0, fontSize: 17 }}>{r.icon}</span>
                    <span style={{ color: "rgba(255,255,255,0.72)" }}>{r.text}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Explainer */}
          <section style={{ marginTop: 24, background: "rgba(99,102,241,0.06)", border: "1px solid rgba(99,102,241,0.18)", borderRadius: 14, padding: 22 }}>
            <div style={{ fontSize: 11, color: "#6366f1", letterSpacing: "0.07em", textTransform: "uppercase", marginBottom: 14 }}>Co oznacza ten wynik?</div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(200px,1fr))", gap: 18 }}>
              {[
                { icon: "🌡️", h: "Ryzyko upału",    body: "Gęstość zabudowy OSM + brak zieleni + temperatura z Open-Meteo. Wysoki wynik = potencjalna wyspa ciepła." },
                { icon: "💧", h: "Ryzyko podtopień", body: "Bliskość wód + uszczelnienie terenu + opady. Im więcej betonu i wody wokół, tym wyższy wynik." },
                { icon: "☀️", h: "Potencjał PV",     body: "Dane PVGIS (EU JRC) z modeli satelitarnych — kWh/kWp/rok dla danej lokalizacji. Najprecyzyjniejszy wskaźnik." },
                { icon: "🌿", h: "Indeks zieleni",   body: "Proxy NDVI: udział parków, lasów, łąk i wody w promieniu 500 m — na podstawie OpenStreetMap." },
              ].map(x => (
                <div key={x.h}>
                  <div style={{ fontWeight: 600, fontSize: 14, marginBottom: 6 }}>{x.icon} {x.h}</div>
                  <p style={{ fontSize: 12, color: "rgba(255,255,255,0.45)", lineHeight: 1.6 }}>{x.body}</p>
                </div>
              ))}
            </div>
          </section>

          {/* Transparency */}
          <div style={{ marginTop: 14, padding: "11px 16px", borderRadius: 10, background: "rgba(245,158,11,0.07)", border: "1px solid rgba(245,158,11,0.2)", fontSize: 12, color: "rgba(245,158,11,0.75)", lineHeight: 1.6 }}>
            ⚠️ <strong>Przejrzystość:</strong> UPAŁ i PODTOPIENIA to modele proxy (OSM + Open-Meteo). PV pochodzi z PVGIS EU JRC. Wyniki orientacyjne — nie stanowią ekspertyzy technicznej.
          </div>

          {/* Actions */}
          <div style={{ marginTop: 18, display: "flex", gap: 10, justifyContent: "flex-end" }}>
            <button onClick={() => { const u = `${window.location.origin}?lat=${result.lat}&lon=${result.lon}`; navigator.clipboard?.writeText(u).then(() => alert("Skopiowano!")).catch(() => prompt("Link:", u)); }}
              style={{ padding: "9px 18px", borderRadius: 10, background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.13)", color: "rgba(255,255,255,0.7)", fontSize: 13, cursor: "pointer" }}>
              🔗 Kopiuj link
            </button>
            <button onClick={() => window.print()}
              style={{ padding: "9px 18px", borderRadius: 10, background: "rgba(255,255,255,0.06)", border: "1px solid rgba(255,255,255,0.13)", color: "rgba(255,255,255,0.7)", fontSize: 13, cursor: "pointer" }}>
              📄 Drukuj / PDF
            </button>
          </div>
        </main>
      )}

      {/* FOOTER */}
      <footer style={{ position: "relative", zIndex: 5, padding: "28px 24px", textAlign: "center", borderTop: "1px solid rgba(255,255,255,0.05)", marginTop: 24 }}>
        <p style={{ fontSize: 12, color: "rgba(255,255,255,0.2)", lineHeight: 1.8 }}>
          © OpenStreetMap contributors · PVGIS EU JRC · Open-Meteo · Copernicus<br />
          GeoRisk · wyniki mają charakter orientacyjny
        </p>
      </footer>
    </div>
  );
}
