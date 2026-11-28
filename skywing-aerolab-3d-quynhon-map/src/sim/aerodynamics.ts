import * as THREE from 'three';
import { findNearestHelipad, geoToWorld } from './airfields';
import {
  getActiveMapHalfM,
  getAirfieldById,
  groundHeightAt,
  groundNormalAt,
  isCustomTerrainActive,
  isOnRunway,
  PRIMARY_AIRFIELD,
  SEA_LEVEL,
} from './terrainMath';
import type {
  AeroTelemetry,
  AircraftPhysicsState,
  ControlInputs,
  ScenarioId,
  VortexField,
  WeatherSettings,
} from './types';

export const AIRCRAFT_SPECS = {
  mass: 1050, // kg
  gravity: 9.81, // m/s^2
  wingSpan: 10.6, // m
  wingArea: 13.8, // m^2
  aspectRatio: (10.6 * 10.6) / 13.8, // ~8.14
  oswaldE: 0.82,
  cd0Base: 0.025,
  cdGear: 0.018,
  cdFlapPerStage: 0.016,
  maxThrust: 4700, // N
  ixx: 1650, // pitch inertia
  iyy: 2500, // yaw inertia
  izz: 1180, // roll inertia
  gearHeight: 1.38, // CG height above ground when resting on wheels
};

/**
 * Computes Lift (CL) and Parasitic+Profile Drag (CD_profile) for a given Angle of Attack (rad)
 * and flap setting (0..2). Exposed so both the 6-DOF solver and live polar chart share identical math.
 */
export function computeAirfoilCoefficients(
  alphaRad: number,
  flapsStage: number
): { cl: number; cdProfile: number; stallFactor: number } {
  const alphaDeg = THREE.MathUtils.radToDeg(alphaRad);
  const flapClBoost = flapsStage * 0.24;
  const criticalAlphaDeg = 15.8 - flapsStage * 1.1; // Flaps lower stall AoA slightly while raising max CL
  const clSlope = 5.45; // per rad (~0.095 / deg)
  const clZero = 0.22 + flapClBoost;

  // Linear attached-flow CL
  const clLinear = clZero + clSlope * alphaRad;

  // Smooth stall transition using sigmoid blend into post-stall flat-plate regime
  const absAlphaDeg = Math.abs(alphaDeg);
  const stallBlend = 1 / (1 + Math.exp(-(absAlphaDeg - criticalAlphaDeg) / 1.45));

  // Post-stall deep-stall curve: 1.15 * sin(2 * alpha)
  const clPostStall = 1.12 * Math.sin(2 * alphaRad) + flapClBoost * 0.35 * Math.cos(alphaRad);
  const cl = THREE.MathUtils.lerp(clLinear, clPostStall, stallBlend);

  // Profile / pressure drag grows sharply past stall
  const cdStall = 1.25 * Math.pow(Math.sin(alphaRad), 2) * (0.25 + 0.75 * stallBlend);
  const cdAlphaSq = 0.045 * alphaRad * alphaRad;

  return {
    cl,
    cdProfile: cdStall + cdAlphaSq,
    stallFactor: stallBlend,
  };
}

// Pre-allocated scratch math helpers (Zero GC in render loop)
const _invQuat = new THREE.Quaternion();
const _worldForce = new THREE.Vector3();
const _bodyForce = new THREE.Vector3();
const _bodyTorque = new THREE.Vector3();
const _windWorld = new THREE.Vector3();
const _vortexWind = new THREE.Vector3();
const _localWind = new THREE.Vector3();
const _surfacePos = new THREE.Vector3();
const _surfaceVelBody = new THREE.Vector3();
const _airVelBody = new THREE.Vector3();
const _omegaCrossR = new THREE.Vector3();
const _surfaceForce = new THREE.Vector3();
const _surfaceTorque = new THREE.Vector3();
const _liftDir = new THREE.Vector3();
const _dragDir = new THREE.Vector3();
const _forwardWorld = new THREE.Vector3();
const _upWorld = new THREE.Vector3();
const _rightWorld = new THREE.Vector3();
const _groundForward = new THREE.Vector3();
const _groundRight = new THREE.Vector3();
const _euler = new THREE.Euler(0, 0, 0, 'YXZ');
const _groundNormal = new THREE.Vector3();
const _relVortex = new THREE.Vector3();
const _projAxis = new THREE.Vector3();
const _radialVec = new THREE.Vector3();
const _tangentialDir = new THREE.Vector3();
const _deltaQuat = new THREE.Quaternion();
const _omegaAxis = new THREE.Vector3();
const _cgVelBody = new THREE.Vector3();
const _cgAirVel = new THREE.Vector3();

// Public reusable vector snapshots for 3D Force Vector visualization
export interface ForceVectorSnapshot {
  liftWorld: THREE.Vector3;
  dragWorld: THREE.Vector3;
  thrustWorld: THREE.Vector3;
  weightWorld: THREE.Vector3;
  vortexTorqueSign: number;
}

export function createInitialState(
  scenario: ScenarioId,
  airfieldId: string = PRIMARY_AIRFIELD.id
): AircraftPhysicsState {
  const state: AircraftPhysicsState = {
    position: new THREE.Vector3(),
    velocity: new THREE.Vector3(),
    quaternion: new THREE.Quaternion(),
    angularVelocity: new THREE.Vector3(),
    propAngle: 0,
    tailRotorAngle: 0,
    wheelAngle: 0,
    smoothAileron: 0,
    smoothElevator: 0,
    smoothRudder: 0,
    smoothFlaps: 0,
    gearDeploy: 1,
    onGround: false,
    crashed: false,
    crashReason: '',
    rotorRpm: 0,
  };

  resetStateForScenario(state, scenario, airfieldId);
  return state;
}

export interface CustomAirSpawn {
  x: number;
  z: number;
  altM: number;
  headingDeg: number;
}

export function resetStateForScenario(
  state: AircraftPhysicsState,
  scenario: ScenarioId,
  airfieldId: string = PRIMARY_AIRFIELD.id,
  customAirSpawn?: CustomAirSpawn
): void {
  state.angularVelocity.set(0, 0, 0);
  state.smoothAileron = 0;
  state.smoothElevator = 0;
  state.smoothRudder = 0;
  state.crashed = false;
  state.crashReason = '';

  const activeBoundM = getActiveMapHalfM();

  if (isCustomTerrainActive() && !customAirSpawn) {
    const centerGround = groundHeightAt(0, 0);
    if (scenario === 'runway') {
      state.position.set(0, centerGround + AIRCRAFT_SPECS.gearHeight - 0.21, 0);
      state.velocity.set(0, 0, 0);
      state.quaternion.setFromEuler(new THREE.Euler(0.025, 0, 0, 'YXZ'));
      state.gearDeploy = 1;
      state.smoothFlaps = 0;
      state.onGround = true;
    } else {
      const startZ = Math.min(720, activeBoundM * 0.45);
      const startY = centerGround + (scenario === 'approach' ? 95 : 175);
      state.position.set(0, startY, startZ);
      state.velocity.set(0, scenario === 'approach' ? -2.2 : 0, -56);
      state.quaternion.setFromEuler(new THREE.Euler(0.015, 0, 0, 'YXZ'));
      state.gearDeploy = scenario === 'approach' ? 1 : 0;
      state.smoothFlaps = scenario === 'approach' ? 1 : 0;
      state.onGround = false;
    }
    return;
  }

  const af = getAirfieldById(airfieldId);
  const hdgRad = THREE.MathUtils.degToRad(af.headingDeg);
  const fx = Math.sin(hdgRad);
  const fz = -Math.cos(hdgRad);
  const yaw = -hdgRad;

  if (scenario === 'runway') {
    const startOffset = af.length * 0.41;
    state.position.set(
      af.x - fx * startOffset,
      af.elevation + AIRCRAFT_SPECS.gearHeight - 0.21,
      af.z - fz * startOffset
    );
    state.velocity.set(0, 0, 0);
    state.quaternion.setFromEuler(new THREE.Euler(0.025, yaw, 0, 'YXZ'));
    state.gearDeploy = 1;
    state.smoothFlaps = 0;
    state.onGround = true;
  } else if (scenario === 'airborne') {
    if (customAirSpawn) {
      const cRad = THREE.MathUtils.degToRad(customAirSpawn.headingDeg);
      const cFx = Math.sin(cRad);
      const cFz = -Math.cos(cRad);
      const speed = 58;
      // Start 900m behind the selected target looking right toward it
      state.position.set(
        THREE.MathUtils.clamp(customAirSpawn.x - cFx * 900, -activeBoundM + 300, activeBoundM - 300),
        customAirSpawn.altM,
        THREE.MathUtils.clamp(customAirSpawn.z - cFz * 900, -activeBoundM + 300, activeBoundM - 300)
      );
      state.velocity.set(cFx * speed, 0, cFz * speed);
      state.quaternion.setFromEuler(new THREE.Euler(0.02, -cRad, 0, 'YXZ'));
    } else {
      // Default scenic Quy Nhon Bay spawn facing Trung tam Y te Quy Nhon (0,0), Xuan Dieu beach & Cau Thi Nai
      const bayStart = geoToWorld(13.7605, 109.2455);
      const bayHdgDeg = 332;
      const bayRad = THREE.MathUtils.degToRad(bayHdgDeg);
      const bFx = Math.sin(bayRad);
      const bFz = -Math.cos(bayRad);
      const speed = 58;
      state.position.set(bayStart.x, 285, bayStart.z);
      state.velocity.set(bFx * speed, 0, bFz * speed);
      state.quaternion.setFromEuler(new THREE.Euler(0.02, -bayRad, 0, 'YXZ'));
    }
    state.gearDeploy = 0;
    state.smoothFlaps = 0;
    state.onGround = false;
  } else if (scenario === 'vortex_canyon') {
    // Positioned over Dam Thi Nai heading ENE directly over Cau Thi Nai & Phuong Mai Peninsula
    const startPt = geoToWorld(13.809, 109.2255);
    const vHdg = 71;
    const vYaw = -THREE.MathUtils.degToRad(vHdg);
    const vFx = Math.sin(THREE.MathUtils.degToRad(vHdg));
    const vFz = -Math.cos(THREE.MathUtils.degToRad(vHdg));
    state.position.set(startPt.x, 215, startPt.z);
    state.velocity.set(vFx * 62, 0, vFz * 62);
    state.quaternion.setFromEuler(new THREE.Euler(0.02, vYaw, 0, 'YXZ'));
    state.gearDeploy = 0;
    state.smoothFlaps = 0;
    state.onGround = false;
  } else {
    // Final Approach aligned cleanly to the chosen perimeter airfield runway
    const appDist = af.length * 0.5 + 1450;
    const appSpeed = 46;
    state.position.set(af.x - fx * appDist, af.elevation + 165, af.z - fz * appDist);
    state.velocity.set(fx * appSpeed, -3.1, fz * appSpeed);
    state.quaternion.setFromEuler(new THREE.Euler(-0.02, yaw, 0, 'YXZ'));
    state.gearDeploy = 1;
    state.smoothFlaps = 1;
    state.onGround = false;
  }
}

/**
 * Evaluates atmospheric wind vector at world position (p) and simulation time (t),
 * combining prevailing wind, turbulent atmospheric gusts, thermal updrafts, and Rankine air vortices.
 */
function sampleAtmosphereWind(
  pos: THREE.Vector3,
  time: number,
  weather: WeatherSettings,
  vortices: VortexField[],
  outWind: THREE.Vector3
): { inVortexIntensity: number; inThermalMs: number; activeVortexName: string } {
  // Prevailing wind (windDirectionDeg = FROM direction; e.g. 0 = blowing from North (+Z direction))
  const windMs = weather.windSpeedKts * 0.514444;
  const dirRad = THREE.MathUtils.degToRad(weather.windDirectionDeg);
  // Blowing FROM north (0 deg) means wind vector travels toward +Z
  const wx = -Math.sin(dirRad) * windMs;
  const wz = Math.cos(dirRad) * windMs;

  // Spatial/temporal smooth atmospheric turbulence
  const turb = weather.turbulenceIntensity;
  const gx =
    turb *
    3.6 *
    (Math.sin(pos.x * 0.011 + time * 1.3) * Math.cos(pos.z * 0.009 - time * 0.8) +
      0.5 * Math.sin(pos.y * 0.03 + time * 2.4));
  const gy =
    turb *
    2.4 *
    (Math.sin(pos.z * 0.013 + time * 1.7) * Math.cos(pos.x * 0.012 + time * 1.1));
  const gz =
    turb *
    3.6 *
    (Math.cos(pos.x * 0.01 - time * 1.4) * Math.sin(pos.z * 0.012 + time * 0.9));

  outWind.set(wx + gx, gy, wz + gz);

  // Add ridge lift when wind blows up sloped hills
  const groundH = groundHeightAt(pos.x, pos.z);
  const agl = Math.max(0, pos.y - groundH);
  let inThermalMs = 0;
  let inVortexIntensity = 0;
  let activeVortexName = '';

  if (agl < 320 && windMs > 2) {
    groundNormalAt(pos.x, pos.z, _groundNormal);
    const slopeLift = Math.max(0, -(_groundNormal.x * wx + _groundNormal.z * wz)) * 0.45;
    const ridgeFade = Math.exp(-agl / 180);
    const ridgeUpdraft = slopeLift * ridgeFade;
    outWind.y += ridgeUpdraft;
    inThermalMs += ridgeUpdraft;
  }

  // Evaluate 3D Rankine vortex filaments & thermal updraft columns
  for (let i = 0; i < vortices.length; i++) {
    const v = vortices[i];
    _relVortex.subVectors(pos, v.center);

    if (v.type === 'vortex') {
      // Distance along and perpendicular to vortex filament axis
      const along = _relVortex.dot(v.axis);
      const axialFade = Math.exp(-(along * along) / (2 * (v.radius * 2.6) * (v.radius * 2.6)));
      if (axialFade < 0.02) continue;

      _projAxis.copy(v.axis).multiplyScalar(along);
      _radialVec.subVectors(_relVortex, _projAxis);
      const r = _radialVec.length();
      const coreR = v.radius * 0.36;

      if (r > 0.5 && r < v.radius * 2.8) {
        // Rankine / Lamb-Oseen vortex tangential velocity profile:
        // V_theta(r) = (Gamma / (2*pi*r)) * (1 - exp(-(r/r_core)^2))
        const gamma = v.circulation * weather.vortexStrength;
        const vTheta =
          (gamma / (2 * Math.PI * r)) *
          (1 - Math.exp(-(r * r) / (coreR * coreR))) *
          axialFade;

        // Tangential vector = axis x radialVec normalized
        _tangentialDir.crossVectors(v.axis, _radialVec).normalize();
        outWind.addScaledVector(_tangentialDir, vTheta);

        const intensity = Math.min(1, (Math.abs(vTheta) / 14) * axialFade);
        if (intensity > inVortexIntensity) {
          inVortexIntensity = intensity;
          activeVortexName = v.name;
        }
      }
    } else {
      // Thermal updraft column
      const horizDist = Math.hypot(_relVortex.x, _relVortex.z);
      const vertDist = Math.abs(_relVortex.y);
      if (horizDist < v.radius * 1.8 && vertDist < 420) {
        const bell = Math.exp(-(horizDist * horizDist) / (2 * (v.radius * 0.55) * (v.radius * 0.55)));
        const heightProfile = Math.exp(-(vertDist * vertDist) / (2 * 260 * 260));
        const updraft = (v.circulation / 500) * weather.vortexStrength * bell * heightProfile;
        outWind.y += updraft;
        inThermalMs += updraft;
        // Subtle inward swirl at thermal core
        if (horizDist > 2) {
          _tangentialDir.set(-_relVortex.z, 0, _relVortex.x).normalize();
          outWind.addScaledVector(_tangentialDir, updraft * 0.45);
        }
        if (bell * heightProfile > 0.25 && !activeVortexName) {
          activeVortexName = v.name;
        }
      }
    }
  }

  return { inVortexIntensity, inThermalMs, activeVortexName };
}

/**
 * Advances the 6-DOF aerodynamic simulation by `dt` seconds (using 4 sub-steps for rock-solid stability).
 */
export function stepAircraftPhysics(
  state: AircraftPhysicsState,
  inputs: ControlInputs,
  weather: WeatherSettings,
  vortices: VortexField[],
  dt: number,
  elapsedTime: number,
  telemetryOut: AeroTelemetry,
  vectorsOut: ForceVectorSnapshot
): void {
  const clampedDt = Math.min(dt, 0.05);
  const subSteps = 4;
  const subDt = clampedDt / subSteps;

  // Smooth control surface actuator response (elevator is smoothed per-substep after anti-stall limiting)
  const actuatorRate = 9.0;
  const alphaAct = 1 - Math.exp(-actuatorRate * clampedDt);
  const subActAlpha = 1 - Math.exp(-11.5 * subDt);
  state.smoothAileron = THREE.MathUtils.lerp(state.smoothAileron, inputs.roll, alphaAct);
  state.smoothRudder = THREE.MathUtils.lerp(state.smoothRudder, inputs.yaw, alphaAct);
  state.smoothFlaps = THREE.MathUtils.lerp(state.smoothFlaps, inputs.flaps, 1 - Math.exp(-2.8 * clampedDt));
  state.gearDeploy = THREE.MathUtils.lerp(state.gearDeploy, inputs.gearDown ? 1 : 0, 1 - Math.exp(-2.5 * clampedDt));

  if (state.crashed) {
    telemetryOut.crashed = true;
    telemetryOut.crashReason = state.crashReason;
    telemetryOut.antiStallActive = false;
    return;
  }

  let latestLiftN = 0;
  let latestDragN = 0;
  let latestInducedDragN = 0;
  let latestParasiticDragN = 0;
  let latestThrustN = 0;
  let latestCl = 0;
  let latestCd = 0;
  let latestAoaDeg = 0;
  let latestSideslipDeg = 0;
  let latestAirspeedMs = 0;
  let latestRho = 1.225;
  let latestGamma = 0;
  let latestInVortex = 0;
  let latestInThermal = 0;
  let latestVortexName = '';
  let latestGroundEffect = 0;
  let latestStallFactor = 0;
  let latestAntiStallActive = false;

  for (let step = 0; step < subSteps; step++) {
    const t = elapsedTime + step * subDt;

    // 1. Atmospheric density (ISA exponential model)
    const altM = Math.max(0, state.position.y);
    const rho = 1.225 * Math.exp(-altM / 8500) * weather.airDensityScale;
    latestRho = rho;

    // 2. Orientation basis & world->body quaternion
    _invQuat.copy(state.quaternion).invert();
    _forwardWorld.set(0, 0, -1).applyQuaternion(state.quaternion);
    _upWorld.set(0, 1, 0).applyQuaternion(state.quaternion);
    _rightWorld.set(1, 0, 0).applyQuaternion(state.quaternion);

    // 3. Ground height & Ground Effect factor
    const groundY = groundHeightAt(state.position.x, state.position.z);
    const agl = Math.max(0, state.position.y - groundY);
    const heightSpanRatio = Math.max(0.08, agl / AIRCRAFT_SPECS.wingSpan);
    // Hoerner ground effect factor: phi = (16 * h/b)^2 / (1 + (16 * h/b)^2)
    const hoernerTerm = 16 * heightSpanRatio;
    const inducedDragFactor = Math.min(1, (hoernerTerm * hoernerTerm) / (1 + hoernerTerm * hoernerTerm));
    const groundEffectStrength = 1 - inducedDragFactor;
    latestGroundEffect = groundEffectStrength;

    _bodyForce.set(0, 0, 0);
    _bodyTorque.set(0, 0, 0);

    // Gravity in body frame
    const weightN = AIRCRAFT_SPECS.mass * AIRCRAFT_SPECS.gravity;
    _worldForce.set(0, -weightN, 0);
    _bodyForce.add(_worldForce.clone().applyQuaternion(_invQuat));

    // 4. Sample ambient wind at CG + evaluate aerodynamic surfaces
    const windInfo = sampleAtmosphereWind(state.position, t, weather, vortices, _windWorld);
    latestInVortex = windInfo.inVortexIntensity;
    latestInThermal = windInfo.inThermalMs;
    latestVortexName = windInfo.activeVortexName;

    // CG airspeed for telemetry & propulsion
    _cgVelBody.copy(state.velocity).applyQuaternion(_invQuat);
    _localWind.copy(_windWorld).applyQuaternion(_invQuat);
    _cgAirVel.subVectors(_cgVelBody, _localWind);
    const cgSpeed = _cgAirVel.length();
    latestAirspeedMs = cgSpeed;

    // 4b. Active Anti-Stall Alpha & Low-Airspeed Pitch Limiter (protects S/W keys, virtual stick & Instructor)
    let targetPitchCmd = inputs.pitch;
    let subAntiStallActive = false;
    const isAirborneForLimiter = !state.onGround && agl > 2.2 && cgSpeed > 14;
    if (inputs.antiStallLimiter && isAirborneForLimiter) {
      const cgAlphaDeg = THREE.MathUtils.radToDeg(
        Math.atan2(-_cgAirVel.y, Math.max(1.5, Math.abs(-_cgAirVel.z)))
      );
      const pitchRateDeg = THREE.MathUtils.radToDeg(state.angularVelocity.x);
      // Predictive AoA looks 0.24s ahead so crisp S/W pulls arrest before crossing critical stall AoA
      const predictedAoaDeg = cgAlphaDeg + pitchRateDeg * 0.24;
      const rollWingMargin = Math.min(1.6, Math.abs(state.angularVelocity.z) * 0.65);

      const stallSpeedMs = 27.5 - state.smoothFlaps * 2.2;
      const lowSpeedFrac = THREE.MathUtils.clamp((stallSpeedMs + 8.0 - cgSpeed) / 8.0, 0, 1);

      const basePosSoft = 9.5 - state.smoothFlaps * 0.5;
      const basePosHard = 12.0 - state.smoothFlaps * 0.6 - rollWingMargin;
      const posSoftDeg = THREE.MathUtils.lerp(basePosSoft, 3.5, lowSpeedFrac);
      const posHardDeg = Math.max(posSoftDeg + 1.0, THREE.MathUtils.lerp(basePosHard, 5.5, lowSpeedFrac));

      const negSoftDeg = -7.8 + rollWingMargin * 0.7;
      const negHardDeg = Math.min(negSoftDeg - 1.0, -10.2 + rollWingMargin * 0.85);

      if (predictedAoaDeg > posSoftDeg && targetPitchCmd > 0) {
        const taper = THREE.MathUtils.clamp(
          (predictedAoaDeg - posSoftDeg) / Math.max(0.5, posHardDeg - posSoftDeg),
          0,
          1
        );
        targetPitchCmd *= 1 - taper;
        subAntiStallActive = true;
      }
      if (predictedAoaDeg > posHardDeg) {
        const excess = predictedAoaDeg - posHardDeg;
        const restore = THREE.MathUtils.clamp(
          -excess * 0.19 - Math.max(0, pitchRateDeg) * 0.016,
          -0.8,
          0
        );
        targetPitchCmd = Math.min(targetPitchCmd, restore);
        subAntiStallActive = true;
      }

      if (predictedAoaDeg < negSoftDeg && targetPitchCmd < 0) {
        const taper = THREE.MathUtils.clamp(
          (negSoftDeg - predictedAoaDeg) / Math.max(0.5, negSoftDeg - negHardDeg),
          0,
          1
        );
        targetPitchCmd *= 1 - taper;
        subAntiStallActive = true;
      }
      if (predictedAoaDeg < negHardDeg) {
        const excess = negHardDeg - predictedAoaDeg;
        const restore = THREE.MathUtils.clamp(
          excess * 0.19 - Math.min(0, pitchRateDeg) * 0.016,
          0,
          0.8
        );
        targetPitchCmd = Math.max(targetPitchCmd, restore);
        subAntiStallActive = true;
      }

      // Gentle nose-lowering recovery if airspeed drops dangerously low while nose is pitched high
      if (cgSpeed < stallSpeedMs + 2.5 && _forwardWorld.y > 0.12 && agl > 8) {
        const noseDropBlend =
          THREE.MathUtils.clamp((stallSpeedMs + 2.5 - cgSpeed) / 6.5, 0, 1) *
          THREE.MathUtils.clamp((_forwardWorld.y - 0.12) * 2.2, 0, 1);
        targetPitchCmd = Math.min(targetPitchCmd, -0.34 * noseDropBlend);
        if (noseDropBlend > 0.08) subAntiStallActive = true;
      }
    }
    state.smoothElevator = THREE.MathUtils.lerp(state.smoothElevator, targetPitchCmd, subActAlpha);

    // Thrust along -Z (with slight P-factor / prop wash yaw torque at high power, low speed)
    const speedEfficiency = Math.max(0.42, 1.0 - (cgSpeed / 125) * 0.45);
    const thrustN = AIRCRAFT_SPECS.maxThrust * inputs.throttle * (rho / 1.225) * speedEfficiency;
    _bodyForce.z -= thrustN;
    latestThrustN = thrustN;
    // Subtle propeller reaction roll torque + P-factor yaw
    _bodyTorque.z += inputs.throttle * 140;
    _bodyTorque.y += inputs.throttle * 95 * Math.max(0, 1 - cgSpeed / 45);

    // 5. Multi-surface aerodynamic evaluation (Left Wing, Right Wing, H-Stab, V-Stab, Fuselage)
    let totalLiftBodyY = 0;
    let totalDragBodyZ = 0;
    let totalInducedDrag = 0;
    let totalParasiticDrag = 0;

    // Helper for left/right main wing panels
    // Each panel samples local vortex wind at its spanwise position so rolling vortex shears feel REAL!
    const wingPanels = [
      { side: -1, xPos: -2.65, aileronSign: -1 }, // Left wing: negative roll input lifts left wing? Wait:
      // Let's check sign!
      // Roll RIGHT (inputs.roll > 0): we want right wing DOWN, left wing UP -> negative omega.z!
      // So Left Wing (+L) needs MORE lift (+aileron deflection down -> +CL), Right Wing needs LESS lift (-CL)!
      // Therefore: Left wing deltaCL = +smoothAileron * coeff, Right wing deltaCL = -smoothAileron * coeff!
      // Torque.z = r_x * F_y. For Left wing r_x = -2.65, +F_y gives negative Torque.z = RIGHT ROLL!
      { side: 1, xPos: 2.65, aileronSign: 1 },
    ];

    let avgCl = 0;
    let avgCd = 0;
    let avgAlpha = 0;
    let avgStall = 0;

    for (let w = 0; w < 2; w++) {
      const panel = wingPanels[w];
      _surfacePos.set(panel.xPos, 0.05, 0.08);
      // Sample local wind at wing panel world position for true asymmetric vortex torque!
      const panelWorldPos = _surfacePos.clone().applyQuaternion(state.quaternion).add(state.position);
      sampleAtmosphereWind(panelWorldPos, t, weather, vortices, _vortexWind);
      _localWind.copy(_vortexWind).applyQuaternion(_invQuat);

      // V_surface = V_cg + omega x r - V_wind_body
      _omegaCrossR.crossVectors(state.angularVelocity, _surfacePos);
      _surfaceVelBody.copy(_cgVelBody).add(_omegaCrossR);
      _airVelBody.subVectors(_surfaceVelBody, _localWind);

      const speed = _airVelBody.length();
      if (speed > 0.5) {
        // Angle of attack: forward is -Z, up is +Y. Relative airflow comes from -airVelBody.
        // If aircraft moves forward (-Z) and sinks (-Y), airVelBody.z < 0, airVelBody.y < 0 -> airflow hits bottom -> positive AoA!
        const forwardAir = -_airVelBody.z;
        const alpha = Math.atan2(-_airVelBody.y, Math.max(1.5, Math.abs(forwardAir)));
        const { cl: baseCl, cdProfile, stallFactor } = computeAirfoilCoefficients(alpha, state.smoothFlaps);

        // Aileron deflection + ground effect lift boost
        const aileronDeltaCl = -panel.side * state.smoothAileron * 0.42 * (1 - stallFactor * 0.65);
        const geLiftBoost = 1 + 0.14 * groundEffectStrength;
        const panelCl = (baseCl + aileronDeltaCl) * geLiftBoost;

        // Induced drag with Ground Effect reduction
        const cdInduced =
          ((panelCl * panelCl) / (Math.PI * AIRCRAFT_SPECS.aspectRatio * AIRCRAFT_SPECS.oswaldE)) *
          inducedDragFactor;
        const cdParasitic =
          (AIRCRAFT_SPECS.cd0Base +
            state.gearDeploy * AIRCRAFT_SPECS.cdGear +
            state.smoothFlaps * AIRCRAFT_SPECS.cdFlapPerStage) *
          0.5 +
          cdProfile;
        const panelCd = cdInduced + cdParasitic;

        const qDyn = 0.5 * rho * speed * speed;
        const panelArea = AIRCRAFT_SPECS.wingArea * 0.5;
        const liftMag = qDyn * panelArea * panelCl;
        const dragMag = qDyn * panelArea * panelCd;

        // Lift acts perpendicular to airflow in the Y-Z plane (and slight dihedral inward tilt)
        _dragDir.copy(_airVelBody).normalize().negate();
        _liftDir.set(panel.side * -0.045, -_airVelBody.z, _airVelBody.y).normalize();

        _surfaceForce.copy(_liftDir).multiplyScalar(liftMag).addScaledVector(_dragDir, dragMag);
        _bodyForce.add(_surfaceForce);

        // Torque = r x F
        _surfaceTorque.crossVectors(_surfacePos, _surfaceForce);
        _bodyTorque.add(_surfaceTorque);

        // Adverse yaw from aileron drag differential
        _bodyTorque.y += panel.side * state.smoothAileron * qDyn * 0.08;

        // Stall buffet & asymmetric wing drop near critical AoA
        if (stallFactor > 0.15) {
          const buffet = Math.sin(t * 28 + panel.side * 1.7) * stallFactor * qDyn * 0.18;
          _bodyTorque.x += buffet * 0.6;
          _bodyTorque.z += buffet * 1.4;
        }

        totalLiftBodyY += liftMag;
        totalDragBodyZ += dragMag;
        totalInducedDrag += qDyn * panelArea * cdInduced;
        totalParasiticDrag += qDyn * panelArea * cdParasitic;
        avgCl += panelCl * 0.5;
        avgCd += panelCd * 0.5;
        avgAlpha += alpha * 0.5;
        avgStall += stallFactor * 0.5;
      }
    }

    // 5b. Horizontal Stabilizer + Elevator (at tail +Z = +4.1m)
    {
      _surfacePos.set(0, 0.25, 4.1);
      _omegaCrossR.crossVectors(state.angularVelocity, _surfacePos);
      _surfaceVelBody.copy(_cgVelBody).add(_omegaCrossR);
      _airVelBody.subVectors(_surfaceVelBody, _localWind);
      const speed = _airVelBody.length();
      if (speed > 0.5) {
        const alphaTail = Math.atan2(-_airVelBody.y, Math.max(1.5, Math.abs(-_airVelBody.z)));
        // Positive pitch input (pull back stick) deflects elevator UP -> creates DOWNWARD tail force (-Y) -> pitches nose UP (+torque.x)!
        // Because r.z = +4.1, r x F = (0, 0, +4.1) x (0, F_y, 0) -> torque.x = -4.1 * F_y!
        // So downward tail force (F_y < 0) produces +torque.x (Pitch UP)!
        const propWashSpeed = speed + inputs.throttle * 14;
        const qTail = 0.5 * rho * propWashSpeed * propWashSpeed;
        const tailCl = 3.8 * (alphaTail - state.smoothElevator * 0.34 - 0.015);
        const clampedTailCl = THREE.MathUtils.clamp(tailCl, -1.25, 1.25);
        const tailArea = 2.45;
        const liftTail = qTail * tailArea * clampedTailCl;
        const dragTail = qTail * tailArea * (0.015 + 0.08 * clampedTailCl * clampedTailCl);

        _dragDir.copy(_airVelBody).normalize().negate();
        _liftDir.set(0, -_airVelBody.z, _airVelBody.y).normalize();
        _surfaceForce.copy(_liftDir).multiplyScalar(liftTail).addScaledVector(_dragDir, dragTail);
        _bodyForce.add(_surfaceForce);
        _surfaceTorque.crossVectors(_surfacePos, _surfaceForce);
        _bodyTorque.add(_surfaceTorque);
      }
    }

    // 5c. Vertical Stabilizer + Rudder (at tail +Z = +4.2m, +Y = +0.85m)
    {
      _surfacePos.set(0, 0.85, 4.2);
      _omegaCrossR.crossVectors(state.angularVelocity, _surfacePos);
      _surfaceVelBody.copy(_cgVelBody).add(_omegaCrossR);
      _airVelBody.subVectors(_surfaceVelBody, _localWind);
      const speed = _airVelBody.length();
      if (speed > 0.5) {
        // Sideslip angle beta: if airVelBody.x > 0 (moving right / wind from right), V-stab pushes tail left (-X) -> yaws nose right!
        const beta = Math.atan2(_airVelBody.x, Math.max(1.5, Math.abs(-_airVelBody.z)));
        // Rudder input: +1 (Yaw Right, E key) -> negative omega.y -> need F_x < 0 at tail (+Z):
        // r x F = (0, 0.85, 4.2) x (F_x, 0, 0) -> torque.y = +4.2 * F_x!
        // So F_x < 0 gives negative torque.y = Yaw RIGHT!
        const propWashSpeed = speed + inputs.throttle * 12;
        const qFin = 0.5 * rho * propWashSpeed * propWashSpeed;
        const finCl = -3.4 * beta - state.smoothRudder * 1.15;
        const clampedFinCl = THREE.MathUtils.clamp(finCl, -1.2, 1.2);
        const finArea = 1.65;
        const sideForce = qFin * finArea * clampedFinCl;
        const finDrag = qFin * finArea * (0.012 + 0.06 * clampedFinCl * clampedFinCl);

        _dragDir.copy(_airVelBody).normalize().negate();
        _surfaceForce.set(sideForce, 0, 0).addScaledVector(_dragDir, finDrag);
        _bodyForce.add(_surfaceForce);
        _surfaceTorque.crossVectors(_surfacePos, _surfaceForce);
        _bodyTorque.add(_surfaceTorque);
      }
    }

    // 5d. Fuselage parasitic drag & side-drag
    if (cgSpeed > 0.2) {
      const qFuse = 0.5 * rho * cgSpeed * cgSpeed;
      const fuseDrag = qFuse * 0.42;
      _dragDir.copy(_cgAirVel).normalize().negate();
      _bodyForce.addScaledVector(_dragDir, fuseDrag);
      totalDragBodyZ += fuseDrag;
      totalParasiticDrag += fuseDrag;
    }

    // Angular rotational air damping for smooth feel
    const dampSpeed = Math.max(12, cgSpeed);
    _bodyTorque.x -= state.angularVelocity.x * dampSpeed * 38;
    _bodyTorque.y -= state.angularVelocity.y * dampSpeed * 34;
    _bodyTorque.z -= state.angularVelocity.z * dampSpeed * 28;

    // 6. Landing Gear Ground Contact & Realistic Runway Rollout / Braking Physics
    const minGearHeight = AIRCRAFT_SPECS.gearHeight * (0.38 + 0.62 * state.gearDeploy);
    const compression = groundY + minGearHeight - state.position.y;
    state.onGround = false;

    if (compression > 0) {
      const customMapActive = isCustomTerrainActive();
      const impactSink = -state.velocity.y;
      const overWater = !customMapActive && groundY <= SEA_LEVEL + 0.3;
      const onSmoothRunway = customMapActive ? true : isOnRunway(state.position.x, state.position.z);

      if (overWater && state.position.y < SEA_LEVEL + 1.2) {
        state.crashed = true;
        state.crashReason = 'Va chạm mặt biển';
      } else if (impactSink > 12.0 || (state.gearDeploy < 0.4 && impactSink > 4.5)) {
        state.crashed = true;
        state.crashReason =
          state.gearDeploy < 0.4 ? 'Tiếp đất khi chưa hạ càng đáp' : 'Tốc độ rơi khi tiếp đất quá lớn';
      } else {
        state.onGround = true;

        // Smooth oleo strut travel (equilibrium at ~0.21m under 1G weight, max 0.30m)
        const maxCompression = 0.30;
        if (compression > maxCompression) {
          state.position.y = groundY + minGearHeight - maxCompression;
          if (state.velocity.y < 0) state.velocity.y *= 0.2;
        }

        // Asymmetric oleo spring-damper: absorbs touchdown impact cleanly without harsh pogo bounce
        const normalVel = state.velocity.y;
        const oleoDamp = normalVel < 0 ? 6800 : 3200;
        const springForce = Math.max(0, compression * 48000 - normalVel * oleoDamp);
        _worldForce.set(0, springForce, 0);

        // Effective tire normal load (bounded so transient touchdown compression doesn't lock brakes)
        const netWeightOnWheels = Math.max(0, weightN - totalLiftBodyY * 0.92);
        const normalLoad = Math.min(weightN * 1.35, Math.max(springForce * 0.85, netWeightOnWheels));

        // Project aircraft heading axes onto the horizontal runway plane so pitched flare never injects vertical tire forces
        _groundForward.set(_forwardWorld.x, 0, _forwardWorld.z);
        if (_groundForward.lengthSq() > 1e-4) _groundForward.normalize();
        else _groundForward.set(0, 0, -1);
        _groundRight.set(-_groundForward.z, 0, _groundForward.x);

        const forwardGroundSpeed = state.velocity.dot(_groundForward);
        const lateralSpeed = state.velocity.dot(_groundRight);

        // Low free-rolling resistance (~0.015) preserves natural landing rollout coast;
        // wheel brakes apply realistic progressive ~0.34G runway deceleration
        const surfaceRollCoeff = onSmoothRunway ? 0.015 : 0.042;
        const brakeCoeff = onSmoothRunway ? 0.34 : 0.42;
        const rollingCoeff = inputs.brakes ? brakeCoeff : surfaceRollCoeff;
        const maxFrictionForce = normalLoad * rollingCoeff;

        // Smooth viscous clamp near zero speed so brakes never reverse direction
        const desiredStopForce =
          (Math.abs(forwardGroundSpeed) * AIRCRAFT_SPECS.mass) / Math.max(subDt * 2, 0.02);
        const brakeMag = Math.min(desiredStopForce, maxFrictionForce);
        const brakeForce = -Math.sign(forwardGroundSpeed) * brakeMag;

        // Tire lateral cornering grip proportional to normal load on tires (cancels sideways drift cleanly)
        const maxLateralTireForce = Math.max(2200, normalLoad * 1.05);
        const lateralGrip = THREE.MathUtils.clamp(-lateralSpeed * 3200, -maxLateralTireForce, maxLateralTireForce);

        _worldForce.addScaledVector(_groundForward, brakeForce);
        _worldForce.addScaledVector(_groundRight, lateralGrip);

        // Convert world ground reaction force to body frame
        _bodyForce.add(_worldForce.applyQuaternion(_invQuat));

        const horizSpeed = Math.hypot(forwardGroundSpeed, lateralSpeed);

        // Static Coulomb tire stiction: prevents wind/prop-wash from creeping a parked plane
        const staticLongCap = inputs.brakes ? maxFrictionForce : Math.max(340, normalLoad * 0.05);
        if (horizSpeed < 0.85 && thrustN < staticLongCap * 0.92) {
          _worldForce.copy(_bodyForce).applyQuaternion(state.quaternion);
          const netFwd = _worldForce.dot(_groundForward);
          const netLat = _worldForce.dot(_groundRight);
          const reqFwdCancel = (forwardGroundSpeed * AIRCRAFT_SPECS.mass) / subDt + netFwd;
          const reqLatCancel = (lateralSpeed * AIRCRAFT_SPECS.mass) / subDt + netLat;
          const cancelFwd = THREE.MathUtils.clamp(reqFwdCancel, -staticLongCap, staticLongCap);
          const cancelLat = THREE.MathUtils.clamp(reqLatCancel, -maxLateralTireForce, maxLateralTireForce);
          _worldForce.set(0, 0, 0)
            .addScaledVector(_groundForward, -cancelFwd)
            .addScaledVector(_groundRight, -cancelLat);
          _bodyForce.add(_worldForce.applyQuaternion(_invQuat));

          if (horizSpeed < 0.25 && Math.abs(netFwd) < staticLongCap * 0.9) {
            state.velocity.x *= 0.4;
            state.velocity.z *= 0.4;
            if (Math.hypot(state.velocity.x, state.velocity.z) < 0.08) {
              state.velocity.x = 0;
              state.velocity.z = 0;
            }
          }
        }

        // Ground attitude leveling torque: main gear absorbs pitch smoothly onto wheels
        _euler.setFromQuaternion(state.quaternion, 'YXZ');
        const targetPitch = inputs.brakes ? 0.004 : 0.028;
        if (Math.abs(_euler.z) > 0.65) {
          state.crashed = true;
          state.crashReason = 'Cánh quệt mặt đất khi hạ cánh';
        }
        _bodyTorque.z -= _euler.z * 16000 + state.angularVelocity.z * 3800;
        if (inputs.pitch <= 0.05 || forwardGroundSpeed < 22 || inputs.brakes) {
          _bodyTorque.x -= (_euler.x - targetPitch) * 7500 + state.angularVelocity.x * 3200;
        } else if (_euler.x > 0.24) {
          // Tail-clearance bumper during high-AoA flare rollout
          _bodyTorque.x -= (_euler.x - 0.24) * 14000 + state.angularVelocity.x * 2600;
        }

        // Strong anti-ground-loop yaw damping keeps the aircraft tracking straight down the runway on touchdown
        const groundYawDamp = 6500 + Math.abs(forwardGroundSpeed) * 240;
        _bodyTorque.y -= state.angularVelocity.y * groundYawDamp;

        // Nosewheel / rudder steering on runway
        if (Math.abs(forwardGroundSpeed) > 0.4) {
          _bodyTorque.y -= inputs.yaw * Math.min(1, Math.max(0.25, Math.abs(forwardGroundSpeed) / 10)) * 4200;
        }

        // Coulomb tire directional tracking hold across all rollout speeds:
        // front & rear landing gear contact patches resist crosswind weathervane twisting
        // whenever wheels are planted and the pilot is not actively steering with rudder.
        const tirePlantFactor = THREE.MathUtils.clamp(compression / 0.04, 0, 1);
        if (Math.abs(inputs.yaw) < 0.05 || horizSpeed < 0.35) {
          const tireYawHoldCap =
            Math.max(2400, normalLoad * 1.15) * (inputs.brakes ? 1.35 : 1.0) * tirePlantFactor;
          const reqYawCancel = (state.angularVelocity.y * AIRCRAFT_SPECS.iyy) / subDt + _bodyTorque.y;
          const appliedYawFriction = THREE.MathUtils.clamp(reqYawCancel, -tireYawHoldCap, tireYawHoldCap);
          _bodyTorque.y -= appliedYawFriction;
          if (Math.abs(_bodyTorque.y) < 1.0 && Math.abs(state.angularVelocity.y) < 0.035) {
            state.angularVelocity.y = 0;
          }
        }
      }
    }

    // 7. Integrate Linear & Angular Momentum
    // Convert body force to world space
    _worldForce.copy(_bodyForce).applyQuaternion(state.quaternion);
    state.velocity.addScaledVector(_worldForce, subDt / AIRCRAFT_SPECS.mass);
    state.position.addScaledVector(state.velocity, subDt);

    // Keep aircraft inside active theater perimeter
    const bound = Math.max(400, getActiveMapHalfM() - 120);
    if (state.position.x > bound) {
      state.position.x = bound;
      if (state.velocity.x > 0) state.velocity.x *= -0.4;
    } else if (state.position.x < -bound) {
      state.position.x = -bound;
      if (state.velocity.x < 0) state.velocity.x *= -0.4;
    }
    if (state.position.z > bound) {
      state.position.z = bound;
      if (state.velocity.z > 0) state.velocity.z *= -0.4;
    } else if (state.position.z < -bound) {
      state.position.z = -bound;
      if (state.velocity.z < 0) state.velocity.z *= -0.4;
    }

    // Integrate body angular velocity
    state.angularVelocity.x += (_bodyTorque.x / AIRCRAFT_SPECS.ixx) * subDt;
    state.angularVelocity.y += (_bodyTorque.y / AIRCRAFT_SPECS.iyy) * subDt;
    state.angularVelocity.z += (_bodyTorque.z / AIRCRAFT_SPECS.izz) * subDt;

    // Clamp extreme angular rates to prevent numerical instability
    state.angularVelocity.clampLength(0, 6.0);

    // Integrate quaternion: dq = 0.5 * q * (0, omega)
    const omegaMag = state.angularVelocity.length();
    if (omegaMag > 1e-6) {
      _omegaAxis.copy(state.angularVelocity).divideScalar(omegaMag);
      _deltaQuat.setFromAxisAngle(_omegaAxis, omegaMag * subDt);
      state.quaternion.multiply(_deltaQuat).normalize();
    }

    // Spin propeller and wheels
    const rpmFactor = 18 + inputs.throttle * 145 + cgSpeed * 0.35;
    state.propAngle = (state.propAngle + rpmFactor * subDt) % (Math.PI * 2);
    if (state.onGround) {
      const groundRollSpeed = Math.hypot(state.velocity.x, state.velocity.z);
      state.wheelAngle = (state.wheelAngle + groundRollSpeed * subDt * 2.5) % (Math.PI * 2);
    }

    // Record telemetry from final substep
    if (step === subSteps - 1) {
      latestLiftN = totalLiftBodyY;
      latestDragN = totalDragBodyZ;
      latestInducedDragN = totalInducedDrag;
      latestParasiticDragN = totalParasiticDrag;
      latestCl = avgCl;
      latestCd = avgCd;
      latestAoaDeg = THREE.MathUtils.radToDeg(avgAlpha);
      latestSideslipDeg = THREE.MathUtils.radToDeg(
        Math.atan2(_cgAirVel.x, Math.max(1.5, Math.abs(-_cgAirVel.z)))
      );
      latestStallFactor = avgStall;
      latestAntiStallActive = subAntiStallActive;
      // Kutta-Joukowski Circulation Gamma = L / (rho * V * b)
      latestGamma = cgSpeed > 4 ? totalLiftBodyY / (rho * cgSpeed * AIRCRAFT_SPECS.wingSpan) : 0;

      // Update world-space force vector snapshot for 3D Visualizer
      vectorsOut.liftWorld.copy(_upWorld).multiplyScalar(totalLiftBodyY);
      const dragWorldDir = _cgAirVel.lengthSq() > 0.1
        ? _cgAirVel.clone().normalize().negate().applyQuaternion(state.quaternion)
        : _forwardWorld.clone().negate();
      vectorsOut.dragWorld.copy(dragWorldDir).multiplyScalar(totalDragBodyZ);
      vectorsOut.thrustWorld.copy(_forwardWorld).multiplyScalar(thrustN);
      vectorsOut.weightWorld.set(0, -weightN, 0);
      vectorsOut.vortexTorqueSign = Math.sign(_bodyTorque.z);
    }
  }

  // Update Telemetry output struct
  _euler.setFromQuaternion(state.quaternion, 'YXZ');
  const headingRad = -_euler.y; // 0 = -Z (North), +90 = +X (East)
  let headingDeg = THREE.MathUtils.radToDeg(headingRad) % 360;
  if (headingDeg < 0) headingDeg += 360;

  const groundY = groundHeightAt(state.position.x, state.position.z);
  const weightN = AIRCRAFT_SPECS.mass * AIRCRAFT_SPECS.gravity;

  const nearestHp = findNearestHelipad(state.position.x, state.position.z);

  telemetryOut.vehicleKind = 'fixed_wing';
  telemetryOut.posX = state.position.x;
  telemetryOut.posZ = state.position.z;
  telemetryOut.airspeedMs = latestAirspeedMs;
  telemetryOut.airspeedKts = latestAirspeedMs * 1.94384;
  telemetryOut.airspeedKmh = latestAirspeedMs * 3.6;
  telemetryOut.groundSpeedKts = Math.hypot(state.velocity.x, state.velocity.z) * 1.94384;
  telemetryOut.altitudeM = Math.max(0, state.position.y);
  telemetryOut.aglM = Math.max(0, state.position.y - groundY);
  telemetryOut.verticalSpeedMs = state.velocity.y;
  telemetryOut.headingDeg = headingDeg;
  telemetryOut.pitchDeg = THREE.MathUtils.radToDeg(_euler.x);
  telemetryOut.rollDeg = -THREE.MathUtils.radToDeg(_euler.z); // Right bank = positive degrees
  telemetryOut.aoaDeg = latestAoaDeg;
  telemetryOut.sideslipDeg = latestSideslipDeg;
  telemetryOut.liftN = latestLiftN;
  telemetryOut.dragN = latestDragN;
  telemetryOut.inducedDragN = latestInducedDragN;
  telemetryOut.parasiticDragN = latestParasiticDragN;
  telemetryOut.thrustN = latestThrustN;
  telemetryOut.weightN = weightN;
  telemetryOut.liftToDrag = latestDragN > 10 ? latestLiftN / latestDragN : 0;
  telemetryOut.cl = latestCl;
  telemetryOut.cd = latestCd;
  telemetryOut.gLoad = latestLiftN / weightN;
  telemetryOut.airDensity = latestRho;
  telemetryOut.vortexCirculation = latestGamma;
  telemetryOut.inVortexIntensity = latestInVortex;
  telemetryOut.inThermalMs = latestInThermal;
  telemetryOut.groundEffectFactor = latestGroundEffect;
  telemetryOut.stallWarning = !state.onGround && latestAirspeedMs > 10 && Math.abs(latestAoaDeg) > 13.0;
  telemetryOut.isStalling = !state.onGround && latestAirspeedMs > 10 && latestStallFactor > 0.35;
  telemetryOut.antiStallActive = latestAntiStallActive;
  telemetryOut.onGround = state.onGround;
  telemetryOut.throttle = inputs.throttle;
  telemetryOut.flaps = inputs.flaps;
  telemetryOut.gearDown = inputs.gearDown;
  telemetryOut.brakes = inputs.brakes;
  telemetryOut.crashed = state.crashed;
  telemetryOut.crashReason = state.crashReason;
  telemetryOut.windVectorWorld.copy(_windWorld);
  telemetryOut.activeVortexName = latestVortexName;
  telemetryOut.rotorRpmPct = 0;
  const customMapActive = isCustomTerrainActive();
  telemetryOut.nearestHelipadName = customMapActive ? 'Tâm Map 3D' : nearestHp.helipad.shortLabel;
  telemetryOut.nearestHelipadDistM = customMapActive
    ? Math.hypot(state.position.x, state.position.z)
    : nearestHp.distance;
}
