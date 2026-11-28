import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Maximize2 } from 'lucide-react';
import {
  AIRFIELDS,
  HELIPADS,
  MAP_HALF_M,
  MAP_SIZE_M,
  THI_NAI_BRIDGE,
  worldToGridLabel,
} from '../sim/airfields';
import {
  drawOsmTileLayer,
  getTacticalMapBitmap,
  subscribeOsmTileUpdates,
} from '../sim/mapBitmap';
import type { CheckpointGate, CustomMapInfo, VortexField } from '../sim/types';

interface MinimapProps {
  aircraftX: number;
  aircraftZ: number;
  headingDeg: number;
  gates: CheckpointGate[];
  vortices: VortexField[];
  selectedAirfieldId: string;
  customMap?: CustomMapInfo | null;
  onOpenFullMap: () => void;
}

const ZOOM_RANGES = [4000, 8000, 15000] as const;

export const Minimap: React.FC<MinimapProps> = ({
  aircraftX,
  aircraftZ,
  headingDeg,
  gates,
  vortices,
  selectedAirfieldId,
  customMap = null,
  onOpenFullMap,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [zoomIdx, setZoomIdx] = useState<number>(0);
  const [tileTick, setTileTick] = useState(0);

  const baseMapCanvas = useMemo(() => getTacticalMapBitmap(), []);
  const viewRangeM = customMap
    ? zoomIdx === 2
      ? Math.max(2000, Math.ceil(customMap.halfExtentM * 2.1))
      : ZOOM_RANGES[zoomIdx]
    : ZOOM_RANGES[zoomIdx];
  const gridCell = customMap ? '3D' : worldToGridLabel(aircraftX, aircraftZ);

  useEffect(() => {
    return subscribeOsmTileUpdates(() => {
      setTileTick((t) => t + 1);
    });
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const size = canvas.clientWidth || 96;
    if (canvas.width !== Math.round(size * dpr) || canvas.height !== Math.round(size * dpr)) {
      canvas.width = Math.round(size * dpr);
      canvas.height = Math.round(size * dpr);
    }

    ctx.save();
    ctx.scale(dpr, dpr);

    // If 15km full map view (or full custom map), center on (0, 0); otherwise aircraft-centered North-Up radar
    const centerX = customMap ? (zoomIdx === 2 ? 0 : aircraftX) : viewRangeM >= MAP_SIZE_M ? 0 : aircraftX;
    const centerZ = customMap ? (zoomIdx === 2 ? 0 : aircraftZ) : viewRangeM >= MAP_SIZE_M ? 0 : aircraftZ;
    const halfViewM = viewRangeM / 2;

    const toMapX = (wx: number) => ((wx - centerX + halfViewM) / viewRangeM) * size;
    const toMapY = (wz: number) => ((wz - centerZ + halfViewM) / viewRangeM) * size;

    if (customMap) {
      // Clean Local Radar mode for imported 3D maps
      ctx.fillStyle = '#091526';
      ctx.fillRect(0, 0, size, size);

      // Subtle radar grid
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.14)';
      ctx.lineWidth = 1;
      for (let k = 1; k < 4; k++) {
        const p = (size * k) / 4;
        ctx.beginPath();
        ctx.moveTo(p, 0);
        ctx.lineTo(p, size);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(0, p);
        ctx.lineTo(size, p);
        ctx.stroke();
      }

      // Custom map bounding footprint rectangle
      const halfW = customMap.widthM * 0.5;
      const halfD = customMap.depthM * 0.5;
      const bx0 = toMapX(-halfW);
      const by0 = toMapY(-halfD);
      const bw = (customMap.widthM / viewRangeM) * size;
      const bh = (customMap.depthM / viewRangeM) * size;

      ctx.fillStyle = 'rgba(16, 185, 129, 0.14)';
      ctx.fillRect(bx0, by0, bw, bh);
      ctx.strokeStyle = 'rgba(52, 211, 153, 0.72)';
      ctx.lineWidth = 1.2;
      ctx.strokeRect(bx0, by0, bw, bh);

      // Origin (0,0) center marker
      const ox = toMapX(0);
      const oy = toMapY(0);
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.75)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(ox - 4, oy);
      ctx.lineTo(ox + 4, oy);
      ctx.moveTo(ox, oy - 4);
      ctx.lineTo(ox, oy + 4);
      ctx.stroke();
    } else {
      ctx.fillStyle = '#134468';
      ctx.fillRect(0, 0, size, size);

      // 1. Always render crisp 1:1 GPS-aligned Quy Nhon vector map underneath
      const texOriginX = toMapX(-MAP_HALF_M);
      const texOriginY = toMapY(-MAP_HALF_M);
      const texDrawSize = (MAP_SIZE_M / viewRangeM) * size;
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(baseMapCanvas, texOriginX, texOriginY, texDrawSize, texDrawSize);

      // 2. Overlay live OpenStreetMap tiles aligned identically in Web Mercator
      drawOsmTileLayer(ctx, size, centerX, centerZ, viewRangeM, 0.92);

      // 3. Subtle Cầu Thị Nại alignment line & Trung tâm Y tế Quy Nhơn (0,0) Red Cross badge
      const bwX = toMapX(THI_NAI_BRIDGE.west.x);
      const bwY = toMapY(THI_NAI_BRIDGE.west.z);
      const beX = toMapX(THI_NAI_BRIDGE.east.x);
      const beY = toMapY(THI_NAI_BRIDGE.east.z);
      ctx.strokeStyle = 'rgba(245, 158, 11, 0.85)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(bwX, bwY);
      ctx.lineTo(beX, beY);
      ctx.stroke();

      // Trung tam Y te Quy Nhon center pin (0, 0)
      const hx = toMapX(0);
      const hy = toMapY(0);
      if (hx >= -8 && hx <= size + 8 && hy >= -8 && hy <= size + 8) {
        ctx.fillStyle = '#ffffff';
        ctx.strokeStyle = '#dc2626';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(hx, hy, 4.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#dc2626';
        ctx.fillRect(hx - 1, hy - 3, 2, 6);
        ctx.fillRect(hx - 3, hy - 1, 6, 2);
      }

      // 4. Perimeter Airfields & Helipads (H)
      for (let i = 0; i < AIRFIELDS.length; i++) {
        const af = AIRFIELDS[i];
        const ax = toMapX(af.x);
        const ay = toMapY(af.z);
        if (ax < -8 || ax > size + 8 || ay < -8 || ay > size + 8) continue;

        const isActive = af.id === selectedAirfieldId;
        ctx.fillStyle = af.size === 'large' ? '#38bdf8' : '#facc15';
        ctx.fillRect(ax - 2.5, ay - 2.5, 5, 5);
        if (isActive) {
          ctx.strokeStyle = '#facc15';
          ctx.lineWidth = 1.2;
          ctx.strokeRect(ax - 4.5, ay - 4.5, 9, 9);
        }
      }

      for (let i = 0; i < HELIPADS.length; i++) {
        const hp = HELIPADS[i];
        const hx = toMapX(hp.x);
        const hy = toMapY(hp.z);
        if (hx < -8 || hx > size + 8 || hy < -8 || hy > size + 8) continue;
        ctx.fillStyle = '#065f46';
        ctx.strokeStyle = '#34d399';
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.arc(hx, hy, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#ecfdf5';
        ctx.font = 'bold 7px monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('H', hx, hy + 0.5);
      }

      // 5. Vortex & Thermal Zones
      for (let i = 0; i < vortices.length; i++) {
        const v = vortices[i];
        const vx = toMapX(v.center.x);
        const vy = toMapY(v.center.z);
        const vr = Math.max(3, (v.radius / viewRangeM) * size);
        if (vx < -vr || vx > size + vr || vy < -vr || vy > size + vr) continue;

        ctx.save();
        ctx.beginPath();
        ctx.arc(vx, vy, vr, 0, Math.PI * 2);
        ctx.strokeStyle =
          v.type === 'vortex' ? 'rgba(14, 165, 233, 0.8)' : 'rgba(217, 119, 6, 0.85)';
        ctx.lineWidth = 1.1;
        ctx.setLineDash([2.5, 2]);
        ctx.stroke();
        ctx.restore();
      }
    }

    // 6. Checkpoint Gates
    let foundNext = false;
    for (let i = 0; i < gates.length; i++) {
      const g = gates[i];
      const gx = toMapX(g.position.x);
      const gy = toMapY(g.position.z);
      const isNext = !g.passed && !foundNext;
      if (isNext) foundNext = true;

      const pad = 6;
      const drawX = isNext ? Math.max(pad, Math.min(size - pad, gx)) : gx;
      const drawY = isNext ? Math.max(pad, Math.min(size - pad, gy)) : gy;

      if (!isNext && (gx < -6 || gx > size + 6 || gy < -6 || gy > size + 6)) continue;

      ctx.beginPath();
      ctx.arc(drawX, drawY, isNext ? 3.5 : 2.1, 0, Math.PI * 2);
      ctx.fillStyle = g.passed ? '#10b981' : isNext ? '#f59e0b' : '#0284c7';
      ctx.fill();
      if (isNext) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }
    }

    // 7. Aircraft Icon & Heading Vector
    const cx = toMapX(aircraftX);
    const cy = toMapY(aircraftZ);
    const hdgRad = (headingDeg * Math.PI) / 180;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(hdgRad);

    ctx.beginPath();
    ctx.moveTo(0, -4);
    ctx.lineTo(0, -size * 0.24);
    ctx.strokeStyle = customMap ? 'rgba(226, 232, 240, 0.72)' : 'rgba(15, 23, 42, 0.72)';
    ctx.lineWidth = 1.4;
    ctx.setLineDash([3, 3]);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.beginPath();
    ctx.moveTo(0, -6.5);
    ctx.lineTo(6.5, 2);
    ctx.lineTo(2, 2);
    ctx.lineTo(2, 5.5);
    ctx.lineTo(-2, 5.5);
    ctx.lineTo(-2, 2);
    ctx.lineTo(-6.5, 2);
    ctx.closePath();
    ctx.fillStyle = customMap ? '#38bdf8' : '#0f172a';
    ctx.fill();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.restore();

    ctx.restore();
  }, [
    aircraftX,
    aircraftZ,
    headingDeg,
    gates,
    vortices,
    baseMapCanvas,
    viewRangeM,
    selectedAirfieldId,
    tileTick,
    customMap,
    zoomIdx,
  ]);

  return (
    <div className="pointer-events-auto relative h-[88px] w-[88px] sm:h-[120px] sm:w-[120px] shrink-0 overflow-hidden rounded-xl border border-white/25 bg-[#134468] shadow-lg">
      <button
        type="button"
        onClick={() => setZoomIdx((i) => (i + 1) % ZOOM_RANGES.length)}
        title="Chạm để đổi tầm thu phóng"
        className="block h-full w-full cursor-pointer"
        aria-label={customMap ? 'Radar Map 3D' : 'Minimap Quy Nhơn 15x15 km'}
      >
        <canvas ref={canvasRef} className="block h-full w-full" />
      </button>

      {/* Top-Left Grid Coordinate Badge */}
      <span className="pointer-events-none absolute left-1 top-1 rounded bg-[#0b1322]/85 px-1 py-0.5 font-mono-tabular text-[9px] font-bold text-amber-300">
        {gridCell}
      </span>

      {/* Top-Right Full Map / Portal Button */}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onOpenFullMap();
        }}
        title={customMap ? 'Quản lý Map 3D đã nạp' : 'Mở bản đồ Quy Nhơn 15×15 km (OpenStreetMap)'}
        aria-label={customMap ? 'Quản lý Map 3D' : 'Mở bản đồ Quy Nhơn 15×15 km'}
        className="absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded bg-[#0b1322]/85 text-sky-300 hover:bg-sky-500 hover:text-slate-950 transition-colors cursor-pointer"
      >
        <Maximize2 className="h-3 w-3" />
      </button>

      {/* Bottom Heading & Zoom Scale */}
      <span className="pointer-events-none absolute bottom-1 left-1 right-1 flex items-center justify-between rounded bg-[#0b1322]/65 px-1 py-0.2 text-[9px] font-mono-tabular font-semibold text-white">
        <span>{String(Math.round(headingDeg)).padStart(3, '0')}°</span>
        <span className="text-sky-200">{(viewRangeM / 1000).toFixed(viewRangeM >= 2000 ? 0 : 1)}km</span>
      </span>
    </div>
  );
};
