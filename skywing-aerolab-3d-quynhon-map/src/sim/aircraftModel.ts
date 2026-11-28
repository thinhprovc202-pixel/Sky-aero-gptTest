import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OBJLoader } from 'three/addons/loaders/OBJLoader.js';
import { ThreeMFLoader } from 'three/addons/loaders/3MFLoader.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import type { ForceVectorSnapshot } from './aerodynamics';
import { createBf109Model } from './bf109Model';
import type {
  AeroTelemetry,
  AircraftPhysicsState,
  AircraftPresetId,
  CamoSchemeId,
} from './types';

export interface CustomModelLoadResult {
  name: string;
  meshCount: number;
}

export interface AircraftVisualRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  propGroup: THREE.Group;
  propBlurDisc: THREE.Mesh;
  leftAileron: THREE.Group;
  rightAileron: THREE.Group;
  leftFlap: THREE.Group;
  rightFlap: THREE.Group;
  elevatorGroup: THREE.Group;
  rudderGroup: THREE.Group;
  noseGearGroup: THREE.Group;
  leftGearGroup: THREE.Group;
  rightGearGroup: THREE.Group;
  wheels: THREE.Mesh[];
  strobeMesh: THREE.Mesh;
  // 3D Force Vector Arrows (in world space, attached to scene)
  vectorsGroup: THREE.Group;
  liftArrow: THREE.ArrowHelper;
  dragArrow: THREE.ArrowHelper;
  thrustArrow: THREE.ArrowHelper;
  weightArrow: THREE.ArrowHelper;
  // Dynamic Wingtip Vortex Trails (in world space, attached to scene)
  vortexGroup: THREE.Group;
  loadCustomModelFromFile: (file: File, yawDeg?: number) => Promise<CustomModelLoadResult>;
  setCustomYawOffset: (yawDeg: number) => void;
  setAircraftPreset: (preset: AircraftPresetId) => void;
  setCamoScheme: (scheme: CamoSchemeId) => void;
  setCockpitView: (active: boolean) => void;
  exportCurrentModelAsGlb: () => Promise<Blob>;
  resetToDefaultModel: () => void;
  update: (
    state: AircraftPhysicsState,
    telemetry: AeroTelemetry,
    vectors: ForceVectorSnapshot,
    showVectors: boolean,
    showVortexTrails: boolean,
    elapsedTime: number,
    dt: number
  ) => void;
  dispose: () => void;
}

function createWingLiveryTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#f1f5f9';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle composite panel seams
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.14)';
  ctx.lineWidth = 2;
  for (let i = 64; i < 512; i += 64) {
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(512, i);
    ctx.stroke();
  }

  // Aerospace racing accent stripes (cobalt + signal orange)
  ctx.fillStyle = '#0284c7';
  ctx.fillRect(0, 320, 512, 48);
  ctx.fillStyle = '#f97316';
  ctx.fillRect(0, 376, 512, 18);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  return tex;
}

function createPropBlurTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  const cx = 128;
  const cy = 128;

  const grad = ctx.createRadialGradient(cx, cy, 12, cx, cy, 124);
  grad.addColorStop(0, 'rgba(30, 41, 59, 0.0)');
  grad.addColorStop(0.25, 'rgba(148, 163, 184, 0.22)');
  grad.addColorStop(0.75, 'rgba(203, 213, 225, 0.18)');
  grad.addColorStop(0.92, 'rgba(245, 158, 11, 0.35)');
  grad.addColorStop(1, 'rgba(245, 158, 11, 0.0)');

  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(cx, cy, 124, 0, Math.PI * 2);
  ctx.fill();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Builds a cambered NACA-inspired airfoil shape for realistic ExtrudeGeometry wings.
 */
function createAirfoilShape(chord: number, thickness: number): THREE.Shape {
  const s = new THREE.Shape();
  // Leading edge at +chord*0.35 (pointing -Z when rotated), trailing edge at -chord*0.65
  const le = chord * 0.35;
  const te = -chord * 0.65;
  s.moveTo(le, 0);
  s.bezierCurveTo(le, thickness * 0.9, chord * 0.05, thickness, te, 0.01);
  s.lineTo(te, -0.01);
  s.bezierCurveTo(chord * 0.05, -thickness * 0.35, le, -thickness * 0.4, le, 0);
  return s;
}

export function createAircraftVisualRig(
  isSoftwareGl: boolean,
  maxAnisotropy: number
): AircraftVisualRig {
  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  const proceduralGroup = new THREE.Group();
  const bf109Rig = createBf109Model(isSoftwareGl, maxAnisotropy, 'forest_splinter');
  const customContainer = new THREE.Group();
  const customRotateGroup = new THREE.Group();

  // Default to Bf 109 Camo 3D design so the user sees it immediately
  let activePreset: AircraftPresetId = 'bf109';
  proceduralGroup.visible = false;
  bf109Rig.group.visible = true;
  customContainer.visible = false;
  customContainer.add(customRotateGroup);
  bodyGroup.add(proceduralGroup);
  bodyGroup.add(bf109Rig.group);
  bodyGroup.add(customContainer);
  root.add(bodyGroup);

  // Materials (varied roughness & metalness >= 0.25 contrast between adjacent parts)
  const liveryTex = track(createWingLiveryTexture(maxAnisotropy));
  const compositeWhiteMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xf8fafc,
      map: liveryTex,
      roughness: 0.28,
      metalness: 0.08,
      clearcoat: 0.85,
      clearcoatRoughness: 0.14,
    })
  );
  const accentBlueMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x0369a1,
      roughness: 0.32,
      metalness: 0.25,
      clearcoat: 0.7,
    })
  );
  const accentOrangeMat = track(
    new THREE.MeshStandardMaterial({
      color: 0xf97316,
      roughness: 0.38,
      metalness: 0.12,
    })
  );
  const darkMetalMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      roughness: 0.45,
      metalness: 0.82,
    })
  );
  const chromeMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0xe2e8f0,
      roughness: 0.12,
      metalness: 0.96,
      anisotropy: 0.7,
    })
  );
  const tireMat = track(
    new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.88,
      metalness: 0.04,
    })
  );
  const canopyMat = track(
    new THREE.MeshPhysicalMaterial({
      color: 0x7dd3fc,
      roughness: 0.06,
      metalness: 0.05,
      transmission: isSoftwareGl ? 0 : 0.82,
      transparent: true,
      opacity: isSoftwareGl ? 0.42 : 1.0,
      ior: 1.5,
      thickness: 0.35,
      clearcoat: 1.0,
      depthWrite: false,
    })
  );

  // 1. Primary Silhouette: Tapered Lathe Fuselage along Z (-Z nose, +Z tail)
  const fuseProfile = [
    new THREE.Vector2(0.0, -3.25),
    new THREE.Vector2(0.32, -3.1),
    new THREE.Vector2(0.56, -2.4),
    new THREE.Vector2(0.64, -1.2),
    new THREE.Vector2(0.62, 0.2),
    new THREE.Vector2(0.46, 1.8),
    new THREE.Vector2(0.24, 3.6),
    new THREE.Vector2(0.11, 4.45),
    new THREE.Vector2(0.0, 4.55),
  ];
  const fuseGeo = track(new THREE.LatheGeometry(fuseProfile, 28));
  fuseGeo.rotateX(Math.PI / 2); // Align lathe Y-axis onto Z-axis
  fuseGeo.scale(0.86, 1.05, 1.0);
  const fuseMesh = new THREE.Mesh(fuseGeo, compositeWhiteMat);
  fuseMesh.castShadow = true;
  fuseMesh.receiveShadow = true;
  proceduralGroup.add(fuseMesh);

  // Engine Cowling Ring & Intake
  const cowlGeo = track(new THREE.CylinderGeometry(0.34, 0.48, 0.55, 24));
  cowlGeo.rotateX(Math.PI / 2);
  const cowlMesh = new THREE.Mesh(cowlGeo, darkMetalMat);
  cowlMesh.position.set(0, -0.02, -3.12);
  cowlMesh.castShadow = true;
  proceduralGroup.add(cowlMesh);

  // Cockpit Interior & Pilot Seat (visible through bubble canopy)
  const seatGeo = track(new THREE.BoxGeometry(0.46, 0.52, 0.48));
  const seatMesh = new THREE.Mesh(seatGeo, darkMetalMat);
  seatMesh.position.set(0, 0.48, -0.25);
  proceduralGroup.add(seatMesh);

  const pilotHeadGeo = track(new THREE.SphereGeometry(0.17, 16, 14));
  const pilotHelmetMat = track(
    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.3, metalness: 0.2 })
  );
  const pilotHead = new THREE.Mesh(pilotHeadGeo, pilotHelmetMat);
  pilotHead.position.set(0, 0.86, -0.22);
  proceduralGroup.add(pilotHead);

  // 2. Optical Bubble Canopy
  const canopyGeo = track(new THREE.SphereGeometry(0.54, 24, 18, 0, Math.PI * 2, 0, Math.PI * 0.58));
  canopyGeo.scale(0.85, 0.92, 2.45);
  const canopyMesh = new THREE.Mesh(canopyGeo, canopyMat);
  canopyMesh.position.set(0, 0.44, -0.25);
  canopyMesh.renderOrder = 4;
  proceduralGroup.add(canopyMesh);

  // Canopy Frame Arch
  const archGeo = track(new THREE.TorusGeometry(0.47, 0.032, 8, 24, Math.PI));
  const archMesh = new THREE.Mesh(archGeo, darkMetalMat);
  archMesh.position.set(0, 0.46, -0.82);
  proceduralGroup.add(archMesh);

  // 3. Spinner & 3-Blade Propeller + Motion Blur Disc
  const propGroup = new THREE.Group();
  propGroup.position.set(0, 0, -3.45);
  proceduralGroup.add(propGroup);

  const spinnerGeo = track(new THREE.ConeGeometry(0.24, 0.52, 20));
  spinnerGeo.rotateX(-Math.PI / 2);
  const spinnerMesh = new THREE.Mesh(spinnerGeo, chromeMat);
  spinnerMesh.position.set(0, 0, -0.18);
  spinnerMesh.castShadow = true;
  propGroup.add(spinnerMesh);

  const bladeGeo = track(new THREE.BoxGeometry(0.14, 1.02, 0.03));
  for (let i = 0; i < 3; i++) {
    const bladeHolder = new THREE.Group();
    bladeHolder.rotation.z = (i * Math.PI * 2) / 3;
    const blade = new THREE.Mesh(bladeGeo, darkMetalMat);
    blade.position.y = 0.54;
    blade.rotation.y = 0.35; // Pitch angle
    blade.castShadow = true;
    bladeHolder.add(blade);

    const tip = new THREE.Mesh(track(new THREE.BoxGeometry(0.14, 0.14, 0.032)), accentOrangeMat);
    tip.position.y = 0.98;
    tip.rotation.y = 0.35;
    bladeHolder.add(tip);
    propGroup.add(bladeHolder);
  }

  const propBlurTex = track(createPropBlurTexture());
  const propBlurMat = track(
    new THREE.MeshBasicMaterial({
      map: propBlurTex,
      transparent: true,
      opacity: 0.0,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  const propBlurDisc = new THREE.Mesh(track(new THREE.CircleGeometry(1.08, 32)), propBlurMat);
  propBlurDisc.position.set(0, 0, -0.02);
  propGroup.add(propBlurDisc);

  // 4. Main Cambered Airfoil Wings (Port & Starboard with 3 deg dihedral)
  const wingShape = createAirfoilShape(1.42, 0.14);
  const wingGeo = track(
    new THREE.ExtrudeGeometry(wingShape, {
      depth: 4.55,
      bevelEnabled: true,
      bevelSegments: 2,
      steps: 1,
      bevelSize: 0.015,
      bevelThickness: 0.015,
    })
  );
  // Extrude runs along +Z. Rotate +PI/2 around Y so chord X aligns to -Z (forward) and span Z aligns to +X!
  wingGeo.rotateY(Math.PI / 2);

  // Right Wing (+X)
  const rightWingGroup = new THREE.Group();
  rightWingGroup.position.set(0.42, -0.08, 0.1);
  rightWingGroup.rotation.z = THREE.MathUtils.degToRad(3.0); // Positive dihedral
  proceduralGroup.add(rightWingGroup);

  const rightWingMesh = new THREE.Mesh(wingGeo, compositeWhiteMat);
  rightWingMesh.castShadow = true;
  rightWingMesh.receiveShadow = true;
  rightWingGroup.add(rightWingMesh);

  // Left Wing (-X)
  const leftWingGroup = new THREE.Group();
  leftWingGroup.position.set(-0.42, -0.08, 0.1);
  leftWingGroup.rotation.z = THREE.MathUtils.degToRad(-3.0);
  proceduralGroup.add(leftWingGroup);

  const leftWingGeo = wingGeo.clone();
  leftWingGeo.scale(-1, 1, 1);
  track(leftWingGeo);
  const leftWingMesh = new THREE.Mesh(leftWingGeo, compositeWhiteMat);
  leftWingMesh.castShadow = true;
  leftWingMesh.receiveShadow = true;
  leftWingGroup.add(leftWingMesh);

  // Wingtips & Navigation Lights (Port Red, Starboard Green)
  const wingtipGeo = track(new THREE.BoxGeometry(0.14, 0.28, 0.95));
  const rightTip = new THREE.Mesh(wingtipGeo, accentOrangeMat);
  rightTip.position.set(4.58, 0.11, 0.16);
  rightTip.rotation.z = -0.35;
  rightWingGroup.add(rightTip);

  const leftTip = new THREE.Mesh(wingtipGeo, accentOrangeMat);
  leftTip.position.set(-4.58, 0.11, 0.16);
  leftTip.rotation.z = 0.35;
  leftWingGroup.add(leftTip);

  const navGreenMat = track(
    new THREE.MeshBasicMaterial({ color: 0x22c55e })
  );
  const navRedMat = track(
    new THREE.MeshBasicMaterial({ color: 0xef4444 })
  );
  const navLightGeo = track(new THREE.SphereGeometry(0.06, 10, 10));
  const rightNav = new THREE.Mesh(navLightGeo, navGreenMat);
  rightNav.position.set(4.68, 0.22, -0.18);
  rightWingGroup.add(rightNav);
  const leftNav = new THREE.Mesh(navLightGeo, navRedMat);
  leftNav.position.set(-4.68, 0.22, -0.18);
  leftWingGroup.add(leftNav);

  // 5. Articulated Ailerons & Flaps (hinged along wing trailing edge)
  const aileronGeo = track(new THREE.BoxGeometry(1.75, 0.055, 0.34));
  const flapGeo = track(new THREE.BoxGeometry(1.85, 0.06, 0.38));

  const rightAileron = new THREE.Group();
  rightAileron.position.set(3.45, 0, 0.85);
  const rightAileronMesh = new THREE.Mesh(aileronGeo, accentBlueMat);
  rightAileronMesh.position.z = 0.16;
  rightAileron.add(rightAileronMesh);
  rightWingGroup.add(rightAileron);

  const leftAileron = new THREE.Group();
  leftAileron.position.set(-3.45, 0, 0.85);
  const leftAileronMesh = new THREE.Mesh(aileronGeo, accentBlueMat);
  leftAileronMesh.position.z = 0.16;
  leftAileron.add(leftAileronMesh);
  leftWingGroup.add(leftAileron);

  const rightFlap = new THREE.Group();
  rightFlap.position.set(1.45, 0, 0.85);
  const rightFlapMesh = new THREE.Mesh(flapGeo, accentOrangeMat);
  rightFlapMesh.position.z = 0.18;
  rightFlap.add(rightFlapMesh);
  rightWingGroup.add(rightFlap);

  const leftFlap = new THREE.Group();
  leftFlap.position.set(-1.45, 0, 0.85);
  const leftFlapMesh = new THREE.Mesh(flapGeo, accentOrangeMat);
  leftFlapMesh.position.z = 0.18;
  leftFlap.add(leftFlapMesh);
  leftWingGroup.add(leftFlap);

  // 6. Horizontal Stabilizer & Articulated Elevator
  const hStabGeo = track(new THREE.BoxGeometry(3.3, 0.08, 0.65));
  const hStabMesh = new THREE.Mesh(hStabGeo, compositeWhiteMat);
  hStabMesh.position.set(0, 0.12, 3.85);
  hStabMesh.castShadow = true;
  proceduralGroup.add(hStabMesh);

  const elevatorGroup = new THREE.Group();
  elevatorGroup.position.set(0, 0.12, 4.18);
  const elevatorMesh = new THREE.Mesh(track(new THREE.BoxGeometry(3.2, 0.06, 0.34)), accentBlueMat);
  elevatorMesh.position.z = 0.16;
  elevatorGroup.add(elevatorMesh);
  proceduralGroup.add(elevatorGroup);

  // 7. Vertical Stabilizer & Articulated Rudder
  const vTailShape = new THREE.Shape();
  vTailShape.moveTo(0, 0);
  vTailShape.lineTo(1.25, 0);
  vTailShape.lineTo(0.85, 1.38);
  vTailShape.lineTo(0.28, 1.38);
  vTailShape.closePath();

  const vTailGeo = track(
    new THREE.ExtrudeGeometry(vTailShape, {
      depth: 0.09,
      bevelEnabled: true,
      bevelSize: 0.015,
      bevelThickness: 0.015,
      bevelSegments: 2,
    })
  );
  vTailGeo.rotateY(-Math.PI / 2); // Profile X -> +Z
  const vTailMesh = new THREE.Mesh(vTailGeo, compositeWhiteMat);
  vTailMesh.position.set(0.045, 0.12, 3.15);
  vTailMesh.castShadow = true;
  proceduralGroup.add(vTailMesh);

  const rudderGroup = new THREE.Group();
  rudderGroup.position.set(0, 0.78, 4.28);
  const rudderMesh = new THREE.Mesh(track(new THREE.BoxGeometry(0.065, 1.25, 0.42)), accentOrangeMat);
  rudderMesh.position.z = 0.2;
  rudderGroup.add(rudderMesh);
  proceduralGroup.add(rudderGroup);

  // Tail Beacon Strobe
  const strobeMat = track(new THREE.MeshBasicMaterial({ color: 0xffffff }));
  const strobeMesh = new THREE.Mesh(track(new THREE.SphereGeometry(0.06, 8, 8)), strobeMat);
  strobeMesh.position.set(0, 1.54, 4.08);
  proceduralGroup.add(strobeMesh);

  // 8. Retractable Tricycle Landing Gear
  const wheels: THREE.Mesh[] = [];
  const strutGeo = track(new THREE.CylinderGeometry(0.045, 0.038, 0.92, 10));
  const tireGeo = track(new THREE.CylinderGeometry(0.24, 0.24, 0.14, 18));
  tireGeo.rotateZ(Math.PI / 2);

  const noseGearGroup = new THREE.Group();
  noseGearGroup.position.set(0, -0.45, -2.15);
  const noseStrut = new THREE.Mesh(strutGeo, chromeMat);
  noseStrut.position.y = -0.42;
  const noseTire = new THREE.Mesh(tireGeo, tireMat);
  noseTire.scale.setScalar(0.82);
  noseTire.position.y = -0.88;
  wheels.push(noseTire);
  noseGearGroup.add(noseStrut, noseTire);
  proceduralGroup.add(noseGearGroup);

  const leftGearGroup = new THREE.Group();
  leftGearGroup.position.set(-1.15, -0.25, 0.25);
  const leftStrut = new THREE.Mesh(strutGeo, chromeMat);
  leftStrut.position.set(-0.18, -0.5, 0);
  leftStrut.rotation.z = -0.22;
  const leftTire = new THREE.Mesh(tireGeo, tireMat);
  leftTire.position.set(-0.32, -0.95, 0);
  wheels.push(leftTire);
  leftGearGroup.add(leftStrut, leftTire);
  proceduralGroup.add(leftGearGroup);

  const rightGearGroup = new THREE.Group();
  rightGearGroup.position.set(1.15, -0.25, 0.25);
  const rightStrut = new THREE.Mesh(strutGeo, chromeMat);
  rightStrut.position.set(0.18, -0.5, 0);
  rightStrut.rotation.z = 0.22;
  const rightTire = new THREE.Mesh(tireGeo, tireMat);
  rightTire.position.set(0.32, -0.95, 0);
  wheels.push(rightTire);
  rightGearGroup.add(rightStrut, rightTire);
  proceduralGroup.add(rightGearGroup);

  // 9. 3D Aerodynamic Force Vector Visualizer
  const vectorsGroup = new THREE.Group();
  const liftArrow = new THREE.ArrowHelper(new THREE.Vector3(0, 1, 0), new THREE.Vector3(), 4, 0x10b981, 0.85, 0.42);
  const dragArrow = new THREE.ArrowHelper(new THREE.Vector3(0, 0, 1), new THREE.Vector3(), 2, 0xf97316, 0.65, 0.35);
  const thrustArrow = new THREE.ArrowHelper(new THREE.Vector3(0, 0, -1), new THREE.Vector3(), 3, 0x38bdf8, 0.7, 0.38);
  const weightArrow = new THREE.ArrowHelper(new THREE.Vector3(0, -1, 0), new THREE.Vector3(), 3.2, 0xe2e8f0, 0.7, 0.35);
  vectorsGroup.add(liftArrow, dragArrow, thrustArrow, weightArrow);

  // 10. Helical Wingtip Vortex Ribbon Trails (Port & Starboard)
  const vortexGroup = new THREE.Group();
  const TRAIL_POINTS = 72;
  const createVortexLine = (colorHex: number) => {
    const positions = new Float32Array(TRAIL_POINTS * 3);
    const colors = new Float32Array(TRAIL_POINTS * 3);
    const geo = track(new THREE.BufferGeometry());
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const mat = track(
      new THREE.LineBasicMaterial({
        vertexColors: true,
        transparent: true,
        opacity: 0.72,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const line = new THREE.Line(geo, mat);
    line.frustumCulled = false;
    return { line, positions, colors, baseColor: new THREE.Color(colorHex) };
  };

  const leftVortexTrail = createVortexLine(0x7dd3fc);
  const rightVortexTrail = createVortexLine(0x7dd3fc);
  vortexGroup.add(leftVortexTrail.line, rightVortexTrail.line);

  // History buffer for wingtip world positions + circulation strength
  const leftTipHistory: THREE.Vector3[] = Array.from({ length: TRAIL_POINTS }, () => new THREE.Vector3());
  const rightTipHistory: THREE.Vector3[] = Array.from({ length: TRAIL_POINTS }, () => new THREE.Vector3());
  const tipStrengthHistory: number[] = Array(TRAIL_POINTS).fill(0);
  let trailInitialized = false;
  let trailAccum = 0;

  const _leftTipLocal = new THREE.Vector3(-5.05, 0.16, 0.25);
  const _rightTipLocal = new THREE.Vector3(5.05, 0.16, 0.25);
  const _leftTipWorld = new THREE.Vector3();
  const _rightTipWorld = new THREE.Vector3();
  const _tmpDir = new THREE.Vector3();
  const _upRef = new THREE.Vector3();
  const _rightRef = new THREE.Vector3();

  const customSpinProps: THREE.Object3D[] = [];

  const update = (
    state: AircraftPhysicsState,
    telemetry: AeroTelemetry,
    vectors: ForceVectorSnapshot,
    showVectors: boolean,
    showVortexTrails: boolean,
    elapsedTime: number,
    dt: number
  ) => {
    root.position.copy(state.position);
    root.quaternion.copy(state.quaternion);

    // Propeller rotation & high-RPM blur disc fade
    propGroup.rotation.z = state.propAngle;
    const blurAlpha = THREE.MathUtils.clamp(telemetry.throttle * 0.8 + telemetry.airspeedMs / 90, 0.1, 0.9);
    (propBlurDisc.material as THREE.MeshBasicMaterial).opacity = blurAlpha * 0.65;

    if (bf109Rig.group.visible) {
      bf109Rig.propGroup.rotation.z = state.propAngle;
      (bf109Rig.propBlurDisc.material as THREE.MeshBasicMaterial).opacity = blurAlpha * 0.55;
      bf109Rig.leftAileron.rotation.x = state.smoothAileron * 0.42;
      bf109Rig.rightAileron.rotation.x = -state.smoothAileron * 0.42;
      bf109Rig.leftFlap.rotation.x = state.smoothFlaps * 0.36;
      bf109Rig.rightFlap.rotation.x = state.smoothFlaps * 0.36;
      bf109Rig.elevatorGroup.rotation.x = -state.smoothElevator * 0.42;
      bf109Rig.rudderGroup.rotation.y = -state.smoothRudder * 0.45;
      const retractProg = 1 - state.gearDeploy;
      bf109Rig.leftGearGroup.rotation.z = -retractProg * 1.48;
      bf109Rig.rightGearGroup.rotation.z = retractProg * 1.48;
      bf109Rig.leftGearGroup.visible = state.gearDeploy > 0.05;
      bf109Rig.rightGearGroup.visible = state.gearDeploy > 0.05;
      for (let i = 0; i < bf109Rig.wheels.length; i++) {
        bf109Rig.wheels[i].rotation.x = state.wheelAngle;
      }
      bf109Rig.strobeMesh.visible = elapsedTime % 1.4 < 0.08;
      bf109Rig.updateCockpit(state, telemetry, elapsedTime);
    }

    if (customContainer.visible && customSpinProps.length > 0) {
      for (let i = 0; i < customSpinProps.length; i++) {
        customSpinProps[i].rotation.z = state.propAngle;
      }
    }

    // Articulated control surfaces
    leftAileron.rotation.x = state.smoothAileron * 0.42;
    rightAileron.rotation.x = -state.smoothAileron * 0.42;
    leftFlap.rotation.x = state.smoothFlaps * 0.34;
    rightFlap.rotation.x = state.smoothFlaps * 0.34;
    elevatorGroup.rotation.x = -state.smoothElevator * 0.42;
    rudderGroup.rotation.y = -state.smoothRudder * 0.45;

    // Landing gear retraction kinematics
    const retractProgress = 1 - state.gearDeploy;
    noseGearGroup.rotation.x = retractProgress * 1.45;
    leftGearGroup.rotation.z = -retractProgress * 1.45;
    rightGearGroup.rotation.z = retractProgress * 1.45;
    noseGearGroup.visible = state.gearDeploy > 0.05;
    leftGearGroup.visible = state.gearDeploy > 0.05;
    rightGearGroup.visible = state.gearDeploy > 0.05;

    // Spin wheels when rolling
    for (let i = 0; i < wheels.length; i++) {
      wheels[i].rotation.x = state.wheelAngle;
    }

    // Strobe blink (brief clean flash every 1.4s)
    const strobePhase = elapsedTime % 1.4;
    strobeMesh.visible = strobePhase < 0.08;

    // Update 3D Aerodynamic Force Vectors
    vectorsGroup.visible = showVectors;
    if (showVectors) {
      vectorsGroup.position.copy(state.position);
      const forceScale = 1 / 3200; // ~10,300N weight = 3.2m arrow

      const updateArrow = (arrow: THREE.ArrowHelper, vec: THREE.Vector3, minLen = 0.2) => {
        const mag = vec.length();
        if (mag < 20) {
          arrow.visible = false;
          return;
        }
        arrow.visible = true;
        _tmpDir.copy(vec).divideScalar(mag);
        arrow.setDirection(_tmpDir);
        const len = Math.max(minLen, Math.min(11, mag * forceScale));
        arrow.setLength(len, Math.min(0.9, len * 0.25), Math.min(0.42, len * 0.14));
      };

      updateArrow(liftArrow, vectors.liftWorld);
      updateArrow(dragArrow, vectors.dragWorld);
      updateArrow(thrustArrow, vectors.thrustWorld);
      updateArrow(weightArrow, vectors.weightWorld);
    }

    // Update Wingtip Vortex Trails
    vortexGroup.visible = showVortexTrails;
    _leftTipWorld.copy(_leftTipLocal).applyQuaternion(state.quaternion).add(state.position);
    _rightTipWorld.copy(_rightTipLocal).applyQuaternion(state.quaternion).add(state.position);

    if (!trailInitialized) {
      for (let i = 0; i < TRAIL_POINTS; i++) {
        leftTipHistory[i].copy(_leftTipWorld);
        rightTipHistory[i].copy(_rightTipWorld);
      }
      trailInitialized = true;
    }

    // Sample trail points smoothly every ~24ms (or on teleport reset)
    if (leftTipHistory[0].distanceToSquared(_leftTipWorld) > 2500) {
      for (let i = 0; i < TRAIL_POINTS; i++) {
        leftTipHistory[i].copy(_leftTipWorld);
        rightTipHistory[i].copy(_rightTipWorld);
        tipStrengthHistory[i] = 0;
      }
    }

    trailAccum += dt;
    if (trailAccum >= 0.022) {
      trailAccum = 0;
      for (let i = TRAIL_POINTS - 1; i > 0; i--) {
        leftTipHistory[i].copy(leftTipHistory[i - 1]);
        rightTipHistory[i].copy(rightTipHistory[i - 1]);
        tipStrengthHistory[i] = tipStrengthHistory[i - 1];
      }
      leftTipHistory[0].copy(_leftTipWorld);
      rightTipHistory[0].copy(_rightTipWorld);
      // Circulation intensity scales visibility (strongest at high AoA, high G-load, or vortex cores)
      const gammaNorm = THREE.MathUtils.clamp(
        Math.abs(telemetry.vortexCirculation) / 14 + telemetry.inVortexIntensity * 0.65,
        0,
        1
      );
      tipStrengthHistory[0] = telemetry.airspeedMs > 18 ? gammaNorm : 0;
    }

    if (showVortexTrails) {
      _upRef.set(0, 1, 0).applyQuaternion(state.quaternion);
      _rightRef.set(1, 0, 0).applyQuaternion(state.quaternion);

      const writeTrail = (
        trail: typeof leftVortexTrail,
        history: THREE.Vector3[],
        swirlSign: number
      ) => {
        const posArr = trail.positions;
        const colArr = trail.colors;
        for (let i = 0; i < TRAIL_POINTS; i++) {
          const age = i / (TRAIL_POINTS - 1);
          const strength = tipStrengthHistory[i];
          // Helical spiral expansion behind wingtip!
          const spiralR = age * (0.28 + strength * 0.95);
          const angle = age * 14 * swirlSign + elapsedTime * 16 * swirlSign;
          const p = history[i];

          posArr[i * 3] = p.x + (_rightRef.x * Math.cos(angle) + _upRef.x * Math.sin(angle)) * spiralR;
          posArr[i * 3 + 1] = p.y + (_rightRef.y * Math.cos(angle) + _upRef.y * Math.sin(angle)) * spiralR;
          posArr[i * 3 + 2] = p.z + (_rightRef.z * Math.cos(angle) + _upRef.z * Math.sin(angle)) * spiralR;

          const fade = (1 - age) * (0.15 + strength * 0.85);
          // Shift color from cool ice-blue to bright condensation white near stall/high-G
          colArr[i * 3] = THREE.MathUtils.lerp(0.45, 0.98, strength) * fade;
          colArr[i * 3 + 1] = THREE.MathUtils.lerp(0.82, 0.99, strength) * fade;
          colArr[i * 3 + 2] = 1.0 * fade;
        }
        trail.line.geometry.attributes.position.needsUpdate = true;
        trail.line.geometry.attributes.color.needsUpdate = true;
      };

      writeTrail(leftVortexTrail, leftTipHistory, -1);
      writeTrail(rightVortexTrail, rightTipHistory, 1);
    }
  };

  let customModelRoot: THREE.Object3D | null = null;
  const gltfLoader = new GLTFLoader();
  const objLoader = new OBJLoader();
  const threeMfLoader = new ThreeMFLoader();

  const disposeMaterialTextures = (mat: THREE.Material) => {
    const texKeys = [
      'map',
      'normalMap',
      'roughnessMap',
      'metalnessMap',
      'emissiveMap',
      'aoMap',
      'alphaMap',
      'bumpMap',
    ] as const;
    const record = mat as unknown as Record<string, unknown>;
    for (const key of texKeys) {
      const val = record[key];
      if (val && typeof (val as THREE.Texture).dispose === 'function') {
        (val as THREE.Texture).dispose();
      }
    }
    mat.dispose();
  };

  const disposeCustomModel = () => {
    if (!customModelRoot) return;
    customModelRoot.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        mesh.geometry?.dispose();
        if (Array.isArray(mesh.material)) {
          mesh.material.forEach(disposeMaterialTextures);
        } else if (mesh.material) {
          disposeMaterialTextures(mesh.material);
        }
      }
    });
    customRotateGroup.clear();
    customModelRoot = null;
    customSpinProps.length = 0;
  };

  const setCustomYawOffset = (yawDeg: number) => {
    customRotateGroup.rotation.y = THREE.MathUtils.degToRad(yawDeg);
  };

  let cockpitViewActive = false;
  const setCockpitView = (active: boolean) => {
    cockpitViewActive = active;
    bf109Rig.setCockpitView(active && activePreset === 'bf109');
  };

  const setAircraftPreset = (preset: AircraftPresetId) => {
    activePreset = preset;
    bf109Rig.group.visible = preset === 'bf109';
    bf109Rig.setCockpitView(cockpitViewActive && preset === 'bf109');
    proceduralGroup.visible = preset === 'skywing';
    customContainer.visible = preset === 'custom' && customModelRoot !== null;
  };

  const setCamoScheme = (scheme: CamoSchemeId) => {
    bf109Rig.setCamoScheme(scheme);
  };

  const exportCurrentModelAsGlb = (): Promise<Blob> => {
    const exporter = new GLTFExporter();
    const target =
      activePreset === 'bf109'
        ? bf109Rig.group
        : activePreset === 'custom' && customModelRoot
          ? customRotateGroup
          : proceduralGroup;

    // Temporarily hide blur discs & cockpit-only interior shell for clean static 3D exterior export
    const prevBlurVis1 = propBlurDisc.visible;
    const prevBlurVis2 = bf109Rig.propBlurDisc.visible;
    propBlurDisc.visible = false;
    bf109Rig.propBlurDisc.visible = false;
    bf109Rig.setCockpitView(false);

    return new Promise<Blob>((resolve, reject) => {
      exporter.parse(
        target,
        (result) => {
          propBlurDisc.visible = prevBlurVis1;
          bf109Rig.propBlurDisc.visible = prevBlurVis2;
          bf109Rig.setCockpitView(cockpitViewActive && activePreset === 'bf109');
          if (result instanceof ArrayBuffer) {
            resolve(new Blob([result], { type: 'model/gltf-binary' }));
          } else {
            const json = JSON.stringify(result);
            resolve(new Blob([json], { type: 'model/gltf+json' }));
          }
        },
        (err) => {
          propBlurDisc.visible = prevBlurVis1;
          bf109Rig.propBlurDisc.visible = prevBlurVis2;
          bf109Rig.setCockpitView(cockpitViewActive && activePreset === 'bf109');
          reject(err);
        },
        { binary: true, onlyVisible: true }
      );
    });
  };

  const resetToDefaultModel = () => {
    disposeCustomModel();
    setAircraftPreset('bf109');
  };

  const loadCustomModelFromFile = async (
    file: File,
    yawDeg = 0
  ): Promise<CustomModelLoadResult> => {
    const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
    let loadedRoot: THREE.Object3D;

    if (ext === 'glb' || ext === 'gltf') {
      const buffer = await file.arrayBuffer();
      const gltf = await new Promise<{ scene: THREE.Group }>((resolve, reject) => {
        gltfLoader.parse(
          buffer,
          '',
          (res) => resolve(res),
          (err) => reject(err)
        );
      });
      loadedRoot = gltf.scene;
    } else if (ext === 'obj') {
      const text = await file.text();
      loadedRoot = objLoader.parse(text);
    } else if (ext === '3mf') {
      const buffer = await file.arrayBuffer();
      loadedRoot = threeMfLoader.parse(buffer);
      // 3MF uses Z-up coordinates; rotate to Three.js Y-up before Box3 & wingspan normalization
      loadedRoot.rotation.set(-Math.PI / 2, 0, 0);
    } else {
      throw new Error('Chỉ hỗ trợ định dạng .glb, .gltf (nhúng texture), .obj hoặc .3mf');
    }

    let meshCount = 0;
    const fallbackObjMat =
      ext === 'obj'
        ? new THREE.MeshPhysicalMaterial({
            color: 0xe2e8f0,
            roughness: 0.32,
            metalness: 0.18,
            clearcoat: 0.6,
          })
        : null;

    const detectedProps: THREE.Object3D[] = [];
    loadedRoot.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        meshCount++;
        const mesh = child as THREE.Mesh;
        if (mesh.geometry && !mesh.geometry.attributes.normal) {
          mesh.geometry.computeVertexNormals();
        }
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        if (ext === 'obj' && fallbackObjMat) {
          mesh.material = fallbackObjMat;
        }
      }
      if (/prop|propeller|rotor|spinner/i.test(child.name)) {
        detectedProps.push(child);
      }
    });

    if (meshCount === 0) {
      throw new Error('Không tìm thấy lưới 3D (mesh) hợp lệ trong tệp.');
    }

    loadedRoot.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(loadedRoot);
    const size = box.getSize(new THREE.Vector3());
    const center = box.getCenter(new THREE.Vector3());
    const horizSpan = Math.max(size.x, size.z, size.y, 0.001);
    const targetSpan = 10.6; // Match simulation wingSpan (10.6 m)
    const scale = targetSpan / horizSpan;

    const normGroup = new THREE.Group();
    loadedRoot.scale.setScalar(scale);
    const scaledHeight = size.y * scale;
    const bottomOffset = Math.min(1.36, Math.max(0.75, scaledHeight * 0.48));
    loadedRoot.position.set(
      -center.x * scale,
      -box.min.y * scale - bottomOffset,
      -center.z * scale
    );
    normGroup.add(loadedRoot);

    disposeCustomModel();
    customRotateGroup.add(normGroup);
    customRotateGroup.rotation.y = THREE.MathUtils.degToRad(yawDeg);
    customModelRoot = normGroup;

    // Only auto-spin propeller nodes that are thin discs perpendicular to Z
    const _propBox = new THREE.Box3();
    const _propSize = new THREE.Vector3();
    for (const node of detectedProps) {
      _propBox.setFromObject(node);
      _propBox.getSize(_propSize);
      if (_propSize.z > 0 && _propSize.z < Math.max(_propSize.x, _propSize.y) * 0.45) {
        customSpinProps.push(node);
      }
    }

    setAircraftPreset('custom');

    return { name: file.name, meshCount };
  };

  const dispose = () => {
    disposeCustomModel();
    bf109Rig.dispose();
    disposables.forEach((d) => d.dispose());
  };

  return {
    root,
    bodyGroup,
    propGroup,
    propBlurDisc,
    leftAileron,
    rightAileron,
    leftFlap,
    rightFlap,
    elevatorGroup,
    rudderGroup,
    noseGearGroup,
    leftGearGroup,
    rightGearGroup,
    wheels,
    strobeMesh,
    vectorsGroup,
    liftArrow,
    dragArrow,
    thrustArrow,
    weightArrow,
    vortexGroup,
    loadCustomModelFromFile,
    setCustomYawOffset,
    setAircraftPreset,
    setCamoScheme,
    setCockpitView,
    exportCurrentModelAsGlb,
    resetToDefaultModel,
    update,
    dispose,
  };
}
