import * as THREE from 'three';
import {
  AIRFIELDS,
  geoToWorld,
  getAirfieldById,
  HELIPADS,
  MAP_HALF_M,
  PRIMARY_AIRFIELD,
  RESIDENTIAL_ZONES,
  THI_NAI_BRIDGE,
  type AirfieldSpec,
  type Vec2,
} from './airfields';
import type { CheckpointGate, CustomMapInfo, VortexField } from './types';

export {
  AIRFIELDS,
  findNearestHelipad,
  getAirfieldById,
  HELIPADS,
  MAP_HALF_M,
  MAP_SIZE_M,
  PRIMARY_AIRFIELD,
  RESIDENTIAL_ZONES,
  ROAD_PATHS,
} from './airfields';

export const RUNWAY_WIDTH = PRIMARY_AIRFIELD.width;
export const RUNWAY_LENGTH = PRIMARY_AIRFIELD.length;
export const RUNWAY_ELEVATION = PRIMARY_AIRFIELD.elevation;
export const SEA_LEVEL = 0.0;

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function distToSegment(px: number, pz: number, ax: number, az: number, bx: number, bz: number): number {
  const vx = bx - ax;
  const vz = bz - az;
  const lenSq = vx * vx + vz * vz;
  if (lenSq <= 0.0001) return Math.hypot(px - ax, pz - az);
  const t = clamp01(((px - ax) * vx + (pz - az) * vz) / lenSq);
  return Math.hypot(px - (ax + t * vx), pz - (az + t * vz));
}

function gp(lat: number, lng: number): Vec2 {
  const { x, z } = geoToWorld(lat, lng);
  return [x, z];
}

/**
 * Signed distance in meters to a closed 2D polygon:
 * Negative = inside land polygon, Positive = outside (water).
 */
function signedDistanceToPolygon(px: number, pz: number, poly: Vec2[]): number {
  let minDistSq = Infinity;
  let inside = false;
  const n = poly.length;

  for (let i = 0, j = n - 1; i < n; j = i++) {
    const xi = poly[i][0];
    const zi = poly[i][1];
    const xj = poly[j][0];
    const zj = poly[j][1];

    const intersect = zi > pz !== zj > pz && px < ((xj - xi) * (pz - zi)) / (zj - zi + 1e-12) + xi;
    if (intersect) inside = !inside;

    const vx = xi - xj;
    const vz = zi - zj;
    const lenSq = vx * vx + vz * vz;
    let dSq: number;
    if (lenSq <= 1e-6) {
      const dx = px - xi;
      const dz = pz - zi;
      dSq = dx * dx + dz * dz;
    } else {
      const t = clamp01(((px - xj) * vx + (pz - zj) * vz) / lenSq);
      const dx = px - (xj + t * vx);
      const dz = pz - (zj + t * vz);
      dSq = dx * dx + dz * dz;
    }
    if (dSq < minDistSq) minDistSq = dSq;
  }

  const dist = Math.sqrt(minDistSq);
  return inside ? -dist : dist;
}

// =============================================================================
// 1:1 OPENSTREETMAP GEOGRAPHIC SHORELINE POLYGONS FOR QUY NHƠN 15×15 KM
// =============================================================================
const MAINLAND_QUY_NHON_POLY: Vec2[] = [
  // Western edge outside map boundary
  [-9200, 9200],
  [-9200, -9200],
  // Northern Tuy Phước -> Nhơn Bình -> Cầu Thị Nại Tây
  gp(13.848, 109.205),
  gp(13.835, 109.206),
  gp(13.822, 109.21),
  gp(13.813, 109.218),
  gp(13.8085, 109.2245), // Đầu Cầu Thị Nại Tây
  // Western shore of Đầm Thị Nại heading South -> Đống Đa -> Hải Cảng
  gp(13.802, 109.2192),
  gp(13.792, 109.2195),
  gp(13.7842, 109.2202),
  gp(13.7818, 109.2258),
  gp(13.7808, 109.2335),
  gp(13.7782, 109.2388), // Bờ Bắc Hải Cảng (cách TTYT QN ~380m về phía Bắc)
  gp(13.7778, 109.245),
  gp(13.7775, 109.25), // Góc Đông Bắc Cảng Quy Nhơn
  // Eastern Cảng Quy Nhơn & Mũi Tấn peninsula
  gp(13.7745, 109.2508),
  gp(13.7695, 109.2495),
  gp(13.7656, 109.2478), // Mũi Tấn tip
  // Southern inner Mũi Tấn -> Bãi biển Xuân Diệu -> An Dương Vương -> Ghềnh Ráng
  gp(13.7688, 109.2442),
  gp(13.7712, 109.2414),
  gp(13.7706, 109.2374), // Bãi biển sau Xuân Diệu
  gp(13.7682, 109.2338), // Công viên Xuân Diệu
  gp(13.7658, 109.2282),
  gp(13.7634, 109.2226), // Bãi biển Quảng trường Nguyễn Tất Thành
  gp(13.759, 109.2182), // An Dương Vương / ĐH Quy Nhơn
  gp(13.7536, 109.2138),
  gp(13.7488, 109.2164), // Dốc Ghềnh Ráng
  gp(13.7458, 109.2218), // Mũi Ghềnh Ráng - Tiên Sa
  gp(13.7412, 109.2182), // Bãi Hoàng Hậu
  gp(13.733, 109.2175), // Quy Hòa
  gp(13.718, 109.2155), // Bãi Xép
  gp(13.695, 109.211), // Đèo Cù Mông (South map border)
];

const PHUONG_MAI_PENINSULA_POLY: Vec2[] = [
  // West lagoon shore (Đầm Thị Nại East coast)
  gp(13.848, 109.252),
  gp(13.83, 109.253),
  gp(13.818, 109.2535), // Đầu Cầu Thị Nại Đông (Nhơn Hội)
  gp(13.803, 109.255),
  gp(13.788, 109.2568),
  gp(13.774, 109.2582), // Bờ Tây Làng chài Hải Minh
  gp(13.7635, 109.2602), // Mũi Hải Minh Nam
  // South headland & East Sea coast
  gp(13.7635, 109.2648),
  gp(13.77, 109.2722),
  gp(13.782, 109.2815),
  gp(13.798, 109.2882),
  gp(13.816, 109.2898),
  gp(13.833, 109.2882),
  gp(13.848, 109.2865),
];

const HO_PHU_HOA = geoToWorld(13.7746, 109.1937); // (~ -4733, +14)
const NUI_BA_HOA = geoToWorld(13.775, 109.2055); // (~ -3458, -31)
const NUI_VUNG_CHUA = geoToWorld(13.7422, 109.1956); // (~ -4528, +3598)
const PHUONG_MAI_PEAK = geoToWorld(13.7845, 109.275); // (~ +4057, -1083)
const CON_CHIM_ISLAND = geoToWorld(13.8295, 109.2345); // (~ -323, -6062)

const HA_THANH_P0 = geoToWorld(13.784, 109.168);
const HA_THANH_P1 = geoToWorld(13.79, 109.19);
const HA_THANH_P2 = geoToWorld(13.796, 109.208);
const HA_THANH_P3 = geoToWorld(13.801, 109.22);

interface CompiledAirfieldFlatten {
  spec: AirfieldSpec;
  fx: number;
  fz: number;
  rx: number;
  rz: number;
  halfLen: number;
  halfWid: number;
  boundRadiusSq: number;
}

const COMPILED_AIRFIELDS: CompiledAirfieldFlatten[] = AIRFIELDS.map((af) => {
  const rad = THREE.MathUtils.degToRad(af.headingDeg);
  const fx = Math.sin(rad);
  const fz = -Math.cos(rad);
  const rx = Math.cos(rad);
  const rz = Math.sin(rad);
  const halfLen = af.length * 0.5;
  const halfWid = af.width * 0.5;
  const boundR = halfLen + 420;
  return {
    spec: af,
    fx,
    fz,
    rx,
    rz,
    halfLen,
    halfWid,
    boundRadiusSq: boundR * boundR,
  };
});

/**
 * Signed distance in meters to closest shoreline:
 * < 0 means solidly on dry land, > 0 means in sea/lagoon/lake water.
 */
export function shorelineSignedDistance(x: number, z: number): number {
  const dMain = signedDistanceToPolygon(x, z, MAINLAND_QUY_NHON_POLY);
  const dPm = signedDistanceToPolygon(x, z, PHUONG_MAI_PENINSULA_POLY);
  const dConChim =
    Math.hypot((x - CON_CHIM_ISLAND.x) * 1.15, (z - CON_CHIM_ISLAND.z) * 0.82) - 410;

  let sd = Math.min(dMain, dPm, dConChim);

  // Carve Ho Phu Hoa inland lake
  const dLake = Math.hypot((x - HO_PHU_HOA.x) * 0.92, (z - HO_PHU_HOA.z) * 1.25) - 340;
  if (dLake < 0) {
    sd = Math.max(sd, -dLake);
  }

  // Carve Song Ha Thanh river channel into Dam Thi Nai
  const dRiver =
    Math.min(
      distToSegment(x, z, HA_THANH_P0.x, HA_THANH_P0.z, HA_THANH_P1.x, HA_THANH_P1.z),
      distToSegment(x, z, HA_THANH_P1.x, HA_THANH_P1.z, HA_THANH_P2.x, HA_THANH_P2.z),
      distToSegment(x, z, HA_THANH_P2.x, HA_THANH_P2.z, HA_THANH_P3.x, HA_THANH_P3.z)
    ) - 52;
  if (dRiver < 0) {
    sd = Math.max(sd, -dRiver);
  }

  return sd;
}

/**
 * Computes the regional land mask [0..1] over the 15x15 km Quy Nhon map
 * directly from exact 2D OpenStreetMap shoreline polygons.
 */
export function computeRegionLandMask(x: number, z: number): number {
  const sd = shorelineSignedDistance(x, z);
  // Subtle micro-naturalism (+/- 10m) near shore only so OSM alignment stays 1:1
  const microCoast = Math.sin(x * 0.008 + z * 0.007) * 9.0;
  return clamp01(1 - smoothstep(-58, 42, sd + microCoast));
}

export function isPhuongMaiSandDune(x: number, z: number): boolean {
  return x > 2450 && x < 5650 && z < 400 && z > -7500;
}

function computeRawTerrainHeight(x: number, z: number): number {
  const landMask = computeRegionLandMask(x, z);

  // Subtle organic coastal hills + flat alluvial delta base
  const n1 = Math.sin(x * 0.00095) * Math.cos(z * 0.00088);
  const n2 = Math.sin(x * 0.0024 + 1.1) * Math.sin(z * 0.0022 - 0.7) * 0.45;
  const n3 = Math.cos((x - z) * 0.0052) * 0.2;

  // 1. Nui Vung Chua (towering ~385m coastal peak SW of Quy Nhon)
  const dVungChua = Math.hypot((x - NUI_VUNG_CHUA.x) * 0.86, (z - NUI_VUNG_CHUA.z) * 1.05);
  const vungChuaRidge = 1 - smoothstep(140, 2150, dVungChua);
  const vungChuaPeak =
    385 * Math.pow(vungChuaRidge, 1.55) * (0.86 + 0.14 * Math.sin(x * 0.003 + z * 0.002));

  // 2. Ghenh Rang - Deo Cu Mong southern ridge
  const dCuMong = Math.hypot((x + 3150) * 0.78, (z - 5550) * 0.85);
  const cuMongRidge = 1 - smoothstep(150, 2050, dCuMong);
  const cuMongPeak =
    245 * Math.pow(cuMongRidge, 1.5) * (0.84 + 0.16 * Math.cos(x * 0.0035 - z * 0.0025));

  // 3. Nui Ba Hoa (rocky twin-ridge mountain inside west-central city)
  const dBaHoaMain = Math.hypot((x - NUI_BA_HOA.x) * 0.88, (z - NUI_BA_HOA.z) * 1.25);
  const baHoaRidge = 1 - smoothstep(90, 980, dBaHoaMain);
  const baHoaPeak = 195 * Math.pow(baHoaRidge, 1.45) * (0.88 + 0.12 * Math.sin(x * 0.005));

  // 4. Phuong Mai Southern Coastal Ridge (overlooking Cua Thi Nai & East Sea)
  const dPhuongMai = Math.hypot((x - PHUONG_MAI_PEAK.x) * 0.78, (z - PHUONG_MAI_PEAK.z) * 1.08);
  const pmRidge = 1 - smoothstep(120, 1750, dPhuongMai);
  const pmPeak = 185 * Math.pow(pmRidge, 1.5) * (0.85 + 0.15 * Math.cos(z * 0.004));

  // 5. Phuong Mai wind-sculpted coastal sand dunes (northern half of peninsula)
  const duneMask =
    smoothstep(2450, 3250, x) *
    (1 - smoothstep(4950, 5600, x)) *
    (1 - smoothstep(-1900, -900, z));
  const dunes = duneMask * (12 + 11 * Math.sin(x * 0.004 + z * 0.0025));

  // 6. Western hills outside urban basin
  const westHills = smoothstep(-5200, -7500, x) * (28 + 38 * Math.abs(n1));

  const landElevation =
    4.6 +
    Math.max(0, n1) * 4.2 +
    n2 * 2.5 +
    n3 * 1.2 +
    vungChuaPeak +
    cuMongPeak +
    baHoaPeak +
    pmPeak +
    dunes +
    westHills;

  let h = SEA_LEVEL - 8.5 + landMask * (landElevation - (SEA_LEVEL - 8.5));

  // Flatten Quy Nhon urban neighborhoods cleanly at coastal elevation (~4.5 - 5.4 m)
  for (let i = 0; i < RESIDENTIAL_ZONES.length; i++) {
    const rz = RESIDENTIAL_ZONES[i];
    const dist = Math.hypot((x - rz.x) / rz.rx, (z - rz.z) / rz.rz);
    if (dist < 1.3) {
      const t = 1 - smoothstep(0.6, 1.3, dist);
      if (landMask > 0.72 && baHoaRidge < 0.22 && vungChuaRidge < 0.22) {
        h = h * (1 - t * 0.85) + rz.elevation * (t * 0.85);
      }
    }
  }

  // Guarantee dry flat coastal platform around Trung tam Y te Quy Nhon (0, 0) & Helipads
  for (let i = 0; i < HELIPADS.length; i++) {
    const hp = HELIPADS[i];
    const dHp = Math.hypot(x - hp.x, z - hp.z);
    if (dHp < 220 && landMask > 0.55) {
      const th = 1 - smoothstep(hp.radius + 14, 220, dHp);
      h = h * (1 - th * 0.94) + hp.elevation * (th * 0.94);
    }
  }

  // Blend smoothly to flat plateaus at the 2 perimeter airstrips
  for (let i = 0; i < COMPILED_AIRFIELDS.length; i++) {
    const af = COMPILED_AIRFIELDS[i];
    const dx = x - af.spec.x;
    const dz = z - af.spec.z;
    if (dx * dx + dz * dz > af.boundRadiusSq) continue;

    const along = dx * af.fx + dz * af.fz;
    const across = dx * af.rx + dz * af.rz;
    const overLong = Math.max(0, Math.abs(along) - (af.halfLen + 115));
    const overLat = Math.max(0, Math.abs(across) - (af.halfWid + 125));
    const minEdgeDist = Math.hypot(overLong, overLat);

    const blendRadius = af.spec.size === 'large' ? 320 : 250;
    if (minEdgeDist < blendRadius) {
      const t = 1 - smoothstep(0, blendRadius, minEdgeDist);
      h = h * (1 - t) + af.spec.elevation * t;
    }
  }

  return h;
}

type TerrainSampler = (x: number, z: number) => number;

let customTerrainSampler: TerrainSampler | null = null;
let customMapHalfExtentM = MAP_HALF_M;

export function setCustomTerrainSurface(
  sampler: TerrainSampler | null,
  halfExtentM: number = MAP_HALF_M
): void {
  customTerrainSampler = sampler;
  customMapHalfExtentM = sampler ? Math.max(1500, halfExtentM) : MAP_HALF_M;
}

export function isCustomTerrainActive(): boolean {
  return customTerrainSampler !== null;
}

export function getActiveMapHalfM(): number {
  return customTerrainSampler ? customMapHalfExtentM : MAP_HALF_M;
}

/**
 * Deterministic terrain elevation in meters at world (x, z).
 * Delegates to the custom 3D map heightfield when a user 3D map is loaded.
 */
export function groundHeightAt(x: number, z: number): number {
  if (customTerrainSampler) {
    return customTerrainSampler(x, z);
  }
  return Math.max(SEA_LEVEL, computeRawTerrainHeight(x, z));
}

/**
 * Visual terrain mesh height in meters. Submerges seabed well below SEA_LEVEL (-28m)
 * so ocean water and underwater terrain never sit coplanar or Z-fight.
 */
export function terrainMeshHeightAt(x: number, z: number): number {
  const h = computeRawTerrainHeight(x, z);
  if (h < SEA_LEVEL + 0.18) {
    return Math.max(SEA_LEVEL - 28, h - 13.5);
  }
  return h;
}

export function isWaterAt(x: number, z: number): boolean {
  return computeRawTerrainHeight(x, z) <= SEA_LEVEL + 0.25 || shorelineSignedDistance(x, z) > -6;
}

/**
 * Strict dry-land & triangle-mesh guard so ZERO buildings, street poles, or trees
 * can ever spawn in water or on wet beach slopes.
 */
export function isSafeDryTerrain(x: number, z: number, setbackM = 28): boolean {
  if (shorelineSignedDistance(x, z) > -setbackM) return false;
  const hCenter = terrainMeshHeightAt(x, z);
  if (hCenter < SEA_LEVEL + 1.9) return false;
  const probe = Math.max(14, setbackM * 0.7);
  if (
    terrainMeshHeightAt(x - probe, z - probe) < SEA_LEVEL + 1.35 ||
    terrainMeshHeightAt(x + probe, z - probe) < SEA_LEVEL + 1.35 ||
    terrainMeshHeightAt(x - probe, z + probe) < SEA_LEVEL + 1.35 ||
    terrainMeshHeightAt(x + probe, z + probe) < SEA_LEVEL + 1.35
  ) {
    return false;
  }
  return true;
}

/**
 * Finite-difference terrain surface normal for ground slope alignment.
 */
export function groundNormalAt(x: number, z: number, out = new THREE.Vector3()): THREE.Vector3 {
  const eps = 2.0;
  const hL = groundHeightAt(x - eps, z);
  const hR = groundHeightAt(x + eps, z);
  const hD = groundHeightAt(x, z - eps);
  const hU = groundHeightAt(x, z + eps);
  return out.set(hL - hR, 2 * eps, hD - hU).normalize();
}

export function isOnRunway(x: number, z: number): boolean {
  for (let i = 0; i < COMPILED_AIRFIELDS.length; i++) {
    const af = COMPILED_AIRFIELDS[i];
    const dx = x - af.spec.x;
    const dz = z - af.spec.z;
    if (dx * dx + dz * dz > af.boundRadiusSq) continue;

    const along = dx * af.fx + dz * af.fz;
    const across = dx * af.rx + dz * af.rz;
    if (Math.abs(along) <= af.halfLen * 1.03 && Math.abs(across) <= af.halfWid * 1.15) {
      return true;
    }
  }
  return false;
}

export function isNearAnyHelipad(x: number, z: number, extraMargin = 16): boolean {
  for (let i = 0; i < HELIPADS.length; i++) {
    const hp = HELIPADS[i];
    if (Math.hypot(x - hp.x, z - hp.z) <= hp.radius + extraMargin) {
      return true;
    }
  }
  return false;
}

export function isNearAnyAirfield(x: number, z: number, extraMargin = 40): boolean {
  for (let i = 0; i < COMPILED_AIRFIELDS.length; i++) {
    const af = COMPILED_AIRFIELDS[i];
    const dx = x - af.spec.x;
    const dz = z - af.spec.z;
    if (dx * dx + dz * dz > af.boundRadiusSq) continue;

    const along = dx * af.fx + dz * af.fz;
    const across = dx * af.rx + dz * af.rz;
    const padLat = af.spec.size === 'large' ? 140 : 75;
    if (
      Math.abs(along) <= af.halfLen + 90 + extraMargin &&
      Math.abs(across) <= af.halfWid + padLat + extraMargin
    ) {
      return true;
    }
  }
  return false;
}

export function findNearestAirfield(x: number, z: number): { airfield: AirfieldSpec; distance: number } {
  let best = AIRFIELDS[0];
  let bestDistSq = Infinity;
  for (let i = 0; i < AIRFIELDS.length; i++) {
    const af = AIRFIELDS[i];
    const dx = x - af.x;
    const dz = z - af.z;
    const dSq = dx * dx + dz * dz;
    if (dSq < bestDistSq) {
      bestDistSq = dSq;
      best = af;
    }
  }
  return { airfield: best, distance: Math.sqrt(bestDistSq) };
}

/**
 * Coastal atmospheric vortices & mountain thermal updrafts across Quy Nhon 15x15 km.
 */
export function createWorldVortices(): VortexField[] {
  const bridgeMid = THI_NAI_BRIDGE.mid;
  const bayPos = geoToWorld(13.758, 109.236);
  const vungChuaThermal = geoToWorld(13.745, 109.205);
  const baHoaThermal = geoToWorld(13.775, 109.208);
  const phuongMaiVortex = geoToWorld(13.792, 109.266);
  const cuaBienVortex = geoToWorld(13.772, 109.253);

  return [
    {
      id: 'vortex-cua-thi-nai',
      name: 'Xoáy gió Cửa biển Thị Nại',
      center: new THREE.Vector3(cuaBienVortex.x, 190, cuaBienVortex.z),
      axis: new THREE.Vector3(0.15, 0.12, 0.98).normalize(),
      radius: 210,
      circulation: 4600,
      type: 'vortex',
    },
    {
      id: 'vortex-cau-thi-nai',
      name: 'Xoáy khí Cầu Thị Nại',
      center: new THREE.Vector3(bridgeMid.x, 220, bridgeMid.z),
      axis: new THREE.Vector3(-0.22, 0.14, 0.96).normalize(),
      radius: 240,
      circulation: 5200,
      type: 'vortex',
    },
    {
      id: 'vortex-vinh-quy-nhon',
      name: 'Xoáy gió Vịnh Quy Nhơn',
      center: new THREE.Vector3(bayPos.x, 210, bayPos.z),
      axis: new THREE.Vector3(0.24, -0.1, 0.96).normalize(),
      radius: 230,
      circulation: -4800,
      type: 'vortex',
    },
    {
      id: 'thermal-vung-chua',
      name: 'Luồng bốc Núi Vũng Chua',
      center: new THREE.Vector3(vungChuaThermal.x, 360, vungChuaThermal.z),
      axis: new THREE.Vector3(0, 1, 0),
      radius: 300,
      circulation: 3800,
      type: 'thermal',
    },
    {
      id: 'thermal-ba-hoa',
      name: 'Luồng bốc Núi Bà Hỏa',
      center: new THREE.Vector3(baHoaThermal.x, 250, baHoaThermal.z),
      axis: new THREE.Vector3(0, 1, 0),
      radius: 240,
      circulation: 3100,
      type: 'thermal',
    },
    {
      id: 'vortex-phuong-mai',
      name: 'Xoáy gió Đồi cát Phương Mai',
      center: new THREE.Vector3(phuongMaiVortex.x, 220, phuongMaiVortex.z),
      axis: new THREE.Vector3(-0.18, 0.12, 0.97).normalize(),
      radius: 230,
      circulation: 4500,
      type: 'vortex',
    },
  ];
}

/**
 * Generates a scenic 8-gate Quy Nhon tour circuit centered on Trung tam Y te TP Quy Nhon (0,0),
 * Cau Thi Nai, Phuong Mai, Cang Quy Nhon, and Xuan Dieu crescent beach.
 */
export function createCourseCheckpoints(airfieldId?: string, altitudeScale = 1.0): CheckpointGate[] {
  void airfieldId;

  const ttyt = { x: 0, z: 0 };
  const cang = geoToWorld(13.774, 109.247);
  const thiNaiW = geoToWorld(13.802, 109.224);
  const thiNaiMid = THI_NAI_BRIDGE.mid;
  const phuongMai = geoToWorld(13.798, 109.272);
  const cuaBien = geoToWorld(13.766, 109.252);
  const quangTruong = geoToWorld(13.763, 109.225);
  const xuanDieu = geoToWorld(13.769, 109.236);

  const pts: Array<{ pos: [number, number, number]; label: string }> = [
    { pos: [ttyt.x, Math.round(165 * altitudeScale), ttyt.z], label: 'Cổng 1 · Trung tâm Y tế Quy Nhơn' },
    { pos: [thiNaiW.x, Math.round(170 * altitudeScale), thiNaiW.z], label: 'Cổng 2 · Vượt Đầm Thị Nại' },
    { pos: [thiNaiMid.x, Math.round(150 * altitudeScale), thiNaiMid.z], label: 'Cổng 3 · Cầu Thị Nại' },
    { pos: [phuongMai.x, Math.round(170 * altitudeScale), phuongMai.z], label: 'Cổng 4 · Bán đảo Phương Mai' },
    { pos: [cuaBien.x, Math.round(145 * altitudeScale), cuaBien.z], label: 'Cổng 5 · Cửa biển Hải Minh' },
    { pos: [cang.x, Math.round(155 * altitudeScale), cang.z], label: 'Cổng 6 · Cảng Quy Nhơn – Mũi Tấn' },
    { pos: [quangTruong.x, Math.round(165 * altitudeScale), quangTruong.z], label: 'Cổng 7 · Quảng trường Nguyễn Tất Thành' },
    { pos: [xuanDieu.x, Math.round(160 * altitudeScale), xuanDieu.z], label: 'Cổng 8 · Bờ biển Xuân Diệu' },
  ];

  return pts.map((p, idx) => {
    const pos = new THREE.Vector3(...p.pos);
    const nextPos = new THREE.Vector3(...pts[(idx + 1) % pts.length].pos);
    return {
      id: idx + 1,
      position: pos,
      lookAt: nextPos,
      radius: 85,
      passed: false,
      label: p.label,
    };
  });
}

export function createCustomMapCheckpoints(info: CustomMapInfo): CheckpointGate[] {
  const radiusX = Math.max(220, Math.min(2600, info.widthM * 0.34));
  const radiusZ = Math.max(220, Math.min(2600, info.depthM * 0.34));
  const pts: Array<{ pos: [number, number, number]; label: string }> = [];

  for (let i = 0; i < 8; i++) {
    const ang = (i / 8) * Math.PI * 2;
    const x = Math.sin(ang) * radiusX;
    const z = -Math.cos(ang) * radiusZ;
    const groundY = groundHeightAt(x, z);
    const altY = Math.round(Math.max(groundY + 75, info.spawnY + 60));
    pts.push({
      pos: [Math.round(x), altY, Math.round(z)],
      label: `Cổng ${i + 1} · Vòng bay Map 3D`,
    });
  }

  return pts.map((p, idx) => {
    const pos = new THREE.Vector3(...p.pos);
    const nextPos = new THREE.Vector3(...pts[(idx + 1) % pts.length].pos);
    return {
      id: idx + 1,
      position: pos,
      lookAt: nextPos,
      radius: 85,
      passed: false,
      label: p.label,
    };
  });
}

