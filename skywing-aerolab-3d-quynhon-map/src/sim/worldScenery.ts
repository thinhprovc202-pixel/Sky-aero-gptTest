import * as THREE from 'three';
import {
  AIRFIELDS,
  geoToWorld,
  MAP_HALF_M,
  ROAD_PATHS,
  THI_NAI_BRIDGE,
  type AirfieldSpec,
  type Vec2,
} from './airfields';
import { createQuyNhonLandmarksAndCity } from './quynhonLandmarks';
import {
  findNearestAirfield,
  groundHeightAt,
  isNearAnyAirfield,
  isNearAnyHelipad,
  isOnRunway,
  isPhuongMaiSandDune,
  isSafeDryTerrain,
  SEA_LEVEL,
  terrainMeshHeightAt,
} from './terrainMath';

export interface AirfieldPapiRig {
  airfield: AirfieldSpec;
  touchdownWorld: THREE.Vector3;
  approachDirWorld: THREE.Vector3;
  bulbs: THREE.Mesh[];
}

export interface WorldSceneryHandles {
  radarDishes: THREE.Group[];
  windsockPivots: THREE.Group[];
  papiRigs: AirfieldPapiRig[];
  lighthouseBeacons: THREE.Mesh[];
  update: (
    aircraftPos: THREE.Vector3,
    windDirectionDeg: number,
    windSpeedKts: number,
    elapsedTime: number
  ) => void;
}

function distToSegmentSq(px: number, pz: number, a: Vec2, b: Vec2): number {
  const vx = b[0] - a[0];
  const vz = b[1] - a[1];
  const wx = px - a[0];
  const wz = pz - a[1];
  const lenSq = vx * vx + vz * vz;
  if (lenSq <= 0.0001) return wx * wx + wz * wz;
  const t = Math.max(0, Math.min(1, (wx * vx + wz * vz) / lenSq));
  const dx = px - (a[0] + t * vx);
  const dz = pz - (a[1] + t * vz);
  return dx * dx + dz * dz;
}

export function isNearRoadOrAirport(x: number, z: number, extraMargin = 18): boolean {
  if (isNearAnyAirfield(x, z, extraMargin)) return true;

  for (const road of ROAD_PATHS) {
    const rLimit = road.width * 0.5 + extraMargin;
    const rLimitSq = rLimit * rLimit;
    for (let i = 0; i < road.points.length - 1; i++) {
      if (distToSegmentSq(x, z, road.points[i], road.points[i + 1]) <= rLimitSq) {
        return true;
      }
    }
  }
  return false;
}

function createLargeRunwayTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 2048;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#1f2631';
  ctx.fillRect(0, 0, 512, 2048);

  for (let i = 0; i < 6500; i++) {
    const x = (i * 89) % 512;
    const y = (i * 197) % 2048;
    const v = 26 + (i % 28);
    ctx.fillStyle = `rgb(${v},${v + 3},${v + 7})`;
    ctx.fillRect(x, y, 2, 2);
  }

  ctx.fillStyle = '#e2e8f0';
  ctx.fillRect(18, 24, 10, 2000);
  ctx.fillRect(484, 24, 10, 2000);

  for (let i = 0; i < 8; i++) {
    const x = 44 + i * 56;
    ctx.fillRect(x, 42, 28, 120);
    ctx.fillRect(x, 1886, 28, 120);
  }

  for (let y = 240; y < 1800; y += 96) {
    ctx.fillRect(249, y, 14, 52);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createSingleStripTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 1024;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#4a4337';
  ctx.fillRect(0, 0, 256, 1024);

  for (let i = 0; i < 3600; i++) {
    const x = (i * 53) % 256;
    const y = (i * 113) % 1024;
    const v = 58 + (i % 34);
    ctx.fillStyle = `rgb(${v + 8},${v},${v - 10})`;
    ctx.fillRect(x, y, 3, 4);
  }

  ctx.fillStyle = '#e5e7eb';
  ctx.fillRect(12, 20, 6, 984);
  ctx.fillRect(238, 20, 6, 984);
  for (let i = 0; i < 5; i++) {
    const x = 32 + i * 44;
    ctx.fillRect(x, 28, 18, 48);
    ctx.fillRect(x, 948, 18, 48);
  }
  for (let y = 120; y < 900; y += 72) {
    ctx.fillRect(125, y, 6, 34);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createUrbanAsphaltTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  // Curb / sidewalk outer shoulders
  ctx.fillStyle = '#94a3b8';
  ctx.fillRect(0, 0, 18, 128);
  ctx.fillRect(110, 0, 18, 128);

  // Dark asphalt carriageway
  ctx.fillStyle = '#334155';
  ctx.fillRect(18, 0, 92, 128);

  for (let i = 0; i < 650; i++) {
    const x = 20 + ((i * 41) % 88);
    const y = (i * 89) % 128;
    const v = 46 + (i % 24);
    ctx.fillStyle = `rgb(${v},${v + 5},${v + 11})`;
    ctx.fillRect(x, y, 2, 2);
  }

  // White edge lines + dashed yellow center median line
  ctx.fillStyle = '#e2e8f0';
  ctx.fillRect(21, 0, 4, 128);
  ctx.fillRect(103, 0, 4, 128);

  ctx.fillStyle = '#facc15';
  ctx.fillRect(62, 10, 4, 46);
  ctx.fillRect(62, 74, 4, 46);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createRoadRibbonGeometry(
  points: Vec2[],
  width: number,
  sampleTerrainY: (x: number, z: number) => number
): THREE.BufferGeometry {
  const sampled: Array<{ x: number; y: number; z: number; nx: number; nz: number; dist: number }> = [];
  let totalDist = 0;

  const evalRoadY = (x: number, z: number): number => {
    const triY = sampleTerrainY(x, z);
    const exactY = terrainMeshHeightAt(x, z);
    const baseGround = Math.max(triY, exactY);
    if (baseGround <= SEA_LEVEL + 0.5) {
      return SEA_LEVEL + 2.0;
    }
    return baseGround + 0.55;
  };

  for (let i = 0; i < points.length - 1; i++) {
    const [x0, z0] = points[i];
    const [x1, z1] = points[i + 1];
    const segLen = Math.hypot(x1 - x0, z1 - z0);
    if (segLen < 0.01) continue;
    const steps = Math.max(3, Math.ceil(segLen / 36));

    const tx = (x1 - x0) / segLen;
    const tz = (z1 - z0) / segLen;
    const nx = -tz;
    const nz = tx;

    for (let s = 0; s < steps; s++) {
      const t = s / steps;
      const x = THREE.MathUtils.lerp(x0, x1, t);
      const z = THREE.MathUtils.lerp(z0, z1, t);
      sampled.push({ x, y: evalRoadY(x, z), z, nx, nz, dist: totalDist + segLen * t });
    }
    totalDist += segLen;
  }

  const last = points[points.length - 1];
  const prev = points[points.length - 2];
  const lLen = Math.hypot(last[0] - prev[0], last[1] - prev[1]) || 1;
  sampled.push({
    x: last[0],
    y: evalRoadY(last[0], last[1]),
    z: last[1],
    nx: -(last[1] - prev[1]) / lLen,
    nz: (last[0] - prev[0]) / lLen,
    dist: totalDist,
  });

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const halfW = width * 0.5;
  const shoulderW = halfW + 4.2;

  for (let i = 0; i < sampled.length; i++) {
    const p = sampled[i];
    const lx = p.x - p.nx * halfW;
    const lz = p.z - p.nz * halfW;
    const rx = p.x + p.nx * halfW;
    const rz = p.z + p.nz * halfW;

    const lOutX = p.x - p.nx * shoulderW;
    const lOutZ = p.z - p.nz * shoulderW;
    const rOutX = p.x + p.nx * shoulderW;
    const rOutZ = p.z + p.nz * shoulderW;

    const topY = Math.max(p.y, evalRoadY(lx, lz), evalRoadY(rx, rz));
    const skirtY = topY - 3.6;

    positions.push(
      lOutX,
      skirtY,
      lOutZ,
      lx,
      topY,
      lz,
      rx,
      topY,
      rz,
      rOutX,
      skirtY,
      rOutZ
    );

    const v = p.dist / 26;
    uvs.push(0, v, 0.15, v, 0.85, v, 1, v);
  }

  for (let i = 0; i < sampled.length - 1; i++) {
    const r0 = i * 4;
    const r1 = (i + 1) * 4;
    indices.push(r0 + 0, r0 + 1, r1 + 0, r0 + 1, r1 + 1, r1 + 0);
    indices.push(r0 + 1, r0 + 2, r1 + 1, r0 + 2, r1 + 2, r1 + 1);
    indices.push(r0 + 2, r0 + 3, r1 + 2, r0 + 3, r1 + 3, r1 + 2);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export function createWorldScenery(
  scene: THREE.Object3D,
  track: <T extends { dispose: () => void }>(item: T) => T,
  maxAnisotropy: number,
  sampleTerrainY: (x: number, z: number) => number = terrainMeshHeightAt
): WorldSceneryHandles {
  const dummy = new THREE.Object3D();
  const _col = new THREE.Color();

  const radarDishes: THREE.Group[] = [];
  const windsockPivots: THREE.Group[] = [];
  const papiRigs: AirfieldPapiRig[] = [];
  const lighthouseBeacons: THREE.Mesh[] = [];

  // =========================================================================
  // 1. 2 PERIMETER AIRSTRIPS (Nhon Hoi & Tuy Phuoc)
  // =========================================================================
  const largeRunwayTex = track(createLargeRunwayTexture(maxAnisotropy));
  const stripRunwayTex = track(createSingleStripTexture(maxAnisotropy));

  const largeRunwayMat = track(
    new THREE.MeshLambertMaterial({
      map: largeRunwayTex,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  const stripRunwayMat = track(
    new THREE.MeshLambertMaterial({
      map: stripRunwayTex,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    })
  );
  const concreteMat = track(new THREE.MeshLambertMaterial({ color: 0x475569 }));
  const taxiMat = track(new THREE.MeshLambertMaterial({ color: 0x334155 }));
  const hangarMat = track(new THREE.MeshLambertMaterial({ color: 0xcbd5e1 }));
  const roofBlueMat = track(new THREE.MeshLambertMaterial({ color: 0x0369a1 }));
  const roofSlateMat = track(new THREE.MeshLambertMaterial({ color: 0x57534e }));
  const cabGlassMat = track(new THREE.MeshLambertMaterial({ color: 0x38bdf8 }));
  const sockPoleMat = concreteMat;
  const sockClothMat = track(
    new THREE.MeshLambertMaterial({ color: 0xf97316, side: THREE.DoubleSide })
  );
  const stripeMat = track(new THREE.MeshLambertMaterial({ color: 0xef4444 }));

  const unitPlaneGeo = track(new THREE.PlaneGeometry(1, 1));
  unitPlaneGeo.rotateX(-Math.PI / 2);

  const hangarBodyGeo = track(new THREE.BoxGeometry(30, 10, 42));
  const hangarRoofGeo = track(
    new THREE.CylinderGeometry(15.5, 15.5, 42, 12, 1, false, 0, Math.PI)
  );
  hangarRoofGeo.rotateZ(Math.PI / 2);
  hangarRoofGeo.rotateY(Math.PI / 2);

  const towerShaftGeo = track(new THREE.CylinderGeometry(2.8, 3.8, 24, 10));
  const towerCabGeo = track(new THREE.CylinderGeometry(5.2, 4.0, 4.6, 10));
  const towerCapGeo = track(new THREE.CylinderGeometry(5.8, 5.8, 1.0, 10));
  const radarArmGeo = track(new THREE.BoxGeometry(4.8, 0.8, 0.45));
  const radarHubGeo = track(new THREE.CylinderGeometry(0.5, 0.6, 1.0, 8));
  const radarArmMat = track(new THREE.MeshLambertMaterial({ color: 0xf8fafc }));
  const radarHubMat = track(new THREE.MeshLambertMaterial({ color: 0x334155 }));

  const papiGeo = track(new THREE.SphereGeometry(0.95, 8, 6));
  const sockPoleGeo = track(new THREE.CylinderGeometry(0.16, 0.22, 10, 6));
  const sockConeGeo = track(new THREE.ConeGeometry(0.65, 3.6, 8, 1, true));
  sockConeGeo.rotateX(Math.PI / 2);
  sockConeGeo.translate(0, 0, 1.8);

  const shackBodyGeo = track(new THREE.BoxGeometry(8, 3.4, 12));
  const shackRoofGeo = track(new THREE.BoxGeometry(9, 0.6, 13));
  const shackMat = track(new THREE.MeshLambertMaterial({ color: 0x6b7280 }));

  for (const af of AIRFIELDS) {
    const yawRad = -THREE.MathUtils.degToRad(af.headingDeg);
    const afGroup = new THREE.Group();
    afGroup.position.set(af.x, af.elevation, af.z);
    afGroup.rotation.y = yawRad;
    scene.add(afGroup);

    if (af.size === 'large') {
      const mainRunway = new THREE.Mesh(unitPlaneGeo, largeRunwayMat);
      mainRunway.scale.set(af.width, 1, af.length);
      mainRunway.position.y = 0.1;
      mainRunway.receiveShadow = true;
      afGroup.add(mainRunway);

      const apronMesh = new THREE.Mesh(
        track(new THREE.BoxGeometry(92, 0.14, 290)),
        concreteMat
      );
      apronMesh.position.set(88, 0.03, 140);
      apronMesh.receiveShadow = true;
      afGroup.add(apronMesh);

      const taxiGeo = track(new THREE.BoxGeometry(52, 0.14, 14));
      for (const tz of [45, 230]) {
        const taxi = new THREE.Mesh(taxiGeo, taxiMat);
        taxi.position.set(44, 0.04, tz);
        taxi.receiveShadow = true;
        afGroup.add(taxi);
      }

      for (let h = 0; h < 2; h++) {
        const hangar = new THREE.Group();
        const body = new THREE.Mesh(hangarBodyGeo, hangarMat);
        body.position.y = 5;
        body.castShadow = true;
        body.receiveShadow = true;
        const roof = new THREE.Mesh(hangarRoofGeo, roofBlueMat);
        roof.position.y = 10;
        hangar.add(body, roof);
        hangar.position.set(116, 0, 80 + h * 76);
        afGroup.add(hangar);
      }

      const tower = new THREE.Group();
      const shaft = new THREE.Mesh(towerShaftGeo, concreteMat);
      shaft.position.y = 12;
      const cab = new THREE.Mesh(towerCabGeo, cabGlassMat);
      cab.position.y = 25.5;
      const cap = new THREE.Mesh(towerCapGeo, roofBlueMat);
      cap.position.y = 28.2;
      tower.add(shaft, cab, cap);
      tower.position.set(102, 0, -10);
      afGroup.add(tower);

      const radarDish = new THREE.Group();
      radarDish.position.set(102, 29.1, -10);
      radarDish.add(
        new THREE.Mesh(radarHubGeo, radarHubMat),
        new THREE.Mesh(radarArmGeo, radarArmMat)
      );
      afGroup.add(radarDish);
      radarDishes.push(radarDish);

      const papiOffsetZ = af.length * 0.36;
      const bulbs: THREE.Mesh[] = [];
      for (let p = 0; p < 4; p++) {
        const bulbMat = track(
          new THREE.MeshBasicMaterial({ color: p < 2 ? 0xf8fafc : 0xef4444 })
        );
        const bulb = new THREE.Mesh(papiGeo, bulbMat);
        bulb.position.set(-af.width * 0.72 - p * 4.2, 1.1, papiOffsetZ);
        afGroup.add(bulb);
        bulbs.push(bulb);
      }
      const hRad = THREE.MathUtils.degToRad(af.headingDeg);
      const fx = Math.sin(hRad);
      const fz = -Math.cos(hRad);
      papiRigs.push({
        airfield: af,
        touchdownWorld: new THREE.Vector3(
          af.x - fx * papiOffsetZ,
          af.elevation,
          af.z - fz * papiOffsetZ
        ),
        approachDirWorld: new THREE.Vector3(fx, 0, fz),
        bulbs,
      });

      const sockPole = new THREE.Mesh(sockPoleGeo, sockPoleMat);
      sockPole.position.set(-af.width * 0.85, 5, af.length * 0.41);
      afGroup.add(sockPole);
      const wsPivot = new THREE.Group();
      wsPivot.position.set(-af.width * 0.85, 9.6, af.length * 0.41);
      wsPivot.add(new THREE.Mesh(sockConeGeo, sockClothMat));
      afGroup.add(wsPivot);
      windsockPivots.push(wsPivot);
    } else {
      const stripMesh = new THREE.Mesh(unitPlaneGeo, stripRunwayMat);
      stripMesh.scale.set(af.width, 1, af.length);
      stripMesh.position.y = 0.1;
      stripMesh.receiveShadow = true;
      afGroup.add(stripMesh);

      const shack = new THREE.Mesh(shackBodyGeo, shackMat);
      shack.position.set(af.width * 0.95 + 8, 1.7, 25);
      const sRoof = new THREE.Mesh(shackRoofGeo, roofSlateMat);
      sRoof.position.set(af.width * 0.95 + 8, 3.6, 25);
      afGroup.add(shack, sRoof);

      const sockPole = new THREE.Mesh(sockPoleGeo, sockPoleMat);
      sockPole.position.set(-af.width * 0.9, 5, af.length * 0.38);
      afGroup.add(sockPole);
      const wsPivot = new THREE.Group();
      wsPivot.position.set(-af.width * 0.9, 9.6, af.length * 0.38);
      wsPivot.add(new THREE.Mesh(sockConeGeo, sockClothMat));
      afGroup.add(wsPivot);
      windsockPivots.push(wsPivot);
    }
  }

  // =========================================================================
  // 2. QUY NHON STREET & COASTAL BOULEVARD NETWORK
  // =========================================================================
  const roadTex = track(createUrbanAsphaltTexture(maxAnisotropy));
  const roadMat = track(
    new THREE.MeshLambertMaterial({
      map: roadTex,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    })
  );

  for (const road of ROAD_PATHS) {
    if (road.kind === 'bridge') {
      // Split road approaches cleanly at Thi Nai Bridge west & east abutments so 3D bridge spans water alone
      const westPts = road.points.slice(0, 4);
      const eastPts = road.points.slice(5);
      if (westPts.length >= 2) {
        const wMesh = new THREE.Mesh(
          track(createRoadRibbonGeometry(westPts, road.width, sampleTerrainY)),
          roadMat
        );
        wMesh.receiveShadow = true;
        scene.add(wMesh);
      }
      if (eastPts.length >= 2) {
        const eMesh = new THREE.Mesh(
          track(createRoadRibbonGeometry(eastPts, road.width, sampleTerrainY)),
          roadMat
        );
        eMesh.receiveShadow = true;
        scene.add(eMesh);
      }
      continue;
    }

    const ribbonGeo = track(createRoadRibbonGeometry(road.points, road.width, sampleTerrainY));
    const roadMesh = new THREE.Mesh(ribbonGeo, roadMat);
    roadMesh.receiveShadow = true;
    scene.add(roadMesh);
  }

  // Urban street light poles along main Quy Nhon boulevards
  const poleSpots: Array<{ x: number; y: number; z: number; yaw: number }> = [];
  for (const road of ROAD_PATHS) {
    if (road.kind === 'street') continue;
    const offsetSide = road.width * 0.5 + 2.4;
    for (let i = 0; i < road.points.length - 1; i++) {
      const [x0, z0] = road.points[i];
      const [x1, z1] = road.points[i + 1];
      const segLen = Math.hypot(x1 - x0, z1 - z0);
      if (segLen < 90) continue;
      const tx = (x1 - x0) / segLen;
      const tz = (z1 - z0) / segLen;
      const nx = -tz;
      const nz = tx;
      const yaw = Math.atan2(tx, tz);
      for (let d = 70; d < segLen - 55; d += 125) {
        const px = x0 + tx * d + nx * offsetSide;
        const pz = z0 + tz * d + nz * offsetSide;
        if (isOnRunway(px, pz) || isNearAnyAirfield(px, pz, 24)) continue;
        // Skip over Thi Nai bridge water span
        if (
          Math.hypot(px - THI_NAI_BRIDGE.mid.x, pz - THI_NAI_BRIDGE.mid.z) < 1500 &&
          groundHeightAt(px, pz) <= SEA_LEVEL + 0.6
        ) {
          continue;
        }
        const py = Math.max(sampleTerrainY(px, pz), groundHeightAt(px, pz));
        if (py < SEA_LEVEL + 1.5 || !isSafeDryTerrain(px, pz, 14) || isNearAnyHelipad(px, pz, 16)) continue;
        poleSpots.push({ x: px, y: py, z: pz, yaw });
      }
    }
  }
  if (poleSpots.length > 0) {
    const poleMastGeo = track(new THREE.CylinderGeometry(0.14, 0.2, 6.8, 5));
    poleMastGeo.translate(0, 3.4, 0);
    const poleArmGeo = track(new THREE.BoxGeometry(1.8, 0.18, 0.28));
    poleArmGeo.translate(-0.7, 6.65, 0);
    const poleMat = track(new THREE.MeshLambertMaterial({ color: 0x94a3b8 }));
    const poleInst = new THREE.InstancedMesh(poleMastGeo, poleMat, poleSpots.length);
    const armInst = new THREE.InstancedMesh(poleArmGeo, poleMat, poleSpots.length);
    for (let i = 0; i < poleSpots.length; i++) {
      const ps = poleSpots[i];
      dummy.position.set(ps.x, ps.y - 0.25, ps.z);
      dummy.rotation.set(0, ps.yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      poleInst.setMatrixAt(i, dummy.matrix);
      armInst.setMatrixAt(i, dummy.matrix);
    }
    poleInst.instanceMatrix.needsUpdate = true;
    armInst.instanceMatrix.needsUpdate = true;
    poleInst.computeBoundingSphere();
    armInst.computeBoundingSphere();
    scene.add(poleInst, armInst);
  }

  // =========================================================================
  // 3. TROPICAL MOUNTAIN & COASTAL TREES ACROSS 15x15 KM QUY NHON
  // =========================================================================
  const barkMat = track(new THREE.MeshLambertMaterial({ color: 0x5c4028 }));
  const foliageMat = track(new THREE.MeshLambertMaterial({ color: 0xffffff }));

  const leafCount = 1250;
  const leafTrunkGeo = track(new THREE.CylinderGeometry(0.36, 0.58, 4.4, 5));
  leafTrunkGeo.translate(0, 2.2, 0);
  const leafCrownGeo = track(new THREE.IcosahedronGeometry(3.8, 0));
  leafCrownGeo.scale(1.15, 0.88, 1.12);
  leafCrownGeo.translate(0, 6.4, 0);

  const leafTrunks = new THREE.InstancedMesh(leafTrunkGeo, barkMat, leafCount);
  const leafCrowns = new THREE.InstancedMesh(leafCrownGeo, foliageMat, leafCount);

  let placedLeaf = 0;
  let attempts = 0;
  const span = MAP_HALF_M * 1.92;
  const halfSpan = span * 0.5;

  while (placedLeaf < leafCount && attempts < 18000) {
    attempts++;
    const u1 = Math.abs(Math.sin(attempts * 12.9898) * 43758.5453) % 1;
    const u2 = Math.abs(Math.cos(attempts * 78.233) * 29431.123) % 1;
    const tx = u1 * span - halfSpan;
    const tz = u2 * span - halfSpan;
    if (isOnRunway(tx, tz) || isNearRoadOrAirport(tx, tz, 18) || isNearAnyHelipad(tx, tz, 20)) continue;
    // Keep urban city center crisp (trees concentrated on mountains, hills, parks & rural fringes)
    if (Math.hypot(tx + 450, tz - 100) < 1650 && groundHeightAt(tx, tz) < 18) continue;
    if (isPhuongMaiSandDune(tx, tz) && groundHeightAt(tx, tz) < 35) continue;
    if (!isSafeDryTerrain(tx, tz, 22)) continue;

    const ty = groundHeightAt(tx, tz);
    if (ty < SEA_LEVEL + 2.5 || ty > 350) continue;

    const s = 0.88 + ((attempts * 19) % 75) / 100;
    dummy.position.set(tx, ty - 0.35, tz);
    dummy.scale.set(s, s * (0.9 + ((attempts * 11) % 32) / 100), s);
    dummy.rotation.y = (attempts * 1.37) % (Math.PI * 2);
    dummy.updateMatrix();

    leafTrunks.setMatrixAt(placedLeaf, dummy.matrix);
    leafCrowns.setMatrixAt(placedLeaf, dummy.matrix);
    _col.setHSL(0.28 + ((attempts % 7) - 3) * 0.015, 0.58, 0.27 + (attempts % 5) * 0.032);
    leafCrowns.setColorAt(placedLeaf, _col);
    placedLeaf++;
  }
  leafTrunks.count = placedLeaf;
  leafCrowns.count = placedLeaf;
  leafTrunks.instanceMatrix.needsUpdate = true;
  leafCrowns.instanceMatrix.needsUpdate = true;
  if (leafCrowns.instanceColor) leafCrowns.instanceColor.needsUpdate = true;
  leafTrunks.computeBoundingSphere();
  leafCrowns.computeBoundingSphere();
  scene.add(leafTrunks, leafCrowns);

  // =========================================================================
  // 4. QUY NHON HERO LANDMARKS & URBAN DISTRICTS
  // =========================================================================
  const quynhonScenery = createQuyNhonLandmarksAndCity(
    scene,
    track,
    maxAnisotropy,
    isNearRoadOrAirport
  );

  // =========================================================================
  // 5. COASTAL NAVIGATION BEACONS (Mũi Tấn, Hải Minh, Ghềnh Ráng)
  // =========================================================================
  const lhBaseGeo = track(new THREE.CylinderGeometry(2.6, 3.6, 15, 10));
  const lhBaseMat = track(new THREE.MeshLambertMaterial({ color: 0xf8fafc }));
  const lhBandGeo = track(new THREE.CylinderGeometry(2.85, 3.25, 4.4, 10));
  const lhBeaconGeo = track(new THREE.SphereGeometry(1.9, 10, 8));
  const lhCapGeo = track(new THREE.ConeGeometry(2.6, 2.4, 10));

  const muiTan = geoToWorld(13.7662, 109.2468);
  const haiMinh = geoToWorld(13.765, 109.259);
  const ghenhRang = geoToWorld(13.747, 109.2225);
  const lighthouseCoords: Vec2[] = [
    [muiTan.x, muiTan.z],
    [haiMinh.x, haiMinh.z],
    [ghenhRang.x, ghenhRang.z],
  ];

  for (const [lx, lz] of lighthouseCoords) {
    const ly = Math.max(SEA_LEVEL + 1.5, groundHeightAt(lx, lz));
    const lhGroup = new THREE.Group();
    lhGroup.position.set(lx, ly - 0.4, lz);
    const lhBase = new THREE.Mesh(lhBaseGeo, lhBaseMat);
    lhBase.position.y = 7.5;
    const lhBand = new THREE.Mesh(lhBandGeo, stripeMat);
    lhBand.position.y = 8.8;
    const beaconMat = track(new THREE.MeshBasicMaterial({ color: 0xfef08a }));
    const beacon = new THREE.Mesh(lhBeaconGeo, beaconMat);
    beacon.position.y = 16.5;
    const lhCap = new THREE.Mesh(lhCapGeo, stripeMat);
    lhCap.position.y = 18.8;
    lhGroup.add(lhBase, lhBand, beacon, lhCap);
    scene.add(lhGroup);
    lighthouseBeacons.push(beacon);
  }

  const update = (
    aircraftPos: THREE.Vector3,
    windDirectionDeg: number,
    windSpeedKts: number,
    elapsedTime: number
  ) => {
    for (let i = 0; i < radarDishes.length; i++) {
      radarDishes[i].rotation.y = elapsedTime * 1.4 + i * 0.7;
    }

    quynhonScenery.update(elapsedTime);

    const pulse = 0.65 + 0.35 * Math.sin(elapsedTime * 3.2);
    for (let i = 0; i < lighthouseBeacons.length; i++) {
      (lighthouseBeacons[i].material as THREE.MeshBasicMaterial).color.setRGB(
        1.0,
        0.94 * pulse + 0.06,
        0.5 * pulse
      );
    }

    const windRad = THREE.MathUtils.degToRad(windDirectionDeg);
    const windFill = THREE.MathUtils.clamp(windSpeedKts / 22, 0.15, 1.0);
    const sockDroop = THREE.MathUtils.lerp(0.85, 0.05, windFill);
    for (let i = 0; i < windsockPivots.length; i++) {
      const ws = windsockPivots[i];
      const parentYaw = ws.parent ? ws.parent.rotation.y : 0;
      ws.rotation.y = Math.PI - windRad - parentYaw;
      ws.rotation.x = sockDroop;
    }

    const nearest = findNearestAirfield(aircraftPos.x, aircraftPos.z);
    for (let r = 0; r < papiRigs.length; r++) {
      const rig = papiRigs[r];
      if (rig.airfield.id !== nearest.airfield.id && papiRigs.length > 1) continue;
      const dx = aircraftPos.x - rig.touchdownWorld.x;
      const dz = aircraftPos.z - rig.touchdownWorld.z;
      const distAlongApproach = Math.max(
        20,
        -(dx * rig.approachDirWorld.x + dz * rig.approachDirWorld.z)
      );
      const glideAngleDeg = THREE.MathUtils.radToDeg(
        Math.atan2(aircraftPos.y - rig.touchdownWorld.y, distAlongApproach)
      );
      const whiteCount =
        glideAngleDeg > 3.8
          ? 4
          : glideAngleDeg > 3.25
          ? 3
          : glideAngleDeg > 2.75
          ? 2
          : glideAngleDeg > 2.2
          ? 1
          : 0;
      for (let i = 0; i < 4; i++) {
        (rig.bulbs[i].material as THREE.MeshBasicMaterial).color.setHex(
          i < whiteCount ? 0xf8fafc : 0xef4444
        );
      }
    }
  };

  return {
    radarDishes,
    windsockPivots,
    papiRigs,
    lighthouseBeacons,
    update,
  };
}
