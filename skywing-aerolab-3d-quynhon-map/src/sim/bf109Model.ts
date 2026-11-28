import * as THREE from 'three';
import { createBf109Cockpit } from './bf109Cockpit';
import type { AeroTelemetry, AircraftPhysicsState, CamoSchemeId } from './types';

export interface CamoPalette {
  id: CamoSchemeId;
  label: string;
  camoBase: string;
  camoSecondary: string;
  underside: string;
  accentBand: string;
  spinnerColor: string;
}

export const CAMO_PALETTES: Record<CamoSchemeId, CamoPalette> = {
  forest_splinter: {
    id: 'forest_splinter',
    label: 'Rừng Splinter (RLM 74/75/76)',
    camoBase: '#3d4b3c',
    camoSecondary: '#5b6654',
    underside: '#96aebc',
    accentBand: '#eab308',
    spinnerColor: '#1e293b',
  },
  desert_ochre: {
    id: 'desert_ochre',
    label: 'Sa mạc (Desert Tan)',
    camoBase: '#b8905e',
    camoSecondary: '#736544',
    underside: '#8ab0c4',
    accentBand: '#f8fafc',
    spinnerColor: '#7c2d12',
  },
  tropical_jungle: {
    id: 'tropical_jungle',
    label: 'Rừng rậm Nhiệt đới',
    camoBase: '#2a452e',
    camoSecondary: '#4f6b3a',
    underside: '#8fa3ae',
    accentBand: '#f59e0b',
    spinnerColor: '#14532d',
  },
};

export interface Bf109RigHandles {
  group: THREE.Group;
  propGroup: THREE.Group;
  propBlurDisc: THREE.Mesh;
  leftAileron: THREE.Group;
  rightAileron: THREE.Group;
  leftFlap: THREE.Group;
  rightFlap: THREE.Group;
  elevatorGroup: THREE.Group;
  rudderGroup: THREE.Group;
  leftGearGroup: THREE.Group;
  rightGearGroup: THREE.Group;
  wheels: THREE.Mesh[];
  strobeMesh: THREE.Mesh;
  setCamoScheme: (scheme: CamoSchemeId) => void;
  setCockpitView: (active: boolean) => void;
  updateCockpit: (
    state: AircraftPhysicsState,
    telemetry: AeroTelemetry,
    elapsedTime: number
  ) => void;
  dispose: () => void;
}

function drawWingCamoTexture(
  palette: CamoPalette,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d')!;

  // Top half (y: 0..512) = Upper wing Splinter Camo
  ctx.fillStyle = palette.camoBase;
  ctx.fillRect(0, 0, 1024, 512);

  // Sharp angular splinter camouflage polygons
  ctx.fillStyle = palette.camoSecondary;
  const polygons: Array<Array<[number, number]>> = [
    [
      [0, 0],
      [340, 0],
      [250, 290],
      [0, 210],
    ],
    [
      [420, 110],
      [790, 0],
      [940, 240],
      [610, 410],
      [360, 320],
    ],
    [
      [120, 360],
      [410, 340],
      [520, 512],
      [40, 512],
    ],
    [
      [760, 320],
      [1024, 210],
      [1024, 512],
      [680, 512],
    ],
  ];
  for (const poly of polygons) {
    ctx.beginPath();
    ctx.moveTo(poly[0][0], poly[0][1]);
    for (let i = 1; i < poly.length; i++) {
      ctx.lineTo(poly[i][0], poly[i][1]);
    }
    ctx.closePath();
    ctx.fill();
  }

  // Subtle dark-earth weathering patches on upper surface
  ctx.fillStyle = 'rgba(15, 23, 20, 0.14)';
  for (let i = 0; i < 18; i++) {
    const px = ((i * 197) % 940) + 40;
    const py = ((i * 131) % 440) + 30;
    ctx.beginPath();
    ctx.ellipse(px, py, 34 + (i % 3) * 14, 14 + (i % 4) * 6, (i % 5) * 0.4, 0, Math.PI * 2);
    ctx.fill();
  }

  // Bottom half (y: 512..1024) = Pale Sky Blue-Gray Underside
  ctx.fillStyle = palette.underside;
  ctx.fillRect(0, 512, 1024, 512);

  // Yellow/White tactical wingtip underside accent (outer wingtip cap only, beyond aileron)
  ctx.fillStyle = palette.accentBand;
  ctx.fillRect(890, 512, 134, 512);

  // Upper & lower geometric flight-test wing markings (clean chevron/cross bars)
  const drawWingBarInsignia = (cx: number, cy: number, size: number) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(-size, -size * 0.24, size * 2, size * 0.48);
    ctx.fillRect(-size * 0.24, -size, size * 0.48, size * 2);
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(-size * 0.86, -size * 0.13, size * 1.72, size * 0.26);
    ctx.fillRect(-size * 0.13, -size * 0.86, size * 0.26, size * 1.72);
    ctx.restore();
  };
  drawWingBarInsignia(560, 240, 66);
  drawWingBarInsignia(560, 760, 64);

  // Crisp aircraft panel lines & inspection hatches (both upper and lower halves)
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.34)';
  ctx.lineWidth = 2;
  for (let x = 96; x < 1024; x += 128) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 1024);
    ctx.stroke();
  }
  for (const yLine of [140, 310, 425, 620, 790, 910]) {
    ctx.beginPath();
    ctx.moveTo(0, yLine);
    ctx.lineTo(1024, yLine);
    ctx.stroke();
  }

  // Subtle rivet dots along ribs
  ctx.fillStyle = 'rgba(15, 23, 42, 0.25)';
  for (let x = 96; x < 1024; x += 128) {
    for (let y = 16; y < 1024; y += 22) {
      ctx.fillRect(x - 4, y, 2, 2);
      ctx.fillRect(x + 3, y, 2, 2);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function drawFuselageCamoTexture(
  palette: CamoPalette,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d')!;

  // Vertical V mapping:
  // y = 0..380 -> Upper spine (v = 1.0..0.63 in canvas top)
  // y = 380..640 -> Side flanks (mottle transition)
  // y = 640..1024 -> Belly (underside color)
  ctx.fillStyle = palette.underside;
  ctx.fillRect(0, 0, 1024, 1024);

  // Upper spine dark splinter base
  ctx.fillStyle = palette.camoBase;
  ctx.fillRect(0, 0, 1024, 410);

  // Angular splinter blocks along dorsal spine
  ctx.fillStyle = palette.camoSecondary;
  const dorsalBlocks: Array<[number, number, number, number]> = [
    [40, 0, 210, 390],
    [340, 0, 240, 415],
    [680, 0, 195, 385],
  ];
  for (const [x, y, w, h] of dorsalBlocks) {
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + w, y);
    ctx.lineTo(x + w - 45, y + h);
    ctx.lineTo(x + 28, y + h - 25);
    ctx.closePath();
    ctx.fill();
  }

  // Characteristic Bf 109 side mottling blotches along the mid-flank band
  const mottleColors = [palette.camoBase, palette.camoSecondary];
  for (let i = 0; i < 72; i++) {
    const mx = 120 + ((i * 139) % 860);
    const my = 380 + ((i * 73) % 260);
    const rx = 14 + (i % 5) * 6;
    const ry = 10 + (i % 4) * 5;
    ctx.fillStyle = mottleColors[i % 2];
    ctx.globalAlpha = 0.45 + (i % 3) * 0.18;
    ctx.beginPath();
    ctx.ellipse(mx, my, rx, ry, (i * 0.6) % Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1.0;

  // Nose lower cowling tactical yellow/white accent (like classic Bf 109G)
  ctx.fillStyle = palette.accentBand;
  ctx.fillRect(0, 470, 155, 554);

  // Rear fuselage theater band (around u = 0.72..0.79)
  ctx.fillStyle = palette.accentBand;
  ctx.fillRect(735, 0, 72, 1024);

  // Fuselage tactical cross + number "14" on side flank
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(598, 458, 76, 22);
  ctx.fillRect(625, 431, 22, 76);
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(604, 464, 64, 10);
  ctx.fillRect(631, 437, 10, 64);

  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 48px sans-serif';
  ctx.fillText('14', 515, 488);

  // Subtle exhaust soot streak behind cowling manifold
  const sootGrad = ctx.createLinearGradient(160, 560, 420, 580);
  sootGrad.addColorStop(0, 'rgba(15, 15, 15, 0.55)');
  sootGrad.addColorStop(1, 'rgba(15, 15, 15, 0.0)');
  ctx.fillStyle = sootGrad;
  ctx.fillRect(160, 535, 270, 64);

  // Panel seams along fuselage stations
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.35)';
  ctx.lineWidth = 2;
  for (const x of [95, 180, 290, 420, 540, 665, 815, 920]) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, 1024);
    ctx.stroke();
  }
  for (const y of [220, 430, 650, 860]) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(1024, y);
    ctx.stroke();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

const WING_ROOT_X = 0.40;
const WING_TIP_X = 5.18;
const WING_DIHEDRAL_RAD = THREE.MathUtils.degToRad(5.6);
const WING_HINGE_FRAC = 0.775;

function getWingPlanform(t: number): {
  xRaw: number;
  leZ: number;
  teZ: number;
  chord: number;
  maxThick: number;
  yBase: number;
} {
  const xRaw = THREE.MathUtils.lerp(WING_ROOT_X, WING_TIP_X, t);
  const yBase = -0.22 + (xRaw - WING_ROOT_X) * Math.tan(WING_DIHEDRAL_RAD);

  if (t <= 0.86) {
    const leZ = THREE.MathUtils.lerp(-1.26, -0.74, t);
    const teZ = THREE.MathUtils.lerp(0.84, 0.34, t);
    const chord = teZ - leZ;
    const maxThick = THREE.MathUtils.lerp(0.24, 0.095, t);
    return { xRaw, leZ, teZ, chord, maxThick, yBase };
  }

  // Smooth rounded semi-elliptical Bf 109 wingtip matching Top blueprint
  const u = (t - 0.86) / 0.14;
  const ell = Math.sqrt(Math.max(0.0025, 1 - u * u * 0.992));
  const baseLeZ = -0.74;
  const baseTeZ = 0.34;
  const baseHalfChord = (baseTeZ - baseLeZ) * 0.5;
  const centerZ = THREE.MathUtils.lerp(-0.20, -0.10, u * u);
  const halfChord = Math.max(0.015, baseHalfChord * ell);
  const leZ = centerZ - halfChord;
  const teZ = centerZ + halfChord;
  const maxThick = Math.max(0.008, 0.095 * ell);
  return { xRaw, leZ, teZ, chord: halfChord * 2, maxThick, yBase };
}

function evalNacaAirfoil(
  s: number,
  chord: number,
  maxThick: number,
  leZ: number,
  yBase: number,
  isUpper: boolean
): { y: number; z: number } {
  const yt =
    5 *
    maxThick *
    (0.2969 * Math.sqrt(Math.max(0, s)) -
      0.126 * s -
      0.3516 * s * s +
      0.2843 * s * s * s -
      0.1015 * s * s * s * s);
  const camber = 0.03 * chord * 4 * s * (1 - s);
  const y = yBase + camber + (isUpper ? yt : -yt * 0.68);
  const z = leZ + s * chord;
  return { y, z };
}

/**
 * Builds a tapered, cambered NACA-style half-wing with smooth elliptical tip and
 * recessed trailing-edge coves for the flaps and ailerons so control surfaces sit 100% flush.
 */
function createBf109WingGeometry(mirrorX = false): THREE.BufferGeometry {
  const chordSegs = 16;
  // Explicit span stations: root fillet, flap bay (cove), mid-rib divider, aileron bay (cove), elliptical tip
  const stations: Array<{ t: number; sMax: number }> = [
    { t: 0.0, sMax: 1.0 },
    { t: 0.032, sMax: 1.0 },
    { t: 0.0325, sMax: WING_HINGE_FRAC },
    { t: 0.14, sMax: WING_HINGE_FRAC },
    { t: 0.25, sMax: WING_HINGE_FRAC },
    { t: 0.36, sMax: WING_HINGE_FRAC },
    { t: 0.4445, sMax: WING_HINGE_FRAC },
    { t: 0.445, sMax: 1.0 },
    { t: 0.465, sMax: 1.0 },
    { t: 0.4655, sMax: WING_HINGE_FRAC },
    { t: 0.58, sMax: WING_HINGE_FRAC },
    { t: 0.70, sMax: WING_HINGE_FRAC },
    { t: 0.8545, sMax: WING_HINGE_FRAC },
    { t: 0.855, sMax: 1.0 },
    { t: 0.885, sMax: 1.0 },
    { t: 0.915, sMax: 1.0 },
    { t: 0.945, sMax: 1.0 },
    { t: 0.97, sMax: 1.0 },
    { t: 0.988, sMax: 1.0 },
    { t: 1.0, sMax: 1.0 },
  ];

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  // Closed loop per span station: mid-TE -> upper (TE->LE) -> LE -> lower (LE->TE) -> mid-TE
  // Total points around loop = chordSegs * 2 + 2 (so index 0 and last are mid-TE closing any cove)
  const profilePoints = chordSegs * 2 + 2;
  const stride = profilePoints + 1;

  for (let i = 0; i < stations.length; i++) {
    const { t, sMax } = stations[i];
    const { xRaw, leZ, chord, maxThick, yBase } = getWingPlanform(t);
    const xPos = mirrorX ? -xRaw : xRaw;

    const topCove = evalNacaAirfoil(sMax, chord, maxThick, leZ, yBase, true);
    const botCove = evalNacaAirfoil(sMax, chord, maxThick, leZ, yBase, false);
    const midY = (topCove.y + botCove.y) * 0.5;
    const midZ = (topCove.z + botCove.z) * 0.5;

    for (let j = 0; j <= profilePoints; j++) {
      let y: number;
      let z: number;
      let s: number;
      let isUpper: boolean;

      if (j === 0 || j === profilePoints) {
        s = sMax;
        y = midY;
        z = midZ;
        isUpper = j === 0;
      } else if (j <= chordSegs + 1) {
        const k = j - 1; // 0..chordSegs (TE -> LE)
        s = sMax * (1 - k / chordSegs);
        isUpper = true;
        const pt = evalNacaAirfoil(s, chord, maxThick, leZ, yBase, true);
        y = pt.y;
        z = pt.z;
      } else {
        const k = j - (chordSegs + 1); // 1..chordSegs (LE -> TE)
        s = sMax * (k / chordSegs);
        isUpper = false;
        const pt = evalNacaAirfoil(s, chord, maxThick, leZ, yBase, false);
        y = pt.y;
        z = pt.z;
      }

      positions.push(xPos, y, z);
      const vUpper = 0.96 - s * 0.42;
      const vLower = 0.46 - s * 0.42;
      uvs.push(t * 0.96 + 0.02, isUpper ? vUpper : vLower);
    }
  }

  for (let i = 0; i < stations.length - 1; i++) {
    for (let j = 0; j < profilePoints; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = (i + 1) * stride + (j + 1);
      const d = i * stride + (j + 1);
      if (mirrorX) {
        indices.push(a, d, b, b, d, c);
      } else {
        indices.push(a, b, d, b, c, d);
      }
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a watertight, tapered airfoil control surface (flap or aileron) aligned along
 * the exact swept + dihedral wing hinge line so rotation.x pivots flush without gaps.
 */
function createWingControlSurfaceRig(
  tStart: number,
  tEnd: number,
  side: -1 | 1,
  mat: THREE.Material,
  track: <T extends { dispose: () => void }>(item: T) => T
): { mount: THREE.Group; hinge: THREE.Group } {
  const sHinge = 0.785;
  const sNose = 0.768;

  const evalHingeCenter = (t: number) => {
    const p = getWingPlanform(t);
    const up = evalNacaAirfoil(sHinge, p.chord, p.maxThick, p.leZ, p.yBase, true);
    const lo = evalNacaAirfoil(sHinge, p.chord, p.maxThick, p.leZ, p.yBase, false);
    return new THREE.Vector3(side * p.xRaw, (up.y + lo.y) * 0.5, (up.z + lo.z) * 0.5);
  };

  // Order hinge endpoints strictly left-to-right (+X) so local +rotation.x deflects TE downward on BOTH wings
  const pLeft = side === 1 ? evalHingeCenter(tStart) : evalHingeCenter(tEnd);
  const pRight = side === 1 ? evalHingeCenter(tEnd) : evalHingeCenter(tStart);
  const origin = pLeft.clone().add(pRight).multiplyScalar(0.5);

  const xAxis = pRight.clone().sub(pLeft).normalize();
  const yAxis = new THREE.Vector3(
    -side * Math.sin(WING_DIHEDRAL_RAD),
    Math.cos(WING_DIHEDRAL_RAD),
    0
  ).normalize();
  const zAxis = new THREE.Vector3().crossVectors(xAxis, yAxis).normalize();
  yAxis.crossVectors(zAxis, xAxis).normalize();

  const basisMat = new THREE.Matrix4().makeBasis(xAxis, yAxis, zAxis);

  const spanSegs = 6;
  const chordSegs = 6;
  // Loop: TE(s=1) -> upper(sNose) -> midNose(sNose) -> lower(sNose) -> TE(s=1)
  const profilePoints = chordSegs * 2 + 2;
  const stride = profilePoints + 1;

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const tmpW = new THREE.Vector3();

  const toLocal = (wx: number, wy: number, wz: number): [number, number, number] => {
    tmpW.set(wx - origin.x, wy - origin.y, wz - origin.z);
    return [tmpW.dot(xAxis), tmpW.dot(yAxis), tmpW.dot(zAxis)];
  };

  for (let i = 0; i <= spanSegs; i++) {
    const frac = i / spanSegs;
    // Traverse left-to-right (+X)
    const t =
      side === 1
        ? THREE.MathUtils.lerp(tStart, tEnd, frac)
        : THREE.MathUtils.lerp(tEnd, tStart, frac);
    const p = getWingPlanform(t);
    const wx = side * p.xRaw;

    const noseUp = evalNacaAirfoil(sNose, p.chord, p.maxThick, p.leZ, p.yBase, true);
    const noseLo = evalNacaAirfoil(sNose, p.chord, p.maxThick, p.leZ, p.yBase, false);
    const midNoseY = (noseUp.y + noseLo.y) * 0.5;
    const midNoseZ = (noseUp.z + noseLo.z) * 0.5 - 0.012;

    for (let j = 0; j <= profilePoints; j++) {
      let wy: number;
      let wz: number;
      let s: number;
      let isUpper: boolean;

      if (j <= chordSegs) {
        s = THREE.MathUtils.lerp(1.0, sNose, j / chordSegs);
        isUpper = true;
        const pt = evalNacaAirfoil(s, p.chord, p.maxThick, p.leZ, p.yBase, true);
        wy = pt.y;
        wz = pt.z;
      } else if (j === chordSegs + 1) {
        s = sNose;
        isUpper = true;
        wy = midNoseY;
        wz = midNoseZ;
      } else {
        const k = j - (chordSegs + 1); // 1..chordSegs+1
        s = THREE.MathUtils.lerp(sNose, 1.0, k / (chordSegs + 1));
        isUpper = false;
        const pt = evalNacaAirfoil(s, p.chord, p.maxThick, p.leZ, p.yBase, false);
        wy = pt.y;
        wz = pt.z;
      }

      const [lx, ly, lz] = toLocal(wx, wy, wz);
      positions.push(lx, ly, lz);
      const u = t * 0.96 + 0.02;
      const v = isUpper ? 0.96 - s * 0.42 : 0.46 - s * 0.42;
      uvs.push(u, v);
    }
  }

  for (let i = 0; i < spanSegs; i++) {
    for (let j = 0; j < profilePoints; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = (i + 1) * stride + (j + 1);
      const d = i * stride + (j + 1);
      indices.push(a, b, d, b, c, d);
    }
  }

  // Watertight end caps at left (i = 0) and right (i = spanSegs)
  const addEndCap = (stationIdx: number, outwardPosX: boolean) => {
    const base = stationIdx * stride;
    let cx = 0;
    let cy = 0;
    let cz = 0;
    for (let j = 0; j < profilePoints; j++) {
      cx += positions[(base + j) * 3];
      cy += positions[(base + j) * 3 + 1];
      cz += positions[(base + j) * 3 + 2];
    }
    cx /= profilePoints;
    cy /= profilePoints;
    cz /= profilePoints;
    const centerIdx = positions.length / 3;
    positions.push(cx, cy, cz);
    uvs.push(uvs[base * 2], 0.30);

    for (let j = 0; j < profilePoints; j++) {
      const p1 = base + j;
      const p2 = base + j + 1;
      if (outwardPosX) {
        indices.push(centerIdx, p2, p1);
      } else {
        indices.push(centerIdx, p1, p2);
      }
    }
  };
  addEndCap(0, false);
  addEndCap(spanSegs, true);

  const geo = track(new THREE.BufferGeometry());
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();

  const mesh = new THREE.Mesh(geo, mat);
  mesh.castShadow = true;
  mesh.receiveShadow = true;

  const mount = new THREE.Group();
  mount.position.copy(origin);
  mount.quaternion.setFromRotationMatrix(basisMat);

  const hinge = new THREE.Group();
  hinge.add(mesh);
  mount.add(hinge);
  return { mount, hinge };
}

/**
 * Builds a symmetrical airfoil horizontal surface (horizontal stabilizer or elevator half)
 * with smooth rounded outer tips and split upper/lower UVs without yellow tip bleed.
 */
function createHorizontalTailSurfaceGeometry(
  stations: Array<{ x: number; leZ: number; teZ: number; thick: number }>,
  closeCaps: boolean
): THREE.BufferGeometry {
  const chordSegs = 10;
  const profilePoints = chordSegs * 2;
  const stride = profilePoints + 1;

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i < stations.length; i++) {
    const st = stations[i];
    const chord = Math.max(0.015, st.teZ - st.leZ);
    const uSpan = THREE.MathUtils.clamp(0.18 + (Math.abs(st.x) / 1.6) * 0.45, 0.12, 0.72);

    for (let j = 0; j <= profilePoints; j++) {
      const isUpper = j <= chordSegs;
      const s = isUpper ? 1 - j / chordSegs : (j - chordSegs) / chordSegs;
      const yt =
        5 *
        st.thick *
        (0.2969 * Math.sqrt(Math.max(0, s)) -
          0.126 * s -
          0.3516 * s * s +
          0.2843 * s * s * s -
          0.1015 * s * s * s * s);
      const y = isUpper ? yt : -yt;
      const z = st.leZ + s * chord;
      positions.push(st.x, y, z);

      const vUpper = 0.90 - s * 0.28;
      const vLower = 0.36 - s * 0.24;
      uvs.push(uSpan, isUpper ? vUpper : vLower);
    }
  }

  for (let i = 0; i < stations.length - 1; i++) {
    for (let j = 0; j < profilePoints; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = (i + 1) * stride + (j + 1);
      const d = i * stride + (j + 1);
      indices.push(a, b, d, b, c, d);
    }
  }

  if (closeCaps) {
    const addCap = (stationIdx: number, outwardPosX: boolean) => {
      const base = stationIdx * stride;
      let cx = 0;
      let cy = 0;
      let cz = 0;
      for (let j = 0; j < profilePoints; j++) {
        cx += positions[(base + j) * 3];
        cy += positions[(base + j) * 3 + 1];
        cz += positions[(base + j) * 3 + 2];
      }
      cx /= profilePoints;
      cy /= profilePoints;
      cz /= profilePoints;
      const centerIdx = positions.length / 3;
      positions.push(cx, cy, cz);
      uvs.push(uvs[base * 2], 0.72);
      for (let j = 0; j < profilePoints; j++) {
        const p1 = base + j;
        const p2 = base + j + 1;
        if (outwardPosX) {
          indices.push(centerIdx, p2, p1);
        } else {
          indices.push(centerIdx, p1, p2);
        }
      }
    };
    addCap(0, false);
    addCap(stations.length - 1, true);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a contoured symmetrical vertical fin or rudder geometry from bottom-to-top Y stations,
 * matching the Bf 109 G dorsal spine and broad rounded rudder profile.
 */
function createVerticalTailSurfaceGeometry(
  stations: Array<{ y: number; zFront: number; zBack: number; halfThick: number }>,
  uRange: [number, number]
): THREE.BufferGeometry {
  const halfSegs = 8;
  const profilePoints = halfSegs * 2; // 0 = front -> +X -> back -> -X -> front
  const stride = profilePoints + 1;

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i < stations.length; i++) {
    const st = stations[i];
    const chord = Math.max(0.015, st.zBack - st.zFront);
    const vSpan = THREE.MathUtils.lerp(0.66, 0.94, i / (stations.length - 1));

    for (let j = 0; j <= profilePoints; j++) {
      const isRight = j <= halfSegs;
      // s goes 0 (front) -> 1 (back) on right flank, then 1 -> 0 on left flank
      const s = isRight ? j / halfSegs : 1 - (j - halfSegs) / halfSegs;
      const z = st.zFront + s * chord;
      const yt =
        5 *
        st.halfThick *
        (0.2969 * Math.sqrt(Math.max(0, s)) -
          0.126 * s -
          0.3516 * s * s +
          0.2843 * s * s * s -
          0.1015 * s * s * s * s);
      const x = isRight ? yt : -yt;
      positions.push(x, st.y, z);
      uvs.push(THREE.MathUtils.lerp(uRange[0], uRange[1], s), vSpan);
    }
  }

  for (let i = 0; i < stations.length - 1; i++) {
    for (let j = 0; j < profilePoints; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = (i + 1) * stride + (j + 1);
      const d = i * stride + (j + 1);
      indices.push(a, b, d, b, c, d);
    }
  }

  // Bottom & top caps
  const addCap = (stationIdx: number, outwardPosY: boolean) => {
    const base = stationIdx * stride;
    let cx = 0;
    let cy = 0;
    let cz = 0;
    for (let j = 0; j < profilePoints; j++) {
      cx += positions[(base + j) * 3];
      cy += positions[(base + j) * 3 + 1];
      cz += positions[(base + j) * 3 + 2];
    }
    cx /= profilePoints;
    cy /= profilePoints;
    cz /= profilePoints;
    const centerIdx = positions.length / 3;
    positions.push(cx, cy, cz);
    uvs.push(uRange[0], 0.8);
    for (let j = 0; j < profilePoints; j++) {
      const p1 = base + j;
      const p2 = base + j + 1;
      if (outwardPosY) {
        indices.push(centerIdx, p1, p2);
      } else {
        indices.push(centerIdx, p2, p1);
      }
    }
  };
  addCap(0, false);
  addCap(stations.length - 1, true);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export function createBf109Model(
  isSoftwareGl: boolean,
  maxAnisotropy: number,
  initialCamo: CamoSchemeId
): Bf109RigHandles {
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  const group = new THREE.Group();
  group.name = 'Bf109G_Camo_Airframe';

  let palette = CAMO_PALETTES[initialCamo];
  let wingTex = drawWingCamoTexture(palette, maxAnisotropy);
  let fuseTex = drawFuselageCamoTexture(palette, maxAnisotropy);

  const camoBodyMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: fuseTex,
      roughness: 0.46,
      metalness: 0.14,
      clearcoat: 0.22,
      clearcoatRoughness: 0.45,
    })
  );

  const camoWingMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: wingTex,
      roughness: 0.48,
      metalness: 0.12,
      clearcoat: 0.18,
      clearcoatRoughness: 0.48,
    })
  );

  const accentSolidMat = track(
    new THREE.MeshStandardMaterial({
      color: new THREE.Color(palette.accentBand),
      roughness: 0.42,
      metalness: 0.12,
    })
  );

  const spinnerMat = track(
    new THREE.MeshPhysicalMaterial({
      color: new THREE.Color(palette.spinnerColor),
      roughness: 0.28,
      metalness: 0.35,
      clearcoat: 0.6,
    })
  );

  const darkSteelMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x1e242c,
      roughness: 0.42,
      metalness: 0.84,
    })
  );

  const oleoChromeMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xdbe4ee,
      roughness: 0.14,
      metalness: 0.94,
    })
  );

  const tireMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x111827,
      roughness: 0.9,
      metalness: 0.04,
    })
  );

  const canopyGlassMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x93c5fd,
      roughness: 0.07,
      metalness: 0.05,
      transmission: isSoftwareGl ? 0 : 0.78,
      transparent: true,
      opacity: isSoftwareGl ? 0.44 : 1.0,
      ior: 1.5,
      thickness: 0.28,
      clearcoat: 1.0,
      depthWrite: false,
    })
  );

  // 1. Tapered Bf 109 Fuselage (slim nose ending cleanly at rudder hinge line z = 4.16)
  const fuseProfile = [
    new THREE.Vector2(0.0, -3.58),
    new THREE.Vector2(0.37, -3.52),
    new THREE.Vector2(0.50, -2.75),
    new THREE.Vector2(0.55, -1.75),
    new THREE.Vector2(0.56, -0.55),
    new THREE.Vector2(0.49, 0.75),
    new THREE.Vector2(0.36, 2.25),
    new THREE.Vector2(0.22, 3.45),
    new THREE.Vector2(0.11, 4.06),
    new THREE.Vector2(0.0, 4.16),
  ];
  const fuseGeo = track(new THREE.LatheGeometry(fuseProfile, 30));
  fuseGeo.rotateX(Math.PI / 2);
  fuseGeo.scale(0.72, 1.02, 1.0);

  // Assign deterministic side/top/belly UVs so dorsal splinter & mottle flank align cleanly
  const fPos = fuseGeo.attributes.position;
  const fUv = fuseGeo.attributes.uv;
  for (let i = 0; i < fPos.count; i++) {
    const vx = fPos.getX(i);
    const vy = fPos.getY(i);
    const vz = fPos.getZ(i);
    const u = THREE.MathUtils.clamp((vz + 3.60) / 7.80, 0, 1);
    const v = THREE.MathUtils.clamp(Math.atan2(vy, Math.abs(vx) + 0.001) / Math.PI + 0.5, 0, 1);
    fUv.setXY(i, u, v);
  }
  fUv.needsUpdate = true;

  const fuseMesh = new THREE.Mesh(fuseGeo, camoBodyMat);
  fuseMesh.castShadow = true;
  fuseMesh.receiveShadow = true;
  group.add(fuseMesh);

  // Open-bay cockpit fuselage variant (active only in 1st-person cockpit view so floor/panel/pedals never clip)
  const openFuseGeo = track(fuseGeo.clone());
  const origIdx = openFuseGeo.getIndex();
  if (origIdx) {
    const posAttr = openFuseGeo.attributes.position;
    const filtered: number[] = [];
    for (let i = 0; i < origIdx.count; i += 3) {
      const ia = origIdx.getX(i);
      const ib = origIdx.getX(i + 1);
      const ic = origIdx.getX(i + 2);
      const cx = (posAttr.getX(ia) + posAttr.getX(ib) + posAttr.getX(ic)) / 3;
      const cy = (posAttr.getY(ia) + posAttr.getY(ib) + posAttr.getY(ic)) / 3;
      const cz = (posAttr.getZ(ia) + posAttr.getZ(ib) + posAttr.getZ(ic)) / 3;
      const insideCockpitBay =
        Math.abs(cx) < 0.42 && cy > -0.18 && cz > -1.04 && cz < 0.62;
      if (!insideCockpitBay) {
        filtered.push(ia, ib, ic);
      }
    }
    openFuseGeo.setIndex(filtered);
  }
  const openFuseMesh = new THREE.Mesh(openFuseGeo, camoBodyMat);
  openFuseMesh.castShadow = true;
  openFuseMesh.receiveShadow = true;
  openFuseMesh.visible = false;
  group.add(openFuseMesh);

  // 2. Chin Oil Cooler Scoop (signature Bf 109 under-nose radiator visible in Front & Side views)
  const chinShape = new THREE.Shape();
  chinShape.moveTo(-2.95, -0.32);
  chinShape.lineTo(-2.85, -0.66);
  chinShape.lineTo(-1.95, -0.64);
  chinShape.lineTo(-1.68, -0.36);
  chinShape.closePath();
  const chinGeo = track(
    new THREE.ExtrudeGeometry(chinShape, {
      depth: 0.44,
      bevelEnabled: true,
      bevelSize: 0.03,
      bevelThickness: 0.03,
      bevelSegments: 2,
    })
  );
  chinGeo.rotateY(Math.PI / 2); // Shape X -> -Z
  const chinMesh = new THREE.Mesh(chinGeo, accentSolidMat);
  chinMesh.position.set(-0.22, 0.02, 0);
  chinMesh.castShadow = true;
  group.add(chinMesh);

  const chinIntakeMesh = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.36, 0.24, 0.06)),
    darkSteelMat
  );
  chinIntakeMesh.position.set(0, -0.47, -2.92);
  group.add(chinIntakeMesh);

  // 3. Twin MG 131 Cheek Bulges ("Beule") ahead of canopy + Nose Gun Troughs
  const bulgeGeo = track(new THREE.SphereGeometry(0.18, 14, 12));
  bulgeGeo.scale(0.82, 0.72, 1.95);
  const leftBulge = new THREE.Mesh(bulgeGeo, camoBodyMat);
  leftBulge.position.set(-0.29, 0.24, -1.62);
  const rightBulge = new THREE.Mesh(bulgeGeo, camoBodyMat);
  rightBulge.position.set(0.29, 0.24, -1.62);
  group.add(leftBulge, rightBulge);

  // Port-side Supercharger Air Scoop (as seen on Front & Top blueprint views)
  const scoopGeo = track(new THREE.CylinderGeometry(0.065, 0.085, 0.56, 12));
  scoopGeo.rotateX(Math.PI / 2);
  const scoopMesh = new THREE.Mesh(scoopGeo, darkSteelMat);
  scoopMesh.position.set(-0.42, -0.02, -2.25);
  scoopMesh.rotation.y = 0.14;
  group.add(scoopMesh);

  // Row of 6 Inline Exhaust Stubs on each engine cowling flank
  const exhaustGeo = track(new THREE.CylinderGeometry(0.025, 0.028, 0.14, 8));
  exhaustGeo.rotateZ(Math.PI / 2);
  for (let i = 0; i < 6; i++) {
    const ez = -3.05 + i * 0.21;
    const exL = new THREE.Mesh(exhaustGeo, darkSteelMat);
    exL.position.set(-0.37, -0.09, ez);
    exL.rotation.y = -0.32;
    const exR = new THREE.Mesh(exhaustGeo, darkSteelMat);
    exR.position.set(0.37, -0.09, ez);
    exR.rotation.y = 0.32;
    group.add(exL, exR);
  }

  // 4. Blunt Ogive Spinner & 3 Broad Paddle Propeller Blades
  const propGroup = new THREE.Group();
  propGroup.position.set(0, 0.02, -3.62);
  group.add(propGroup);

  const spinnerProfile = [
    new THREE.Vector2(0.0, -0.58),
    new THREE.Vector2(0.16, -0.45),
    new THREE.Vector2(0.29, -0.22),
    new THREE.Vector2(0.36, 0.04),
    new THREE.Vector2(0.0, 0.04),
  ];
  const spinnerGeo = track(new THREE.LatheGeometry(spinnerProfile, 24));
  spinnerGeo.rotateX(Math.PI / 2);
  const spinnerMesh = new THREE.Mesh(spinnerGeo, spinnerMat);
  spinnerMesh.castShadow = true;
  propGroup.add(spinnerMesh);

  // White nose ring on spinner
  const spinnerRing = new THREE.Mesh(
    track(new THREE.TorusGeometry(0.26, 0.024, 8, 24)),
    track(new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35 }))
  );
  spinnerRing.position.z = -0.26;
  propGroup.add(spinnerRing);

  const bladeShape = new THREE.Shape();
  bladeShape.moveTo(0, 0.14);
  bladeShape.bezierCurveTo(0.14, 0.35, 0.16, 0.95, 0.07, 1.38);
  bladeShape.quadraticCurveTo(0, 1.46, -0.07, 1.38);
  bladeShape.bezierCurveTo(-0.14, 0.95, -0.12, 0.35, 0, 0.14);
  const bladeGeo = track(
    new THREE.ExtrudeGeometry(bladeShape, {
      depth: 0.028,
      bevelEnabled: true,
      bevelSize: 0.006,
      bevelThickness: 0.006,
      bevelSegments: 1,
    })
  );

  for (let i = 0; i < 3; i++) {
    const holder = new THREE.Group();
    holder.rotation.z = (i * Math.PI * 2) / 3;
    const blade = new THREE.Mesh(bladeGeo, darkSteelMat);
    blade.position.z = -0.14;
    blade.rotation.y = 0.38;
    blade.castShadow = true;
    holder.add(blade);
    propGroup.add(holder);
  }

  const blurCanvas = document.createElement('canvas');
  blurCanvas.width = 256;
  blurCanvas.height = 256;
  const bctx = blurCanvas.getContext('2d')!;
  const grad = bctx.createRadialGradient(128, 128, 18, 128, 128, 124);
  grad.addColorStop(0, 'rgba(30,41,59,0)');
  grad.addColorStop(0.3, 'rgba(100,116,139,0.2)');
  grad.addColorStop(0.86, 'rgba(203,213,225,0.22)');
  grad.addColorStop(0.95, 'rgba(250,204,21,0.34)');
  grad.addColorStop(1, 'rgba(250,204,21,0)');
  bctx.fillStyle = grad;
  bctx.beginPath();
  bctx.arc(128, 128, 124, 0, Math.PI * 2);
  bctx.fill();
  const blurTex = track(new THREE.CanvasTexture(blurCanvas));
  blurTex.colorSpace = THREE.SRGBColorSpace;
  const propBlurMat = track(
    new THREE.MeshBasicMaterial({
      map: blurTex,
      transparent: true,
      opacity: 0.35,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  const propBlurDisc = new THREE.Mesh(track(new THREE.CircleGeometry(1.42, 32)), propBlurMat);
  propBlurDisc.position.z = -0.15;
  propGroup.add(propBlurDisc);

  // 5. Framed "Greenhouse" Cockpit Canopy + Pilot + Seat
  const seatMesh = new THREE.Mesh(track(new THREE.BoxGeometry(0.38, 0.44, 0.42)), darkSteelMat);
  seatMesh.position.set(0, 0.38, -0.35);
  group.add(seatMesh);

  const pilotHead = new THREE.Mesh(
    track(new THREE.SphereGeometry(0.15, 14, 12)),
    track(new THREE.MeshStandardMaterial({ color: 0x3f2e21, roughness: 0.7 }))
  );
  pilotHead.position.set(0, 0.73, -0.32);
  group.add(pilotHead);

  const canopyBoxGeo = track(new THREE.BoxGeometry(0.60, 0.42, 1.56, 1, 1, 8));
  // Taper top & windshield/rear deck to match Bf 109 faceted Erla/framed canopy
  const applyCanopyContour = (posAttr: THREE.BufferAttribute, pad = 0) => {
    for (let i = 0; i < posAttr.count; i++) {
      let x = posAttr.getX(i);
      let y = posAttr.getY(i);
      let z = posAttr.getZ(i);
      if (y > 0) {
        x *= 0.68;
      }
      if (z < -0.3 && y > 0) {
        z = -0.36;
      }
      if (z > 0.35 && y > 0) {
        y *= 0.62;
      }
      if (pad !== 0) {
        x += Math.sign(x) * pad;
        y += Math.sign(y) * pad;
      }
      posAttr.setXYZ(i, x, y, z);
    }
  };
  applyCanopyContour(canopyBoxGeo.attributes.position as THREE.BufferAttribute, 0);
  canopyBoxGeo.computeVertexNormals();
  const canopyGlass = new THREE.Mesh(canopyBoxGeo, canopyGlassMat);
  canopyGlass.position.set(0, 0.61, -0.24);
  canopyGlass.renderOrder = 4;
  group.add(canopyGlass);

  // Flush Canopy Structural Frames (thin contoured ribs hugging glass contour with zero protruding blocks)
  const exteriorCanopyParts: THREE.Object3D[] = [seatMesh, pilotHead, canopyGlass];
  const makeCanopyRib = (zCenter: number, thicknessZ: number, isWindshieldTop = false) => {
    const ribGeo = track(new THREE.BoxGeometry(0.60, 0.42, thicknessZ));
    const attr = ribGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < attr.count; i++) {
      let x = attr.getX(i);
      let y = attr.getY(i);
      let z = attr.getZ(i) + zCenter;
      if (y > 0) {
        x *= 0.68;
      }
      if (isWindshieldTop && y > 0) {
        z = -0.36 + (attr.getZ(i) > 0 ? thicknessZ * 0.5 : -thicknessZ * 0.5);
      }
      if (z > 0.35 && y > 0) {
        y *= 0.62;
      }
      x += Math.sign(x) * 0.008;
      y += y > 0 ? 0.008 : -0.004;
      attr.setXYZ(i, x, y, z - zCenter);
    }
    ribGeo.computeVertexNormals();
    const rib = new THREE.Mesh(ribGeo, darkSteelMat);
    rib.position.set(0, 0.61, -0.24 + zCenter);
    group.add(rib);
    exteriorCanopyParts.push(rib);
  };
  makeCanopyRib(-0.56, 0.032, true);
  makeCanopyRib(0.06, 0.032, false);
  makeCanopyRib(0.46, 0.032, false);

  // Top canopy longitudinal side rails (flush along upper glass crease)
  for (const sideSign of [-1, 1]) {
    const railGeo = track(new THREE.CylinderGeometry(0.012, 0.012, 0.92, 6));
    railGeo.rotateX(Math.PI / 2);
    const rail = new THREE.Mesh(railGeo, darkSteelMat);
    rail.position.set(sideSign * 0.204, 0.80, -0.14);
    rail.rotation.x = -0.10;
    group.add(rail);
    exteriorCanopyParts.push(rail);
  }

  // Detailed 1st-person Bf 109 Cockpit Interior
  const cockpitRig = createBf109Cockpit(isSoftwareGl, maxAnisotropy);
  cockpitRig.group.visible = false;
  group.add(cockpitRig.group);

  // 6. Tapered Trapezoid Low Wings with Rounded Wingtips (Port & Starboard)
  const rightWingGeo = track(createBf109WingGeometry(false));
  const leftWingGeo = track(createBf109WingGeometry(true));
  const rightWingMesh = new THREE.Mesh(rightWingGeo, camoWingMat);
  rightWingMesh.castShadow = true;
  rightWingMesh.receiveShadow = true;
  const leftWingMesh = new THREE.Mesh(leftWingGeo, camoWingMat);
  leftWingMesh.castShadow = true;
  leftWingMesh.receiveShadow = true;
  group.add(rightWingMesh, leftWingMesh);

  // Streamlined Underwing Radiator Fairings (flush below inboard wing dihedral)
  const radShape = new THREE.Shape();
  radShape.moveTo(-0.36, 0.02);
  radShape.lineTo(-0.34, -0.12);
  radShape.lineTo(0.28, -0.10);
  radShape.lineTo(0.38, 0.02);
  radShape.closePath();
  const radGeo = track(
    new THREE.ExtrudeGeometry(radShape, {
      depth: 0.46,
      bevelEnabled: true,
      bevelSize: 0.02,
      bevelThickness: 0.02,
      bevelSegments: 2,
    })
  );
  radGeo.rotateY(Math.PI / 2);
  radGeo.translate(-0.23, 0, 0);
  for (const sideSign of [-1, 1]) {
    const radMesh = new THREE.Mesh(radGeo, camoWingMat);
    radMesh.position.set(sideSign * 1.62, -0.12, 0.08);
    radMesh.rotation.z = sideSign * WING_DIHEDRAL_RAD;
    radMesh.castShadow = true;
    group.add(radMesh);
  }

  // Streamlined Underwing MG 151/20 Cannon Pods (sleek teardrop nacelles)
  const podProfile = [
    new THREE.Vector2(0.0, -0.52),
    new THREE.Vector2(0.055, -0.34),
    new THREE.Vector2(0.075, -0.05),
    new THREE.Vector2(0.045, 0.34),
    new THREE.Vector2(0.0, 0.48),
  ];
  const podGeo = track(new THREE.LatheGeometry(podProfile, 12));
  podGeo.rotateX(Math.PI / 2);
  const barrelGeo = track(new THREE.CylinderGeometry(0.016, 0.022, 0.44, 8));
  barrelGeo.rotateX(Math.PI / 2);
  for (const sideSign of [-1, 1]) {
    const pod = new THREE.Mesh(podGeo, camoWingMat);
    pod.position.set(sideSign * 2.28, -0.11, -0.34);
    const barrel = new THREE.Mesh(barrelGeo, darkSteelMat);
    barrel.position.set(sideSign * 2.28, -0.11, -0.92);
    group.add(pod, barrel);
  }

  // Port Outer-Wing Pitot Tube (mounted cleanly on outer leading edge per Top blueprint)
  const pitotGeo = track(new THREE.CylinderGeometry(0.011, 0.016, 0.54, 8));
  pitotGeo.rotateX(Math.PI / 2);
  const pitotMesh = new THREE.Mesh(pitotGeo, darkSteelMat);
  pitotMesh.position.set(-4.16, 0.14, -1.04);
  group.add(pitotMesh);

  // Articulated Flush Tapered Wing Control Surfaces (Flaps & Ailerons aligned on swept dihedral hinge)
  const rightFlapRig = createWingControlSurfaceRig(0.032, 0.445, 1, camoWingMat, track);
  const leftFlapRig = createWingControlSurfaceRig(0.032, 0.445, -1, camoWingMat, track);
  const rightAileronRig = createWingControlSurfaceRig(0.465, 0.855, 1, camoWingMat, track);
  const leftAileronRig = createWingControlSurfaceRig(0.465, 0.855, -1, camoWingMat, track);

  group.add(
    rightFlapRig.mount,
    leftFlapRig.mount,
    rightAileronRig.mount,
    leftAileronRig.mount
  );
  const rightFlap = rightFlapRig.hinge;
  const leftFlap = leftFlapRig.hinge;
  const rightAileron = rightAileronRig.hinge;
  const leftAileron = leftAileronRig.hinge;

  // 7. Centerline Belly Drop Tank (300L aerodynamic tank seen in Front & Side views)
  const tankProfile = [
    new THREE.Vector2(0.0, -1.05),
    new THREE.Vector2(0.16, -0.82),
    new THREE.Vector2(0.24, -0.25),
    new THREE.Vector2(0.22, 0.45),
    new THREE.Vector2(0.11, 0.95),
    new THREE.Vector2(0.0, 1.15),
  ];
  const tankGeo = track(new THREE.LatheGeometry(tankProfile, 20));
  tankGeo.rotateX(Math.PI / 2);
  const tankMesh = new THREE.Mesh(tankGeo, camoWingMat);
  tankMesh.position.set(0, -0.76, -0.35);
  tankMesh.castShadow = true;
  group.add(tankMesh);

  const tankPylon = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.14, 0.28, 0.72)),
    darkSteelMat
  );
  tankPylon.position.set(0, -0.52, -0.35);
  group.add(tankPylon);

  // 8. Cantilever Horizontal Stabilizer & Dual Rounded-Tip Elevators (no under-tail struts per Bf 109 G blueprint)
  const buildHStabStations = () => {
    const xs = [
      -1.54, -1.51, -1.46, -1.39, -1.32,
      -0.95, -0.55, -0.14, 0.0, 0.14,
      0.55, 0.95, 1.32, 1.39, 1.46, 1.51, 1.54,
    ];
    return xs.map((x) => {
      const ax = Math.abs(x);
      if (ax <= 1.32) {
        const u = ax / 1.32;
        return {
          x,
          leZ: THREE.MathUtils.lerp(3.52, 3.84, u),
          teZ: 4.04,
          thick: THREE.MathUtils.lerp(0.088, 0.048, u),
        };
      }
      const u = (ax - 1.32) / 0.22;
      const ell = Math.sqrt(Math.max(0.004, 1 - u * u * 0.985));
      const cZ = THREE.MathUtils.lerp(3.94, 4.01, u);
      const halfC = Math.max(0.008, 0.10 * ell);
      return {
        x,
        leZ: cZ - halfC,
        teZ: cZ + halfC,
        thick: Math.max(0.008, 0.048 * ell),
      };
    });
  };
  const hStabGeo = track(createHorizontalTailSurfaceGeometry(buildHStabStations(), true));
  const hStabMesh = new THREE.Mesh(hStabGeo, camoWingMat);
  hStabMesh.position.set(0, 0.25, 0);
  hStabMesh.castShadow = true;
  hStabMesh.receiveShadow = true;
  group.add(hStabMesh);

  const elevatorGroup = new THREE.Group();
  elevatorGroup.position.set(0, 0.25, 4.04);

  const buildElevatorHalfStations = (side: -1 | 1) => {
    const absXs = [0.13, 0.19, 0.50, 0.92, 1.34, 1.40, 1.45, 1.49, 1.52];
    const ordered = side === -1 ? [...absXs].reverse().map((v) => -v) : absXs;
    return ordered.map((x) => {
      const ax = Math.abs(x);
      if (ax <= 1.34) {
        const u = (ax - 0.13) / (1.34 - 0.13);
        const notchFactor = ax < 0.19 ? THREE.MathUtils.lerp(0.62, 1.0, (ax - 0.13) / 0.06) : 1.0;
        return {
          x,
          leZ: -0.025,
          teZ: THREE.MathUtils.lerp(0.42, 0.20, u) * notchFactor,
          thick: THREE.MathUtils.lerp(0.064, 0.036, u),
        };
      }
      const u = (ax - 1.34) / 0.18;
      const ell = Math.sqrt(Math.max(0.004, 1 - u * u * 0.985));
      return {
        x,
        leZ: -0.025 * ell,
        teZ: Math.max(0.01, 0.20 * ell),
        thick: Math.max(0.008, 0.036 * ell),
      };
    });
  };

  const rightElevatorMesh = new THREE.Mesh(
    track(createHorizontalTailSurfaceGeometry(buildElevatorHalfStations(1), true)),
    camoWingMat
  );
  rightElevatorMesh.castShadow = true;
  const leftElevatorMesh = new THREE.Mesh(
    track(createHorizontalTailSurfaceGeometry(buildElevatorHalfStations(-1), true)),
    camoWingMat
  );
  leftElevatorMesh.castShadow = true;
  elevatorGroup.add(leftElevatorMesh, rightElevatorMesh);
  group.add(elevatorGroup);

  // 9. Contoured Bf 109 G Vertical Fin & Rounded Rudder + Radio Antenna Mast
  const finStations = [
    { y: 0.06, zFront: 2.94, zBack: 4.10, halfThick: 0.075 },
    { y: 0.24, zFront: 3.18, zBack: 4.10, halfThick: 0.068 },
    { y: 0.52, zFront: 3.42, zBack: 4.10, halfThick: 0.058 },
    { y: 0.84, zFront: 3.60, zBack: 4.10, halfThick: 0.048 },
    { y: 1.12, zFront: 3.74, zBack: 4.10, halfThick: 0.038 },
    { y: 1.30, zFront: 3.85, zBack: 4.10, halfThick: 0.028 },
    { y: 1.40, zFront: 3.95, zBack: 4.10, halfThick: 0.016 },
    { y: 1.45, zFront: 4.05, zBack: 4.10, halfThick: 0.006 },
  ];
  const finGeo = track(createVerticalTailSurfaceGeometry(finStations, [0.83, 0.92]));
  const finMesh = new THREE.Mesh(finGeo, camoBodyMat);
  finMesh.castShadow = true;
  finMesh.receiveShadow = true;
  group.add(finMesh);

  const rudderGroup = new THREE.Group();
  rudderGroup.position.set(0, 0, 4.10);
  const rudderStations = [
    { y: -0.10, zFront: -0.02, zBack: 0.14, halfThick: 0.032 },
    { y: 0.04, zFront: -0.025, zBack: 0.44, halfThick: 0.054 },
    { y: 0.24, zFront: -0.025, zBack: 0.54, halfThick: 0.056 },
    { y: 0.56, zFront: -0.025, zBack: 0.54, halfThick: 0.052 },
    { y: 0.88, zFront: -0.025, zBack: 0.49, halfThick: 0.044 },
    { y: 1.14, zFront: -0.025, zBack: 0.40, halfThick: 0.036 },
    { y: 1.30, zFront: -0.02, zBack: 0.29, halfThick: 0.026 },
    { y: 1.40, zFront: -0.015, zBack: 0.16, halfThick: 0.016 },
    { y: 1.45, zFront: -0.008, zBack: 0.03, halfThick: 0.006 },
  ];
  const rudderGeo = track(createVerticalTailSurfaceGeometry(rudderStations, [0.89, 0.98]));
  const rudderMesh = new THREE.Mesh(rudderGeo, camoBodyMat);
  rudderMesh.castShadow = true;
  rudderMesh.receiveShadow = true;
  rudderGroup.add(rudderMesh);
  group.add(rudderGroup);

  // Radio Mast & Aerial Wire (visible in Side profile blueprint)
  const mastMesh = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.012, 0.02, 0.54, 8)),
    darkSteelMat
  );
  mastMesh.position.set(0, 0.72, 0.85);
  mastMesh.rotation.x = 0.15;
  group.add(mastMesh);

  const wireGeo = track(new THREE.BufferGeometry());
  wireGeo.setAttribute(
    'position',
    new THREE.Float32BufferAttribute([0, 0.97, 0.89, 0, 1.42, 3.97], 3)
  );
  const wireLine = new THREE.Line(
    wireGeo,
    track(new THREE.LineBasicMaterial({ color: 0x334155 }))
  );
  group.add(wireLine);

  // Tail Beacon Strobe (flush on rudder crown)
  const strobeMesh = new THREE.Mesh(
    track(new THREE.SphereGeometry(0.034, 8, 8)),
    track(new THREE.MeshBasicMaterial({ color: 0xffffff }))
  );
  strobeMesh.position.set(0, 1.46, 4.08);
  group.add(strobeMesh);

  // 10. Outward-Splayed Retractable Main Landing Gear + Fixed Tailwheel
  const wheels: THREE.Mesh[] = [];
  const mainStrutGeo = track(new THREE.CylinderGeometry(0.045, 0.036, 1.15, 10));
  const mainTireGeo = track(new THREE.CylinderGeometry(0.28, 0.28, 0.16, 20));
  mainTireGeo.rotateZ(Math.PI / 2);
  const hubGeo = track(new THREE.CylinderGeometry(0.14, 0.14, 0.17, 14));
  hubGeo.rotateZ(Math.PI / 2);

  const buildMainGearLeg = (side: -1 | 1) => {
    const legGroup = new THREE.Group();
    legGroup.position.set(side * 0.72, -0.32, -1.02);

    const inner = new THREE.Group();
    // Classic Bf 109 outward splay angle (~16 degrees)
    inner.rotation.z = side * THREE.MathUtils.degToRad(16);

    const strut = new THREE.Mesh(mainStrutGeo, oleoChromeMat);
    strut.position.y = -0.52;
    strut.castShadow = true;

    const gearDoor = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.035, 0.82, 0.24)),
      camoWingMat
    );
    gearDoor.position.set(side * 0.06, -0.45, 0);

    const tire = new THREE.Mesh(mainTireGeo, tireMat);
    tire.position.y = -1.06;
    tire.castShadow = true;

    const hub = new THREE.Mesh(hubGeo, darkSteelMat);
    hub.position.y = -1.06;

    wheels.push(tire);
    inner.add(strut, gearDoor, tire, hub);
    legGroup.add(inner);
    group.add(legGroup);
    return legGroup;
  };

  const leftGearGroup = buildMainGearLeg(-1);
  const rightGearGroup = buildMainGearLeg(1);

  // Fixed Tailwheel below stern tailplane (per Side blueprint)
  const tailStrut = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.02, 0.016, 0.30, 8)),
    darkSteelMat
  );
  tailStrut.position.set(0, -0.18, 3.86);
  tailStrut.rotation.x = 0.28;
  const tailTire = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.105, 0.105, 0.068, 14)),
    tireMat
  );
  tailTire.rotation.z = Math.PI / 2;
  tailTire.position.set(0, -0.33, 3.92);
  wheels.push(tailTire);
  group.add(tailStrut, tailTire);

  const setCamoScheme = (scheme: CamoSchemeId) => {
    palette = CAMO_PALETTES[scheme];
    const nextWingTex = drawWingCamoTexture(palette, maxAnisotropy);
    const nextFuseTex = drawFuselageCamoTexture(palette, maxAnisotropy);

    wingTex.dispose();
    fuseTex.dispose();
    wingTex = nextWingTex;
    fuseTex = nextFuseTex;

    camoWingMat.map = wingTex;
    camoWingMat.needsUpdate = true;
    camoBodyMat.map = fuseTex;
    camoBodyMat.needsUpdate = true;

    accentSolidMat.color.set(palette.accentBand);
    spinnerMat.color.set(palette.spinnerColor);
  };

  const setCockpitView = (active: boolean) => {
    cockpitRig.group.visible = active;
    openFuseMesh.visible = active;
    fuseMesh.visible = !active;
    for (let i = 0; i < exteriorCanopyParts.length; i++) {
      exteriorCanopyParts[i].visible = !active;
    }
  };

  const updateCockpit = (
    state: AircraftPhysicsState,
    telemetry: AeroTelemetry,
    elapsedTime: number
  ) => {
    if (cockpitRig.group.visible) {
      cockpitRig.update(state, telemetry, elapsedTime);
    }
  };

  const dispose = () => {
    cockpitRig.dispose();
    wingTex.dispose();
    fuseTex.dispose();
    disposables.forEach((d) => d.dispose());
  };

  return {
    group,
    propGroup,
    propBlurDisc,
    leftAileron,
    rightAileron,
    leftFlap,
    rightFlap,
    elevatorGroup,
    rudderGroup,
    leftGearGroup,
    rightGearGroup,
    wheels,
    strobeMesh,
    setCamoScheme,
    setCockpitView,
    updateCockpit,
    dispose,
  };
}
