import type { HelipadSpec } from './types';

export type AirfieldSize = 'large' | 'strip';
export type AirfieldFaction = 'allied' | 'axis' | 'neutral';

export interface AirfieldSpec {
  id: string;
  gridLabel: string; // e.g. 'B5', 'A2'
  name: string;
  size: AirfieldSize;
  faction: AirfieldFaction;
  x: number; // world meters (-7500..+7500)
  z: number; // world meters (-7500..+7500)
  lat: number;
  lng: number;
  elevation: number;
  headingDeg: number; // runway direction in degrees (0 = North -Z, 90 = East +X)
  length: number;
  width: number;
  secondaryHeadingDeg?: number;
  secondaryOffsetX?: number;
  secondaryOffsetZ?: number;
  secondaryLength?: number;
  secondaryWidth?: number;
}

export type SettlementStyle = 'quynhon-urban' | 'quynhon-coastal' | 'quynhon-village';

export interface ResidentialZoneSpec {
  id: string;
  gridLabel: string;
  name: string;
  style?: SettlementStyle;
  x: number;
  z: number;
  rx: number;
  rz: number;
  elevation: number;
  buildingCount: number;
  tallBias: number;
  isConvertedBase?: boolean;
}

export type Vec2 = [number, number];

export interface RoadPathSpec {
  id: string;
  name: string;
  width: number;
  kind: 'arterial' | 'coastal' | 'bridge' | 'street';
  points: Vec2[];
}

export type LandmarkCategory =
  | 'hospital'
  | 'bridge'
  | 'port'
  | 'square'
  | 'heritage'
  | 'mountain'
  | 'beach';

export interface QuyNhonLandmarkSpec {
  id: string;
  name: string;
  subtitle: string;
  category: LandmarkCategory;
  gridLabel: string;
  lat: number;
  lng: number;
  x: number;
  z: number;
  flyOverAltM: number;
  approachHeadingDeg: number;
}

// =============================================================================
// QUY NHƠN 15 × 15 KM REAL-WORLD WGS84 PROJECTION
// Origin (0, 0): Trung tâm Y tế TP Quy Nhơn (114 Trần Hưng Đạo, Hải Cảng)
// =============================================================================
export const CENTER_NAME = 'Trung tâm Y tế TP Quy Nhơn';
export const CENTER_ADDRESS = '114 Trần Hưng Đạo, Hải Cảng, TP Quy Nhơn, Bình Định';
export const CENTER_LAT = 13.7747232;
export const CENTER_LNG = 109.2374821;
export const METERS_PER_DEG_LAT = 110635;
export const METERS_PER_DEG_LNG = 111320 * Math.cos((CENTER_LAT * Math.PI) / 180); // ~108118 m/deg

export const MAP_SIZE_M = 15000; // 15 km x 15 km
export const MAP_HALF_M = MAP_SIZE_M / 2; // 7500 m
export const GRID_COLS = 6; // 1..6 (2.5 km / cell)
export const GRID_ROWS = 6; // A..F (2.5 km / cell)
export const GRID_CELL_M = MAP_SIZE_M / GRID_COLS; // 2500 m per cell

export const GRID_ROW_LABELS = ['A', 'B', 'C', 'D', 'E', 'F'] as const;
export const GRID_COL_LABELS = ['1', '2', '3', '4', '5', '6'] as const;

export function geoToWorld(lat: number, lng: number): { x: number; z: number } {
  return {
    x: (lng - CENTER_LNG) * METERS_PER_DEG_LNG,
    z: -(lat - CENTER_LAT) * METERS_PER_DEG_LAT,
  };
}

export function worldToGeo(x: number, z: number): { lat: number; lng: number } {
  return {
    lat: CENTER_LAT - z / METERS_PER_DEG_LAT,
    lng: CENTER_LNG + x / METERS_PER_DEG_LNG,
  };
}

export function formatLatLng(lat: number, lng: number): string {
  return `${lat.toFixed(5)}°N, ${lng.toFixed(5)}°E`;
}

export const MAP_BOUNDS_GEO = {
  north: worldToGeo(0, -MAP_HALF_M).lat, // ~13.84251
  south: worldToGeo(0, MAP_HALF_M).lat, // ~13.70694
  west: worldToGeo(-MAP_HALF_M, 0).lng, // ~109.16811
  east: worldToGeo(MAP_HALF_M, 0).lng, // ~109.30685
};

function gp(lat: number, lng: number): Vec2 {
  const { x, z } = geoToWorld(lat, lng);
  return [Math.round(x), Math.round(z)];
}

/** Returns center (x, z) of a 6x6 tactical grid cell (col 1..6, row A..F). */
export function gridCellCenter(
  col: number,
  row: (typeof GRID_ROW_LABELS)[number],
  offsetX = 0,
  offsetZ = 0
): { x: number; z: number } {
  const rowIdx = GRID_ROW_LABELS.indexOf(row);
  return {
    x: -MAP_HALF_M + (col - 0.5) * GRID_CELL_M + offsetX,
    z: -MAP_HALF_M + (rowIdx + 0.5) * GRID_CELL_M + offsetZ,
  };
}

/** Formats world (x, z) into 6x6 grid coordinate like "C3", "D4". */
export function worldToGridLabel(x: number, z: number): string {
  const col = Math.max(1, Math.min(GRID_COLS, Math.floor((x + MAP_HALF_M) / GRID_CELL_M) + 1));
  const rowIdx = Math.max(0, Math.min(GRID_ROWS - 1, Math.floor((z + MAP_HALF_M) / GRID_CELL_M)));
  return `${GRID_ROW_LABELS[rowIdx]}${col}`;
}

// =============================================================================
// KEY REAL-WORLD QUY NHƠN COORDINATES
// =============================================================================
export const THI_NAI_BRIDGE = {
  west: geoToWorld(13.8085, 109.2245), // Nhơn Bình / Đống Đa abutment (~ -1403, -3737)
  mid: geoToWorld(13.8136, 109.2394), // Midspan over Đầm Thị Nại (~ +207, -4301)
  east: geoToWorld(13.818, 109.2535), // Nhơn Hội / Phương Mai abutment (~ +1732, -4788)
};

export const MUI_TAN_PORT = {
  portCenter: geoToWorld(13.7758, 109.2475), // Cảng Quy Nhơn
  muiTanTip: geoToWorld(13.7662, 109.2468), // Mũi Tấn headland
  haiMinh: geoToWorld(13.7735, 109.2575), // Làng chài Hải Minh / Tượng đài Trần Hưng Đạo
};

const afNhonHoiGeo = { lat: 13.8065, lng: 109.274 };
const afNhonHoiXY = geoToWorld(afNhonHoiGeo.lat, afNhonHoiGeo.lng);

const afTuyPhuocGeo = { lat: 13.8285, lng: 109.1985 };
const afTuyPhuocXY = geoToWorld(afTuyPhuocGeo.lat, afTuyPhuocGeo.lng);

/**
 * 2 Auxiliary Airstrips on the perimeter of the 15x15 km Quy Nhơn map
 * (keeps central Quy Nhơn faithful to real urban/coastal geography).
 */
export const AIRFIELDS: AirfieldSpec[] = [
  {
    id: 'AF-NHON-HOI',
    gridLabel: worldToGridLabel(afNhonHoiXY.x, afNhonHoiXY.z),
    name: 'Sân bay Dã chiến Nhơn Hội (Phương Mai)',
    size: 'large',
    faction: 'allied',
    x: Math.round(afNhonHoiXY.x),
    z: Math.round(afNhonHoiXY.z),
    lat: afNhonHoiGeo.lat,
    lng: afNhonHoiGeo.lng,
    elevation: 6.5,
    headingDeg: 352,
    length: 1350,
    width: 38,
  },
  {
    id: 'AF-TUY-PHUOC',
    gridLabel: worldToGridLabel(afTuyPhuocXY.x, afTuyPhuocXY.z),
    name: 'Đường băng Tuy Phước (Tây Bắc Thị Nại)',
    size: 'strip',
    faction: 'neutral',
    x: Math.round(afTuyPhuocXY.x),
    z: Math.round(afTuyPhuocXY.z),
    lat: afTuyPhuocGeo.lat,
    lng: afTuyPhuocGeo.lng,
    elevation: 5.5,
    headingDeg: 28,
    length: 1120,
    width: 28,
  },
];

export const PRIMARY_AIRFIELD = AIRFIELDS[0];

export function getAirfieldById(id: string): AirfieldSpec {
  return AIRFIELDS.find((a) => a.id === id) ?? PRIMARY_AIRFIELD;
}

// =============================================================================
// HELICOPTER LANDING PADS (HELIPAD H) ACROSS QUY NHƠN
// =============================================================================
const makeHelipad = (
  id: string,
  name: string,
  shortLabel: string,
  lat: number,
  lng: number,
  elevation: number,
  radius: number
): HelipadSpec => {
  const { x, z } = geoToWorld(lat, lng);
  return {
    id,
    name,
    shortLabel,
    gridLabel: worldToGridLabel(x, z),
    x: Math.round(x),
    z: Math.round(z),
    lat,
    lng,
    elevation,
    radius,
  };
};

export const HELIPADS: HelipadSpec[] = [
  makeHelipad(
    'HP-TTYT-QN',
    'Bãi đáp Trực thăng · Trung tâm Y tế Quy Nhơn',
    'H1 TTYT QN',
    13.77422,
    CENTER_LNG,
    4.9,
    24
  ),
  makeHelipad(
    'HP-CANG-QN',
    'Bãi đáp Hải Cảng · Cảng Quy Nhơn',
    'H2 Cảng QN',
    13.7736,
    109.2458,
    5.0,
    24
  ),
  makeHelipad(
    'HP-NHON-HOI',
    'Bãi đáp Nhơn Hội · Bán đảo Phương Mai',
    'H3 Nhơn Hội',
    13.8145,
    109.2665,
    6.2,
    26
  ),
];

export function findNearestHelipad(x: number, z: number): { helipad: HelipadSpec; distance: number } {
  let best = HELIPADS[0];
  let bestDistSq = Infinity;
  for (let i = 0; i < HELIPADS.length; i++) {
    const hp = HELIPADS[i];
    const dx = x - hp.x;
    const dz = z - hp.z;
    const dSq = dx * dx + dz * dz;
    if (dSq < bestDistSq) {
      bestDistSq = dSq;
      best = hp;
    }
  }
  return { helipad: best, distance: Math.sqrt(bestDistSq) };
}

const makeLandmark = (
  id: string,
  name: string,
  subtitle: string,
  category: LandmarkCategory,
  lat: number,
  lng: number,
  flyOverAltM: number,
  approachHeadingDeg: number
): QuyNhonLandmarkSpec => {
  const { x, z } = geoToWorld(lat, lng);
  return {
    id,
    name,
    subtitle,
    category,
    gridLabel: worldToGridLabel(x, z),
    lat,
    lng,
    x: Math.round(x),
    z: Math.round(z),
    flyOverAltM,
    approachHeadingDeg,
  };
};

export const QUY_NHON_LANDMARKS: QuyNhonLandmarkSpec[] = [
  makeLandmark(
    'LM-TTYT-QN',
    'Trung tâm Y tế TP Quy Nhơn',
    'Tâm bản đồ (0, 0) · 114 Trần Hưng Đạo, Hải Cảng',
    'hospital',
    CENTER_LAT,
    CENTER_LNG,
    240,
    310
  ),
  makeLandmark(
    'LM-CAU-THI-NAI',
    'Cầu Thị Nại',
    'Cầu vượt biển dài ~2.5 km qua Đầm Thị Nại',
    'bridge',
    13.8136,
    109.2394,
    220,
    71
  ),
  makeLandmark(
    'LM-CANG-QN',
    'Cảng Quy Nhơn & Mũi Tấn',
    'Cửa biển Thị Nại · Cầu cảng container Hải Cảng',
    'port',
    13.7745,
    109.2478,
    220,
    350
  ),
  makeLandmark(
    'LM-QUANG-TRUONG',
    'Quảng trường Nguyễn Tất Thành',
    'Đường Xuân Diệu · An Dương Vương · Tượng đài',
    'square',
    13.7647,
    109.2233,
    240,
    40
  ),
  makeLandmark(
    'LM-THAP-DOI',
    'Tháp Đôi Quy Nhơn',
    'Di tích Champa · Đường Trần Hưng Đạo, Đống Đa',
    'heritage',
    13.78616,
    109.21122,
    240,
    305
  ),
  makeLandmark(
    'LM-GHENH-RANG',
    'Ghềnh Ráng – Tiên Sa',
    'Mũi đá ven biển & Bãi tắm Hoàng Hậu',
    'beach',
    13.7465,
    109.2202,
    260,
    20
  ),
  makeLandmark(
    'LM-NUI-BA-HOA',
    'Núi Bà Hỏa',
    'Đỉnh núi đá giữa nội thành Tây Quy Nhơn',
    'mountain',
    13.775,
    109.2055,
    380,
    270
  ),
  makeLandmark(
    'LM-NUI-VUNG-CHUA',
    'Núi Vũng Chua',
    'Đỉnh núi cao nhất phía Tây Nam Vịnh Quy Nhơn',
    'mountain',
    13.7422,
    109.1956,
    540,
    235
  ),
];

export function getLandmarkById(id: string): QuyNhonLandmarkSpec {
  return QUY_NHON_LANDMARKS.find((l) => l.id === id) ?? QUY_NHON_LANDMARKS[0];
}

// =============================================================================
// QUY NHƠN URBAN DISTRICTS & COASTAL COMMUNES
// =============================================================================
const zoneFromGeo = (
  id: string,
  name: string,
  style: SettlementStyle,
  lat: number,
  lng: number,
  rx: number,
  rz: number,
  elevation: number,
  buildingCount: number,
  tallBias: number
): ResidentialZoneSpec => {
  const { x, z } = geoToWorld(lat, lng);
  return {
    id,
    gridLabel: worldToGridLabel(x, z),
    name,
    style,
    x: Math.round(x),
    z: Math.round(z),
    rx,
    rz,
    elevation,
    buildingCount,
    tallBias,
  };
};

export const RESIDENTIAL_ZONES: ResidentialZoneSpec[] = [
  zoneFromGeo(
    'QN-HAI-CANG',
    'Phường Hải Cảng · Trung tâm Y tế Quy Nhơn',
    'quynhon-urban',
    13.7738,
    109.2395,
    680,
    420,
    4.5,
    185,
    0.58
  ),
  zoneFromGeo(
    'QN-LE-LOI',
    'Trung tâm Lê Lợi · Tăng Bạt Hổ · Trần Phú',
    'quynhon-urban',
    13.7718,
    109.2288,
    720,
    540,
    4.6,
    220,
    0.66
  ),
  zoneFromGeo(
    'QN-NGUYEN-TAT-THANH',
    'Khu Đô thị Nguyễn Tất Thành · Xuân Diệu',
    'quynhon-coastal',
    13.7658,
    109.2185,
    640,
    520,
    4.6,
    180,
    0.72
  ),
  zoneFromGeo(
    'QN-DONG-DA',
    'Phường Đống Đa · Cầu Đôi · Tháp Đôi',
    'quynhon-urban',
    13.7842,
    109.2132,
    760,
    620,
    4.8,
    190,
    0.45
  ),
  zoneFromGeo(
    'QN-NGO-MAY',
    'Phường Ngô Mây · Nguyễn Văn Cừ',
    'quynhon-urban',
    13.7615,
    109.2108,
    650,
    540,
    5.2,
    155,
    0.52
  ),
  zoneFromGeo(
    'QN-GHENH-RANG',
    'Phường Ghềnh Ráng · Bến xe Quy Nhơn',
    'quynhon-coastal',
    13.7518,
    109.2112,
    520,
    440,
    5.4,
    105,
    0.42
  ),
  zoneFromGeo(
    'QN-NHON-BINH',
    'Phường Nhơn Bình · Đầu cầu Thị Nại Tây',
    'quynhon-village',
    13.805,
    109.212,
    640,
    520,
    4.8,
    95,
    0.25
  ),
  zoneFromGeo(
    'QN-NHON-HOI',
    'Khu Kinh tế Nhơn Hội · Phương Mai',
    'quynhon-village',
    13.8165,
    109.2665,
    680,
    540,
    5.5,
    90,
    0.32
  ),
  zoneFromGeo(
    'QN-HAI-MINH',
    'Làng chài Hải Minh (Bán đảo Phương Mai)',
    'quynhon-coastal',
    13.7735,
    109.2615,
    240,
    260,
    4.5,
    42,
    0.16
  ),
];

// =============================================================================
// REAL-WORLD QUY NHƠN STREET & HIGHWAY NETWORK (Verified strictly on dry land)
// =============================================================================
export const ROAD_PATHS: RoadPathSpec[] = [
  // 1. Đường Trần Hưng Đạo (Cảng Quy Nhơn -> Trung tâm Y tế Quy Nhơn (0,0) -> Đống Đa -> Tháp Đôi -> QL19)
  {
    id: 'qn-tran-hung-dao',
    name: 'Đường Trần Hưng Đạo',
    width: 24,
    kind: 'arterial',
    points: [
      gp(13.7745, 109.2472), // Cảng Quy Nhơn
      gp(13.7744, 109.2424),
      gp(CENTER_LAT, CENTER_LNG), // (0,0) Trung tâm Y tế TP Quy Nhơn
      gp(13.7758, 109.2315),
      gp(13.7782, 109.2248), // Ngã 5 Đống Đa
      gp(13.7825, 109.218),
      gp(13.7861, 109.2115), // Tháp Đôi
      gp(13.7908, 109.2028),
      gp(13.7955, 109.193), // Quốc lộ 19
    ],
  },
  // 2. Đường Xuân Diệu & An Dương Vương (Chạy dọc bờ đất liền Vịnh Quy Nhơn, không cắt ra biển)
  {
    id: 'qn-xuan-dieu-an-duong-vuong',
    name: 'Đường Xuân Diệu – An Dương Vương',
    width: 24,
    kind: 'coastal',
    points: [
      gp(13.7745, 109.2472), // Đầu Cảng Quy Nhơn
      gp(13.7682, 109.2462), // Mũi Tấn (trên bán đảo Hải Cảng)
      gp(13.7712, 109.2438), // Eo trong Mũi Tấn
      gp(13.7726, 109.2398), // Xuân Diệu Đông
      gp(13.772, 109.2368), // Góc Xuân Diệu - Phan Bội Châu
      gp(13.7698, 109.2336), // Công viên Xuân Diệu
      gp(13.7672, 109.228),
      gp(13.7647, 109.2226), // Quảng trường Nguyễn Tất Thành
      gp(13.7604, 109.2182), // An Dương Vương / ĐH Quy Nhơn
      gp(13.755, 109.2138), // An Dương Vương / Tây Sơn
      gp(13.7495, 109.2156), // Dốc Ghềnh Ráng
      gp(13.7448, 109.2186), // Đường Hàn Mặc Tử
    ],
  },
  // 3. Trục Đại lộ Nguyễn Tất Thành & Quốc lộ 1D
  {
    id: 'qn-nguyen-tat-thanh-ql1d',
    name: 'Đại lộ Nguyễn Tất Thành – QL1D',
    width: 26,
    kind: 'arterial',
    points: [
      gp(13.7647, 109.2226), // Quảng trường Nguyễn Tất Thành
      gp(13.767, 109.2184),
      gp(13.7694, 109.2142), // Vòng xoay Nguyễn Tất Thành - Lý Thường Kiệt
      gp(13.7726, 109.212),
      gp(13.7768, 109.214), // Ngã 4 Đống Đa / Hoàng Văn Thụ
      gp(13.7825, 109.218),
    ],
  },
  // 4. Trục Tây Sơn – Quốc lộ 1D Nam
  {
    id: 'qn-tay-son-ql1d',
    name: 'Đường Tây Sơn – Quốc lộ 1D Nam',
    width: 22,
    kind: 'arterial',
    points: [
      gp(13.755, 109.2138), // Ngã 3 An Dương Vương - Tây Sơn
      gp(13.7582, 109.2102),
      gp(13.7625, 109.2045),
      gp(13.765, 109.1972),
      gp(13.758, 109.186),
      gp(13.742, 109.208),
      gp(13.7495, 109.2156),
    ],
  },
  // 5. Đường Võ Nguyên Giáp & Cầu Thị Nại (QL19B vượt Đầm Thị Nại sang Nhơn Hội)
  {
    id: 'qn-cau-thi-nai-ql19b',
    name: 'Đường Võ Nguyên Giáp – Cầu Thị Nại',
    width: 24,
    kind: 'bridge',
    points: [
      gp(13.7825, 109.218), // Ngã 5 Đống Đa
      gp(13.792, 109.2178), // Đường Đống Đa Bắc (ven bờ Tây)
      gp(13.802, 109.2175), // Nhơn Bình
      gp(13.8085, 109.2245), // Đầu Cầu Thị Nại Tây
      gp(13.8136, 109.2394), // Giữa Cầu Thị Nại
      gp(13.818, 109.2535), // Đầu Cầu Thị Nại Đông (Nhơn Hội)
      gp(13.8165, 109.2665), // Ngã tư Nhơn Hội
      gp(13.8065, 109.274), // Sân bay dã chiến Nhơn Hội
      gp(13.792, 109.279), // Dọc QL19B Phương Mai Nam
    ],
  },
  // 6. Đường Quốc lộ 19B Bắc & Tuyến Tây Bắc Đầm Thị Nại (Đống Đa -> Tuy Phước)
  {
    id: 'qn-ql19b-tuy-phuoc',
    name: 'Tuyến Quốc lộ 19 & QL19B Bắc',
    width: 20,
    kind: 'arterial',
    points: [
      gp(13.8165, 109.2665), // Ngã tư Nhơn Hội
      gp(13.834, 109.263), // Nhơn Hội Bắc đi Cát Tiến
      gp(13.839, 109.261),
    ],
  },
  {
    id: 'qn-tuy-phuoc-link',
    name: 'Tuyến Đống Đa – Nhơn Bình – Tuy Phước',
    width: 20,
    kind: 'arterial',
    points: [
      gp(13.7908, 109.2028), // QL19 cầu Hà Thanh
      gp(13.802, 109.2175), // Nhơn Bình
      gp(13.812, 109.206),
      gp(13.8285, 109.1985), // Đường băng Tuy Phước
      gp(13.838, 109.194),
    ],
  },
  // 7. Mạng lưới phố nội thành quanh Trung tâm Y tế Quy Nhơn
  {
    id: 'qn-le-loi',
    name: 'Đường Lê Lợi – Phan Bội Châu',
    width: 18,
    kind: 'street',
    points: [
      gp(13.7745, 109.239), // Sát Trung tâm Y tế QN
      gp(13.772, 109.2368),
      gp(13.7695, 109.2315), // Lê Lợi
      gp(13.7725, 109.225),
      gp(13.7758, 109.2315),
    ],
  },
  {
    id: 'qn-le-hong-phong',
    name: 'Đường Lê Hồng Phong – Trần Phú',
    width: 18,
    kind: 'street',
    points: [
      gp(13.7698, 109.2336), // Xuân Diệu
      gp(13.7692, 109.2268),
      gp(13.7686, 109.2195), // Lê Hồng Phong
      gp(13.7647, 109.2226), // Quảng trường
    ],
  },
  {
    id: 'qn-hai-cang-dong-da',
    name: 'Đường Bạch Đằng – Đống Đa',
    width: 16,
    kind: 'street',
    points: [
      gp(13.7747, 109.2375), // Trung tâm Y tế QN
      gp(13.7768, 109.2358), // Đường Bạch Đằng ven bờ Hải Cảng
      gp(13.7794, 109.23), // Bờ Bắc Lê Lợi
      gp(13.7802, 109.2238), // Đống Đa Đông
      gp(13.7782, 109.2248),
    ],
  },
];
