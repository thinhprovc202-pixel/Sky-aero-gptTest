import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import type { AeroTelemetry, AircraftPhysicsState } from './types';
import type { ForceVectorSnapshot } from './aerodynamics';
import { groundHeightAt } from './terrainMath';

export interface HelicopterVisualRig {
  root: THREE.Group;
  vectorsGroup: THREE.Group;
  update: (
    state: AircraftPhysicsState,
    telemetry: AeroTelemetry,
    vectors: ForceVectorSnapshot,
    showVectors: boolean,
    elapsedTime: number
  ) => void;
  setCockpitView: (isCockpit: boolean) => void;
  exportCurrentModelAsGlb: () => Promise<Blob>;
  dispose: () => void;
}

function createHelicopterLiveryTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  // Clean rescue/medical aviation white-navy livery matching Quy Nhon Medical Hub
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 512, 256);

  // Navy lower hull band
  ctx.fillStyle = '#0f2942';
  ctx.fillRect(0, 178, 512, 78);

  // Rescue orange-amber cheatline
  ctx.fillStyle = '#f59e0b';
  ctx.fillRect(0, 158, 512, 16);

  // Red medical cross rescue emblem
  ctx.fillStyle = '#dc2626';
  ctx.fillRect(210, 82, 18, 54);
  ctx.fillRect(192, 100, 54, 18);

  // Subtle panel rivets & doors
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.22)';
  ctx.lineWidth = 2;
  ctx.strokeRect(115, 64, 72, 92);
  ctx.strokeRect(290, 64, 90, 92);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createCockpitDashboardTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#0b1220';
  ctx.fillRect(0, 0, 512, 256);

  // Left Primary Flight Display (Artificial Horizon)
  ctx.fillStyle = '#0f172a';
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 4;
  ctx.fillRect(28, 28, 196, 176);
  ctx.strokeRect(28, 28, 196, 176);

  ctx.fillStyle = '#0284c7';
  ctx.fillRect(42, 42, 168, 74);
  ctx.fillStyle = '#78350f';
  ctx.fillRect(42, 116, 168, 74);
  ctx.strokeStyle = '#f8fafc';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(52, 116);
  ctx.lineTo(200, 116);
  ctx.stroke();

  // Center Engine/Rotor & Torque Gauge
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(244, 28, 120, 176);
  ctx.strokeRect(244, 28, 120, 176);
  ctx.fillStyle = '#10b981';
  ctx.font = 'bold 20px monospace';
  ctx.fillText('RPM 100%', 256, 72);
  ctx.fillStyle = '#38bdf8';
  ctx.fillText('TRQ  78%', 256, 114);
  ctx.fillStyle = '#f59e0b';
  ctx.fillText('SAR-QN1', 256, 162);

  // Right Navigation / Map Display
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(382, 28, 102, 176);
  ctx.strokeRect(382, 28, 102, 176);
  ctx.strokeStyle = '#22c55e';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(433, 116, 34, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#facc15';
  ctx.fillRect(431, 90, 4, 26);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

export function createHelicopterVisualRig(
  isSoftwareGl: boolean,
  maxAnisotropy: number
): HelicopterVisualRig {
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  // Root pivot grounded cleanly at bottom of landing skids (y = 0)
  const root = new THREE.Group();
  root.name = 'Helicopter_Grounded_Root';

  const liveryTex = track(createHelicopterLiveryTexture(maxAnisotropy));
  const dashTex = track(createCockpitDashboardTexture(maxAnisotropy));

  const hullMat = track(
    new THREE.MeshStandardMaterial({
      map: liveryTex,
      roughness: 0.36,
      metalness: 0.25,
    })
  );
  const navyMetalMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x0f2942,
      roughness: 0.4,
      metalness: 0.45,
    })
  );
  const darkMetalMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.45,
      metalness: 0.72,
    })
  );
  const amberAccentMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      roughness: 0.38,
      metalness: 0.25,
    })
  );
  const glassMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xbae6fd,
      transparent: true,
      opacity: 0.38,
      roughness: 0.08,
      metalness: 0.1,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  const bladeMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.42,
      metalness: 0.55,
    })
  );
  const bladeTipMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      roughness: 0.35,
      metalness: 0.15,
    })
  );
  const blurDiscMat = track(
    new THREE.MeshBasicMaterial({
      color: 0xe2e8f0,
      transparent: true,
      opacity: 0.0,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  const dashMat = track(
    new THREE.MeshBasicMaterial({
      map: dashTex,
    })
  );

  // 1. Landing Skids (Bottom sits precisely at y = 0.0)
  const skidsGroup = new THREE.Group();
  const skidTubeGeo = track(new THREE.CylinderGeometry(0.055, 0.055, 4.3, 10));
  skidTubeGeo.rotateX(Math.PI / 2);
  const skidTipGeo = track(new THREE.CylinderGeometry(0.055, 0.055, 0.55, 10));
  const strutGeo = track(new THREE.CylinderGeometry(0.042, 0.048, 0.72, 8));

  for (const sx of [-0.95, 0.95]) {
    const runner = new THREE.Mesh(skidTubeGeo, darkMetalMat);
    runner.position.set(sx, 0.055, -0.1);
    runner.castShadow = !isSoftwareGl;
    skidsGroup.add(runner);

    // Upturned front skid toe
    const toe = new THREE.Mesh(skidTipGeo, darkMetalMat);
    toe.position.set(sx, 0.21, -2.4);
    toe.rotation.x = THREE.MathUtils.degToRad(56);
    skidsGroup.add(toe);

    // Front & rear angled support struts connecting skids to fuselage belly (y ~ 0.65)
    for (const sz of [-1.15, 0.85]) {
      const strut = new THREE.Mesh(strutGeo, darkMetalMat);
      strut.position.set(sx * 0.82, 0.38, sz);
      strut.rotation.z = sx > 0 ? 0.36 : -0.36;
      skidsGroup.add(strut);
    }
  }
  root.add(skidsGroup);

  // 2. Main Fuselage & Glazed Cockpit Pod (nose points -Z)
  const fuselageGroup = new THREE.Group();
  root.add(fuselageGroup);

  // Main cabin body (center belly at y = 1.25)
  const cabinBox = new THREE.Mesh(track(new THREE.BoxGeometry(1.62, 1.32, 2.95)), hullMat);
  cabinBox.position.set(0, 1.32, -0.15);
  cabinBox.castShadow = !isSoftwareGl;
  cabinBox.receiveShadow = true;
  fuselageGroup.add(cabinBox);

  // Aerodynamic upper turbine & gearbox fairing
  const turbineCowling = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.56, 0.74, 2.45, 14)),
    hullMat
  );
  turbineCowling.rotation.x = Math.PI / 2;
  turbineCowling.position.set(0, 2.1, 0.15);
  turbineCowling.castShadow = !isSoftwareGl;
  fuselageGroup.add(turbineCowling);

  // Twin Jet Turbine Exhaust Nozzles
  const exhaustGeo = track(new THREE.CylinderGeometry(0.16, 0.2, 0.65, 12));
  exhaustGeo.rotateX(Math.PI / 2);
  for (const ex of [-0.36, 0.36]) {
    const exhaust = new THREE.Mesh(exhaustGeo, darkMetalMat);
    exhaust.position.set(ex, 2.08, 1.45);
    fuselageGroup.add(exhaust);
  }

  // Forward Nose Chin Cone (low profile so Cockpit Camera sees cleanly forward & down)
  const noseChin = new THREE.Mesh(track(new THREE.SphereGeometry(0.84, 16, 12)), navyMetalMat);
  noseChin.scale.set(0.95, 0.56, 1.28);
  noseChin.position.set(0, 0.96, -1.78);
  noseChin.castShadow = !isSoftwareGl;
  fuselageGroup.add(noseChin);

  // Exterior Cockpit Canopy Shell (hidden when in First-Person Cockpit camera so view stays crystal clear)
  const exteriorCanopyGroup = new THREE.Group();
  const upperCanopyGlass = new THREE.Mesh(
    track(new THREE.SphereGeometry(0.86, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.52)),
    glassMat
  );
  upperCanopyGlass.scale.set(0.92, 0.78, 1.32);
  upperCanopyGlass.rotation.x = THREE.MathUtils.degToRad(-24);
  upperCanopyGlass.position.set(0, 1.34, -1.42);
  exteriorCanopyGroup.add(upperCanopyGlass);

  // Canopy structural center & side pillars
  for (const px of [-0.54, 0.54]) {
    const pillar = new THREE.Mesh(track(new THREE.BoxGeometry(0.06, 0.9, 0.08)), navyMetalMat);
    pillar.position.set(px, 1.56, -1.72);
    pillar.rotation.x = THREE.MathUtils.degToRad(34);
    exteriorCanopyGroup.add(pillar);
  }
  fuselageGroup.add(exteriorCanopyGroup);

  // Cockpit Interior Console & Cyclic Stick (always visible, prominent in Cockpit View)
  const cockpitInterior = new THREE.Group();
  const dashHood = new THREE.Mesh(track(new THREE.BoxGeometry(1.18, 0.28, 0.45)), darkMetalMat);
  dashHood.position.set(0, 1.15, -1.52);
  dashHood.rotation.x = THREE.MathUtils.degToRad(14);
  cockpitInterior.add(dashHood);

  const dashScreen = new THREE.Mesh(track(new THREE.PlaneGeometry(1.06, 0.24)), dashMat);
  dashScreen.position.set(0, 1.17, -1.29);
  dashScreen.rotation.x = THREE.MathUtils.degToRad(-22);
  cockpitInterior.add(dashScreen);

  const cyclicStick = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.025, 0.032, 0.42, 8)),
    darkMetalMat
  );
  cyclicStick.position.set(0, 0.96, -1.16);
  cyclicStick.rotation.x = 0.16;
  cockpitInterior.add(cyclicStick);

  // Pilot & Co-Pilot seat backs behind cockpit eye
  for (const sx of [-0.34, 0.34]) {
    const seat = new THREE.Mesh(track(new THREE.BoxGeometry(0.42, 0.72, 0.12)), darkMetalMat);
    seat.position.set(sx, 1.24, -0.45);
    cockpitInterior.add(seat);
  }
  fuselageGroup.add(cockpitInterior);

  // 3. Tapered Tail Boom, Stabilizers & Tail Rotor (+Z aft)
  const tailBoom = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.17, 0.38, 4.15, 12)),
    hullMat
  );
  tailBoom.rotation.x = Math.PI / 2;
  tailBoom.position.set(0, 1.58, 3.25);
  tailBoom.castShadow = !isSoftwareGl;
  fuselageGroup.add(tailBoom);

  // Horizontal Tailplane Stabilizer Fins
  const hStab = new THREE.Mesh(track(new THREE.BoxGeometry(2.1, 0.07, 0.46)), amberAccentMat);
  hStab.position.set(0, 1.56, 3.95);
  fuselageGroup.add(hStab);

  // Swept Vertical Tail Fin + Tail Skid Bumper
  const vFin = new THREE.Mesh(track(new THREE.BoxGeometry(0.12, 1.15, 0.72)), navyMetalMat);
  vFin.position.set(0, 1.98, 5.08);
  vFin.rotation.x = THREE.MathUtils.degToRad(-22);
  fuselageGroup.add(vFin);

  const tailTipStripe = new THREE.Mesh(track(new THREE.BoxGeometry(0.14, 0.24, 0.62)), amberAccentMat);
  tailTipStripe.position.set(0, 2.42, 5.24);
  tailTipStripe.rotation.x = THREE.MathUtils.degToRad(-22);
  fuselageGroup.add(tailTipStripe);

  // Tail Rotor Assembly
  const tailRotorHub = new THREE.Group();
  tailRotorHub.position.set(-0.22, 1.96, 5.15);
  const trMast = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.06, 0.07, 0.24, 8)),
    darkMetalMat
  );
  trMast.rotation.z = Math.PI / 2;
  tailRotorHub.add(trMast);

  const trBladeGeo = track(new THREE.BoxGeometry(0.03, 1.32, 0.12));
  const trBlade1 = new THREE.Mesh(trBladeGeo, bladeMat);
  const trBlade2 = new THREE.Mesh(trBladeGeo, bladeMat);
  trBlade2.rotation.x = Math.PI / 2;
  tailRotorHub.add(trBlade1, trBlade2);
  fuselageGroup.add(tailRotorHub);

  // 4. Main Rotor Hub, 4 Swept Composite Blades & Spinning Blur Disc
  const mainRotorMast = new THREE.Mesh(
    track(new THREE.CylinderGeometry(0.11, 0.14, 0.48, 12)),
    darkMetalMat
  );
  mainRotorMast.position.set(0, 2.52, 0.05);
  fuselageGroup.add(mainRotorMast);

  const mainRotorHub = new THREE.Group();
  mainRotorHub.position.set(0, 2.74, 0.05);
  const hubCap = new THREE.Mesh(track(new THREE.CylinderGeometry(0.24, 0.26, 0.14, 12)), darkMetalMat);
  mainRotorHub.add(hubCap);

  const bladeLen = 4.65;
  const bladeBodyGeo = track(new THREE.BoxGeometry(bladeLen, 0.035, 0.26));
  const bladeTipGeo = track(new THREE.BoxGeometry(0.45, 0.038, 0.27));
  for (let b = 0; b < 4; b++) {
    const bladePivot = new THREE.Group();
    bladePivot.rotation.y = (b * Math.PI) / 2;
    const bladeMesh = new THREE.Mesh(bladeBodyGeo, bladeMat);
    bladeMesh.position.set(bladeLen * 0.5 + 0.18, 0, 0);
    bladeMesh.rotation.x = 0.09; // subtle collective pitch visual angle
    const tipMesh = new THREE.Mesh(bladeTipGeo, bladeTipMat);
    tipMesh.position.set(bladeLen + 0.35, 0, 0);
    tipMesh.rotation.x = 0.09;
    bladePivot.add(bladeMesh, tipMesh);
    mainRotorHub.add(bladePivot);
  }

  const rotorBlurDisc = new THREE.Mesh(track(new THREE.RingGeometry(0.65, 5.05, 36)), blurDiscMat);
  rotorBlurDisc.rotation.x = -Math.PI / 2;
  rotorBlurDisc.position.y = 0.03;
  mainRotorHub.add(rotorBlurDisc);

  fuselageGroup.add(mainRotorHub);

  // 5. Navigation Strobe Lights (Port Red, Starboard Green, Tail Beacon)
  const navRedMat = track(new THREE.MeshBasicMaterial({ color: 0xef4444 }));
  const navGreenMat = track(new THREE.MeshBasicMaterial({ color: 0x22c55e }));
  const strobeWhiteMat = track(new THREE.MeshBasicMaterial({ color: 0xf8fafc }));
  const navGeo = track(new THREE.SphereGeometry(0.085, 8, 6));

  const portNav = new THREE.Mesh(navGeo, navRedMat);
  portNav.position.set(-0.88, 1.32, -0.65);
  const stbdNav = new THREE.Mesh(navGeo, navGreenMat);
  stbdNav.position.set(0.88, 1.32, -0.65);
  const tailStrobe = new THREE.Mesh(navGeo, strobeWhiteMat);
  tailStrobe.position.set(0, 2.58, 5.26);
  fuselageGroup.add(portNav, stbdNav, tailStrobe);

  // 6. Ground Downwash Dust Ring & 3D Force Vectors Group (World space)
  const vectorsGroup = new THREE.Group();
  const downwashMat = track(
    new THREE.MeshBasicMaterial({
      color: 0xe2e8f0,
      transparent: true,
      opacity: 0.0,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  const downwashRing = new THREE.Mesh(track(new THREE.RingGeometry(2.6, 5.6, 28)), downwashMat);
  downwashRing.rotation.x = -Math.PI / 2;
  vectorsGroup.add(downwashRing);

  const makeArrow = (color: number) => {
    const arrow = new THREE.ArrowHelper(
      new THREE.Vector3(0, 1, 0),
      new THREE.Vector3(),
      1,
      color,
      0.7,
      0.32
    );
    vectorsGroup.add(arrow);
    return arrow;
  };
  const liftArrow = makeArrow(0x22c55e);
  const thrustArrow = makeArrow(0x38bdf8);
  const dragArrow = makeArrow(0xf97316);
  const weightArrow = makeArrow(0xef4444);

  const _tmpDir = new THREE.Vector3();

  const update = (
    state: AircraftPhysicsState,
    telemetry: AeroTelemetry,
    vectors: ForceVectorSnapshot,
    showVectors: boolean,
    elapsedTime: number
  ) => {
    root.position.copy(state.position);
    root.quaternion.copy(state.quaternion);

    mainRotorHub.rotation.y = state.propAngle;
    tailRotorHub.rotation.x = state.tailRotorAngle;

    const rpmNorm = state.rotorRpm;
    blurDiscMat.opacity = THREE.MathUtils.clamp((rpmNorm - 0.35) * 0.42, 0, 0.28);

    // Subtle control stick visual feedback inside cockpit
    cyclicStick.rotation.x = 0.16 + state.smoothElevator * 0.22;
    cyclicStick.rotation.z = -state.smoothAileron * 0.22;

    // Navigation strobe blink
    const strobe = (elapsedTime * 1.8) % 1 < 0.16;
    strobeWhiteMat.color.setHex(strobe ? 0xffffff : 0x64748b);

    // Ground downwash ring near terrain/water when rotor spinning
    const gH = groundHeightAt(state.position.x, state.position.z);
    const agl = Math.max(0, state.position.y - gH);
    if (agl < 18 && rpmNorm > 0.45 && !state.crashed) {
      downwashRing.visible = true;
      downwashRing.position.set(state.position.x, gH + 0.18, state.position.z);
      const pulse = 0.92 + 0.12 * Math.sin(elapsedTime * 14);
      downwashRing.scale.setScalar(pulse * (0.85 + agl * 0.03));
      downwashMat.opacity = (1 - agl / 18) * rpmNorm * 0.24;
    } else {
      downwashRing.visible = false;
    }

    const origin = state.position.clone().add(new THREE.Vector3(0, 1.4, 0));
    const vecScale = 0.00032;
    const applyVec = (arrow: THREE.ArrowHelper, v: THREE.Vector3) => {
      const mag = v.length();
      if (!showVectors || mag < 150) {
        arrow.visible = false;
        return;
      }
      arrow.visible = true;
      arrow.position.copy(origin);
      _tmpDir.copy(v).divideScalar(mag);
      arrow.setDirection(_tmpDir);
      const len = THREE.MathUtils.clamp(mag * vecScale, 0.9, 6.5);
      arrow.setLength(len, Math.min(0.75, len * 0.25), 0.32);
    };

    applyVec(liftArrow, vectors.liftWorld);
    applyVec(thrustArrow, vectors.thrustWorld);
    applyVec(dragArrow, vectors.dragWorld);
    applyVec(weightArrow, vectors.weightWorld);
    void telemetry;
  };

  const setCockpitView = (isCockpit: boolean) => {
    exteriorCanopyGroup.visible = !isCockpit;
    mainRotorHub.visible = !isCockpit;
  };

  const exportCurrentModelAsGlb = () => {
    return new Promise<Blob>((resolve, reject) => {
      const exporter = new GLTFExporter();
      const prevVis = exteriorCanopyGroup.visible;
      const prevRotorVis = mainRotorHub.visible;
      exteriorCanopyGroup.visible = true;
      mainRotorHub.visible = true;
      exporter.parse(
        root,
        (result) => {
          exteriorCanopyGroup.visible = prevVis;
          mainRotorHub.visible = prevRotorVis;
          if (result instanceof ArrayBuffer) {
            resolve(new Blob([result], { type: 'model/gltf-binary' }));
          } else {
            resolve(new Blob([JSON.stringify(result)], { type: 'application/json' }));
          }
        },
        (err) => {
          exteriorCanopyGroup.visible = prevVis;
          mainRotorHub.visible = prevRotorVis;
          reject(err);
        },
        { binary: true }
      );
    });
  };

  const dispose = () => {
    for (let i = 0; i < disposables.length; i++) {
      disposables[i].dispose();
    }
  };

  return {
    root,
    vectorsGroup,
    update,
    setCockpitView,
    exportCurrentModelAsGlb,
    dispose,
  };
}
