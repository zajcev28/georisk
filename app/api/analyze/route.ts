import { NextRequest, NextResponse } from "next/server";
import { analyzeLocation } from "@/lib/analysis";
import { cache, cacheKey } from "@/lib/cache";
import type { AnalysisResult } from "@/lib/types";

export async function GET(req: NextRequest) {
  const lat = parseFloat(req.nextUrl.searchParams.get("lat") || "");
  const lon = parseFloat(req.nextUrl.searchParams.get("lon") || "");

  console.log(`[/api/analyze] lat=${lat} lon=${lon}`);

  if (isNaN(lat) || isNaN(lon)) {
    return NextResponse.json({ error: "Brak lat/lon" }, { status: 400 });
  }

  // Poland bbox
  if (lat < 49 || lat > 55.5 || lon < 14 || lon > 24.5) {
    return NextResponse.json(
      { error: `Lokalizacja poza Polską (lat=${lat}, lon=${lon})` },
      { status: 400 }
    );
  }

  const key = cacheKey(lat, lon);
  const cached = cache.get<AnalysisResult>(key);
  if (cached) {
    console.log(`[/api/analyze] cache hit for ${key}`);
    return NextResponse.json({ result: cached, fromCache: true });
  }

  try {
    const result = await analyzeLocation(lat, lon);
    cache.set(key, result, 60 * 60 * 24);
    return NextResponse.json({ result, fromCache: false });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[/api/analyze] ERROR:", msg);
    return NextResponse.json({ error: `Błąd analizy: ${msg}` }, { status: 500 });
  }
}
