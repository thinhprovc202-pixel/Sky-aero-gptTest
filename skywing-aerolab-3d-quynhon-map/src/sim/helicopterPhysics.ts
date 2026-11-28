import * as THREE from 'three';
import {
  findNearestHelipad,
  geoToWorld,
} from './airfields';
import type { ForceVectorSnapshot } from './aerodynamics';
import {
  getActiveMapHalfM,
  groundHeightAt,
  isCustomTerrainActive,
  SEA_LEVEL,
} from './terrainMath';
import type {
  AeroTelemetry,
  AircraftPhysicsState,
  ControlInputs,
  ScenarioId,
  WeatherSettings,
} from './types';

/**
 * Educational / Arcade Helicopter Motion Controller
 * Mirrors Assets/Scripts/Physics/ArcadeMotionController.cs in the Unity 6 URP project.
 * Strictly for educational & entertainment simulation with bounded pitch/roll/speed limits.
 */
export const HELI_SPECS = {
  massKg: 1480,
  gravity: 9.81,
  maxForwardSpeedMs: 68, // ~132 kts / 245 km/h educational arcade cap
  maxClimbRateMs: 14,
  maxDescentRateMs: 11,
  maxPitchDeg: 21,
  maxRollDeg: 25,
  yawRateDegSec: 78,
  hoverThrottleNeutral: 0.5,
  maxCeilingM: 1850,
};

const _euler = new THREE.Euler(0, 0, 0, 'YXZ');
const _fwd = new THREE.Vector3();
const _right = new THREE.Vector3();
const _up = new THREE.Vector3();
const _desiredAccel = new THREE.Vector3();
const _windVel = new THREE.Vector3();

let currentHeliYawRad = 0;
let currentHeliPitchRad = 0;
let currentHeliRollRad = 0;

export function resetHelicopterForScenario(
  state: AircraftPhysicsState,
  scenario: ScenarioId,
  customSpawn?: { x: number; z: number; altM: number; headingDeg: number }
): void {
  state.angularVelocity.set(0, 0, 0);
  state.smoothAileron = 0;
  state.smoothElevator = 0;
  state.smoothRudder = 0;
  state.gearDeploy = 1;
  state.crashed = false;
  state.crashReason = '';

  if (customSpawn) {
    const hdgRad = THREE.MathUtils.degToRad(customSpawn.headingDeg);
    currentHeliYawRad = -hdgRad;
    currentHeliPitchRad = 0;
    currentHeliRollRad = 0;
    const gY = groundHeightAt(customSpawn.x, customSpawn.z);
    state.position.set(customSpawn.x, Math.max(gY + 12, customSpawn.altM), customSpawn.z);
    state.velocity.set(0, 0, 0);
    state.quaternion.setFromEuler(new THREE.Euler(0, currentHeliYawRad, 0, 'YXZ'));
    state.onGround = false;
    state.rotorRpm = 0.94;
    return;
  }

  if (isCustomTerrainActive()) {
    const groundAtCenter = groundHeightAt(0, 0);
    currentHeliYawRad = 0;
    currentHeliPitchRad = 0;
    currentHeliRollRad = 0;
    if (scenario === 'runway') {
      state.position.set(0, groundAtCenter + 0.12, 0);
      state.velocity.set(0, 0, 0);
      state.quaternion.setFromEuler(new THREE.Euler(0, 0, 0, 'YXZ'));
      state.onGround = true;
      state.rotorRpm = 0.72;
    } else {
      const hoverH = scenario === 'approach' ? 42 : 75;
      state.position.set(0, groundAtCenter + hoverH, 140);
      state.velocity.set(0, 0, -14);
      state.quaternion.setFromEuler(new THREE.Euler(-0.03, 0, 0, 'YXZ'));
      state.onGround = false;
      state.rotorRpm = 0.98;
    }
    return;
  }

  if (scenario === 'runway') {
    // Grounded neatly on Hospital Helipad H1 (Trung tâm Y tế Quy Nhơn)
    const hp = findNearestHelipad(0, 56).helipad;
    const padY = Math.max(hp.elevation, groundHeightAt(hp.x, hp.z));
    const hdgDeg = 20;
    currentHeliYawRad = -THREE.MathUtils.degToRad(hdgDeg);
    currentHeliPitchRad = 0;
    currentHeliRollRad = 0;
    state.position.set(hp.x, padY + 0.12, hp.z);
    state.velocity.set(0, 0, 0);
    state.quaternion.setFromEuler(new THREE.Euler(0, currentHeliYawRad, 0, 'YXZ'));
    state.onGround = true;
    state.rotorRpm = 0.72;
  } else if (scenario === 'vortex_canyon') {
    const bridgeStart = geoToWorld(13.809, 109.2255);
    const hdgDeg = 71;
    currentHeliYawRad = -THREE.MathUtils.degToRad(hdgDeg);
    currentHeliPitchRad = -0.06;
    currentHeliRollRad = 0;
    state.position.set(bridgeStart.x, 145, bridgeStart.z);
    const fx = Math.sin(THREE.MathUtils.degToRad(hdgDeg));
    const fz = -Math.cos(THREE.MathUtils.degToRad(hdgDeg));
    state.velocity.set(fx * 30, 0, fz * 30);
    state.quaternion.setFromEuler(new THREE.Euler(currentHeliPitchRad, currentHeliYawRad, 0, 'YXZ'));
    state.onGround = false;
    state.rotorRpm = 1.0;
  } else if (scenario === 'approach') {
    // Hovering approach 380m off Hospital Helipad H1
    const hp = findNearestHelipad(0, 56).helipad;
    const bayApproach = geoToWorld(13.7702, 109.2405);
    const hdgDeg = 328;
    currentHeliYawRad = -THREE.MathUtils.degToRad(hdgDeg);
    currentHeliPitchRad = -0.03;
    currentHeliRollRad = 0;
    state.position.set(bayApproach.x, hp.elevation + 85, bayApproach.z);
    const fx = Math.sin(THREE.MathUtils.degToRad(hdgDeg));
    const fz = -Math.cos(THREE.MathUtils.degToRad(hdgDeg));
    state.velocity.set(fx * 18, -0.8, fz * 18);
    state.quaternion.setFromEuler(new THREE.Euler(currentHeliPitchRad, currentHeliYawRad, 0, 'YXZ'));
    state.onGround = false;
    state.rotorRpm = 0.98;
  } else {
    // Airborne over Xuan Dieu waterfront looking toward Trung tâm Y tế Quy Nhơn & Cảng Quy Nhơn
    const startPt = geoToWorld(13.7655, 109.2392);
    const hdgDeg = 345;
    currentHeliYawRad = -THREE.MathUtils.degToRad(hdgDeg);
    currentHeliPitchRad = -0.04;
    currentHeliRollRad = 0;
    state.position.set(startPt.x, 155, startPt.z);
    const fx = Math.sin(THREE.MathUtils.degToRad(hdgDeg));
    const fz = -Math.cos(THREE.MathUtils.degToRad(hdgDeg));
    state.velocity.set(fx * 24, 0, fz * 24);
    state.quaternion.setFromEuler(new THREE.Euler(currentHeliPitchRad, currentHeliYawRad, 0, 'YXZ'));
    state.onGround = false;
    state.rotorRpm = 1.0;
  }
}

export function stepHelicopterPhysics(
  state: AircraftPhysicsState,
  inputs: ControlInputs,
  weather: WeatherSettings,
  dt: number,
  telemetryOut: AeroTelemetry,
  vectorsOut: ForceVectorSnapshot
): void {
  const clampedDt = Math.min(dt, 0.05);

  if (state.crashed) {
    telemetryOut.crashed = true;
    telemetryOut.crashReason = state.crashReason;
    return;
  }

  // Sync current Euler from state.quaternion
  _euler.setFromQuaternion(state.quaternion, 'YXZ');
  currentHeliYawRad = _euler.y;
  currentHeliPitchRad = _euler.x;
  currentHeliRollRad = _euler.z;

  // Smooth control inputs
  const actAlpha = 1 - Math.exp(-8.5 * clampedDt);
  state.smoothElevator = THREE.MathUtils.lerp(state.smoothElevator, inputs.pitch, actAlpha);
  state.smoothAileron = THREE.MathUtils.lerp(state.smoothAileron, inputs.roll, actAlpha);
  state.smoothRudder = THREE.MathUtils.lerp(state.smoothRudder, inputs.yaw, actAlpha);

  // Target RPM scales smoothly with collective throttle
  const targetRpm = THREE.MathUtils.clamp(0.45 + inputs.throttle * 0.58, 0.35, 1.05);
  state.rotorRpm = THREE.MathUtils.lerp(state.rotorRpm, targetRpm, 1 - Math.exp(-3.5 * clampedDt));

  // Spin main & tail rotors
  const mainOmega = 16 + state.rotorRpm * 42;
  state.propAngle = (state.propAngle + mainOmega * clampedDt) % (Math.PI * 2);
  state.tailRotorAngle = (state.tailRotorAngle + mainOmega * 1.9 * clampedDt) % (Math.PI * 2);

  // Helicopter Heading (Yaw) control: Q/E + gentle coordinated bank turn
  const yawRateRad = THREE.MathUtils.degToRad(HELI_SPECS.yawRateDegSec);
  const bankTurnCoupling = state.onGround ? 0 : -state.smoothAileron * 0.48;
  currentHeliYawRad += (-state.smoothRudder + bankTurnCoupling) * yawRateRad * clampedDt;

  // Bounded Cyclic Attitude (W pitches nose down = forward acceleration; S pitches nose up = flare/back)
  // Note: pitchIn = -1 on KeyW, +1 on KeyS matching airplane convention
  const targetPitch = state.onGround
    ? 0
    : THREE.MathUtils.degToRad(state.smoothElevator * HELI_SPECS.maxPitchDeg);
  const targetRoll = state.onGround
    ? 0
    : THREE.MathUtils.degToRad(-state.smoothAileron * HELI_SPECS.maxRollDeg);

  const attDamp = 1 - Math.exp(-6.5 * clampedDt);
  currentHeliPitchRad = THREE.MathUtils.lerp(currentHeliPitchRad, targetPitch, attDamp);
  currentHeliRollRad = THREE.MathUtils.lerp(currentHeliRollRad, targetRoll, attDamp);

  state.quaternion.setFromEuler(
    new THREE.Euler(currentHeliPitchRad, currentHeliYawRad, currentHeliRollRad, 'YXZ')
  );

  // World basis vectors along helicopter horizontal yaw frame
  const cosY = Math.cos(currentHeliYawRad);
  const sinY = Math.sin(currentHeliYawRad);
  _fwd.set(-sinY, 0, -cosY);
  _right.set(cosY, 0, -sinY);
  _up.set(0, 1, 0).applyQuaternion(state.quaternion);

  // Wind drift (scaled calmly for arcade playability)
  const windMs = weather.windSpeedKts * 0.514444;
  const dirRad = THREE.MathUtils.degToRad(weather.windDirectionDeg);
  _windVel.set(-Math.sin(dirRad) * windMs, 0, Math.cos(dirRad) * windMs);

  // Horizontal cyclic acceleration from tilt angle + natural aerodynamic drag
  const customMapActive = isCustomTerrainActive();
  const groundY = groundHeightAt(state.position.x, state.position.z);
  const nearestHp = findNearestHelipad(state.position.x, state.position.z);
  const effectiveGroundY =
    !customMapActive && nearestHp.distance <= nearestHp.helipad.radius
      ? Math.max(groundY, nearestHp.helipad.elevation + 0.12)
      : groundY;

  const agl = Math.max(0, state.position.y - effectiveGroundY);
  const groundEffect = agl < 9 ? (1 - agl / 9) * 0.14 : 0;

  // Collective Lift vs Gravity
  // throttle = 0.50 + groundEffect gives stable hover when airborne; collectiveDelta adds crisp climb/descend
  const collectiveBias = inputs.throttle - HELI_SPECS.hoverThrottleNeutral;
  const directClimb = (inputs.collectiveDelta ?? 0) * 0.55;
  const targetClimbMs =
    collectiveBias >= 0
      ? (collectiveBias * 2.0 + directClimb) * HELI_SPECS.maxClimbRateMs
      : (collectiveBias * 2.0 + directClimb) * HELI_SPECS.maxDescentRateMs;

  if (!state.onGround) {
    const accelFwd = -Math.sin(currentHeliPitchRad) * 44;
    const accelLat = -Math.sin(currentHeliRollRad) * 32;
    _desiredAccel.set(0, 0, 0);
    _desiredAccel.addScaledVector(_fwd, accelFwd);
    _desiredAccel.addScaledVector(_right, accelLat);
    // Gentle atmospheric drag + hover auto-damping
    const dragFactor = Math.abs(state.smoothElevator) < 0.05 && Math.abs(state.smoothAileron) < 0.05 ? 1.45 : 0.72;
    _desiredAccel.x -= (state.velocity.x - _windVel.x * 0.25) * dragFactor;
    _desiredAccel.z -= (state.velocity.z - _windVel.z * 0.25) * dragFactor;

    state.velocity.x += _desiredAccel.x * clampedDt;
    state.velocity.z += _desiredAccel.z * clampedDt;

    // Cap horizontal speed to educational safe max
    const hSpeed = Math.hypot(state.velocity.x, state.velocity.z);
    if (hSpeed > HELI_SPECS.maxForwardSpeedMs) {
      const s = HELI_SPECS.maxForwardSpeedMs / hSpeed;
      state.velocity.x *= s;
      state.velocity.z *= s;
    }

    // Smooth vertical speed tracking collective + ground effect cushion
    const desiredVy = targetClimbMs + groundEffect * 3.5;
    state.velocity.y = THREE.MathUtils.lerp(state.velocity.y, desiredVy, 1 - Math.exp(-4.8 * clampedDt));
  } else {
    // On ground / Helipad: damp horizontal slide, take off when collective climbs past threshold
    state.velocity.x *= Math.exp(-7 * clampedDt);
    state.velocity.z *= Math.exp(-7 * clampedDt);
    if (targetClimbMs > 0.85) {
      state.onGround = false;
      state.velocity.y = Math.max(1.8, targetClimbMs * 0.65);
    } else {
      state.velocity.y = 0;
    }
  }

  // Altitude ceiling clamp
  if (state.position.y > HELI_SPECS.maxCeilingM && state.velocity.y > 0) {
    state.velocity.y *= 0.2;
  }

  // Integrate world position
  state.position.addScaledVector(state.velocity, clampedDt);

  // Soft theater perimeter boundary guard
  const bound = Math.max(400, getActiveMapHalfM() - 140);
  if (state.position.x > bound) {
    state.position.x = bound;
    if (state.velocity.x > 0) state.velocity.x *= -0.35;
  } else if (state.position.x < -bound) {
    state.position.x = -bound;
    if (state.velocity.x < 0) state.velocity.x *= -0.35;
  }
  if (state.position.z > bound) {
    state.position.z = bound;
    if (state.velocity.z > 0) state.velocity.z *= -0.35;
  } else if (state.position.z < -bound) {
    state.position.z = -bound;
    if (state.velocity.z < 0) state.velocity.z *= -0.35;
  }

  // Terrain / Water / Helipad Touchdown Contact Check
  const nextGroundY = groundHeightAt(state.position.x, state.position.z);
  const nextHp = findNearestHelipad(state.position.x, state.position.z);
  const padFloor =
    !customMapActive && nextHp.distance <= nextHp.helipad.radius
      ? Math.max(nextGroundY, nextHp.helipad.elevation + 0.12)
      : nextGroundY;

  if (state.position.y <= padFloor) {
    const sinkRate = -state.velocity.y;
    const overWater =
      !customMapActive &&
      nextGroundY <= SEA_LEVEL + 0.25 &&
      nextHp.distance > nextHp.helipad.radius;
    if (overWater) {
      state.position.y = SEA_LEVEL;
      state.crashed = true;
      state.crashReason = 'Hạ cánh xuống mặt biển (nhấn R để phục hồi)';
    } else if (sinkRate > 9.5) {
      state.position.y = padFloor;
      state.crashed = true;
      state.crashReason = 'Tiếp đất quá mạnh (tốc độ hạ > 9.5 m/s)';
    } else {
      state.position.y = padFloor;
      state.velocity.y = 0;
      state.onGround = true;
    }
  } else if (state.position.y > padFloor + 0.35) {
    state.onGround = false;
  }

  // Force Vectors Snapshot (for educational visualization)
  const weightN = HELI_SPECS.massKg * HELI_SPECS.gravity;
  const liftN = weightN * (1 + THREE.MathUtils.clamp((state.velocity.y + 0.5) * 0.08, -0.45, 0.65));
  const speedMs = state.velocity.length();
  const dragN = speedMs * speedMs * 0.48;

  vectorsOut.weightWorld.set(0, -weightN, 0);
  vectorsOut.liftWorld.copy(_up).multiplyScalar(liftN);
  vectorsOut.thrustWorld.copy(_fwd).multiplyScalar(Math.max(200, -Math.sin(currentHeliPitchRad) * liftN));
  if (speedMs > 0.3) {
    vectorsOut.dragWorld.copy(state.velocity).normalize().negate().multiplyScalar(dragN);
  } else {
    vectorsOut.dragWorld.set(0, 0, 0);
  }

  // Telemetry Update
  let hdgDeg = THREE.MathUtils.radToDeg(-currentHeliYawRad) % 360;
  if (hdgDeg < 0) hdgDeg += 360;

  const hSpeedMs = Math.hypot(state.velocity.x, state.velocity.z);
  const rho = 1.225 * Math.exp(-Math.max(0, state.position.y) / 8500) * weather.airDensityScale;

  telemetryOut.vehicleKind = 'helicopter';
  telemetryOut.posX = state.position.x;
  telemetryOut.posZ = state.position.z;
  telemetryOut.airspeedMs = speedMs;
  telemetryOut.airspeedKts = speedMs * 1.94384;
  telemetryOut.airspeedKmh = speedMs * 3.6;
  telemetryOut.groundSpeedKts = hSpeedMs * 1.94384;
  telemetryOut.altitudeM = Math.max(0, state.position.y);
  telemetryOut.aglM = Math.max(0, state.position.y - padFloor);
  telemetryOut.verticalSpeedMs = state.velocity.y;
  telemetryOut.headingDeg = hdgDeg;
  telemetryOut.pitchDeg = THREE.MathUtils.radToDeg(currentHeliPitchRad);
  telemetryOut.rollDeg = -THREE.MathUtils.radToDeg(currentHeliRollRad);
  telemetryOut.aoaDeg = 0;
  telemetryOut.sideslipDeg = 0;
  telemetryOut.liftN = liftN;
  telemetryOut.dragN = dragN;
  telemetryOut.inducedDragN = dragN * 0.45;
  telemetryOut.parasiticDragN = dragN * 0.55;
  telemetryOut.thrustN = liftN * Math.max(0.15, inputs.throttle);
  telemetryOut.weightN = weightN;
  telemetryOut.liftToDrag = dragN > 20 ? liftN / dragN : 12;
  telemetryOut.cl = 0.85;
  telemetryOut.cd = 0.06;
  telemetryOut.gLoad = liftN / weightN;
  telemetryOut.airDensity = rho;
  telemetryOut.vortexCirculation = state.rotorRpm * 14.5;
  telemetryOut.inVortexIntensity = 0;
  telemetryOut.inThermalMs = 0;
  telemetryOut.groundEffectFactor = groundEffect / 0.14;
  telemetryOut.stallWarning = false;
  telemetryOut.isStalling = false;
  telemetryOut.antiStallActive = true;
  telemetryOut.onGround = state.onGround;
  telemetryOut.throttle = inputs.throttle;
  telemetryOut.flaps = 0;
  telemetryOut.gearDown = true;
  telemetryOut.brakes = inputs.brakes;
  telemetryOut.crashed = state.crashed;
  telemetryOut.crashReason = state.crashReason;
  telemetryOut.windVectorWorld.copy(_windVel);
  telemetryOut.activeVortexName = '';
  telemetryOut.rotorRpmPct = Math.round(state.rotorRpm * 100);
  telemetryOut.nearestHelipadName = customMapActive ? 'Tâm Map 3D' : nextHp.helipad.shortLabel;
  telemetryOut.nearestHelipadDistM = customMapActive
    ? Math.hypot(state.position.x, state.position.z)
    : nextHp.distance;
}
