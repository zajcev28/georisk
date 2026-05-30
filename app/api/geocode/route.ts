import { NextRequest, NextResponse } from "next/server";
import { cache } from "@/lib/cache";
import type { GeocodeSuggestion } from "@/lib/types";

const NOMINATIM = "https://nominatim.openstreetmap.org";

export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams.get("q")?.trim() ?? "";
  console.log(`[/api/geocode] q="${q}"`);

  if (q.length < 2) {
    return NextResponse.json({ suggestions: [] });
  }

  const cacheKey = `geocode:${q.toLowerCase()}`;
  const cached = cache.get<GeocodeSuggestion[]>(cacheKey);
  if (cached) {
    return NextResponse.json({ suggestions: cached, fromCache: true });
  }

  try {
    const url = `${NOMINATIM}/search?format=json&q=${encodeURIComponent(q + " Polska")}&limit=6&countrycodes=pl&addressdetails=1`;
    console.log(`[/api/geocode] → ${url}`);

    const res = await fetch(url, {
      headers: {
        "User-Agent": "GeoRiskPL/1.0 (local-dev; contact: dev@localhost)",
        "Accept-Language": "pl,en",
        "Referer": "http://localhost:3000",
      },
      signal: AbortSignal.timeout(10000),
    });

    if (!res.ok) {
      const body = await res.text();
      console.error(`[/api/geocode] Nominatim ${res.status}: ${body}`);
      throw new Error(`Nominatim HTTP ${res.status}`);
    }

    const data: GeocodeSuggestion[] = await res.json();
    console.log(`[/api/geocode] got ${data.length} results`);

    cache.set(cacheKey, data, 60 * 60 * 24 * 30);
    return NextResponse.json({ suggestions: data });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[/api/geocode] ERROR:", msg);
    return NextResponse.json(
      { suggestions: [], error: msg },
      { status: 502 }
    );
  }
}
