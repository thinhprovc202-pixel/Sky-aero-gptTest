import * as THREE from 'three';

export type CameraMode = 'chase' | 'cockpit' | 'wingtip' | 'orbit';

export type PlatformMode = 'mobile' | 'pc';

export type VehicleKind = 'helicopter' | 'fixed_wing';

export type AppScreenState = 'menu' | 'playing' | 'paused';

export type AircraftPresetId = 'bf109' | 'skywing' | 'custom';

export type CamoSchemeId = 'forest_splinter' | 'desert_ochre' | 'tropical_jungle';

export type DesignViewPreset = 'iso' | 'front' | 'top' | 'side';

export type ScenarioId = 'runway' | 'airborne' | 'vortex_canyon' | 'approach';

export interface GameSettings {
  cameraSensitivity: number; // 0.4 .. 2.0
  invertY: boolean;
  audioVolume: number; // 0 .. 1
  showHud: boolean;
  highContrastHud: boolean;
}

export interface HelipadSpec {
  id: string;
  name: string;
  shortLabel: string;
  gridLabel: string;
  x: number;
  z: number;
  lat: number;
  lng: number;
  elevation: number;
  radius: number;
}

export interface MissionStatus {
  id: string;
  title: string;
  objectiveText: string;
  elapsedSec: number;
  score: number;
  checkpointsPassed: number;
  totalCheckpoints: number;
  landedOnHelipad: boolean;
  landedHelipadName: string;
  landingGrade: string;
  completed: boolean;
}

export interface FlightLogSample {
  timeSec: number;
  vehicle: VehicleKind;
  lat: number;
  lng: number;
  x: number;
  y: number;
  z: number;
  speedKts: number;
  speedKmh: number;
  aglM: number;
  verticalSpeedMs: number;
  headingDeg: number;
  pitchDeg: number;
  rollDeg: number;
  cameraMode: CameraMode;
  score: number;
  event?: string;
}

export interface ControlInputs {
  pitch: number; // -1 (nose down) to +1 (nose up)
  roll: number; // -1 (left bank) to +1 (right bank)
  yaw: number; // -1 (left rudder/tail) to +1 (right rudder/tail)
  throttle: number; // 0 to 1 (Fixed-wing throttle / Helicopter collective)
  flaps: 0 | 1 | 2; // 0 = 0 deg, 1 = 15 deg, 2 = 30 deg
  gearDown: boolean;
  brakes: boolean;
  antiStallLimiter: boolean;
  collectiveDelta?: number; // -1..+1 direct climb/descend input for helicopter
  autoHover?: boolean;
}

export interface WeatherSettings {
  windSpeedKts: number; // 0 to 35 knots
  windDirectionDeg: number; // 0 to 360 (direction wind is blowing FROM)
  turbulenceIntensity: number; // 0 to 1
  vortexStrength: number; // 0.3 to 2.0 multiplier
  airDensityScale: number; // 0.7 to 1.3 (altitude/temp simulation)
}

export interface VortexField {
  id: string;
  name: string;
  center: THREE.Vector3;
  axis: THREE.Vector3; // normalized vortex axis
  radius: number; // core influence radius (m)
  circulation: number; // gamma (m^2/s)
  type: 'vortex' | 'thermal';
}

export interface CheckpointGate {
  id: number;
  position: THREE.Vector3;
  lookAt: THREE.Vector3;
  radius: number;
  passed: boolean;
  label: string;
}

export interface AeroTelemetry {
  vehicleKind: VehicleKind;
  posX: number;
  posZ: number;
  airspeedMs: number;
  airspeedKts: number;
  airspeedKmh: number;
  groundSpeedKts: number;
  altitudeM: number;
  aglM: number;
  verticalSpeedMs: number;
  headingDeg: number;
  pitchDeg: number;
  rollDeg: number;
  aoaDeg: number;
  sideslipDeg: number;
  liftN: number;
  dragN: number;
  inducedDragN: number;
  parasiticDragN: number;
  thrustN: number;
  weightN: number;
  liftToDrag: number;
  cl: number;
  cd: number;
  gLoad: number;
  airDensity: number;
  vortexCirculation: number; // Gamma (m^2/s) at wingtips / rotor
  inVortexIntensity: number; // 0..1 ambient vortex/turbulence exposure
  inThermalMs: number; // vertical updraft m/s
  groundEffectFactor: number; // 0..1
  stallWarning: boolean;
  isStalling: boolean;
  antiStallActive: boolean;
  onGround: boolean;
  throttle: number;
  flaps: 0 | 1 | 2;
  gearDown: boolean;
  brakes: boolean;
  crashed: boolean;
  crashReason: string;
  windVectorWorld: THREE.Vector3;
  activeVortexName: string;
  rotorRpmPct: number;
  nearestHelipadName: string;
  nearestHelipadDistM: number;
}

export interface AircraftPhysicsState {
  position: THREE.Vector3;
  velocity: THREE.Vector3; // m/s in world space
  quaternion: THREE.Quaternion;
  angularVelocity: THREE.Vector3; // rad/s in body-local space (x=pitch, y=yaw, z=roll)
  propAngle: number;
  tailRotorAngle: number;
  wheelAngle: number;
  smoothAileron: number;
  smoothElevator: number;
  smoothRudder: number;
  smoothFlaps: number;
  gearDeploy: number; // 0 = retracted, 1 = extended
  onGround: boolean;
  crashed: boolean;
  crashReason: string;
  rotorRpm: number; // 0..1 normalized rotor speed
}

export type WorldMode = 'quynhon' | 'custom_3d';

export type CustomMapFormat = 'GLB' | 'GLTF' | 'OBJ' | 'FBX' | '3MF';

export interface CustomMapTransform {
  scale: number;
  yawDeg: 0 | 90 | 180 | 270;
  yOffsetM: number;
}

export interface CustomMapInfo {
  name: string;
  format: CustomMapFormat;
  fileCount: number;
  meshCount: number;
  triangleCount: number;
  rawWidthM: number;
  rawDepthM: number;
  rawHeightM: number;
  widthM: number;
  depthM: number;
  minY: number;
  maxY: number;
  halfExtentM: number;
  spawnX: number;
  spawnY: number;
  spawnZ: number;
  autoNormalized: boolean;
  transform: CustomMapTransform;
}

