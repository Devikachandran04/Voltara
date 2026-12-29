import type { TrafficLevel, TrafficOverview } from '../../src/types/voltara.ts';
import { runStGnnTrafficForecast } from '../ml/stgnnAdapter.ts';

/**
 * Retrieves current and ST-GNN-predicted traffic conditions for Thiruvananthapuram.
 * Checks optional server-side HERE_API_KEY / TOMTOM_API_KEY environment variables
 * against fixed allowlisted endpoints (never user-supplied URLs). When keys are
 * absent or upstream requests fail/lack road coverage, falls back cleanly to
 * clearly labelled Demonstration Data.
 */
export async function getTrafficOverview(
  scenario: TrafficOverview['scenario'] = 'normal',
  forecastHorizonMinutes = 30
): Promise<TrafficOverview> {
  const base = runStGnnTrafficForecast(scenario, forecastHorizonMinutes);
  const tomtomKey = process.env.TOMTOM_API_KEY?.trim();
  const hereKey = process.env.HERE_API_KEY?.trim();

  if (tomtomKey) {
    try {
      // Query TomTom Flow Segment Data for central Thiruvananthapuram (Palayam / MG Road)
      const samplePoint = '8.5041,76.9499';
      const url = new URL('https://api.tomtom.com/traffic/services/4/flowSegmentData/absolute/10/json');
      url.searchParams.set('point', samplePoint);
      url.searchParams.set('unit', 'KMPH');
      url.searchParams.set('key', tomtomKey);

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 3500);
      const resp = await fetch(url.toString(), { signal: controller.signal });
      clearTimeout(timeout);

      if (resp.ok) {
        const data = (await resp.json()) as {
          flowSegmentData?: { currentSpeed?: number; freeFlowSpeed?: number };
        };
        const liveSpeed = data?.flowSegmentData?.currentSpeed;
        const liveFree = data?.flowSegmentData?.freeFlowSpeed;
        if (typeof liveSpeed === 'number' && typeof liveFree === 'number' && liveFree > 0) {
          const updatedSegments = base.segments.map((seg) => {
            if (seg.id === 'seg-pattom-palayam' || seg.id === 'seg-palayam-thampanoor') {
              const ratio = liveSpeed / liveFree;
              const trafficLevel: TrafficLevel =
                ratio >= 0.75 ? 'normal' : ratio >= 0.52 ? 'moderate' : 'heavy';
              return {
                ...seg,
                currentSpeedKmh: Math.round(liveSpeed),
                freeFlowSpeedKmh: Math.round(liveFree),
                trafficLevel,
                coverageStatus: 'covered' as const,
                dataSource: 'Live Traffic Observation' as const,
                updatedAt: new Date().toISOString(),
              };
            }
            return seg;
          });
          return {
            ...base,
            provider: 'TomTom Traffic API',
            liveApiConfigured: true,
            coverageNote:
              'Live TomTom speed observation retrieved for central Palayam corridor. Other corridors use labelled Demonstration Data where API coverage is not verified.',
            segments: updatedSegments,
            summary: {
              ...base.summary,
              normalSegments: updatedSegments.filter((s) => s.trafficLevel === 'normal').length,
              moderateSegments: updatedSegments.filter((s) => s.trafficLevel === 'moderate').length,
              heavySegments: updatedSegments.filter((s) => s.trafficLevel === 'heavy').length,
              avgCurrentSpeedKmh: Math.round(
                updatedSegments.reduce((a, s) => a + s.currentSpeedKmh, 0) / updatedSegments.length
              ),
            },
          };
        }
      }
    } catch {
      return {
        ...base,
        coverageNote:
          'TomTom Traffic API request failed or timed out. Falling back gracefully to labelled Demonstration Data.',
      };
    }
  }

  if (hereKey) {
    try {
      // Query HERE Traffic Flow v7 within a Thiruvananthapuram bounding box
      const url = new URL('https://data.traffic.hereapi.com/v7/flow');
      url.searchParams.set('in', 'bbox:76.86,8.38,77.01,8.58');
      url.searchParams.set('locationReferencing', 'none');
      url.searchParams.set('apiKey', hereKey);

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 3500);
      const resp = await fetch(url.toString(), { signal: controller.signal });
      clearTimeout(timeout);

      if (resp.ok) {
        const data = (await resp.json()) as { results?: Array<{ currentFlow?: { speed?: number; freeFlow?: number } }> };
        const count = Array.isArray(data?.results) ? data.results.length : 0;
        if (count > 0) {
          return {
            ...base,
            provider: 'HERE Traffic API',
            liveApiConfigured: true,
            coverageNote: `HERE Traffic API returned ${count} flow records for the Thiruvananthapuram bounding box; segment-level map matching uses demonstration baselines where geometry links are unverified.`,
          };
        }
      }
    } catch {
      return {
        ...base,
        coverageNote:
          'HERE Traffic API request failed or timed out. Falling back gracefully to labelled Demonstration Data.',
      };
    }
  }

  return base;
}
