import * as THREE from 'three';
import type { AeroTelemetry, AircraftPhysicsState } from './types';

// Pre-allocated scratch helpers (Zero GC inside 60fps loop)
const _invQuat = new THREE.Quaternion();
const _forwardWorld = new THREE.Vector3();
const _rightHoriz = new THREE.Vector3();
const _aimLocal = new THREE.Vector3();
const _euler = new THREE.Euler(0, 0, 0, 'YXZ');
const _rayTarget = new THREE.Vector3();
const _worldUp = new THREE.Vector3(0, 1, 0);
const _projVec = new THREE.Vector3();

export interface InstructorOutput {
  pitch: number;
  roll: number;
  yaw: number;
}

/**
 * Converts screen Normalized Device Coordinates (-1..+1) into a world-space aim direction vector
 * from the active camera, matching War Thunder Mouse Aim targeting.
 */
export function computeWorldAimDirection(
  ndcX: number,
  ndcY: number,
  camera: THREE.Camera,
  outDir: THREE.Vector3
): THREE.Vector3 {
  _rayTarget.set(
    THREE.MathUtils.clamp(ndcX, -0.96, 0.96),
    THREE.MathUtils.clamp(ndcY, -0.92, 0.92),
    0.5
  );
  _rayTarget.unproject(camera);
  return outDir.subVectors(_rayTarget, camera.position).normalize();
}

/**
 * Projects a 3D world point onto screen pixel/percent coordinates for rendering the aircraft boresight (+).
 */
export function projectWorldPointToViewport(
  worldPoint: THREE.Vector3,
  camera: THREE.Camera,
  width: number,
  height: number
): { x: number; y: number; visible: boolean } {
  _projVec.copy(worldPoint).project(camera);
  const visible = _projVec.z >= -1 && _projVec.z <= 1;
  const x = (_projVec.x * 0.5 + 0.5) * width;
  const y = (-_projVec.y * 0.5 + 0.5) * height;
  return { x, y, visible };
}

/**
 * War Thunder-style Flight Instructor autopilot:
 * Given a desired 3D flight direction vector `aimDirWorld`, computes coordinated
 * aileron (roll), elevator (pitch), and rudder (yaw) commands with auto wing-leveling
 * and AoA stall protection.
 */
export function computeInstructorControls(
  state: AircraftPhysicsState,
  telemetry: AeroTelemetry,
  aimDirWorld: THREE.Vector3,
  out: InstructorOutput
): void {
  _invQuat.copy(state.quaternion).invert();
  _forwardWorld.set(0, 0, -1).applyQuaternion(state.quaternion);
  _euler.setFromQuaternion(state.quaternion, 'YXZ');

  // Transform desired world aim direction into aircraft body frame
  _aimLocal.copy(aimDirWorld).applyQuaternion(_invQuat).normalize();

  // Horizontal & vertical aiming errors in body coordinates
  const forwardComp = Math.max(0.18, -_aimLocal.z);
  const bodyYawErr = Math.atan2(_aimLocal.x, forwardComp);
  const bodyPitchErr = Math.atan2(_aimLocal.y, forwardComp);

  // On runway: keep wings level, steer nosewheel/rudder horizontally, allow rotation above liftoff speed
  if (state.onGround) {
    const currentBankRad = -_euler.z;
    out.roll = THREE.MathUtils.clamp(-currentBankRad * 2.5, -0.6, 0.6);

    // Steering toward world horizontal aim offset
    _rightHoriz.set(-_forwardWorld.z, 0, _forwardWorld.x);
    if (_rightHoriz.lengthSq() > 1e-4) _rightHoriz.normalize();
    const groundYawErr = Math.atan2(
      aimDirWorld.dot(_rightHoriz),
      Math.max(0.2, aimDirWorld.x * _forwardWorld.x + aimDirWorld.z * _forwardWorld.z)
    );
    out.yaw =
      Math.abs(groundYawErr) > 0.025
        ? THREE.MathUtils.clamp(groundYawErr * 2.4, -1, 1)
        : 0;

    // Gentle liftoff rotation if player aims above horizon at sufficient airspeed
    if (aimDirWorld.y > 0.04 && telemetry.airspeedMs > 24) {
      out.pitch = THREE.MathUtils.clamp((aimDirWorld.y - _forwardWorld.y) * 3.0, 0, 0.85);
    } else {
      out.pitch = 0;
    }
    return;
  }

  // Airborne War Thunder Instructor:
  // 1. Determine world lateral angular error between aircraft nose and target aim direction
  _rightHoriz.crossVectors(_forwardWorld, _worldUp);
  if (_rightHoriz.lengthSq() > 1e-5) {
    _rightHoriz.normalize();
  } else {
    _rightHoriz.set(1, 0, 0);
  }
  const worldLatSin = THREE.MathUtils.clamp(aimDirWorld.dot(_rightHoriz), -1, 1);
  const lateralAngle = Math.asin(worldLatSin);

  // Compute desired bank angle:
  // - Small error (< 1.5°): rolls wings smoothly back to level (0°)
  // - Larger error: banks smoothly up to ~74° (1.29 rad) into a coordinated turn
  const deadZone = 0.015;
  const effectiveLat =
    Math.abs(lateralAngle) < deadZone
      ? 0
      : lateralAngle - Math.sign(lateralAngle) * deadZone;

  // When target is directly behind (> 110° off nose), maintain steady steep bank into the turn
  const dotNose = _forwardWorld.dot(aimDirWorld);
  const turnSign = lateralAngle >= 0 ? 1 : -1;
  let desiredBankRad =
    dotNose < -0.25
      ? turnSign * 1.32
      : THREE.MathUtils.clamp(effectiveLat * 3.1, -1.29, 1.29);

  // Gently reduce aggressive bank when flying slow near stall speed
  if (telemetry.airspeedMs < 32) {
    const lowSpeedScale = THREE.MathUtils.clamp((telemetry.airspeedMs - 18) / 14, 0.35, 1);
    desiredBankRad *= lowSpeedScale;
  }

  // Current right-positive bank angle (-euler.z) & roll rate (-angularVelocity.z)
  const currentBankRad = -_euler.z;
  const currentRollRate = -state.angularVelocity.z;
  const bankError = desiredBankRad - currentBankRad;
  const rollCmd = THREE.MathUtils.clamp(bankError * 2.55 - currentRollRate * 0.44, -1, 1);

  // 2. Coordinated Pitch Pull toward target aim in aircraft body plane + gravity compensation
  // Subtle AoA compensation so flying straight toward horizon maintains level altitude
  const gravityPitchBias =
    telemetry.airspeedMs > 22
      ? THREE.MathUtils.clamp(0.024 * Math.cos(currentBankRad), 0, 0.04)
      : 0;
  let pitchCmd = THREE.MathUtils.clamp(
    (bodyPitchErr + gravityPitchBias) * 3.4 - state.angularVelocity.x * 0.48,
    -1,
    1
  );

  // Instructor Stall Protection: prevent pulling or pushing elevator past safe AoA envelope
  if (telemetry.aoaDeg > 10.5 && pitchCmd > 0) {
    const stallGuard = THREE.MathUtils.clamp(1 - (telemetry.aoaDeg - 10.5) / 2.8, -0.25, 1);
    pitchCmd *= stallGuard;
  } else if (telemetry.aoaDeg < -8.0 && pitchCmd < 0) {
    const negGuard = THREE.MathUtils.clamp(1 - (-8.0 - telemetry.aoaDeg) / 2.6, -0.25, 1);
    pitchCmd *= negGuard;
  }

  // 3. Coordinated Rudder: align final fine horizontal error + damp unwanted sideslip
  const sideslipRad = THREE.MathUtils.degToRad(telemetry.sideslipDeg);
  const fineYawAssist = Math.abs(lateralAngle) < 0.28 ? bodyYawErr * 1.45 : 0;
  const yawCmd = THREE.MathUtils.clamp(
    fineYawAssist + sideslipRad * 0.75 + state.angularVelocity.y * 0.25,
    -0.75,
    0.75
  );

  out.roll = rollCmd;
  out.pitch = pitchCmd;
  out.yaw = yawCmd;
}
