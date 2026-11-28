import * as THREE from 'three';
import type { AeroTelemetry, AircraftPhysicsState } from './types';

export interface Bf109CockpitHandles {
  group: THREE.Group;
  update: (
    state: AircraftPhysicsState,
    telemetry: AeroTelemetry,
    elapsedTime: number
  ) => void;
  dispose: () => void;
}

function createRlm66Texture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // Authentic Luftwaffe RLM 66 Schwarzgrau (dark slate blue-grey)
  ctx.fillStyle = '#3b4550';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle brushed metal grain & mottled wear
  for (let i = 0; i < 420; i++) {
    const x = (i * 197) % 512;
    const y = (i * 313) % 512;
    const w = 8 + (i % 24);
    const h = 2 + (i % 4);
    ctx.fillStyle = i % 3 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(12,18,24,0.08)';
    ctx.fillRect(x, y, w, h);
  }

  // Panel seam lines
  ctx.strokeStyle = 'rgba(15, 22, 28, 0.55)';
  ctx.lineWidth = 2;
  for (const pos of [128, 256, 384]) {
    ctx.beginPath();
    ctx.moveTo(pos, 0);
    ctx.lineTo(pos, 512);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, pos);
    ctx.lineTo(512, pos);
    ctx.stroke();
  }

  // Countersunk rivet rows
  for (const row of [20, 108, 148, 236, 276, 364, 404, 492]) {
    for (let x = 16; x < 512; x += 28) {
      ctx.fillStyle = 'rgba(10, 15, 20, 0.55)';
      ctx.beginPath();
      ctx.arc(x, row, 2.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(205, 218, 232, 0.22)';
      ctx.beginPath();
      ctx.arc(x - 0.7, row - 0.7, 1.1, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createDialTexture(
  drawFn: (ctx: CanvasRenderingContext2D, r: number) => void,
  maxAnisotropy: number
): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const r = size * 0.5;

  ctx.fillStyle = '#0c1015';
  ctx.beginPath();
  ctx.arc(r, r, r - 2, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(r, r, r - 5, 0, Math.PI * 2);
  ctx.stroke();

  ctx.save();
  ctx.translate(r, r);
  drawFn(ctx, r);
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createReviReticleTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const cx = size * 0.5;
  const cy = size * 0.52;

  ctx.clearRect(0, 0, size, size);

  // Subtle amber-gold glow halo
  const glow = ctx.createRadialGradient(cx, cy, 4, cx, cy, 112);
  glow.addColorStop(0, 'rgba(255, 220, 110, 0.16)');
  glow.addColorStop(0.65, 'rgba(255, 195, 70, 0.08)');
  glow.addColorStop(1, 'rgba(255, 195, 70, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, size, size);

  ctx.strokeStyle = 'rgba(255, 222, 115, 0.94)';
  ctx.shadowColor = 'rgba(255, 185, 45, 0.95)';
  ctx.shadowBlur = 7;

  // Outer 100-mil Revi 16B ring
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.arc(cx, cy, 74, 0, Math.PI * 2);
  ctx.stroke();

  // Inner reference dot & range crosshairs
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(cx - 96, cy);
  ctx.lineTo(cx - 18, cy);
  ctx.moveTo(cx + 18, cy);
  ctx.lineTo(cx + 96, cy);
  ctx.moveTo(cx, cy - 96);
  ctx.lineTo(cx, cy - 18);
  ctx.moveTo(cx, cy + 18);
  ctx.lineTo(cx, cy + 96);
  ctx.stroke();

  // Stadia ticks on ring
  ctx.lineWidth = 2.2;
  for (const ang of [Math.PI * 0.25, Math.PI * 0.75, Math.PI * 1.25, Math.PI * 1.75]) {
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(ang) * 66, cy + Math.sin(ang) * 66);
    ctx.lineTo(cx + Math.cos(ang) * 82, cy + Math.sin(ang) * 82);
    ctx.stroke();
  }

  ctx.fillStyle = 'rgba(255, 232, 140, 0.98)';
  ctx.beginPath();
  ctx.arc(cx, cy, 3.2, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createPlacardTexture(
  title: string,
  lines: string[],
  bg = '#11161d',
  fg = '#e2e8f0',
  maxAnisotropy = 4
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 256, 128);
  ctx.strokeStyle = fg;
  ctx.lineWidth = 4;
  ctx.strokeRect(5, 5, 246, 118);

  ctx.fillStyle = fg;
  ctx.textAlign = 'center';
  ctx.font = 'bold 24px sans-serif';
  ctx.fillText(title, 128, 38);

  ctx.font = 'bold 16px sans-serif';
  lines.forEach((line, idx) => {
    ctx.fillText(line, 128, 66 + idx * 22);
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createAmmoCounterTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#182028';
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = '#64748b';
  ctx.lineWidth = 4;
  ctx.strokeRect(6, 6, 244, 244);

  ctx.fillStyle = '#e2e8f0';
  ctx.font = 'bold 18px sans-serif';
  ctx.fillText('EIN', 24, 42);
  ctx.fillText('AUS', 20, 224);

  // 4 vertical white ammo bars (MG 131 + MG 151)
  const xs = [86, 124, 162, 200];
  for (let i = 0; i < xs.length; i++) {
    const x = xs[i];
    ctx.fillStyle = '#090d12';
    ctx.fillRect(x - 10, 34, 20, 188);
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 2;
    ctx.strokeRect(x - 10, 34, 20, 188);

    // Tick marks
    ctx.fillStyle = '#cbd5e1';
    for (let t = 44; t <= 212; t += 18) {
      ctx.fillRect(x - 7, t, 5, 2);
    }
    // Full white indicator strip
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(x + 1, 44, 6, 164);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createGearBoxTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 160;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#161b22';
  ctx.fillRect(0, 0, 256, 160);
  ctx.strokeStyle = '#475569';
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, 248, 152);

  ctx.fillStyle = '#e2e8f0';
  ctx.font = 'bold 20px sans-serif';
  ctx.fillText('EIN', 18, 42);
  ctx.fillText('AUS', 18, 132);
  ctx.font = 'bold 17px sans-serif';
  ctx.fillText('Fahrwerk', 92, 86);
  ctx.font = '14px sans-serif';
  ctx.fillText('Links', 88, 140);
  ctx.fillText('Rechts', 182, 140);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createGripKnurlTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#1d2229';
  ctx.fillRect(0, 0, 128, 128);
  ctx.strokeStyle = '#333c48';
  ctx.lineWidth = 2;
  for (let i = -128; i < 256; i += 8) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + 128, 128);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(i + 128, 0);
    ctx.lineTo(i, 128);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createBf109Cockpit(
  isSoftwareGl: boolean,
  maxAnisotropy: number
): Bf109CockpitHandles {
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  const group = new THREE.Group();
  group.name = 'Bf109G_Cockpit_Interior';

  // Core Materials
  const rlm66Tex = track(createRlm66Texture(maxAnisotropy));
  const rlm66Mat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: rlm66Tex,
      roughness: 0.56,
      metalness: 0.42,
    })
  );
  const rlm66DarkMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x262d36,
      roughness: 0.62,
      metalness: 0.48,
    })
  );
  const bareSteelMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x9aa6b2,
      roughness: 0.3,
      metalness: 0.85,
    })
  );
  const blackBakeliteMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x14181e,
      roughness: 0.36,
      metalness: 0.14,
    })
  );
  const brownBakeliteMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x5c3622,
      roughness: 0.42,
      metalness: 0.1,
    })
  );
  const leatherPadMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x3b2419,
      roughness: 0.82,
      metalness: 0.04,
    })
  );
  const seatLeatherMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x1b2028,
      roughness: 0.86,
      metalness: 0.05,
    })
  );
  const canvasBootMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x5d6452,
      roughness: 0.9,
      metalness: 0.02,
    })
  );
  const gripMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: track(createGripKnurlTexture(maxAnisotropy)),
      roughness: 0.72,
      metalness: 0.18,
    })
  );
  const redControlMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xdc2626,
      roughness: 0.38,
      metalness: 0.18,
    })
  );
  const yellowPipeMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xa3a635,
      roughness: 0.44,
      metalness: 0.25,
    })
  );
  const blueOxygenMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x2563eb,
      roughness: 0.46,
      metalness: 0.35,
    })
  );
  const brassVentMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xb08d57,
      roughness: 0.38,
      metalness: 0.78,
    })
  );
  const cockpitGlassMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xdbeafe,
      roughness: 0.06,
      metalness: 0.04,
      transparent: true,
      opacity: isSoftwareGl ? 0.16 : 0.13,
      clearcoat: 0.9,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  const needleWhiteMat = track(
    new THREE.MeshBasicMaterial({ color: 0xf8fafc })
  );
  const needleOrangeMat = track(
    new THREE.MeshBasicMaterial({ color: 0xfbbf24 })
  );

  // =========================================================================
  // 1. COCKPIT TUB, FLOOR, SEAT, SIDEWALLS & FOOTWELLS
  // =========================================================================
  const floorGeo = track(new THREE.BoxGeometry(0.76, 0.05, 1.80));
  const floorMesh = new THREE.Mesh(floorGeo, rlm66DarkMat);
  floorMesh.position.set(0, -0.22, -0.28);
  floorMesh.receiveShadow = true;
  group.add(floorMesh);

  // Rubber anti-slip floor mats left & right
  const matGeo = track(new THREE.BoxGeometry(0.22, 0.015, 0.62));
  const leftMat = new THREE.Mesh(matGeo, blackBakeliteMat);
  leftMat.position.set(-0.21, -0.19, -0.46);
  const rightMat = new THREE.Mesh(matGeo, blackBakeliteMat);
  rightMat.position.set(0.21, -0.19, -0.46);
  group.add(leftMat, rightMat);

  // Center control-column tunnel housing
  const tunnelGeo = track(new THREE.BoxGeometry(0.18, 0.24, 0.85));
  const tunnelMesh = new THREE.Mesh(tunnelGeo, rlm66Mat);
  tunnelMesh.position.set(0, -0.09, -0.56);
  group.add(tunnelMesh);

  // Forward firewall bulkhead behind rudder pedals
  const firewallMesh = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.8, 0.9, 0.06)),
    rlm66DarkMat
  );
  firewallMesh.position.set(0, 0.2, -1.16);
  group.add(firewallMesh);

  // Lower left & right side tub skins (rising from floor y=-0.22 to sill y=0.45)
  const buildSideWall = (side: -1 | 1) => {
    const wall = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.045, 0.68, 1.80)),
      rlm66Mat
    );
    wall.position.set(side * 0.4, 0.12, -0.28);
    wall.rotation.z = side * -0.06;
    wall.receiveShadow = true;
    group.add(wall);

    // Top padded windowsill rail
    const sill = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.075, 0.06, 1.76)),
      rlm66Mat
    );
    sill.position.set(side * 0.39, 0.45, -0.26);
    group.add(sill);

    // Vertical structural ribs along cockpit wall
    for (const rz of [-0.92, -0.58, -0.22, 0.14, 0.46]) {
      const rib = new THREE.Mesh(
        track(new THREE.BoxGeometry(0.028, 0.62, 0.036)),
        rlm66DarkMat
      );
      rib.position.set(side * 0.375, 0.12, rz);
      group.add(rib);
    }
  };
  buildSideWall(-1);
  buildSideWall(1);

  // Seat Pan + Side Guards + Armored Backrest & Galland Headrest (positioned aft for 30cm back eye)
  const seatBase = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.44, 0.08, 0.42)),
    rlm66Mat
  );
  seatBase.position.set(0, -0.14, 0.16);
  group.add(seatBase);

  const seatCushion = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.4, 0.07, 0.36)),
    seatLeatherMat
  );
  seatCushion.position.set(0, -0.08, 0.16);
  group.add(seatCushion);

  const backArmor = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.46, 0.72, 0.045)),
    rlm66Mat
  );
  backArmor.position.set(0, 0.28, 0.46);
  backArmor.rotation.x = 0.14;
  group.add(backArmor);

  const headArmor = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.32, 0.32, 0.055)),
    rlm66Mat
  );
  headArmor.position.set(0, 0.76, 0.56);
  headArmor.rotation.x = 0.12;
  group.add(headArmor);

  const headPad = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.24, 0.22, 0.04)),
    leatherPadMat
  );
  headPad.position.set(0, 0.77, 0.53);
  headPad.rotation.x = 0.12;
  group.add(headPad);

  // =========================================================================
  // 2. RIVETED RLM 66 CANOPY FRAME, ARMORED WINDSCREEN, GRAB HANDLES & VENTS
  // =========================================================================
  const addFrameBar = (
    x1: number,
    y1: number,
    z1: number,
    x2: number,
    y2: number,
    z2: number,
    w: number,
    h: number,
    mat: THREE.Material = rlm66Mat
  ) => {
    const p1 = new THREE.Vector3(x1, y1, z1);
    const p2 = new THREE.Vector3(x2, y2, z2);
    const len = p1.distanceTo(p2);
    const bar = new THREE.Mesh(track(new THREE.BoxGeometry(w, h, len)), mat);
    bar.position.copy(p1).add(p2).multiplyScalar(0.5);
    bar.lookAt(p2);
    group.add(bar);
    return bar;
  };

  // Front armored windscreen frame coordinates
  // Sill corners at z=-0.82, y=0.45, x=±0.39 -> Roof corners at z=-0.42, y=1.03, x=±0.24
  // Center armored windshield base at z=-0.92, y=0.58, x=±0.21 -> top z=-0.56, y=1.01, x=±0.16
  addFrameBar(-0.22, 0.56, -0.90, -0.17, 1.01, -0.56, 0.048, 0.052);
  addFrameBar(0.22, 0.56, -0.90, 0.17, 1.01, -0.56, 0.048, 0.052);
  addFrameBar(-0.18, 1.01, -0.56, 0.18, 1.01, -0.56, 0.052, 0.048); // Top front header
  addFrameBar(-0.17, 0.94, -0.61, 0.17, 0.94, -0.61, 0.026, 0.028); // Inner armored glass brace

  // Heavy angled A-pillars (left/right)
  addFrameBar(-0.39, 0.45, -0.80, -0.24, 1.03, -0.34, 0.055, 0.055);
  addFrameBar(0.39, 0.45, -0.80, 0.24, 1.03, -0.34, 0.055, 0.055);

  // Cross-links from front windscreen top to A-pillars + diagonal corner gussets
  addFrameBar(-0.17, 1.01, -0.56, -0.24, 1.03, -0.34, 0.045, 0.048);
  addFrameBar(0.17, 1.01, -0.56, 0.24, 1.03, -0.34, 0.045, 0.048);
  addFrameBar(-0.31, 0.77, -0.55, -0.20, 0.98, -0.45, 0.022, 0.022, rlm66DarkMat);
  addFrameBar(0.31, 0.77, -0.55, 0.20, 0.98, -0.45, 0.022, 0.022, rlm66DarkMat);

  // Curved black rubber grab handles (Panikgriffe) inside top corners
  for (const side of [-1, 1] as const) {
    const grabCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.24, 0.98, -0.40),
      new THREE.Vector3(side * 0.19, 0.95, -0.51),
      new THREE.Vector3(side * 0.15, 0.96, -0.58),
    ]);
    const grabMesh = new THREE.Mesh(
      track(new THREE.TubeGeometry(grabCurve, 10, 0.014, 8, false)),
      blackBakeliteMat
    );
    group.add(grabMesh);
  }

  // Longitudinal upper roof rails + mid-frame + rear canopy arch
  addFrameBar(-0.24, 1.03, -0.34, -0.24, 1.02, 0.58, 0.048, 0.046);
  addFrameBar(0.24, 1.03, -0.34, 0.24, 1.02, 0.58, 0.048, 0.046);
  addFrameBar(-0.24, 1.03, -0.34, 0.24, 1.03, -0.34, 0.048, 0.042);
  addFrameBar(-0.24, 1.02, 0.58, 0.24, 1.02, 0.58, 0.052, 0.048);

  // Mid side window vertical dividers & rear frame pillars
  addFrameBar(-0.39, 0.45, 0.12, -0.24, 1.02, 0.14, 0.042, 0.042);
  addFrameBar(0.39, 0.45, 0.12, 0.24, 1.02, 0.14, 0.042, 0.042);
  addFrameBar(-0.39, 0.45, 0.58, -0.24, 1.02, 0.58, 0.052, 0.052);
  addFrameBar(0.39, 0.45, 0.58, 0.24, 1.02, 0.58, 0.052, 0.052);

  // Clear Armored Windscreen & Side Glass Panes
  const frontGlass = new THREE.Mesh(
    track(new THREE.PlaneGeometry(0.38, 0.56)),
    cockpitGlassMat
  );
  frontGlass.position.set(0, 0.79, -0.73);
  frontGlass.rotation.x = -0.66;
  group.add(frontGlass);

  const roofGlass = new THREE.Mesh(
    track(new THREE.PlaneGeometry(0.46, 0.90)),
    cockpitGlassMat
  );
  roofGlass.position.set(0, 1.025, 0.12);
  roofGlass.rotation.x = Math.PI / 2;
  group.add(roofGlass);

  for (const side of [-1, 1] as const) {
    const sideGlass = new THREE.Mesh(
      track(new THREE.PlaneGeometry(1.36, 0.58)),
      cockpitGlassMat
    );
    sideGlass.position.set(side * 0.315, 0.74, -0.10);
    sideGlass.rotation.y = side * (Math.PI / 2);
    sideGlass.rotation.order = 'YXZ';
    sideGlass.rotation.x = 0.26 * side;
    group.add(sideGlass);
  }

  // Twin Perforated Brass/Grey Forward Sill Vent Cylinders + Cylindrical Sill Knobs
  for (const side of [-1, 1] as const) {
    const ventGroup = new THREE.Group();
    ventGroup.position.set(side * 0.365, 0.50, -0.74);
    const tubeBase = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.022, 0.024, 0.09, 14)),
      brassVentMat
    );
    const tubeCap = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.025, 0.025, 0.032, 14)),
      rlm66DarkMat
    );
    tubeCap.position.y = 0.052;
    ventGroup.add(tubeBase, tubeCap);
    group.add(ventGroup);

    // Forward sill control knob (matching right/left large black-capped knob in video)
    const sillKnob = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.028, 0.028, 0.07, 16)),
      blackBakeliteMat
    );
    sillKnob.position.set(side * 0.39, 0.49, -0.58);
    sillKnob.rotation.z = side * 0.22;
    group.add(sillKnob);
  }

  // =========================================================================
  // 3. MAIN INSTRUMENT PANEL (GERÄTEBRETT) & COAMING + REVI 16B GUNSIGHT
  // =========================================================================
  const panelShape = new THREE.Shape();
  panelShape.moveTo(-0.37, 0.22);
  panelShape.lineTo(0.37, 0.22);
  panelShape.lineTo(0.37, 0.45);
  panelShape.quadraticCurveTo(0.24, 0.75, 0.0, 0.79);
  panelShape.quadraticCurveTo(-0.24, 0.75, -0.37, 0.45);
  panelShape.closePath();

  const panelGeo = track(
    new THREE.ExtrudeGeometry(panelShape, {
      depth: 0.04,
      bevelEnabled: true,
      bevelSize: 0.006,
      bevelThickness: 0.006,
      bevelSegments: 2,
    })
  );
  const panelMesh = new THREE.Mesh(panelGeo, rlm66Mat);
  panelMesh.position.set(0, 0, -0.78);
  group.add(panelMesh);

  // Curved anti-glare cowling deck over instrument panel top
  const coamingGeo = track(
    new THREE.CylinderGeometry(0.39, 0.41, 0.28, 22, 1, false, -Math.PI * 0.44, Math.PI * 0.88)
  );
  coamingGeo.rotateX(Math.PI / 2);
  const coamingMesh = new THREE.Mesh(coamingGeo, rlm66DarkMat);
  coamingMesh.position.set(0, 0.41, -0.90);
  group.add(coamingMesh);

  // Diagonal black German "Kabinenabwurf" placard on upper-left panel flank
  const kabinenPlacardTex = track(
    createPlacardTexture(
      'Kabinenabwurf',
      ['Hebel ziehen!', 'Verriegelung lösen', 'Kopf vorbeugen!'],
      '#0f141a',
      '#f8fafc',
      maxAnisotropy
    )
  );
  const kabinenPlacard = new THREE.Mesh(
    track(new THREE.PlaneGeometry(0.115, 0.056)),
    track(new THREE.MeshStandardMaterial({ map: kabinenPlacardTex, roughness: 0.5 }))
  );
  kabinenPlacard.position.set(-0.27, 0.525, -0.732);
  kabinenPlacard.rotation.z = 0.46;
  group.add(kabinenPlacard);

  // Ammo Counter Sub-Panel (top-left of Revi sight)
  const ammoTex = track(createAmmoCounterTexture(maxAnisotropy));
  const ammoBox = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.115, 0.115, 0.02)),
    track(new THREE.MeshStandardMaterial({ map: ammoTex, roughness: 0.45 }))
  );
  ammoBox.position.set(-0.105, 0.675, -0.735);
  group.add(ammoBox);

  // Revi 16B Reflector Gunsight (mounted slightly right of center at x=+0.025)
  const reviGroup = new THREE.Group();
  reviGroup.position.set(0.025, 0.725, -0.71);
  group.add(reviGroup);

  const reviBody = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.072, 0.11, 0.095)),
    rlm66DarkMat
  );
  reviBody.position.set(0, 0.045, 0.01);
  reviGroup.add(reviBody);

  // Front dark-brown leather/suede crash pad facing pilot
  const reviPad = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.064, 0.102, 0.018)),
    leatherPadMat
  );
  reviPad.position.set(0, 0.045, 0.062);
  reviGroup.add(reviPad);

  // Right-side circular dark sun filter
  const sunFilter = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.018, 0.018, 0.008, 16)),
    blackBakeliteMat
  );
  sunFilter.rotation.x = Math.PI / 2;
  sunFilter.position.set(0.044, 0.098, 0.022);
  reviGroup.add(sunFilter);

  // Chamfered clear combiner glass + emissive amber collimated reticle!
  const combinerGlass = new THREE.Mesh(
    track(new THREE.PlaneGeometry(0.088, 0.096)),
    cockpitGlassMat
  );
  combinerGlass.position.set(0, 0.145, 0.01);
  combinerGlass.rotation.x = -0.35;
  reviGroup.add(combinerGlass);

  const reticleTex = track(createReviReticleTexture(maxAnisotropy));
  const reticleMat = track(
    new THREE.MeshBasicMaterial({
      map: reticleTex,
      transparent: true,
      opacity: 0.96,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  const reticlePlane = new THREE.Mesh(
    track(new THREE.PlaneGeometry(0.082, 0.082)),
    reticleMat
  );
  reticlePlane.position.set(0, 0.146, 0.012);
  reticlePlane.renderOrder = 10;
  reviGroup.add(reticlePlane);

  // =========================================================================
  // 4. ANALOG LUFTWAFFE INSTRUMENTS & LIVE ANIMATED NEEDLES
  // =========================================================================
  const dialFaceGeo = track(new THREE.CircleGeometry(1, 24));
  const bezelGeo = track(new THREE.TorusGeometry(1, 0.085, 8, 24));

  const buildInstrument = (
    x: number,
    y: number,
    radius: number,
    drawFn: (ctx: CanvasRenderingContext2D, r: number) => void,
    bezelMat: THREE.Material = blackBakeliteMat
  ) => {
    const instGroup = new THREE.Group();
    instGroup.position.set(x, y, -0.732);

    const tex = track(createDialTexture(drawFn, maxAnisotropy));
    const face = new THREE.Mesh(
      dialFaceGeo,
      track(new THREE.MeshBasicMaterial({ map: tex }))
    );
    face.scale.setScalar(radius);

    const bezel = new THREE.Mesh(bezelGeo, bezelMat);
    bezel.scale.setScalar(radius);
    bezel.position.z = 0.002;

    const glass = new THREE.Mesh(dialFaceGeo, cockpitGlassMat);
    glass.scale.setScalar(radius * 0.96);
    glass.position.z = 0.005;

    instGroup.add(face, bezel, glass);
    group.add(instGroup);
    return instGroup;
  };

  const makeNeedle = (len: number, width: number, mat: THREE.Material = needleWhiteMat) => {
    const pivot = new THREE.Group();
    pivot.position.z = 0.004;
    const mesh = new THREE.Mesh(
      track(new THREE.PlaneGeometry(width, len)),
      mat
    );
    mesh.position.y = len * 0.38;
    const cap = new THREE.Mesh(
      track(new THREE.CircleGeometry(width * 1.4, 12)),
      blackBakeliteMat
    );
    cap.position.z = 0.0005;
    pivot.add(mesh, cap);
    return pivot;
  };

  // --- Row 0 (Top Right): Borduhr Cockpit Clock ---
  const clockInst = buildInstrument(0.11, 0.65, 0.042, (ctx, r) => {
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 3;
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 - Math.PI / 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * r * 0.72, Math.sin(a) * r * 0.72);
      ctx.lineTo(Math.cos(a) * r * 0.88, Math.sin(a) * r * 0.88);
      ctx.stroke();
    }
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 20px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('12', 0, -r * 0.54);
    ctx.fillText('3', r * 0.54, 0);
    ctx.fillText('6', 0, r * 0.54);
    ctx.fillText('9', -r * 0.54, 0);
  });
  const clockSecNeedle = makeNeedle(0.032, 0.0022, needleOrangeMat);
  const clockMinNeedle = makeNeedle(0.026, 0.0032, needleWhiteMat);
  clockInst.add(clockMinNeedle, clockSecNeedle);

  // --- Row 1 Left: Magnetic Compass (Kompass) ---
  const compassInst = buildInstrument(-0.145, 0.555, 0.056, (ctx, r) => {
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 2.5;
    for (let i = 0; i < 36; i++) {
      const a = (i / 36) * Math.PI * 2 - Math.PI / 2;
      const inner = i % 3 === 0 ? 0.68 : 0.78;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * r * inner, Math.sin(a) * r * inner);
      ctx.lineTo(Math.cos(a) * r * 0.9, Math.sin(a) * r * 0.9);
      ctx.stroke();
    }
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 22px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const labels = ['N', '3', '6', 'O', '12', '15', 'S', '21', '24', 'W', '30', '33'];
    labels.forEach((lbl, idx) => {
      const a = (idx / 12) * Math.PI * 2 - Math.PI / 2;
      ctx.fillText(lbl, Math.cos(a) * r * 0.48, Math.sin(a) * r * 0.48);
    });
  });
  const compassNeedle = makeNeedle(0.044, 0.004, needleOrangeMat);
  compassInst.add(compassNeedle);

  // --- Row 1 Center: Artificial Horizon (Fliegerhorizont / Wendezeiger) ---
  const horizonInst = buildInstrument(-0.015, 0.555, 0.062, (ctx, r) => {
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 2.5;
    for (let deg = -60; deg <= 60; deg += 15) {
      const a = THREE.MathUtils.degToRad(deg) - Math.PI / 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * r * 0.74, Math.sin(a) * r * 0.74);
      ctx.lineTo(Math.cos(a) * r * 0.9, Math.sin(a) * r * 0.9);
      ctx.stroke();
    }
    ctx.fillStyle = '#e2e8f0';
    ctx.font = 'bold 18px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('Lös', 0, r * 0.76);
  });
  // Animated Pitch + Bank Horizon Card inside Horizon Instrument
  const horizonCardPivot = new THREE.Group();
  horizonCardPivot.position.z = 0.0025;
  const horizonBar = new THREE.Mesh(
    track(new THREE.PlaneGeometry(0.092, 0.004)),
    needleOrangeMat
  );
  const horizonSkyHalf = new THREE.Mesh(
    track(new THREE.CircleGeometry(0.046, 20, 0, Math.PI)),
    track(new THREE.MeshBasicMaterial({ color: 0x1e3a5f, transparent: true, opacity: 0.42 }))
  );
  horizonCardPivot.add(horizonSkyHalf, horizonBar);

  // Fixed miniature aircraft gull-wing reference in center
  const miniWing = new THREE.Mesh(
    track(new THREE.PlaneGeometry(0.056, 0.0035)),
    needleWhiteMat
  );
  miniWing.position.z = 0.004;
  // Inclinometer slip ball near bottom of Artificial Horizon
  const slipBall = new THREE.Mesh(
    track(new THREE.CircleGeometry(0.0055, 12)),
    needleWhiteMat
  );
  slipBall.position.set(0, -0.036, 0.004);
  horizonInst.add(horizonCardPivot, miniWing, slipBall);

  // --- Row 1 Right: Variometer (Steigt / Sinkt m/s) with brown bakelite bezel ---
  const varioInst = buildInstrument(
    0.115,
    0.555,
    0.054,
    (ctx, r) => {
      ctx.strokeStyle = '#f8fafc';
      ctx.lineWidth = 2.5;
      for (let i = -4; i <= 4; i++) {
        const a = Math.PI + (i / 4) * (Math.PI * 0.76);
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * r * 0.68, Math.sin(a) * r * 0.68);
        ctx.lineTo(Math.cos(a) * r * 0.88, Math.sin(a) * r * 0.88);
        ctx.stroke();
      }
      ctx.fillStyle = '#f8fafc';
      ctx.font = 'bold 20px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('15', r * 0.56, 6);
      ctx.fillText('5', -r * 0.35, -r * 0.42);
      ctx.fillText('10', 0, -r * 0.55);
      ctx.fillText('5', -r * 0.35, r * 0.52);
      ctx.fillText('10', 0, r * 0.62);
      ctx.font = 'bold 16px sans-serif';
      ctx.fillStyle = '#cbd5e1';
      ctx.fillText('Steigt', 8, -r * 0.22);
      ctx.fillText('Sinkt', 8, r * 0.28);
      ctx.fillText('m/s', 28, 6);
    },
    brownBakeliteMat
  );
  const varioNeedle = makeNeedle(0.042, 0.0036, needleWhiteMat);
  varioInst.add(varioNeedle);

  // --- Row 2 Left: Altimeter (km 0.1 - 0.9) ---
  const altInst = buildInstrument(-0.145, 0.425, 0.052, (ctx, r) => {
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 2.5;
    for (let i = 0; i < 50; i++) {
      const a = (i / 50) * Math.PI * 2 - Math.PI / 2;
      const inner = i % 5 === 0 ? 0.72 : 0.82;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * r * inner, Math.sin(a) * r * inner);
      ctx.lineTo(Math.cos(a) * r * 0.9, Math.sin(a) * r * 0.9);
      ctx.stroke();
    }
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 19px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
      ctx.fillText(i === 0 ? '0' : `0.${i}`, Math.cos(a) * r * 0.52, Math.sin(a) * r * 0.52);
    }
    ctx.font = 'bold 18px sans-serif';
    ctx.fillText('km', 0, -r * 0.18);
  });
  const altNeedle = makeNeedle(0.042, 0.0036, needleWhiteMat);
  altInst.add(altNeedle);

  // --- Row 2 Center: Airspeed Indicator (km/h 100 - 750) ---
  const asiInst = buildInstrument(-0.015, 0.425, 0.054, (ctx, r) => {
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 2.5;
    for (let i = 0; i <= 13; i++) {
      const frac = i / 13;
      const a = -Math.PI * 0.45 + frac * Math.PI * 1.75;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * r * 0.7, Math.sin(a) * r * 0.7);
      ctx.lineTo(Math.cos(a) * r * 0.9, Math.sin(a) * r * 0.9);
      ctx.stroke();
    }
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 19px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const spdMarks = [
      [100, 0.0],
      [200, 0.15],
      [300, 0.3],
      [400, 0.46],
      [500, 0.62],
      [600, 0.78],
      [700, 0.92],
    ] as const;
    for (const [val, f] of spdMarks) {
      const a = -Math.PI * 0.45 + f * Math.PI * 1.75;
      ctx.fillText(String(val), Math.cos(a) * r * 0.5, Math.sin(a) * r * 0.5);
    }
    ctx.font = 'bold 18px sans-serif';
    ctx.fillText('km/h', 0, r * 0.18);
  });
  const asiNeedle = makeNeedle(0.044, 0.0036, needleWhiteMat);
  asiInst.add(asiNeedle);

  // --- Row 2 Right: Tachometer (U/min x100) ---
  const tachInst = buildInstrument(0.115, 0.425, 0.052, (ctx, r) => {
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 2.5;
    for (let i = 0; i <= 14; i++) {
      const a = Math.PI * 0.72 + (i / 14) * Math.PI * 1.56;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * r * 0.72, Math.sin(a) * r * 0.72);
      ctx.lineTo(Math.cos(a) * r * 0.9, Math.sin(a) * r * 0.9);
      ctx.stroke();
    }
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 20px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const vals = [6, 10, 14, 18, 22, 26, 30, 34];
    vals.forEach((v, idx) => {
      const a = Math.PI * 0.72 + (idx / 7) * Math.PI * 1.56;
      ctx.fillText(String(v), Math.cos(a) * r * 0.5, Math.sin(a) * r * 0.5);
    });
    ctx.font = 'bold 16px sans-serif';
    ctx.fillText('U/min', 0, r * 0.18);
    ctx.fillText('x100', 0, r * 0.36);
  });
  const tachNeedle = makeNeedle(0.042, 0.0036, needleWhiteMat);
  tachInst.add(tachNeedle);

  // --- Right Side: Manifold Boost Pressure (Lade-Druck ata) ---
  const boostInst = buildInstrument(0.225, 0.51, 0.036, (ctx, r) => {
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 2.5;
    for (let i = 0; i <= 12; i++) {
      const a = Math.PI * 0.75 + (i / 12) * Math.PI * 1.5;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * r * 0.7, Math.sin(a) * r * 0.7);
      ctx.lineTo(Math.cos(a) * r * 0.9, Math.sin(a) * r * 0.9);
      ctx.stroke();
    }
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 18px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('0.6', -r * 0.45, r * 0.35);
    ctx.fillText('1.2', 0, -r * 0.45);
    ctx.fillText('1.8', r * 0.45, r * 0.35);
    ctx.font = 'bold 15px sans-serif';
    ctx.fillText('ata', 0, r * 0.25);
  });
  const boostNeedle = makeNeedle(0.029, 0.003, needleWhiteMat);
  boostInst.add(boostNeedle);

  // --- Far Right Lower: Temp & Yellow Fuel Gauge ---
  const tempInst = buildInstrument(0.225, 0.41, 0.031, (ctx, r) => {
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 2.5;
    for (let i = 0; i <= 6; i++) {
      const a = Math.PI * 0.8 + (i / 6) * Math.PI * 1.4;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * r * 0.7, Math.sin(a) * r * 0.7);
      ctx.lineTo(Math.cos(a) * r * 0.9, Math.sin(a) * r * 0.9);
      ctx.stroke();
    }
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 20px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('°C', 0, r * 0.25);
  });
  const tempNeedle = makeNeedle(0.024, 0.0025, needleWhiteMat);
  tempNeedle.rotation.z = -0.3;
  tempInst.add(tempNeedle);

  const yellowBezelMat = track(
    new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.4, metalness: 0.2 })
  );
  const fuelInst = buildInstrument(
    0.225,
    0.325,
    0.031,
    (ctx, r) => {
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.78, Math.PI * 0.72, Math.PI * 1.12);
      ctx.stroke();
      ctx.fillStyle = '#f8fafc';
      ctx.font = 'bold 22px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('L', 0, r * 0.15);
    },
    yellowBezelMat
  );
  const fuelNeedle = makeNeedle(0.024, 0.0025, needleWhiteMat);
  fuelNeedle.rotation.z = -1.1;
  fuelInst.add(fuelNeedle);

  // Red emergency gear release handle ("Notzug für Fahrwerk") on right
  const emergencyGearHandle = new THREE.Group();
  emergencyGearHandle.position.set(0.185, 0.315, -0.718);
  const emShaft = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.004, 0.004, 0.055, 8)),
    redControlMat
  );
  emShaft.rotation.z = Math.PI / 2;
  const emGrip = new THREE.Mesh(
    track(new THREE.SphereGeometry(0.011, 10, 8)),
    redControlMat
  );
  emGrip.position.x = -0.028;
  emergencyGearHandle.add(emShaft, emGrip);
  group.add(emergencyGearHandle);

  // --- Lower-Left Console: Gear Indicator LED Box + Red Jettison Handle + Yellow Fuel Valve ---
  const gearBoxTex = track(createGearBoxTexture(maxAnisotropy));
  const gearBoxMesh = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.095, 0.062, 0.024)),
    track(new THREE.MeshStandardMaterial({ map: gearBoxTex, roughness: 0.5 }))
  );
  gearBoxMesh.position.set(-0.275, 0.305, -0.728);
  group.add(gearBoxMesh);

  const gearGreenMat = track(
    new THREE.MeshBasicMaterial({ color: 0x22c55e })
  );
  const gearRedMat = track(
    new THREE.MeshBasicMaterial({ color: 0xef4444 })
  );
  const gearLeftGreenLed = new THREE.Mesh(
    track(new THREE.CircleGeometry(0.0055, 10)),
    gearGreenMat
  );
  gearLeftGreenLed.position.set(-0.292, 0.295, -0.715);
  const gearRightGreenLed = new THREE.Mesh(
    track(new THREE.CircleGeometry(0.0055, 10)),
    gearGreenMat
  );
  gearRightGreenLed.position.set(-0.248, 0.295, -0.715);
  const gearRedLed = new THREE.Mesh(
    track(new THREE.CircleGeometry(0.0055, 10)),
    gearRedMat
  );
  gearRedLed.position.set(-0.27, 0.324, -0.715);
  group.add(gearLeftGreenLed, gearRightGreenLed, gearRedLed);

  // Red Canopy Jettison Handle (Kabinenabwurf) on left panel
  const jettisonLever = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.015, 0.068, 0.016)),
    redControlMat
  );
  jettisonLever.position.set(-0.255, 0.415, -0.716);
  jettisonLever.rotation.z = 0.28;
  group.add(jettisonLever);

  // Yellow fuel valve lever (Brandhahn) next to altimeter
  const fuelValveLever = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.014, 0.055, 0.014)),
    yellowBezelMat
  );
  fuelValveLever.position.set(-0.215, 0.365, -0.718);
  group.add(fuelValveLever);

  // =========================================================================
  // 5. ANIMATED CENTER CONTROL STICK (KNÜPPEL) + CANVAS BOOT
  // =========================================================================
  // Pleated gaiter boot at floor base
  const gaiterBoot = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.042, 0.068, 0.11, 14)),
    canvasBootMat
  );
  gaiterBoot.position.set(0, -0.11, -0.45);
  group.add(gaiterBoot);

  // Stick Pivot (at floor joint y=-0.08, z=-0.45)
  const stickPivot = new THREE.Group();
  stickPivot.position.set(0, -0.08, -0.45);
  group.add(stickPivot);

  // Metallic shaft rising from floor up to y=+0.40 in world (0.48m above pivot)
  const stickShaft = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.018, 0.022, 0.46, 14)),
    bareSteelMat
  );
  stickShaft.position.set(0, 0.23, 0);
  stickShaft.rotation.x = 0.06; // subtle ergonomic angle toward pilot
  stickPivot.add(stickShaft);

  // Silver grip collar with screw ring
  const stickCollar = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.024, 0.022, 0.036, 16)),
    bareSteelMat
  );
  stickCollar.position.set(0, 0.44, 0.015);
  stickCollar.rotation.x = -0.14;
  stickPivot.add(stickCollar);

  // Knurled KG 13B Control Grip (clearly visible in lower-center of default cockpit view!)
  const gripGroup = new THREE.Group();
  gripGroup.position.set(0, 0.515, 0.026);
  gripGroup.rotation.x = -0.18;
  stickPivot.add(gripGroup);

  const gripBarrel = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.026, 0.024, 0.125, 16)),
    gripMat
  );
  gripGroup.add(gripBarrel);

  // Chamfered metal KG 13 top head
  const gripHead = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.048, 0.038, 0.056)),
    bareSteelMat
  );
  gripHead.position.set(0, 0.072, -0.004);
  gripHead.rotation.x = 0.22;
  gripGroup.add(gripHead);

  // Red B-Knopf bomb/cannon button on top-left of grip head
  const redButton = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.0085, 0.0085, 0.014, 12)),
    redControlMat
  );
  redButton.rotation.x = Math.PI / 2;
  redButton.position.set(-0.01, 0.074, 0.024);
  gripGroup.add(redButton);

  // Trigger lever on front face of stick
  const triggerBar = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.012, 0.045, 0.016)),
    blackBakeliteMat
  );
  triggerBar.position.set(0, 0.022, -0.026);
  triggerBar.rotation.x = 0.18;
  gripGroup.add(triggerBar);

  // =========================================================================
  // 6. ANIMATED PERFORATED RUDDER PEDALS (SEITENRUDERPEDALE)
  // =========================================================================
  const buildRudderPedal = (side: -1 | 1) => {
    const pedalGroup = new THREE.Group();
    pedalGroup.position.set(side * 0.17, -0.04, -1.03);

    const plate = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.11, 0.19, 0.02)),
      rlm66DarkMat
    );
    plate.rotation.x = -0.32;

    // Perforated lightening holes (dark inner circles)
    const holeMat = blackBakeliteMat;
    for (const hy of [-0.045, 0.04]) {
      const hole = new THREE.Mesh(
        track(new THREE.CylinderGeometry(0.016, 0.016, 0.024, 12)),
        holeMat
      );
      hole.rotation.x = Math.PI / 2 - 0.32;
      hole.position.set(0, hy, 0.002);
      pedalGroup.add(hole);
    }

    // Brown leather toe strap across pedal
    const strap = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.125, 0.032, 0.045)),
      leatherPadMat
    );
    strap.position.set(0, 0.025, 0.022);
    strap.rotation.x = -0.32;

    pedalGroup.add(plate, strap);
    group.add(pedalGroup);
    return pedalGroup;
  };
  const leftPedal = buildRudderPedal(-1);
  const rightPedal = buildRudderPedal(1);

  // =========================================================================
  // 7. LEFT CONSOLE: ANIMATED THROTTLE QUADRANT (GASHEBEL) & TRIM WHEEL
  // =========================================================================
  // Curved quadrant housing on left wall
  const throttleHousing = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.12, 0.12, 0.045, 16, 1, false, -0.5, 2.2)),
    rlm66Mat
  );
  throttleHousing.rotation.z = Math.PI / 2;
  throttleHousing.position.set(-0.365, 0.16, -0.56);
  group.add(throttleHousing);

  // Animated Throttle Lever Pivot (rotates forward/backward with telemetry.throttle)
  const throttlePivot = new THREE.Group();
  throttlePivot.position.set(-0.35, 0.15, -0.56);
  group.add(throttlePivot);

  const throttleArm = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.016, 0.145, 0.024)),
    bareSteelMat
  );
  throttleArm.position.set(0.02, 0.072, 0);
  throttlePivot.add(throttleArm);

  const throttleKnob = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.022, 0.022, 0.072, 16)),
    blackBakeliteMat
  );
  throttleKnob.rotation.z = Math.PI / 2;
  throttleKnob.position.set(0.056, 0.14, 0);
  throttlePivot.add(throttleKnob);

  // Two Red-Ball Mixture / Prop Pitch Levers beside throttle
  for (let i = 0; i < 2; i++) {
    const shaft = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.005, 0.005, 0.14, 8)),
      bareSteelMat
    );
    shaft.position.set(-0.33, 0.13 + i * 0.02, -0.45 - i * 0.05);
    shaft.rotation.x = 0.25 + i * 0.15;
    const knob = new THREE.Mesh(
      track(new THREE.SphereGeometry(0.016, 12, 10)),
      redControlMat
    );
    knob.position.set(-0.33, 0.195 + i * 0.02, -0.435 - i * 0.045);
    group.add(shaft, knob);
  }

  // Twin Spoked Elevator Trim Wheel (Trimmrad) on lower-left wall
  const trimWheelGroup = new THREE.Group();
  trimWheelGroup.position.set(-0.36, -0.02, -0.32);
  const trimRim = new THREE.Mesh(
    track(new THREE.TorusGeometry(0.11, 0.014, 10, 24)),
    blackBakeliteMat
  );
  trimRim.rotation.y = Math.PI / 2;
  trimWheelGroup.add(trimRim);
  for (let s = 0; s < 4; s++) {
    const spoke = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.008, 0.008, 0.21, 8)),
      rlm66DarkMat
    );
    spoke.rotation.x = (s * Math.PI) / 4;
    trimWheelGroup.add(spoke);
  }
  group.add(trimWheelGroup);

  // Left Hydraulic / Oxygen Lines + Yellow-capped Valve Box
  for (let p = 0; p < 3; p++) {
    const pipe = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.009, 0.009, 1.12, 8)),
      p === 0 ? redControlMat : bareSteelMat
    );
    pipe.rotation.x = Math.PI / 2;
    pipe.position.set(-0.365, 0.28 - p * 0.036, -0.34);
    group.add(pipe);
  }

  const leftValveBox = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.09, 0.08, 0.18)),
    rlm66Mat
  );
  leftValveBox.position.set(-0.32, -0.14, -0.45);
  const orangeCap = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.022, 0.022, 0.03, 12)),
    yellowBezelMat
  );
  orangeCap.position.set(-0.32, -0.085, -0.45);
  group.add(leftValveBox, orangeCap);

  // =========================================================================
  // 8. RIGHT CONSOLE: SCHALTKASTEN SWITCH PANEL, OXYGEN REGULATOR & FUEL PIPE
  // =========================================================================
  const switchBox = new THREE.Mesh(
    track(new THREE.BoxGeometry(0.08, 0.11, 0.44)),
    rlm66Mat
  );
  switchBox.position.set(0.35, 0.16, -0.42);
  switchBox.rotation.z = 0.26;
  group.add(switchBox);

  // Row of 5 circuit-breaker switches & white German label plate
  const switchLabelTex = track(
    createPlacardTexture('SCHALTKASTEN', ['Zündung · Funk · Licht'], '#cbd5e1', '#0f172a', maxAnisotropy)
  );
  const switchPlate = new THREE.Mesh(
    track(new THREE.PlaneGeometry(0.38, 0.035)),
    track(new THREE.MeshStandardMaterial({ map: switchLabelTex, roughness: 0.5 }))
  );
  switchPlate.position.set(0.305, 0.145, -0.42);
  switchPlate.rotation.y = -Math.PI / 2;
  switchPlate.rotation.x = 0.26;
  group.add(switchPlate);

  for (let i = 0; i < 5; i++) {
    const breaker = new THREE.Mesh(
      track(new THREE.CylinderGeometry(0.011, 0.011, 0.025, 10)),
      i % 2 === 0 ? redControlMat : blackBakeliteMat
    );
    breaker.rotation.z = Math.PI / 2;
    breaker.position.set(0.31, 0.185, -0.58 + i * 0.08);
    group.add(breaker);
  }

  // Blue circular Oxygen Regulator (Sauerstoffwächter) + twin floor junction boxes
  const oxyRegulator = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.095, 0.095, 0.048, 20)),
    blueOxygenMat
  );
  oxyRegulator.rotation.z = Math.PI / 2;
  oxyRegulator.position.set(0.365, -0.02, -0.34);
  group.add(oxyRegulator);

  for (const bz of [-0.52, -0.38]) {
    const jBox = new THREE.Mesh(
      track(new THREE.BoxGeometry(0.11, 0.055, 0.11)),
      rlm66DarkMat
    );
    jBox.position.set(0.30, -0.17, bz);
    group.add(jBox);
  }

  // Signature Yellow Fuel Pipe (Kraftstoffleitung) along right windowsill + vertical leg
  const fuelLineHoriz = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.014, 0.014, 1.05, 10)),
    yellowPipeMat
  );
  fuelLineHoriz.rotation.x = Math.PI / 2;
  fuelLineHoriz.position.set(0.365, 0.38, -0.32);
  const fuelLineVert = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.012, 0.012, 0.52, 10)),
    yellowPipeMat
  );
  fuelLineVert.position.set(0.355, 0.12, -0.78);
  group.add(fuelLineHoriz, fuelLineVert);

  // =========================================================================
  // 9. REAL-TIME 60FPS ANIMATION UPDATE (ZERO GC ALLOCATIONS)
  // =========================================================================
  const update = (
    state: AircraftPhysicsState,
    telemetry: AeroTelemetry,
    elapsedTime: number
  ) => {
    // 1. Control Stick (Knüppel) — responds directly to pitch & roll control inputs!
    // Pulling nose UP (smoothElevator > 0) pulls stick BACK (+Z -> positive rotation.x)
    // Banking RIGHT (smoothAileron > 0) tilts stick RIGHT (+X -> negative rotation.z)
    const stallShake = telemetry.isStalling
      ? Math.sin(elapsedTime * 54) * 0.025
      : telemetry.stallWarning
      ? Math.sin(elapsedTime * 38) * 0.01
      : 0;
    const engineVib = Math.sin(elapsedTime * 48) * (0.0018 + telemetry.throttle * 0.0022);

    stickPivot.rotation.x = state.smoothElevator * 0.30 + stallShake + engineVib;
    stickPivot.rotation.z = -state.smoothAileron * 0.30 + stallShake * 0.7;

    // 2. Rudder Pedals (opposite linear travel with smoothRudder)
    leftPedal.position.z = -1.03 - state.smoothRudder * 0.075;
    rightPedal.position.z = -1.03 + state.smoothRudder * 0.075;

    // 3. Throttle Lever (0% aft -> 100% forward) & Elevator Trim Wheel
    // Positive angle around X tilts arm aft (+Z); negative angle tilts arm forward (-Z)
    throttlePivot.rotation.x = THREE.MathUtils.lerp(0.62, -0.68, telemetry.throttle);
    trimWheelGroup.rotation.x += state.smoothElevator * 0.02;

    // 4. Landing Gear Indicator LEDs (Green when deployed, Red when retracted)
    const gearDown = state.gearDeploy > 0.85;
    gearGreenMat.color.setHex(gearDown ? 0x22c55e : 0x14532d);
    gearRedMat.color.setHex(state.gearDeploy < 0.2 ? 0xef4444 : 0x450a0a);

    // 5. Analog Flight Instruments (calibrated to German Luftwaffe dial scales!)
    // Compass: rotate needle with aircraft heading
    compassNeedle.rotation.z = -THREE.MathUtils.degToRad(telemetry.headingDeg);

    // Artificial Horizon: horizon card banks opposite to aircraft roll & shifts with pitch
    horizonCardPivot.rotation.z = THREE.MathUtils.degToRad(telemetry.rollDeg);
    horizonCardPivot.position.y = THREE.MathUtils.clamp(
      -THREE.MathUtils.degToRad(telemetry.pitchDeg) * 0.045,
      -0.024,
      0.024
    );
    slipBall.position.x = THREE.MathUtils.clamp(state.smoothRudder * 0.022, -0.024, 0.024);

    // Airspeed Indicator (km/h: 100 -> 750)
    const kph = telemetry.airspeedMs * 3.6;
    const asiFrac = THREE.MathUtils.clamp((kph - 100) / 650, 0, 1);
    asiNeedle.rotation.z = -Math.PI * 0.05 - asiFrac * Math.PI * 1.75;

    // Variometer (±15 m/s: 0 m/s points left, Steigt clockwise up, Sinkt counter-clockwise down)
    const vsFrac = THREE.MathUtils.clamp(telemetry.verticalSpeedMs / 15, -1, 1);
    varioNeedle.rotation.z = Math.PI * 0.5 - vsFrac * Math.PI * 0.76;

    // Altimeter (1 full revolution = 1 km = 1000m)
    const altKmFrac = (telemetry.altitudeM % 1000) / 1000;
    altNeedle.rotation.z = -altKmFrac * Math.PI * 2;

    // Tachometer (600 - 3400 RPM) & Boost (0.6 - 1.8 ata)
    const rpmFrac = THREE.MathUtils.clamp(
      telemetry.throttle * 0.78 + (telemetry.airspeedMs / 160) * 0.22,
      0.08,
      0.96
    );
    tachNeedle.rotation.z = Math.PI * 0.78 - rpmFrac * Math.PI * 1.56;
    boostNeedle.rotation.z = Math.PI * 0.75 - THREE.MathUtils.clamp(telemetry.throttle, 0.05, 1) * Math.PI * 1.5;

    // Coolant temp warms slightly with throttle
    tempNeedle.rotation.z = THREE.MathUtils.lerp(0.6, -0.5, telemetry.throttle);

    // Cockpit Clock ticking smoothly
    clockSecNeedle.rotation.z = -(elapsedTime % 60) * (Math.PI * 2 / 60);
    clockMinNeedle.rotation.z = -((elapsedTime / 60) % 60) * (Math.PI * 2 / 60);
  };

  const dispose = () => {
    disposables.forEach((d) => d.dispose());
  };

  return {
    group,
    update,
    dispose,
  };
}
