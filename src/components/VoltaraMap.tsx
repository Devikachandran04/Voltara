import { useEffect, useRef } from 'react';
import L from 'leaflet';
import type { EnrichedStation } from '../services/api.ts';
import type {
  LatLng,
  RoadSegment,
  RouteCandidate,
  StationRecommendation,
  TrafficLevel,
} from '../types/voltara.ts';

interface VoltaraMapProps {
  stations?: EnrichedStation[];
  recommendations?: StationRecommendation[];
  routes?: RouteCandidate[];
  selectedRouteId?: string | null;
  trafficSegments?: RoadSegment[];
  trafficMode?: 'current' | 'predicted';
  origin?: { name: string; lat: number; lng: number } | null;
  destination?: { name: string; lat: number; lng: number } | null;
  highlightStationId?: string | null;
  onMapClick?: (latlng: LatLng) => void;
  onStationSelect?: (stationId: string) => void;
  heightClass?: string;
}

const TVM_CENTER: [number, number] = [8.5041, 76.942];

function trafficColor(level: TrafficLevel): string {
  switch (level) {
    case 'heavy':
      return '#dc2626';
    case 'moderate':
      return '#d97706';
    case 'normal':
      return '#0f766e';
    default:
      return '#64748b';
  }
}

function createPinElement(color: string, label?: string, size = 28): L.DivIcon {
  const text = label ? label.replace(/[^A-Za-z0-9+]/g, '').slice(0, 2) : '';
  return L.divIcon({
    className: 'voltara-custom-pin',
    html: `<div style="width:${size}px;height:${size}px;border-radius:9999px;background:${color};color:#fff;border:2.5px solid #fff;box-shadow:0 3px 10px rgba(15,23,42,0.28);display:flex;align-items:center;justify-content:center;font-size:11px;font-weight:700;font-family:'IBM Plex Mono',monospace;">${text}</div>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    popupAnchor: [0, -size / 2],
  });
}

function buildStationPopupNode(
  station: EnrichedStation,
  rec?: StationRecommendation,
  onSelect?: (id: string) => void
): HTMLElement {
  const wrap = document.createElement('div');
  wrap.style.minWidth = '220px';
  wrap.style.maxWidth = '270px';
  wrap.style.fontFamily = "'DM Sans', sans-serif";

  const title = document.createElement('div');
  title.style.fontWeight = '700';
  title.style.fontSize = '13px';
  title.style.color = '#0f172a';
  title.textContent = station.name;
  wrap.appendChild(title);

  const addr = document.createElement('div');
  addr.style.fontSize = '11.5px';
  addr.style.color = '#475569';
  addr.style.marginTop = '3px';
  addr.textContent = station.address;
  wrap.appendChild(addr);

  const meta = document.createElement('div');
  meta.style.fontSize = '11px';
  meta.style.color = '#334155';
  meta.style.marginTop = '8px';
  meta.style.paddingTop = '8px';
  meta.style.borderTop = '1px solid #e2e8f0';
  meta.style.lineHeight = '1.5';

  const powerStr = station.maxPowerKw ? `${station.maxPowerKw} kW` : 'Power unspecified';
  const row1 = document.createElement('div');
  row1.textContent = `${station.connectors.join(', ')} · ${powerStr}`;
  meta.appendChild(row1);

  const row2 = document.createElement('div');
  row2.style.color = '#64748b';
  row2.textContent = station.sourceLabel;
  meta.appendChild(row2);

  if (rec) {
    const recRow = document.createElement('div');
    recRow.style.marginTop = '4px';
    recRow.style.fontWeight = '600';
    recRow.style.color =
      rec.suitabilityLabel === 'Recommended Primary'
        ? '#0f766e'
        : rec.suitabilityLabel === 'Feasible Backup'
        ? '#1d4ed8'
        : '#b91c1c';
    recRow.textContent = `${rec.suitabilityLabel} · ${rec.arrivalSocPct}% est. arrival SoC`;
    meta.appendChild(recRow);
  }

  const demand = rec?.demandPrediction || station.demandPrediction;
  if (demand) {
    const dRow = document.createElement('div');
    dRow.style.marginTop = '3px';
    dRow.style.color = '#334155';
    dRow.textContent = `Demand proxy: ${demand.demandLevel} (${demand.predictedSessionCount} sessions/hr · ${demand.intervalLabel})`;
    meta.appendChild(dRow);
  }

  const note = document.createElement('div');
  note.style.marginTop = '5px';
  note.style.fontSize = '10.5px';
  note.style.color = '#64748b';
  note.textContent = 'No live occupancy or wait-time feed connected.';
  meta.appendChild(note);

  wrap.appendChild(meta);

  if (onSelect) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = 'Inspect station details';
    btn.style.marginTop = '8px';
    btn.style.width = '100%';
    btn.style.padding = '6px 10px';
    btn.style.borderRadius = '8px';
    btn.style.border = 'none';
    btn.style.background = '#0f172a';
    btn.style.color = '#ffffff';
    btn.style.fontSize = '11.5px';
    btn.style.fontWeight = '600';
    btn.style.cursor = 'pointer';
    btn.addEventListener('click', () => onSelect(station.id));
    wrap.appendChild(btn);
  }

  return wrap;
}

export function VoltaraMap({
  stations = [],
  recommendations = [],
  routes = [],
  selectedRouteId = null,
  trafficSegments = [],
  trafficMode = 'current',
  origin = null,
  destination = null,
  highlightStationId = null,
  onMapClick,
  onStationSelect,
  heightClass = 'h-[440px]',
}: VoltaraMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerGroupRef = useRef<L.LayerGroup | null>(null);
  const clickHandlerRef = useRef(onMapClick);

  useEffect(() => {
    clickHandlerRef.current = onMapClick;
  }, [onMapClick]);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: TVM_CENTER,
      zoom: 12,
      scrollWheelZoom: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    map.on('click', (e: L.LeafletMouseEvent) => {
      if (clickHandlerRef.current) {
        clickHandlerRef.current({ lat: Number(e.latlng.lat.toFixed(5)), lng: Number(e.latlng.lng.toFixed(5)) });
      }
    });

    const group = L.layerGroup().addTo(map);
    mapRef.current = map;
    layerGroupRef.current = group;

    return () => {
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const group = layerGroupRef.current;
    if (!map || !group) return;

    group.clearLayers();
    const boundsPoints: [number, number][] = [];

    // 1. Traffic road segments
    for (const seg of trafficSegments) {
      const level = trafficMode === 'predicted' ? seg.predictedTrafficLevel : seg.trafficLevel;
      const speed = trafficMode === 'predicted' ? seg.predictedSpeedKmh : seg.currentSpeedKmh;
      const line = L.polyline(seg.coordinates, {
        color: trafficColor(level),
        weight: seg.roadType === 'highway' ? 6 : 4.5,
        opacity: 0.85,
        dashArray: trafficMode === 'predicted' ? '8, 6' : undefined,
      });

      const popup = document.createElement('div');
      popup.style.fontFamily = "'DM Sans', sans-serif";
      popup.style.fontSize = '12px';
      const t = document.createElement('div');
      t.style.fontWeight = '700';
      t.style.color = '#0f172a';
      t.textContent = seg.name;
      const s = document.createElement('div');
      s.style.marginTop = '4px';
      s.style.color = '#334155';
      s.textContent = `${trafficMode === 'predicted' ? 'Predicted' : 'Current'} speed: ${speed} km/h (free-flow ${seg.freeFlowSpeedKmh} km/h)`;
      const l = document.createElement('div');
      l.style.marginTop = '2px';
      l.style.color = trafficColor(level);
      l.style.fontWeight = '600';
      l.textContent = `Condition: ${level} · ${seg.dataSource}`;
      popup.append(t, s, l);

      line.bindPopup(popup);
      line.addTo(group);
      seg.coordinates.forEach((pt) => boundsPoints.push(pt));
    }

    // 2. Candidate / active routes
    for (const route of routes) {
      const isActive = !selectedRouteId || route.id === selectedRouteId;
      const line = L.polyline(route.coordinates, {
        color: isActive ? '#1d4ed8' : '#94a3b8',
        weight: isActive ? 5 : 3,
        opacity: isActive ? 0.9 : 0.65,
        dashArray: isActive ? undefined : '6, 6',
      });
      const rPopup = document.createElement('div');
      rPopup.style.fontFamily = "'DM Sans', sans-serif";
      rPopup.style.fontSize = '12px';
      rPopup.textContent = `${route.label} · ${route.distanceKm} km · ${route.estimatedMinutes} min`;
      line.bindPopup(rPopup);
      line.addTo(group);
      route.coordinates.forEach((pt) => boundsPoints.push(pt));
    }

    // 3. Stations
    const recMap = new Map<string, StationRecommendation>();
    recommendations.forEach((r) => recMap.set(r.station.id, r));

    const stationsToRender =
      stations.length > 0 ? stations : recommendations.map((r) => r.station);

    for (const st of stationsToRender) {
      const rec = recMap.get(st.id);
      const isHighlighted = highlightStationId === st.id;
      let color = '#0f172a';
      let label = 'EV';
      let size = isHighlighted ? 34 : 26;

      if (rec) {
        if (rec.suitabilityLabel === 'Recommended Primary') {
          color = '#0f766e';
          label = 'P1';
          size = 34;
        } else if (rec.suitabilityLabel === 'Feasible Backup') {
          color = '#1d4ed8';
          label = 'B';
          size = 28;
        } else {
          color = '#64748b';
          label = 'X';
          size = 24;
        }
      } else if (st.sourceType === 'imported_dataset') {
        color = '#0284c7';
        label = 'IM';
      } else if (st.sourceType === 'demonstration_sample') {
        color = '#b45309';
        label = 'DM';
      }

      const marker = L.marker([st.lat, st.lng], {
        icon: createPinElement(color, label, size),
      });
      marker.bindPopup(buildStationPopupNode(st, rec, onStationSelect));
      marker.addTo(group);
      boundsPoints.push([st.lat, st.lng]);
    }

    // 4. Origin & Destination markers
    if (origin) {
      const oMarker = L.marker([origin.lat, origin.lng], {
        icon: createPinElement('#1d4ed8', 'A', 30),
      });
      const op = document.createElement('div');
      op.textContent = `Origin: ${origin.name}`;
      op.style.fontSize = '12px';
      op.style.fontWeight = '600';
      oMarker.bindPopup(op);
      oMarker.addTo(group);
      boundsPoints.push([origin.lat, origin.lng]);
    }

    if (destination) {
      const dMarker = L.marker([destination.lat, destination.lng], {
        icon: createPinElement('#0f172a', 'B', 30),
      });
      const dp = document.createElement('div');
      dp.textContent = `Destination: ${destination.name}`;
      dp.style.fontSize = '12px';
      dp.style.fontWeight = '600';
      dMarker.bindPopup(dp);
      dMarker.addTo(group);
      boundsPoints.push([destination.lat, destination.lng]);
    }

    if (boundsPoints.length >= 2) {
      const b = L.latLngBounds(boundsPoints);
      if (b.isValid()) {
        map.fitBounds(b, { padding: [36, 36], maxZoom: 14 });
      }
    }
  }, [
    stations,
    recommendations,
    routes,
    selectedRouteId,
    trafficSegments,
    trafficMode,
    origin,
    destination,
    highlightStationId,
    onStationSelect,
  ]);

  return (
    <div
      ref={containerRef}
      className={`w-full ${heightClass} rounded-xl border border-slate-200 overflow-hidden bg-slate-100`}
      aria-label="Interactive OpenStreetMap view of Thiruvananthapuram"
    />
  );
}
