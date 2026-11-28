import {
  AIRFIELDS,
  CENTER_LAT,
  CENTER_LNG,
  geoToWorld,
  GRID_COLS,
  GRID_COL_LABELS,
  GRID_ROWS,
  GRID_ROW_LABELS,
  MAP_HALF_M,
  MAP_SIZE_M,
  RESIDENTIAL_ZONES,
  ROAD_PATHS,
  THI_NAI_BRIDGE,
  worldToGeo,
} from './airfields';
import { groundHeightAt, isPhuongMaiSandDune, SEA_LEVEL } from './terrainMath';

let cachedBitmap: HTMLCanvasElement | null = null;
const BITMAP_SIZE = 640;

/**
 * Generates (and caches) a 640x640 top-down 15x15 km Quy Nhon GIS vector/topographic canvas
 * centered at Trung tam Y te TP Quy Nhon (0, 0). Acts both as standalone Vector mode and instant OSM underlay.
 */
export function getTacticalMapBitmap(): HTMLCanvasElement {
  if (cachedBitmap) return cachedBitmap;

  const offscreen = document.createElement('canvas');
  offscreen.width = BITMAP_SIZE;
  offscreen.height = BITMAP_SIZE;
  const ctx = offscreen.getContext('2d');
  if (!ctx) return offscreen;

  const img = ctx.createImageData(BITMAP_SIZE, BITMAP_SIZE);
  const data = img.data;

  for (let py = 0; py < BITMAP_SIZE; py++) {
    const wz = -MAP_HALF_M + (py / (BITMAP_SIZE - 1)) * MAP_SIZE_M;
    for (let px = 0; px < BITMAP_SIZE; px++) {
      const wx = -MAP_HALF_M + (px / (BITMAP_SIZE - 1)) * MAP_SIZE_M;
      const h = groundHeightAt(wx, wz);
      const idx = (py * BITMAP_SIZE + px) * 4;

      if (h <= SEA_LEVEL + 0.25) {
        // Distinguish enclosed brackish Dam Thi Nai / Ho Phu Hoa from deeper Vịnh Quy Nhơn / Biển Đông
        const inLagoon = wx > -2200 && wx < 2400 && wz < -600;
        const inLake = wx < -3500 && Math.abs(wz) < 800;
        if (inLagoon || inLake) {
          data[idx] = 28;
          data[idx + 1] = 86;
          data[idx + 2] = 114;
        } else {
          data[idx] = 19;
          data[idx + 1] = 68;
          data[idx + 2] = 104;
        }
      } else if (h <= SEA_LEVEL + 2.3 || (h < 48 && isPhuongMaiSandDune(wx, wz))) {
        data[idx] = 212;
        data[idx + 1] = 194;
        data[idx + 2] = 148;
      } else if (h < 35) {
        const t = Math.min(1, h / 35);
        data[idx] = Math.round(98 + t * 10);
        data[idx + 1] = Math.round(134 + t * 12);
        data[idx + 2] = Math.round(86 + t * 8);
      } else if (h < 180) {
        const t = (h - 35) / 145;
        data[idx] = Math.round(82 - t * 14);
        data[idx + 1] = Math.round(124 - t * 24);
        data[idx + 2] = Math.round(72 - t * 14);
      } else {
        const t = Math.min(1, (h - 180) / 190);
        data[idx] = Math.round(92 + t * 54);
        data[idx + 1] = Math.round(112 + t * 44);
        data[idx + 2] = Math.round(84 + t * 40);
      }
      data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);

  const toPx = (wx: number) => ((wx + MAP_HALF_M) / MAP_SIZE_M) * BITMAP_SIZE;
  const toPy = (wz: number) => ((wz + MAP_HALF_M) / MAP_SIZE_M) * BITMAP_SIZE;

  // Urban built-up ward footprints
  for (const rz of RESIDENTIAL_ZONES) {
    const cx = toPx(rz.x);
    const cy = toPy(rz.z);
    const rxPx = (rz.rx / MAP_SIZE_M) * BITMAP_SIZE * 0.72;
    const rzPx = (rz.rz / MAP_SIZE_M) * BITMAP_SIZE * 0.72;

    ctx.fillStyle =
      rz.style === 'quynhon-village'
        ? 'rgba(203, 178, 138, 0.35)'
        : 'rgba(195, 198, 202, 0.42)';
    ctx.beginPath();
    ctx.ellipse(cx, cy, Math.max(6, rxPx), Math.max(5, rzPx), 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Draw Quy Nhon street & arterial network (cased roads)
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const road of ROAD_PATHS) {
    if (road.points.length < 2) continue;
    const outerW = road.kind === 'street' ? 2.4 : road.kind === 'bridge' ? 4.4 : 3.8;
    const innerW = road.kind === 'street' ? 1.4 : road.kind === 'bridge' ? 2.6 : 2.3;
    const innerColor =
      road.kind === 'coastal'
        ? '#fde68a'
        : road.kind === 'bridge'
        ? '#fef08a'
        : road.kind === 'arterial'
        ? '#f8fafc'
        : '#cbd5e1';

    ctx.strokeStyle = 'rgba(15, 23, 42, 0.75)';
    ctx.lineWidth = outerW;
    ctx.beginPath();
    ctx.moveTo(toPx(road.points[0][0]), toPy(road.points[0][1]));
    for (let i = 1; i < road.points.length; i++) {
      ctx.lineTo(toPx(road.points[i][0]), toPy(road.points[i][1]));
    }
    ctx.stroke();

    ctx.strokeStyle = innerColor;
    ctx.lineWidth = innerW;
    ctx.stroke();
  }

  // Highlight Cầu Thị Nại bridge span over Đầm Thị Nại
  ctx.strokeStyle = '#f59e0b';
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.moveTo(toPx(THI_NAI_BRIDGE.west.x), toPy(THI_NAI_BRIDGE.west.z));
  ctx.lineTo(toPx(THI_NAI_BRIDGE.east.x), toPy(THI_NAI_BRIDGE.east.z));
  ctx.stroke();
  ctx.restore();

  // Subtle 6x6 tactical grid (2.5 km x 2.5 km per cell)
  const cellPx = BITMAP_SIZE / GRID_COLS;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.lineWidth = 1;
  for (let i = 1; i < GRID_COLS; i++) {
    const p = Math.round(i * cellPx) + 0.5;
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, BITMAP_SIZE);
    ctx.stroke();
  }
  for (let i = 1; i < GRID_ROWS; i++) {
    const p = Math.round(i * cellPx) + 0.5;
    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(BITMAP_SIZE, p);
    ctx.stroke();
  }

  // Draw the 2 perimeter airstrips
  for (const af of AIRFIELDS) {
    const cx = toPx(af.x);
    const cy = toPy(af.z);
    const lenPx = Math.max(10, (af.length / MAP_SIZE_M) * BITMAP_SIZE);
    const widPx = af.size === 'large' ? 3.8 : 2.6;

    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate((af.headingDeg * Math.PI) / 180);
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(-widPx / 2, -lenPx / 2, widPx, lenPx);
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(-0.5, -lenPx / 2 + 1, 1, lenPx - 2);
    ctx.restore();
  }

  // Grid cell edge labels (A-F, 1-6)
  ctx.font = 'bold 11px monospace';
  ctx.fillStyle = 'rgba(226, 232, 240, 0.72)';
  for (let c = 0; c < GRID_COLS; c++) {
    ctx.fillText(GRID_COL_LABELS[c], c * cellPx + 5, 13);
  }
  for (let r = 0; r < GRID_ROWS; r++) {
    if (r === 0) continue;
    ctx.fillText(GRID_ROW_LABELS[r], 5, r * cellPx + 14);
  }

  cachedBitmap = offscreen;
  return offscreen;
}

// =============================================================================
// OPENSTREETMAP SLIPPY TILE CACHE & WEB MERCATOR COMPOSITOR (Zero API Key)
// =============================================================================
interface OsmTileRecord {
  status: 'loading' | 'ready' | 'error';
  img?: HTMLImageElement;
}

const osmTileCache = new Map<string, OsmTileRecord>();
const osmListeners = new Set<() => void>();

export function subscribeOsmTileUpdates(listener: () => void): () => void {
  osmListeners.add(listener);
  return () => {
    osmListeners.delete(listener);
  };
}

function notifyOsmListeners(): void {
  osmListeners.forEach((fn) => fn());
}

function lngToTileX(lng: number, z: number): number {
  return ((lng + 180) / 360) * Math.pow(2, z);
}

function latToTileY(lat: number, z: number): number {
  const latRad = (lat * Math.PI) / 180;
  return (
    ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) *
    Math.pow(2, z)
  );
}

function tileXToLng(tx: number, z: number): number {
  return (tx / Math.pow(2, z)) * 360 - 180;
}

function tileYToLat(ty: number, z: number): number {
  const n = Math.PI - (2 * Math.PI * ty) / Math.pow(2, z);
  return (180 / Math.PI) * Math.atan(0.5 * (Math.exp(n) - Math.exp(-n)));
}

function requestOsmTile(z: number, x: number, y: number): OsmTileRecord {
  const key = `${z}/${x}/${y}`;
  const existing = osmTileCache.get(key);
  if (existing) return existing;

  const rec: OsmTileRecord = { status: 'loading' };
  osmTileCache.set(key, rec);

  const img = new Image();
  img.crossOrigin = 'anonymous';
  img.decoding = 'async';
  img.onload = () => {
    rec.status = 'ready';
    rec.img = img;
    notifyOsmListeners();
  };
  img.onerror = () => {
    rec.status = 'error';
  };
  img.src = `https://tile.openstreetmap.org/${z}/${x}/${y}.png`;
  return rec;
}

/**
 * Composites real OpenStreetMap tiles aligned 1:1 with the 15x15 km Quy Nhon world coordinates
 * onto the target canvas context. Falls back gracefully per-tile to the procedural vector underlay.
 */
export function drawOsmTileLayer(
  ctx: CanvasRenderingContext2D,
  canvasSizePx: number,
  centerWorldX: number,
  centerWorldZ: number,
  viewRangeM: number,
  opacity = 0.94
): number {
  const halfView = viewRangeM * 0.5;
  const nwGeo = worldToGeo(centerWorldX - halfView, centerWorldZ - halfView);
  const seGeo = worldToGeo(centerWorldX + halfView, centerWorldZ + halfView);

  // Choose Web Mercator zoom so ~3-6 tiles span the viewport cleanly
  const zoom =
    viewRangeM <= 4500 ? 14 : viewRangeM <= 9000 ? 13 : 12;
  const maxTile = Math.pow(2, zoom) - 1;

  const minTx = Math.max(0, Math.floor(lngToTileX(nwGeo.lng, zoom)));
  const maxTx = Math.min(maxTile, Math.floor(lngToTileX(seGeo.lng, zoom)));
  const minTy = Math.max(0, Math.floor(latToTileY(nwGeo.lat, zoom)));
  const maxTy = Math.min(maxTile, Math.floor(latToTileY(seGeo.lat, zoom)));

  const toMapX = (wx: number) => ((wx - centerWorldX + halfView) / viewRangeM) * canvasSizePx;
  const toMapY = (wz: number) => ((wz - centerWorldZ + halfView) / viewRangeM) * canvasSizePx;

  let loadedCount = 0;
  ctx.save();
  ctx.globalAlpha = opacity;
  ctx.imageSmoothingEnabled = true;

  for (let tx = minTx; tx <= maxTx; tx++) {
    for (let ty = minTy; ty <= maxTy; ty++) {
      const rec = requestOsmTile(zoom, tx, ty);
      if (rec.status !== 'ready' || !rec.img) continue;

      const westLng = tileXToLng(tx, zoom);
      const eastLng = tileXToLng(tx + 1, zoom);
      const northLat = tileYToLat(ty, zoom);
      const southLat = tileYToLat(ty + 1, zoom);

      const nwWorld = geoToWorld(northLat, westLng);
      const seWorld = geoToWorld(southLat, eastLng);

      const x0 = toMapX(nwWorld.x);
      const y0 = toMapY(nwWorld.z);
      const x1 = toMapX(seWorld.x);
      const y1 = toMapY(seWorld.z);

      // Slight +0.5px overlap prevents hairline seams between adjacent OSM tiles
      ctx.drawImage(rec.img, x0, y0, x1 - x0 + 0.6, y1 - y0 + 0.6);
      loadedCount++;
    }
  }

  ctx.restore();
  void CENTER_LAT;
  void CENTER_LNG;
  return loadedCount;
}
