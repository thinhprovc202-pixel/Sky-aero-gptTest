import * as THREE from 'three';
import {
  geoToWorld,
  HELIPADS,
  MUI_TAN_PORT,
  RESIDENTIAL_ZONES,
  THI_NAI_BRIDGE,
  type ResidentialZoneSpec,
} from './airfields';
import {
  groundHeightAt,
  isNearAnyHelipad,
  isOnRunway,
  isSafeDryTerrain,
  SEA_LEVEL,
} from './terrainMath';

export interface QuyNhonSceneryHandles {
  update: (elapsedTime: number) => void;
}

function createVietnamFacadeTexture(maxAnisotropy: number, isHotel = false): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = isHotel ? '#e6eef6' : '#f1ece1';
  ctx.fillRect(0, 0, 128, 128);

  if (isHotel) {
    // Modern coastal hotel balconies & glass bands
    for (let row = 0; row < 6; row++) {
      const y = 6 + row * 20;
      ctx.fillStyle = '#0f3c5c';
      ctx.fillRect(8, y, 112, 11);
      ctx.fillStyle = 'rgba(255,255,255,0.65)';
      ctx.fillRect(6, y + 11, 116, 3);
      for (let col = 0; col < 4; col++) {
        ctx.fillStyle = 'rgba(226, 232, 240, 0.35)';
        ctx.fillRect(8 + col * 28, y, 2, 11);
      }
    }
  } else {
    // Vietnamese shophouse & urban apartment windows + sun awnings
    for (let row = 0; row < 4; row++) {
      for (let col = 0; col < 4; col++) {
        const x = 10 + col * 28;
        const y = 8 + row * 30;
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(x, y + 4, 16, 17);
        ctx.fillStyle = (row + col) % 5 === 0 ? '#fde68a' : '#38bdf8';
        ctx.globalAlpha = (row + col) % 5 === 0 ? 0.5 : 0.25;
        ctx.fillRect(x + 2, y + 6, 12, 13);
        ctx.globalAlpha = 1;
        // Concrete rain overhang
        ctx.fillStyle = '#cbd5e1';
        ctx.fillRect(x - 2, y + 1, 20, 3);
      }
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createHospitalFacadeTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 128, 128);
  // Teal clinical accent bands
  ctx.fillStyle = '#0284c7';
  ctx.fillRect(0, 0, 128, 10);
  ctx.fillRect(0, 62, 128, 6);

  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 5; col++) {
      const x = 8 + col * 24;
      const y = 14 + row * 28;
      ctx.fillStyle = '#0f3c5c';
      ctx.fillRect(x, y, 16, 16);
      ctx.fillStyle = '#bae6fd';
      ctx.fillRect(x + 2, y + 2, 12, 12);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function buildTrungTamYTeQuyNhon(
  scene: THREE.Object3D,
  track: <T extends { dispose: () => void }>(item: T) => T,
  maxAnisotropy: number
): void {
  // Exact origin (0, 0) = 114 Tran Hung Dao, Hai Cang, Quy Nhon
  const baseH = Math.max(SEA_LEVEL + 2.0, groundHeightAt(0, 0));
  const grp = new THREE.Group();
  grp.position.set(0, baseH, 0);
  grp.rotation.y = THREE.MathUtils.degToRad(-12); // Aligned with Tran Hung Dao street axis

  const hospTex = track(createHospitalFacadeTexture(maxAnisotropy));
  const hospWallMat = track(new THREE.MeshLambertMaterial({ map: hospTex }));
  const roofWhiteMat = track(new THREE.MeshLambertMaterial({ color: 0xe2e8f0 }));
  const roofBlueMat = track(new THREE.MeshLambertMaterial({ color: 0x0284c7 }));
  const courtMat = track(new THREE.MeshLambertMaterial({ color: 0x64748b }));
  const lawnMat = track(new THREE.MeshLambertMaterial({ color: 0x2f7d46 }));
  const redCrossMat = track(new THREE.MeshLambertMaterial({ color: 0xdc2626 }));
  const padWhiteMat = track(new THREE.MeshLambertMaterial({ color: 0xf8fafc }));

  // Hospital Campus Courtyard & Front Garden
  const campusBase = new THREE.Mesh(track(new THREE.BoxGeometry(150, 0.35, 118)), courtMat);
  campusBase.position.y = 0.17;
  campusBase.receiveShadow = true;
  grp.add(campusBase);

  const frontLawn = new THREE.Mesh(track(new THREE.BoxGeometry(82, 0.42, 26)), lawnMat);
  frontLawn.position.set(0, 0.21, 36);
  grp.add(frontLawn);

  // Main 4-story Hospital Wing (North-Central)
  const mainWing = new THREE.Mesh(track(new THREE.BoxGeometry(86, 17, 26)), hospWallMat);
  mainWing.position.set(0, 8.5, -14);
  mainWing.castShadow = true;
  mainWing.receiveShadow = true;
  grp.add(mainWing);

  const mainRoof = new THREE.Mesh(track(new THREE.BoxGeometry(89, 1.4, 29)), roofBlueMat);
  mainRoof.position.set(0, 17.7, -14);
  grp.add(mainRoof);

  // East & West Clinical Wings forming an H/U medical complex
  for (const sx of [-32, 32]) {
    const sideWing = new THREE.Mesh(track(new THREE.BoxGeometry(24, 14, 52)), hospWallMat);
    sideWing.position.set(sx, 7.0, 12);
    sideWing.castShadow = true;
    sideWing.receiveShadow = true;
    const sideRoof = new THREE.Mesh(track(new THREE.BoxGeometry(26, 1.2, 54)), roofWhiteMat);
    sideRoof.position.set(sx, 14.5, 12);
    grp.add(sideWing, sideRoof);
  }

  // Emergency Entrance Portico facing Tran Hung Dao
  const portico = new THREE.Mesh(track(new THREE.BoxGeometry(24, 5.5, 14)), padWhiteMat);
  portico.position.set(0, 2.75, 10);
  const porticoCap = new THREE.Mesh(track(new THREE.BoxGeometry(27, 1.1, 16)), roofBlueMat);
  porticoCap.position.set(0, 6.0, 10);
  grp.add(portico, porticoCap);

  // Large Bright Red Medical Cross (+) on Main Roof & Courtyard Helipad Marker (landmark from air!)
  const crossCircle = new THREE.Mesh(track(new THREE.CylinderGeometry(11.5, 11.5, 0.35, 24)), padWhiteMat);
  crossCircle.position.set(0, 18.55, -14);
  const crossV = new THREE.Mesh(track(new THREE.BoxGeometry(4.2, 0.48, 16.5)), redCrossMat);
  crossV.position.set(0, 18.68, -14);
  const crossH = new THREE.Mesh(track(new THREE.BoxGeometry(16.5, 0.48, 4.2)), redCrossMat);
  crossH.position.set(0, 18.68, -14);
  grp.add(crossCircle, crossV, crossH);

  // Courtyard Ground Red Cross Badge
  const yardCrossV = new THREE.Mesh(track(new THREE.BoxGeometry(3.4, 0.5, 13)), redCrossMat);
  yardCrossV.position.set(0, 0.35, 36);
  const yardCrossH = new THREE.Mesh(track(new THREE.BoxGeometry(13, 0.5, 3.4)), redCrossMat);
  yardCrossH.position.set(0, 0.35, 36);
  grp.add(yardCrossV, yardCrossH);

  // Two Parked Ambulances near Emergency Bay
  for (const ax of [-8, 8]) {
    const ambBody = new THREE.Mesh(track(new THREE.BoxGeometry(2.6, 2.2, 5.8)), padWhiteMat);
    ambBody.position.set(ax, 1.4, 21);
    const ambStripe = new THREE.Mesh(track(new THREE.BoxGeometry(2.7, 0.5, 5.9)), redCrossMat);
    ambStripe.position.set(ax, 1.5, 21);
    grp.add(ambBody, ambStripe);
  }

  scene.add(grp);
}

function buildHelipads(
  scene: THREE.Object3D,
  track: <T extends { dispose: () => void }>(item: T) => T
): THREE.MeshBasicMaterial {
  const padConcreteMat = track(new THREE.MeshLambertMaterial({ color: 0x334155 }));
  const padTrimMat = track(new THREE.MeshLambertMaterial({ color: 0x94a3b8 }));
  const ringMat = track(new THREE.MeshLambertMaterial({ color: 0xfacc15 }));
  const hWhiteMat = track(new THREE.MeshLambertMaterial({ color: 0xf8fafc }));
  const strobeMat = track(new THREE.MeshBasicMaterial({ color: 0x22c55e }));

  for (let i = 0; i < HELIPADS.length; i++) {
    const hp = HELIPADS[i];
    const baseY = Math.max(hp.elevation, groundHeightAt(hp.x, hp.z));
    const padGrp = new THREE.Group();
    padGrp.position.set(hp.x, baseY, hp.z);

    // Reinforced octagonal/circular helipad apron flush with hp.elevation
    const plinth = new THREE.Mesh(
      track(new THREE.CylinderGeometry(hp.radius + 2.5, hp.radius + 4.2, 1.4, 24)),
      padTrimMat
    );
    plinth.position.y = -0.68;
    plinth.receiveShadow = true;

    const surface = new THREE.Mesh(
      track(new THREE.CylinderGeometry(hp.radius, hp.radius, 0.2, 24)),
      padConcreteMat
    );
    surface.position.y = 0.02;
    surface.receiveShadow = true;

    // Yellow outer safety circle
    const ring = new THREE.Mesh(
      track(new THREE.RingGeometry(hp.radius * 0.62, hp.radius * 0.72, 28)),
      ringMat
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.14;

    // Crisp White 'H' Touchdown Marking
    const hLeft = new THREE.Mesh(track(new THREE.BoxGeometry(2.2, 0.06, 12.5)), hWhiteMat);
    hLeft.position.set(-4.2, 0.14, 0);
    const hRight = new THREE.Mesh(track(new THREE.BoxGeometry(2.2, 0.06, 12.5)), hWhiteMat);
    hRight.position.set(4.2, 0.14, 0);
    const hBar = new THREE.Mesh(track(new THREE.BoxGeometry(9.0, 0.06, 2.3)), hWhiteMat);
    hBar.position.set(0, 0.14, 0);

    padGrp.add(plinth, surface, ring, hLeft, hRight, hBar);

    // 8 Perimeter Green/Emerald Approach Strobe Lights
    const strobeGeo = track(new THREE.CylinderGeometry(0.42, 0.52, 0.45, 8));
    for (let k = 0; k < 8; k++) {
      const ang = (k / 8) * Math.PI * 2;
      const light = new THREE.Mesh(strobeGeo, strobeMat);
      light.position.set(
        Math.cos(ang) * (hp.radius * 0.88),
        0.26,
        Math.sin(ang) * (hp.radius * 0.88)
      );
      padGrp.add(light);
    }

    scene.add(padGrp);
  }

  return strobeMat;
}

function buildCauThiNai(
  scene: THREE.Object3D,
  track: <T extends { dispose: () => void }>(item: T) => T,
  maxAnisotropy: number
): void {
  const w = THI_NAI_BRIDGE.west;
  const e = THI_NAI_BRIDGE.east;
  const dx = e.x - w.x;
  const dz = e.z - w.z;
  const totalLen = Math.hypot(dx, dz); // ~3300 m across Dam Thi Nai + approaches
  const angle = Math.atan2(dx, dz); // orientation so local +Z runs from west to east

  const bridgeGrp = new THREE.Group();
  bridgeGrp.position.set((w.x + e.x) * 0.5, 0, (w.z + e.z) * 0.5);
  bridgeGrp.rotation.y = angle;

  // Bridge deck road texture
  const deckCanvas = document.createElement('canvas');
  deckCanvas.width = 128;
  deckCanvas.height = 128;
  const dCtx = deckCanvas.getContext('2d')!;
  dCtx.fillStyle = '#334155';
  dCtx.fillRect(0, 0, 128, 128);
  dCtx.fillStyle = '#cbd5e1';
  dCtx.fillRect(4, 0, 4, 128);
  dCtx.fillRect(120, 0, 4, 128);
  dCtx.fillStyle = '#facc15';
  dCtx.fillRect(62, 12, 4, 48);
  dCtx.fillRect(62, 76, 4, 48);
  const deckTex = track(new THREE.CanvasTexture(deckCanvas));
  deckTex.colorSpace = THREE.SRGBColorSpace;
  deckTex.wrapS = THREE.RepeatWrapping;
  deckTex.wrapT = THREE.RepeatWrapping;
  deckTex.repeat.set(1, 75);
  deckTex.anisotropy = maxAnisotropy;

  const concreteMat = track(new THREE.MeshLambertMaterial({ color: 0xcbd5e1 }));
  const pierMat = track(new THREE.MeshLambertMaterial({ color: 0x94a3b8 }));
  const deckMat = track(new THREE.MeshLambertMaterial({ map: deckTex }));
  const lampMat = track(new THREE.MeshBasicMaterial({ color: 0xfef08a }));

  // Build segmented arched box-girder bridge deck: rises smoothly from 6m at abutments to 25m over central shipping channel
  const segCount = 44;
  const segLen = totalLen / segCount;
  const deckWidth = 22;
  const deckSegGeo = track(new THREE.BoxGeometry(deckWidth, 2.2, segLen + 1.2));
  const railGeo = track(new THREE.BoxGeometry(0.9, 1.35, segLen + 1.0));
  const pierColGeo = track(new THREE.BoxGeometry(3.8, 1, 5.2));
  const pierCapGeo = track(new THREE.BoxGeometry(19, 2.2, 6.2));
  const lampPostGeo = track(new THREE.CylinderGeometry(0.18, 0.24, 6.5, 5));
  const lampBulbGeo = track(new THREE.SphereGeometry(0.55, 6, 5));

  const deckInst = new THREE.InstancedMesh(deckSegGeo, deckMat, segCount);
  const railLInst = new THREE.InstancedMesh(railGeo, concreteMat, segCount);
  const railRInst = new THREE.InstancedMesh(railGeo, concreteMat, segCount);
  const pierColL = new THREE.InstancedMesh(pierColGeo, pierMat, segCount);
  const pierColR = new THREE.InstancedMesh(pierColGeo, pierMat, segCount);
  const pierCapInst = new THREE.InstancedMesh(pierCapGeo, concreteMat, segCount);
  const lampPostInst = new THREE.InstancedMesh(lampPostGeo, concreteMat, segCount);
  const lampBulbInst = new THREE.InstancedMesh(lampBulbGeo, lampMat, segCount);

  const dummy = new THREE.Object3D();
  const bridgeElevationAt = (u: number): number => {
    // u in [-1, 1]; central main navigation span smoothly rises to 25m
    const centerBell = Math.exp(-Math.pow(u * 2.2, 2));
    return 7.5 + 17.5 * centerBell;
  };

  for (let i = 0; i < segCount; i++) {
    const t0 = (i / segCount) * 2 - 1;
    const t1 = ((i + 1) / segCount) * 2 - 1;
    const tMid = (t0 + t1) * 0.5;
    const zPos = tMid * (totalLen * 0.5);
    const yMid = bridgeElevationAt(tMid);
    const y0 = bridgeElevationAt(t0);
    const y1 = bridgeElevationAt(t1);
    const slope = Math.atan2(y1 - y0, segLen);

    dummy.position.set(0, yMid, zPos);
    dummy.rotation.set(-slope, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    deckInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(-deckWidth * 0.47, yMid + 1.5, zPos);
    dummy.updateMatrix();
    railLInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(deckWidth * 0.47, yMid + 1.5, zPos);
    dummy.updateMatrix();
    railRInst.setMatrixAt(i, dummy.matrix);

    // Bridge piers seated down to seabed (-14m)
    const pierHeight = yMid + 14;
    dummy.rotation.set(0, 0, 0);
    dummy.position.set(-6.5, yMid - 1.5 - pierHeight * 0.5, zPos);
    dummy.scale.set(1, pierHeight, 1);
    dummy.updateMatrix();
    pierColL.setMatrixAt(i, dummy.matrix);

    dummy.position.set(6.5, yMid - 1.5 - pierHeight * 0.5, zPos);
    dummy.updateMatrix();
    pierColR.setMatrixAt(i, dummy.matrix);

    dummy.scale.set(1, 1, 1);
    dummy.position.set(0, yMid - 1.9, zPos);
    dummy.updateMatrix();
    pierCapInst.setMatrixAt(i, dummy.matrix);

    // Alternating streetlights
    const side = i % 2 === 0 ? -deckWidth * 0.45 : deckWidth * 0.45;
    dummy.position.set(side, yMid + 4.3, zPos);
    dummy.updateMatrix();
    lampPostInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(side, yMid + 7.6, zPos);
    dummy.updateMatrix();
    lampBulbInst.setMatrixAt(i, dummy.matrix);
  }

  for (const inst of [
    deckInst,
    railLInst,
    railRInst,
    pierColL,
    pierColR,
    pierCapInst,
    lampPostInst,
    lampBulbInst,
  ]) {
    inst.instanceMatrix.needsUpdate = true;
    inst.computeBoundingSphere();
    bridgeGrp.add(inst);
  }

  // Twin Iconic Central Navigation Span Box-Girder Haunches + Side Pylons
  const archSpanMat = track(new THREE.MeshLambertMaterial({ color: 0xe2e8f0 }));
  for (const az of [-68, 68]) {
    const haunch = new THREE.Mesh(track(new THREE.BoxGeometry(21, 5.5, 92)), archSpanMat);
    haunch.position.set(0, 22.8, az);
    bridgeGrp.add(haunch);
  }

  scene.add(bridgeGrp);
}

function buildCangQuyNhonAndShips(
  scene: THREE.Object3D,
  track: <T extends { dispose: () => void }>(item: T) => T
): void {
  const port = MUI_TAN_PORT.portCenter;
  const quayMat = track(new THREE.MeshLambertMaterial({ color: 0x64748b }));
  const craneRedMat = track(new THREE.MeshLambertMaterial({ color: 0xdc2626 }));
  const craneWhiteMat = track(new THREE.MeshLambertMaterial({ color: 0xf1f5f9 }));
  const containerMat = track(new THREE.MeshLambertMaterial({ color: 0xffffff }));
  const warehouseMat = track(new THREE.MeshLambertMaterial({ color: 0x3b82f6 }));

  const portGrp = new THREE.Group();
  portGrp.position.set(port.x - 40, SEA_LEVEL, port.z);

  // Main Concrete Container Quay Apron anchored firmly on Hai Cang shoreline
  const mainQuay = new THREE.Mesh(track(new THREE.BoxGeometry(190, 4.8, 480)), quayMat);
  mainQuay.position.set(0, 2.4, 15);
  mainQuay.receiveShadow = true;
  portGrp.add(mainQuay);

  // Port Warehouses
  for (const wz of [-140, 120]) {
    const shed = new THREE.Mesh(track(new THREE.BoxGeometry(46, 11, 88)), warehouseMat);
    shed.position.set(-55, 10, wz);
    shed.castShadow = true;
    portGrp.add(shed);
  }

  // 3 Tall Port Gantry Cranes facing Cua Bien Thi Nai
  for (const cz of [-160, -25, 115]) {
    const crane = new THREE.Group();
    crane.position.set(66, 4.8, cz);
    const legGeo = track(new THREE.BoxGeometry(2.6, 32, 2.6));
    for (const lx of [-10, 10]) {
      for (const lz of [-9, 9]) {
        const leg = new THREE.Mesh(legGeo, craneRedMat);
        leg.position.set(lx, 16, lz);
        crane.add(leg);
      }
    }
    const boom = new THREE.Mesh(track(new THREE.BoxGeometry(58, 3.2, 18)), craneRedMat);
    boom.position.set(12, 33, 0);
    const cabin = new THREE.Mesh(track(new THREE.BoxGeometry(9, 5, 7)), craneWhiteMat);
    cabin.position.set(6, 26, 0);
    crane.add(boom, cabin);
    portGrp.add(crane);
  }

  // Stacked Shipping Containers (InstancedMesh)
  const contGeo = track(new THREE.BoxGeometry(12, 5.2, 6));
  const contCount = 48;
  const contInst = new THREE.InstancedMesh(contGeo, containerMat, contCount);
  const dummy = new THREE.Object3D();
  const _col = new THREE.Color();
  const palette = [0xef4444, 0x0284c7, 0xf59e0b, 0x10b981, 0x1d4ed8];
  for (let i = 0; i < contCount; i++) {
    const row = Math.floor(i / 12);
    const col = i % 6;
    const tier = Math.floor((i % 12) / 6);
    dummy.position.set(-8 + row * 16, 4.8 + 2.6 + tier * 5.3, -180 + col * 38);
    dummy.rotation.set(0, 0, 0);
    dummy.updateMatrix();
    contInst.setMatrixAt(i, dummy.matrix);
    _col.setHex(palette[(i * 3) % palette.length]);
    contInst.setColorAt(i, _col);
  }
  contInst.instanceMatrix.needsUpdate = true;
  if (contInst.instanceColor) contInst.instanceColor.needsUpdate = true;
  portGrp.add(contInst);

  // Berthed Cargo Vessel along Cảng Quy Nhơn
  const shipGrp = new THREE.Group();
  shipGrp.position.set(128, 0.5, -20);
  const hull = new THREE.Mesh(
    track(new THREE.BoxGeometry(24, 11, 142)),
    track(new THREE.MeshLambertMaterial({ color: 0x1e293b }))
  );
  hull.position.y = 4.5;
  const bow = new THREE.Mesh(
    track(new THREE.ConeGeometry(12, 24, 4)),
    track(new THREE.MeshLambertMaterial({ color: 0x991b1b }))
  );
  bow.rotation.x = Math.PI / 2;
  bow.rotation.z = Math.PI / 4;
  bow.position.set(0, 5, 80);
  const bridge = new THREE.Mesh(
    track(new THREE.BoxGeometry(18, 16, 22)),
    craneWhiteMat
  );
  bridge.position.set(0, 17, -45);
  shipGrp.add(hull, bow, bridge);
  portGrp.add(shipGrp);

  scene.add(portGrp);
}

function buildQuangTruongAndThapDoi(
  scene: THREE.Object3D,
  track: <T extends { dispose: () => void }>(item: T) => T
): void {
  // 1. Quang truong Nguyen Tat Thanh (13.7647, 109.2233)
  const qt = geoToWorld(13.7647, 109.2233);
  const qtY = Math.max(SEA_LEVEL + 2.0, groundHeightAt(qt.x, qt.z));
  const qtGrp = new THREE.Group();
  qtGrp.position.set(qt.x, qtY, qt.z);
  qtGrp.rotation.y = THREE.MathUtils.degToRad(36);

  const plaza = new THREE.Mesh(
    track(new THREE.BoxGeometry(145, 0.5, 95)),
    track(new THREE.MeshLambertMaterial({ color: 0xd6d3d1 }))
  );
  plaza.position.y = 0.25;
  plaza.receiveShadow = true;
  qtGrp.add(plaza);

  // Monument Pedestal & Twin Sculptural Profile Relief
  const plinth = new THREE.Mesh(
    track(new THREE.BoxGeometry(36, 4.5, 18)),
    track(new THREE.MeshLambertMaterial({ color: 0x991b1b }))
  );
  plinth.position.set(0, 2.5, -14);
  const monument = new THREE.Mesh(
    track(new THREE.BoxGeometry(26, 15, 7)),
    track(new THREE.MeshLambertMaterial({ color: 0xe7e5e4 }))
  );
  monument.position.set(0, 12, -14);
  monument.castShadow = true;
  const flagpole = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.3, 0.45, 22, 6)),
    track(new THREE.MeshLambertMaterial({ color: 0xf8fafc }))
  );
  flagpole.position.set(0, 11, 16);
  const flag = new THREE.Mesh(
    track(new THREE.BoxGeometry(5.5, 3.2, 0.25)),
    track(new THREE.MeshLambertMaterial({ color: 0xdc2626 }))
  );
  flag.position.set(2.8, 20, 16);
  qtGrp.add(plinth, monument, flagpole, flag);
  scene.add(qtGrp);

  // 2. Thap Doi Quy Nhon (Twin Cham Brick Towers at 13.78616, 109.21122)
  const td = geoToWorld(13.78616, 109.21122);
  const tdY = Math.max(SEA_LEVEL + 2.0, groundHeightAt(td.x, td.z));
  const tdGrp = new THREE.Group();
  tdGrp.position.set(td.x, tdY, td.z);

  const park = new THREE.Mesh(
    track(new THREE.CylinderGeometry(36, 38, 0.6, 18)),
    track(new THREE.MeshLambertMaterial({ color: 0x3f7d44 }))
  );
  park.position.y = 0.3;
  tdGrp.add(park);

  const brickMat = track(new THREE.MeshLambertMaterial({ color: 0xa64935 }));
  const stoneMat = track(new THREE.MeshLambertMaterial({ color: 0x78716c }));
  for (const [tx, tz, h] of [
    [-8.5, -3, 19],
    [8.5, 4, 16.5],
  ] as Array<[number, number, number]>) {
    const base = new THREE.Mesh(track(new THREE.BoxGeometry(9.5, 3.2, 9.5)), stoneMat);
    base.position.set(tx, 1.6, tz);
    const body = new THREE.Mesh(track(new THREE.BoxGeometry(7.8, h * 0.56, 7.8)), brickMat);
    body.position.set(tx, 3.2 + h * 0.28, tz);
    body.castShadow = true;
    const crown = new THREE.Mesh(track(new THREE.ConeGeometry(5.6, h * 0.42, 4)), brickMat);
    crown.rotation.y = Math.PI / 4;
    crown.position.set(tx, 3.2 + h * 0.56 + h * 0.2, tz);
    tdGrp.add(base, body, crown);
  }
  scene.add(tdGrp);
}

export function createQuyNhonLandmarksAndCity(
  scene: THREE.Object3D,
  track: <T extends { dispose: () => void }>(item: T) => T,
  maxAnisotropy: number,
  isNearRoadOrAirport: (x: number, z: number, extraMargin?: number) => boolean
): QuyNhonSceneryHandles {
  // 1. Key Named Hero Landmarks + 3D Helipads
  buildTrungTamYTeQuyNhon(scene, track, maxAnisotropy);
  const helipadStrobeMat = buildHelipads(scene, track);
  buildCauThiNai(scene, track, maxAnisotropy);
  buildCangQuyNhonAndShips(scene, track);
  buildQuangTruongAndThapDoi(scene, track);

  // 2. Nui Ba Hoa Telecom/TV Tower
  const baHoa = geoToWorld(13.775, 109.2055);
  const baHoaY = groundHeightAt(baHoa.x, baHoa.z);
  const mastGrp = new THREE.Group();
  mastGrp.position.set(baHoa.x, baHoaY - 1, baHoa.z);
  const mast = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.6, 2.2, 48, 6)),
    track(new THREE.MeshLambertMaterial({ color: 0xe2e8f0 }))
  );
  mast.position.y = 24;
  const beaconMat = track(new THREE.MeshBasicMaterial({ color: 0xef4444 }));
  const beacon = new THREE.Mesh(track(new THREE.SphereGeometry(1.4, 8, 6)), beaconMat);
  beacon.position.y = 48.5;
  mastGrp.add(mast, beacon);
  scene.add(mastGrp);

  // 3. Instanced Urban Shophouses, Villas & Coastal Hotels across Quy Nhon
  const wallTex = track(createVietnamFacadeTexture(maxAnisotropy, false));
  const hotelTex = track(createVietnamFacadeTexture(maxAnisotropy, true));
  const wallMat = track(new THREE.MeshLambertMaterial({ map: wallTex }));
  const hotelMat = track(new THREE.MeshLambertMaterial({ map: hotelTex }));
  const roofMat = track(new THREE.MeshLambertMaterial({ color: 0xffffff }));

  const houseWallGeo = track(new THREE.BoxGeometry(1, 1, 1));
  houseWallGeo.translate(0, 0.5, 0);
  const pitchedRoofGeo = track(new THREE.ConeGeometry(0.76, 0.38, 4));
  pitchedRoofGeo.rotateY(Math.PI / 4);
  pitchedRoofGeo.translate(0, 0.19, 0);

  interface PlacedHouse {
    x: number;
    y: number;
    z: number;
    w: number;
    h: number;
    d: number;
    yaw: number;
    roofColor: number;
    isHotel: boolean;
  }

  const placedHouses: PlacedHouse[] = [];
  const placedHotels: PlacedHouse[] = [];
  const roofPalette = [0xb91c1c, 0xc2410c, 0x0284c7, 0x475569, 0xd97706];

  // Clear zone around Hero Landmarks so procedural buildings never overlap Hospital / Square / Twin Towers
  const qtWorld = geoToWorld(13.7647, 109.2233);
  const tdWorld = geoToWorld(13.78616, 109.21122);
  const portWorld = MUI_TAN_PORT.portCenter;

  const isProtectedLandmarkArea = (x: number, z: number): boolean => {
    if (Math.hypot(x, z) < 120) return true; // Trung tam Y te Quy Nhon
    if (Math.hypot(x - qtWorld.x, z - qtWorld.z) < 115) return true;
    if (Math.hypot(x - tdWorld.x, z - tdWorld.z) < 65) return true;
    if (Math.hypot(x - portWorld.x, z - portWorld.z) < 230) return true;
    return false;
  };

  const populateZone = (rz: ResidentialZoneSpec, seedOffset: number) => {
    let placed = 0;
    let tries = 0;
    while (placed < rz.buildingCount && tries < rz.buildingCount * 16) {
      tries++;
      const s1 = Math.abs(Math.sin((tries + seedOffset) * 14.371) * 41289.13) % 1;
      const s2 = Math.abs(Math.cos((tries + seedOffset) * 43.917) * 29741.77) % 1;
      const ang = s1 * Math.PI * 2;
      const rad = Math.sqrt(s2) * 0.94;
      const bx = rz.x + Math.cos(ang) * rz.rx * rad;
      const bz = rz.z + Math.sin(ang) * rz.rz * rad;

      if (isOnRunway(bx, bz) || isNearRoadOrAirport(bx, bz, 18) || isNearAnyHelipad(bx, bz, 28)) continue;
      if (isProtectedLandmarkArea(bx, bz)) continue;
      if (!isSafeDryTerrain(bx, bz, 30)) continue;

      const by = groundHeightAt(bx, bz);
      if (by < SEA_LEVEL + 2.1 || by > 24) continue;

      const hMin = Math.min(
        groundHeightAt(bx - 12, bz - 12),
        groundHeightAt(bx + 12, bz - 12),
        groundHeightAt(bx - 12, bz + 12),
        groundHeightAt(bx + 12, bz + 12)
      );
      if (hMin < SEA_LEVEL + 1.6) continue;

      const r3 = Math.abs(Math.sin((tries + seedOffset) * 7.19) * 18313.5) % 1;
      const isHotel = rz.style === 'quynhon-coastal' && r3 < 0.34;
      const isMidRise = !isHotel && r3 < rz.tallBias * 0.55;

      const w = isHotel ? 18 + (tries % 12) : isMidRise ? 13 + (tries % 8) : 9 + (tries % 6);
      const d = isHotel ? 16 + (tries % 10) : isMidRise ? 14 + (tries % 9) : 11 + (tries % 6);
      const h = isHotel ? 24 + (tries % 22) : isMidRise ? 12 + (tries % 11) : 6.2 + (tries % 5);
      const yaw = ((tries * 7) % 4) * (Math.PI * 0.5) + (((tries % 5) - 2) * 0.08);

      const entry: PlacedHouse = {
        x: bx,
        y: by - 0.35,
        z: bz,
        w,
        h,
        d,
        yaw,
        roofColor: roofPalette[(tries + seedOffset) % roofPalette.length],
        isHotel,
      };
      if (isHotel) {
        placedHotels.push(entry);
      } else {
        placedHouses.push(entry);
      }
      placed++;
    }
  };

  RESIDENTIAL_ZONES.forEach((rz, idx) => populateZone(rz, idx * 419));

  const dummy = new THREE.Object3D();
  const _col = new THREE.Color();

  if (placedHouses.length > 0) {
    const walls = new THREE.InstancedMesh(houseWallGeo, wallMat, placedHouses.length);
    const roofs = new THREE.InstancedMesh(pitchedRoofGeo, roofMat, placedHouses.length);
    for (let i = 0; i < placedHouses.length; i++) {
      const b = placedHouses[i];
      dummy.position.set(b.x, b.y, b.z);
      dummy.rotation.set(0, b.yaw, 0);
      dummy.scale.set(b.w, b.h, b.d);
      dummy.updateMatrix();
      walls.setMatrixAt(i, dummy.matrix);

      dummy.position.set(b.x, b.y + b.h, b.z);
      dummy.scale.set(b.w * 1.08, Math.max(2.4, b.h * 0.4), b.d * 1.08);
      dummy.updateMatrix();
      roofs.setMatrixAt(i, dummy.matrix);

      _col.setHex(b.roofColor);
      roofs.setColorAt(i, _col);
    }
    walls.instanceMatrix.needsUpdate = true;
    roofs.instanceMatrix.needsUpdate = true;
    if (roofs.instanceColor) roofs.instanceColor.needsUpdate = true;
    walls.computeBoundingSphere();
    roofs.computeBoundingSphere();
    scene.add(walls, roofs);
  }

  if (placedHotels.length > 0) {
    const hotelWalls = new THREE.InstancedMesh(houseWallGeo, hotelMat, placedHotels.length);
    const hotelCaps = new THREE.InstancedMesh(houseWallGeo, roofMat, placedHotels.length);
    for (let i = 0; i < placedHotels.length; i++) {
      const b = placedHotels[i];
      dummy.position.set(b.x, b.y, b.z);
      dummy.rotation.set(0, b.yaw, 0);
      dummy.scale.set(b.w, b.h, b.d);
      dummy.updateMatrix();
      hotelWalls.setMatrixAt(i, dummy.matrix);

      dummy.position.set(b.x, b.y + b.h, b.z);
      dummy.scale.set(b.w * 1.04, 1.4, b.d * 1.04);
      dummy.updateMatrix();
      hotelCaps.setMatrixAt(i, dummy.matrix);
      _col.setHex(0x38bdf8);
      hotelCaps.setColorAt(i, _col);
    }
    hotelWalls.instanceMatrix.needsUpdate = true;
    hotelCaps.instanceMatrix.needsUpdate = true;
    if (hotelCaps.instanceColor) hotelCaps.instanceColor.needsUpdate = true;
    hotelWalls.computeBoundingSphere();
    hotelCaps.computeBoundingSphere();
    scene.add(hotelWalls, hotelCaps);
  }

  // 4. Coastal Coconut Palms along Xuan Dieu / An Duong Vuong & Phuong Mai Beachfront
  const palmCount = 320;
  const palmTrunkGeo = track(new THREE.CylinderGeometry(0.24, 0.42, 8.5, 5));
  palmTrunkGeo.translate(0, 4.25, 0);
  const palmCrownGeo = track(new THREE.ConeGeometry(3.4, 2.2, 6));
  palmCrownGeo.translate(0, 8.8, 0);
  const palmTrunkMat = track(new THREE.MeshLambertMaterial({ color: 0x7c5c3e }));
  const palmCrownMat = track(new THREE.MeshLambertMaterial({ color: 0x22c55e }));
  const palmTrunks = new THREE.InstancedMesh(palmTrunkGeo, palmTrunkMat, palmCount);
  const palmCrowns = new THREE.InstancedMesh(palmCrownGeo, palmCrownMat, palmCount);

  let placedPalms = 0;
  for (let i = 0; i < 1600 && placedPalms < palmCount; i++) {
    const u1 = Math.abs(Math.sin(i * 19.73) * 23179.3) % 1;
    const u2 = Math.abs(Math.cos(i * 37.11) * 17911.7) % 1;
    const px = u1 * 12000 - 4500;
    const pz = u2 * 12000 - 6500;
    if (isNearRoadOrAirport(px, pz, 14) || isNearAnyHelipad(px, pz, 24) || isProtectedLandmarkArea(px, pz)) continue;
    if (!isSafeDryTerrain(px, pz, 20)) continue;
    const py = groundHeightAt(px, pz);
    if (py < SEA_LEVEL + 1.2 || py > 10.5) continue;

    const s = 0.85 + (i % 5) * 0.14;
    dummy.position.set(px, py - 0.25, pz);
    dummy.rotation.set(((i % 3) - 1) * 0.08, i * 1.7, ((i % 4) - 1.5) * 0.06);
    dummy.scale.set(s, s, s);
    dummy.updateMatrix();
    palmTrunks.setMatrixAt(placedPalms, dummy.matrix);
    palmCrowns.setMatrixAt(placedPalms, dummy.matrix);
    placedPalms++;
  }
  palmTrunks.count = placedPalms;
  palmCrowns.count = placedPalms;
  palmTrunks.instanceMatrix.needsUpdate = true;
  palmCrowns.instanceMatrix.needsUpdate = true;
  palmTrunks.computeBoundingSphere();
  palmCrowns.computeBoundingSphere();
  scene.add(palmTrunks, palmCrowns);

  const update = (elapsedTime: number) => {
    const pulse = 0.5 + 0.5 * Math.sin(elapsedTime * 3.8);
    beaconMat.color.setRGB(0.95, 0.18 + 0.25 * pulse, 0.18);
    const padGlow = 0.65 + 0.35 * Math.sin(elapsedTime * 4.5);
    helipadStrobeMat.color.setRGB(0.15 * padGlow, 0.92 * padGlow + 0.08, 0.42 * padGlow);
  };

  return { update };
}
