import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  X,
  PlaneTakeoff,
  PlaneLanding,
  Compass,
  MapPin,
  Cross,
  Layers,
  Navigation,
} from 'lucide-react';
import {
  AIRFIELDS,
  CENTER_ADDRESS,
  CENTER_NAME,
  formatLatLng,
  getAirfieldById,
  getLandmarkById,
  GRID_COLS,
  GRID_COL_LABELS,
  GRID_ROW_LABELS,
  HELIPADS,
  MAP_HALF_M,
  MAP_SIZE_M,
  QUY_NHON_LANDMARKS,
  THI_NAI_BRIDGE,
  worldToGeo,
  worldToGridLabel,
  type AirfieldSpec,
  type QuyNhonLandmarkSpec,
} from '../sim/airfields';
import {
  drawOsmTileLayer,
  getTacticalMapBitmap,
  subscribeOsmTileUpdates,
} from '../sim/mapBitmap';
import type { HelipadSpec, ScenarioId } from '../sim/types';

interface TacticalMapModalProps {
  open: boolean;
  onClose: () => void;
  aircraftX: number;
  aircraftZ: number;
  headingDeg: number;
  selectedAirfieldId: string;
  onSpawnAtAirfield: (airfieldId: string, scenario: ScenarioId) => void;
  onSpawnAtLandmark: (landmark: QuyNhonLandmarkSpec) => void;
  onSpawnAtHelipad?: (helipad: HelipadSpec) => void;
}

type MapTarget =
  | { kind: 'landmark'; item: QuyNhonLandmarkSpec }
  | { kind: 'airfield'; item: AirfieldSpec }
  | { kind: 'helipad'; item: HelipadSpec };

const MODAL_RANGES = [15000, 8000, 4000] as const;

export const TacticalMapModal: React.FC<TacticalMapModalProps> = ({
  open,
  onClose,
  aircraftX,
  aircraftZ,
  headingDeg,
  selectedAirfieldId,
  onSpawnAtAirfield,
  onSpawnAtLandmark,
  onSpawnAtHelipad,
}) => {
  const [target, setTarget] = useState<MapTarget>(() => ({
    kind: 'landmark',
    item: QUY_NHON_LANDMARKS[0], // Trung tâm Y tế TP Quy Nhơn (0, 0)
  }));
  const [layerMode, setLayerMode] = useState<'osm' | 'vector'>('osm');
  const [rangeIdx, setRangeIdx] = useState<number>(0);
  const [tileTick, setTileTick] = useState(0);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!open) return;
    return subscribeOsmTileUpdates(() => {
      setTileTick((t) => t + 1);
    });
  }, [open]);

  const baseMapCanvas = useMemo(() => getTacticalMapBitmap(), []);
  const viewRangeM = MODAL_RANGES[rangeIdx];
  const viewCenterX = viewRangeM >= MAP_SIZE_M ? 0 : target.item.x;
  const viewCenterZ = viewRangeM >= MAP_SIZE_M ? 0 : target.item.z;
  const aircraftGeo = worldToGeo(aircraftX, aircraftZ);

  const selectedEntity = useMemo(() => {
    if (target.kind === 'airfield') {
      const af = getAirfieldById(target.item.id);
      return { kind: 'airfield' as const, item: af };
    }
    if (target.kind === 'helipad') {
      return { kind: 'helipad' as const, item: target.item };
    }
    const lm = getLandmarkById(target.item.id);
    return { kind: 'landmark' as const, item: lm };
  }, [target]);

  useEffect(() => {
    if (!open) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const size = canvas.clientWidth || 520;
    if (canvas.width !== Math.round(size * dpr) || canvas.height !== Math.round(size * dpr)) {
      canvas.width = Math.round(size * dpr);
      canvas.height = Math.round(size * dpr);
    }

    ctx.save();
    ctx.scale(dpr, dpr);

    const halfView = viewRangeM * 0.5;
    const toPx = (wx: number) => ((wx - viewCenterX + halfView) / viewRangeM) * size;
    const toPy = (wz: number) => ((wz - viewCenterZ + halfView) / viewRangeM) * size;

    ctx.fillStyle = '#134468';
    ctx.fillRect(0, 0, size, size);

    // 1. Always render 1:1 GPS-aligned Quy Nhon GIS vector map underneath
    const texOriginX = toPx(-MAP_HALF_M);
    const texOriginY = toPy(-MAP_HALF_M);
    const texDrawSize = (MAP_SIZE_M / viewRangeM) * size;
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(baseMapCanvas, texOriginX, texOriginY, texDrawSize, texDrawSize);

    // 2. Overlay live OpenStreetMap tiles when OSM layer is active
    if (layerMode === 'osm') {
      drawOsmTileLayer(ctx, size, viewCenterX, viewCenterZ, viewRangeM, 0.94);
    }

    // 3. Draw 15x15 km outer perimeter & 6x6 grid overlay
    if (viewRangeM >= MAP_SIZE_M) {
      const cellPx = size / GRID_COLS;
      ctx.strokeStyle =
        layerMode === 'osm' ? 'rgba(15, 23, 42, 0.25)' : 'rgba(255, 255, 255, 0.16)';
      ctx.lineWidth = 1;
      for (let i = 1; i < GRID_COLS; i++) {
        const p = Math.round(i * cellPx) + 0.5;
        ctx.beginPath();
        ctx.moveTo(p, 0);
        ctx.lineTo(p, size);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, p);
        ctx.lineTo(size, p);
        ctx.stroke();
      }
    }

    // 4. Highlight Cầu Thị Nại bridge span
    ctx.save();
    ctx.strokeStyle = 'rgba(245, 158, 11, 0.9)';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(toPx(THI_NAI_BRIDGE.west.x), toPy(THI_NAI_BRIDGE.west.z));
    ctx.lineTo(toPx(THI_NAI_BRIDGE.east.x), toPy(THI_NAI_BRIDGE.east.z));
    ctx.stroke();
    ctx.restore();

    // 5. Draw 2 perimeter Airfields
    for (const af of AIRFIELDS) {
      const x = toPx(af.x);
      const y = toPy(af.z);
      if (x < -20 || x > size + 20 || y < -20 || y > size + 20) continue;
      const isFocused = selectedEntity.kind === 'airfield' && selectedEntity.item.id === af.id;
      const isCurrent = af.id === selectedAirfieldId;

      ctx.save();
      ctx.translate(x, y);
      ctx.fillStyle = af.size === 'large' ? '#0284c7' : '#d97706';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.4;
      ctx.fillRect(-5, -5, 10, 10);
      ctx.strokeRect(-5, -5, 10, 10);
      ctx.restore();

      if (isFocused || isCurrent) {
        ctx.strokeStyle = isFocused ? '#facc15' : '#34d399';
        ctx.lineWidth = isFocused ? 2 : 1.4;
        const r = isFocused ? 10 : 8;
        ctx.strokeRect(x - r, y - r, r * 2, r * 2);
      }

      ctx.font = 'bold 10px monospace';
      ctx.fillStyle = 'rgba(9, 17, 29, 0.85)';
      ctx.fillRect(x + 7, y - 6, 30, 13);
      ctx.fillStyle = '#7dd3fc';
      ctx.fillText(`SB ${af.gridLabel}`, x + 9, y + 3);
    }

    // 6. Draw Quy Nhon Landmarks + Center Hospital Crosshair (0, 0)
    for (const lm of QUY_NHON_LANDMARKS) {
      const lx = toPx(lm.x);
      const ly = toPy(lm.z);
      if (lx < -24 || lx > size + 24 || ly < -24 || ly > size + 24) continue;
      const isFocused = selectedEntity.kind === 'landmark' && selectedEntity.item.id === lm.id;

      if (lm.category === 'hospital') {
        // Center 15x15 km axis ring around Trung tâm Y tế Quy Nhơn
        ctx.save();
        ctx.strokeStyle = 'rgba(220, 38, 38, 0.45)';
        ctx.setLineDash([4, 4]);
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(lx, ly, (1500 / viewRangeM) * size, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();

        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#dc2626';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(lx, ly, 8.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#dc2626';
        ctx.fillRect(lx - 1.8, ly - 5.2, 3.6, 10.4);
        ctx.fillRect(lx - 5.2, ly - 1.8, 10.4, 3.6);
      } else {
        ctx.fillStyle =
          lm.category === 'bridge'
            ? '#f59e0b'
            : lm.category === 'port'
            ? '#0ea5e9'
            : lm.category === 'mountain'
            ? '#16a34a'
            : '#f43f5e';
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(lx, ly, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }

      if (isFocused) {
        ctx.strokeStyle = '#facc15';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(lx, ly, 12, 0, Math.PI * 2);
        ctx.stroke();
      }

      const labelText =
        lm.category === 'hospital' ? 'TT Y tế Quy Nhơn' : lm.name.replace(' (Phương Mai)', '');
      ctx.font = 'bold 10px sans-serif';
      const wLabel = ctx.measureText(labelText).width + 8;
      ctx.fillStyle =
        lm.category === 'hospital' ? 'rgba(153, 27, 27, 0.92)' : 'rgba(9, 17, 29, 0.85)';
      ctx.fillRect(lx + 9, ly - 7, wLabel, 14);
      ctx.fillStyle = isFocused || lm.category === 'hospital' ? '#fef08a' : '#f8fafc';
      ctx.fillText(labelText, lx + 13, ly + 3);
    }

    // 6b. Draw Helipad (H) targets
    for (const hp of HELIPADS) {
      const hx = toPx(hp.x);
      const hy = toPy(hp.z);
      if (hx < -20 || hx > size + 20 || hy < -20 || hy > size + 20) continue;
      const isFocused = selectedEntity.kind === 'helipad' && selectedEntity.item.id === hp.id;
      ctx.save();
      ctx.fillStyle = '#065f46';
      ctx.strokeStyle = isFocused ? '#facc15' : '#34d399';
      ctx.lineWidth = isFocused ? 2.2 : 1.5;
      ctx.beginPath();
      ctx.arc(hx, hy, 7.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ecfdf5';
      ctx.font = 'bold 9px monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('H', hx, hy + 0.5);
      ctx.restore();
    }

    // 7. Draw live aircraft marker
    const ax = toPx(aircraftX);
    const ay = toPy(aircraftZ);
    const hdgRad = (headingDeg * Math.PI) / 180;
    ctx.save();
    ctx.translate(ax, ay);
    ctx.rotate(hdgRad);
    ctx.beginPath();
    ctx.moveTo(0, -9);
    ctx.lineTo(8, 3);
    ctx.lineTo(2.2, 3);
    ctx.lineTo(2.2, 7.5);
    ctx.lineTo(-2.2, 7.5);
    ctx.lineTo(-2.2, 3);
    ctx.lineTo(-8, 3);
    ctx.closePath();
    ctx.fillStyle = '#0f172a';
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.8;
    ctx.stroke();
    ctx.restore();

    ctx.restore();
  }, [
    open,
    baseMapCanvas,
    aircraftX,
    aircraftZ,
    headingDeg,
    selectedEntity,
    selectedAirfieldId,
    layerMode,
    viewRangeM,
    viewCenterX,
    viewCenterZ,
    tileTick,
  ]);

  if (!open) return null;

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const halfView = viewRangeM * 0.5;
    const clickX = viewCenterX - halfView + ((e.clientX - rect.left) / rect.width) * viewRangeM;
    const clickZ = viewCenterZ - halfView + ((e.clientY - rect.top) / rect.height) * viewRangeM;

    let bestDist = Infinity;
    let bestTarget: MapTarget | null = null;

    for (const lm of QUY_NHON_LANDMARKS) {
      const d = Math.hypot(clickX - lm.x, clickZ - lm.z);
      if (d < bestDist) {
        bestDist = d;
        bestTarget = { kind: 'landmark', item: lm };
      }
    }
    for (const af of AIRFIELDS) {
      const d = Math.hypot(clickX - af.x, clickZ - af.z);
      if (d < bestDist) {
        bestDist = d;
        bestTarget = { kind: 'airfield', item: af };
      }
    }
    for (const hp of HELIPADS) {
      const d = Math.hypot(clickX - hp.x, clickZ - hp.z);
      if (d < bestDist) {
        bestDist = d;
        bestTarget = { kind: 'helipad', item: hp };
      }
    }
    if (bestTarget && bestDist < viewRangeM * 0.14) {
      setTarget(bestTarget);
    }
  };

  const distFromCenterKm = (
    Math.hypot(selectedEntity.item.x, selectedEntity.item.z) / 1000
  ).toFixed(2);

  return (
    <div
      className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-black/70 p-2.5 sm:p-4"
      onClick={onClose}
    >
      <div
        className="flex max-h-[94dvh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-white/15 bg-[#0b1322] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-2 border-b border-white/10 px-4 py-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <Compass className="h-5 w-5 text-amber-400 shrink-0" />
            <div className="min-w-0">
              <h2 className="font-display text-base sm:text-lg font-bold text-white truncate">
                Bản đồ Quy Nhơn 15 × 15 km · Tâm {CENTER_NAME}
              </h2>
              <p className="text-[11px] sm:text-xs text-slate-400 truncate">
                {CENTER_ADDRESS} · GPS máy bay:{' '}
                <strong className="text-sky-300 font-mono-tabular">
                  {formatLatLng(aircraftGeo.lat, aircraftGeo.lng)}
                </strong>{' '}
                ({worldToGridLabel(aircraftX, aircraftZ)})
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setLayerMode((m) => (m === 'osm' ? 'vector' : 'osm'))}
              className="flex h-8 items-center gap-1.5 rounded-lg border border-sky-400/40 bg-sky-500/15 px-2.5 text-xs font-medium text-sky-200 hover:bg-sky-500/25 cursor-pointer"
              title="Đổi lớp nền OpenStreetMap / Bản đồ Địa hình Vector"
            >
              <Layers className="h-3.5 w-3.5" />
              <span>{layerMode === 'osm' ? 'OpenStreetMap' : 'Địa hình GIS'}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 bg-slate-900 text-slate-300 hover:text-white cursor-pointer shrink-0"
              aria-label="Đóng bản đồ"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="grid flex-1 grid-cols-1 gap-3 overflow-y-auto p-3 sm:p-4 lg:grid-cols-12">
          {/* Interactive 15x15 km OpenStreetMap + Vector Canvas */}
          <div className="lg:col-span-7 flex flex-col items-center justify-center gap-2">
            <div className="relative aspect-square w-full max-w-[520px] overflow-hidden rounded-lg border border-white/15 bg-[#134468]">
              <canvas
                ref={canvasRef}
                onClick={handleCanvasClick}
                className="block h-full w-full cursor-crosshair"
              />

              {/* Top-left Zoom Range Switcher */}
              <div className="absolute left-2 top-2 flex items-center gap-1 rounded-md border border-white/15 bg-[#09111d]/85 p-0.5 text-[10px] font-mono-tabular">
                {MODAL_RANGES.map((rng, idx) => (
                  <button
                    key={rng}
                    type="button"
                    onClick={() => setRangeIdx(idx)}
                    className={`rounded px-2 py-0.5 font-semibold cursor-pointer ${
                      rangeIdx === idx
                        ? 'bg-amber-400 text-slate-950'
                        : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {rng / 1000}km
                  </button>
                ))}
              </div>

              {/* Bottom legend + OSM attribution */}
              <div className="pointer-events-none absolute bottom-1.5 left-1.5 right-1.5 flex flex-wrap items-center justify-between gap-1 rounded bg-[#09111d]/86 px-2 py-1 text-[10px] text-slate-200">
                <span>1 ô = 2.5 × 2.5 km · © OpenStreetMap</span>
                <span className="flex items-center gap-2">
                  <span className="inline-flex items-center gap-1">
                    <span className="inline-block h-2.5 w-2.5 rounded-full border border-red-600 bg-white" />
                    TT Y tế
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="inline-block h-2.5 w-2.5 rounded-full bg-amber-500" />
                    Cầu Thị Nại
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <span className="inline-block h-2.5 w-2.5 rounded-[1px] bg-sky-500" />
                    Sân bay
                  </span>
                </span>
              </div>
            </div>
          </div>

          {/* Right Target Inspector & Quy Nhon Landmarks / Airfields List */}
          <div className="lg:col-span-5 flex flex-col justify-between gap-3">
            {/* Selected Target Card */}
            <div className="rounded-lg border border-amber-400/35 bg-slate-900/85 p-3 space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="rounded bg-amber-400 px-1.5 py-0.5 font-mono-tabular text-xs font-bold text-slate-950">
                      {selectedEntity.item.gridLabel}
                    </span>
                      <span className="text-xs font-medium text-sky-300">
                      {selectedEntity.kind === 'landmark'
                        ? 'Địa danh Quy Nhơn'
                        : selectedEntity.kind === 'helipad'
                        ? 'Bãi đáp Trực thăng (H)'
                        : 'Sân bay / Đường băng'}
                    </span>
                  </div>
                  <h3 className="mt-1 text-sm font-semibold text-white truncate">
                    {selectedEntity.item.name}
                  </h3>
                  {selectedEntity.kind === 'landmark' && (
                    <p className="text-[11px] text-slate-400 truncate">
                      {selectedEntity.item.subtitle}
                    </p>
                  )}
                </div>
                {selectedEntity.kind === 'landmark' &&
                selectedEntity.item.category === 'hospital' ? (
                  <Cross className="h-4 w-4 text-red-400 shrink-0 mt-0.5" />
                ) : (
                  <MapPin className="h-4 w-4 text-amber-400 shrink-0 mt-0.5" />
                )}
              </div>

              <div className="grid grid-cols-2 gap-1.5 rounded border border-white/10 bg-[#09111d]/70 p-2 text-[11px] font-mono-tabular">
                <div>
                  <div className="text-slate-400">Tọa độ GPS</div>
                  <div className="font-semibold text-white">
                    {formatLatLng(selectedEntity.item.lat, selectedEntity.item.lng)}
                  </div>
                </div>
                <div>
                  <div className="text-slate-400">Cách tâm TT Y tế</div>
                  <div className="font-semibold text-amber-300">{distFromCenterKm} km</div>
                </div>
              </div>

              {selectedEntity.kind === 'airfield' ? (
                <div className="space-y-1.5 pt-1">
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        onSpawnAtAirfield(selectedEntity.item.id, 'runway');
                        onClose();
                      }}
                      className="flex min-h-[38px] items-center justify-center gap-1.5 rounded-md bg-amber-400 px-2.5 py-1.5 text-xs font-semibold text-slate-950 hover:bg-amber-300 transition-colors cursor-pointer"
                    >
                      <PlaneTakeoff className="h-3.5 w-3.5 shrink-0" />
                      <span>Cất cánh tại đây</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onSpawnAtAirfield(selectedEntity.item.id, 'approach');
                        onClose();
                      }}
                      className="flex min-h-[38px] items-center justify-center gap-1.5 rounded-md border border-sky-400/50 bg-sky-500/20 px-2.5 py-1.5 text-xs font-semibold text-sky-200 hover:bg-sky-500/30 transition-colors cursor-pointer"
                    >
                      <PlaneLanding className="h-3.5 w-3.5 shrink-0" />
                      <span>Tiếp cận hạ cánh</span>
                    </button>
                  </div>
                </div>
              ) : selectedEntity.kind === 'helipad' ? (
                <button
                  type="button"
                  onClick={() => {
                    onSpawnAtHelipad?.(selectedEntity.item);
                    onClose();
                  }}
                  className="flex w-full min-h-[38px] items-center justify-center gap-1.5 rounded-md bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-emerald-400 transition-colors cursor-pointer"
                >
                  <Navigation className="h-3.5 w-3.5 shrink-0" />
                  <span>Cất cánh trực thăng từ bãi đáp {selectedEntity.item.shortLabel}</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    onSpawnAtLandmark(selectedEntity.item);
                    onClose();
                  }}
                  className="flex w-full min-h-[38px] items-center justify-center gap-1.5 rounded-md bg-amber-400 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-amber-300 transition-colors cursor-pointer"
                >
                  <Navigation className="h-3.5 w-3.5 shrink-0" />
                  <span>Bay qua địa điểm này ({selectedEntity.item.flyOverAltM}m)</span>
                </button>
              )}
            </div>

            {/* Scrollable List of Quy Nhon Landmarks & 2 Airstrips */}
            <div className="flex-1 min-h-0 flex flex-col">
              <div className="mb-1.5 flex items-center justify-between text-xs font-medium text-slate-300">
                <span>Địa danh &amp; Sân bay Quy Nhơn</span>
                <span className="text-[11px] text-slate-400">15 × 15 km</span>
              </div>
              <div className="max-h-56 overflow-y-auto space-y-1 pr-1">
                {QUY_NHON_LANDMARKS.map((lm) => {
                  const active =
                    selectedEntity.kind === 'landmark' && selectedEntity.item.id === lm.id;
                  return (
                    <button
                      key={lm.id}
                      type="button"
                      onClick={() => setTarget({ kind: 'landmark', item: lm })}
                      className={`w-full flex items-center justify-between gap-2 rounded-md border px-2.5 py-1.5 text-left text-xs transition-colors cursor-pointer ${
                        active
                          ? 'border-amber-400 bg-amber-500/15 text-white'
                          : 'border-white/8 bg-slate-900/70 text-slate-300 hover:border-white/25'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className={`shrink-0 rounded px-1.5 py-0.5 font-mono-tabular text-[10px] font-bold ${
                            lm.category === 'hospital'
                              ? 'bg-red-500/25 text-red-200 border border-red-400/50'
                              : 'bg-amber-500/20 text-amber-300 border border-amber-400/35'
                          }`}
                        >
                          {lm.gridLabel}
                        </span>
                        <span className="truncate">{lm.name}</span>
                      </div>
                      <span className="shrink-0 font-mono-tabular text-[10px] text-slate-400">
                        {lm.category === 'hospital' ? 'Tâm (0,0)' : `${lm.flyOverAltM}m`}
                      </span>
                    </button>
                  );
                })}

                {HELIPADS.map((hp) => {
                  const active =
                    selectedEntity.kind === 'helipad' && selectedEntity.item.id === hp.id;
                  return (
                    <button
                      key={hp.id}
                      type="button"
                      onClick={() => setTarget({ kind: 'helipad', item: hp })}
                      className={`w-full flex items-center justify-between gap-2 rounded-md border px-2.5 py-1.5 text-left text-xs transition-colors cursor-pointer ${
                        active
                          ? 'border-emerald-400 bg-emerald-500/15 text-white'
                          : 'border-white/8 bg-slate-900/70 text-slate-300 hover:border-white/25'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="shrink-0 rounded px-1.5 py-0.5 font-mono-tabular text-[10px] font-bold bg-emerald-500/25 text-emerald-300 border border-emerald-400/35">
                          H {hp.gridLabel}
                        </span>
                        <span className="truncate">{hp.name}</span>
                      </div>
                      <span className="shrink-0 font-mono-tabular text-[10px] text-emerald-300">
                        Helipad
                      </span>
                    </button>
                  );
                })}

                {AIRFIELDS.map((af) => {
                  const active =
                    selectedEntity.kind === 'airfield' && selectedEntity.item.id === af.id;
                  return (
                    <button
                      key={af.id}
                      type="button"
                      onClick={() => setTarget({ kind: 'airfield', item: af })}
                      className={`w-full flex items-center justify-between gap-2 rounded-md border px-2.5 py-1.5 text-left text-xs transition-colors cursor-pointer ${
                        active
                          ? 'border-sky-400 bg-sky-500/15 text-white'
                          : 'border-white/8 bg-slate-900/70 text-slate-300 hover:border-white/25'
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="shrink-0 rounded px-1.5 py-0.5 font-mono-tabular text-[10px] font-bold bg-sky-500/25 text-sky-300 border border-sky-400/35">
                          {af.gridLabel}
                        </span>
                        <span className="truncate">{af.name}</span>
                      </div>
                      <span className="shrink-0 font-mono-tabular text-[10px] text-sky-300">
                        Sân bay
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Grid Index Reference Strip */}
            <div className="hidden sm:flex items-center justify-between rounded border border-white/10 bg-slate-900/60 px-2.5 py-1.5 text-[10px] font-mono-tabular text-slate-400">
              <span>Hàng: {GRID_ROW_LABELS.join(' ')}</span>
              <span>Cột: {GRID_COL_LABELS.join(' ')}</span>
              <span>15 × 15 km</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
