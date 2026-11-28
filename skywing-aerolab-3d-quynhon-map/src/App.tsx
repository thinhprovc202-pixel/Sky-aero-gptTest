import { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { ControlDock } from './components/ControlDock';
import { CustomMapModal } from './components/CustomMapModal';
import { FlightHudOverlay } from './components/FlightHudOverlay';
import { MenuAndSettingsModal } from './components/MenuAndSettingsModal';
import { MobileFlightThrottle } from './components/MobileFlightThrottle';
import { SessionLogModal } from './components/SessionLogModal';
import { TacticalMapModal } from './components/TacticalMapModal';
import { UnityProjectModal } from './components/UnityProjectModal';
import {
  AIRCRAFT_SPECS,
  createInitialState,
  resetStateForScenario,
  stepAircraftPhysics,
  type CustomAirSpawn,
  type ForceVectorSnapshot,
} from './sim/aerodynamics';
import { findNearestHelipad, geoToWorld, HELIPADS, type QuyNhonLandmarkSpec } from './sim/airfields';
import { createAircraftVisualRig, type AircraftVisualRig } from './sim/aircraftModel';
import { FlightAudioEngine } from './sim/audio';
import { createHelicopterVisualRig, type HelicopterVisualRig } from './sim/helicopterModel';
import {
  HELI_SPECS,
  resetHelicopterForScenario,
  stepHelicopterPhysics,
} from './sim/helicopterPhysics';
import {
  computeInstructorControls,
  computeWorldAimDirection,
  projectWorldPointToViewport,
  type InstructorOutput,
} from './sim/instructor';
import { FlightSessionLogger } from './sim/sessionLogger';
import {
  loadCustomMapFromFiles,
  loadCustomMapFromUrl,
  type LoadedCustomMapHandle,
} from './sim/customMapLoader';
import {
  createCourseCheckpoints,
  createCustomMapCheckpoints,
  createWorldVortices,
  groundHeightAt,
  PRIMARY_AIRFIELD,
  setCustomTerrainSurface,
} from './sim/terrainMath';
import type {
  AeroTelemetry,
  AircraftPresetId,
  AppScreenState,
  CameraMode,
  CamoSchemeId,
  CheckpointGate,
  ControlInputs,
  CustomMapInfo,
  CustomMapTransform,
  DesignViewPreset,
  FlightLogSample,
  GameSettings,
  HelipadSpec,
  MissionStatus,
  PlatformMode,
  ScenarioId,
  VehicleKind,
  WeatherSettings,
} from './sim/types';
import { createWorldEnvironment, type WorldEnvironment } from './sim/world';

function createInitialTelemetry(vehicleKind: VehicleKind = 'helicopter'): AeroTelemetry {
  const startPos = geoToWorld(13.7655, 109.2392);
  const nearestHp = findNearestHelipad(startPos.x, startPos.z);
  const mass = vehicleKind === 'helicopter' ? HELI_SPECS.massKg : AIRCRAFT_SPECS.mass;
  const weight = mass * 9.81;
  return {
    vehicleKind,
    posX: startPos.x,
    posZ: startPos.z,
    airspeedMs: vehicleKind === 'helicopter' ? 24 : 58,
    airspeedKts: vehicleKind === 'helicopter' ? 47 : 113,
    airspeedKmh: vehicleKind === 'helicopter' ? 86 : 209,
    groundSpeedKts: vehicleKind === 'helicopter' ? 47 : 113,
    altitudeM: vehicleKind === 'helicopter' ? 120 : 285,
    aglM: vehicleKind === 'helicopter' ? 115 : 280,
    verticalSpeedMs: 0,
    headingDeg: 345,
    pitchDeg: 0,
    rollDeg: 0,
    aoaDeg: 0,
    sideslipDeg: 0,
    liftN: weight,
    dragN: 420,
    inducedDragN: 180,
    parasiticDragN: 240,
    thrustN: weight,
    weightN: weight,
    liftToDrag: 10.5,
    cl: 0.42,
    cd: 0.04,
    gLoad: 1.0,
    airDensity: 1.19,
    vortexCirculation: 5.2,
    inVortexIntensity: 0,
    inThermalMs: 0,
    groundEffectFactor: 0,
    stallWarning: false,
    isStalling: false,
    antiStallActive: false,
    onGround: false,
    throttle: vehicleKind === 'helicopter' ? 0.5 : 0.72,
    flaps: 0,
    gearDown: vehicleKind === 'helicopter',
    brakes: false,
    crashed: false,
    crashReason: '',
    windVectorWorld: new THREE.Vector3(),
    activeVortexName: '',
    rotorRpmPct: vehicleKind === 'helicopter' ? 98 : 0,
    nearestHelipadName: nearestHp.helipad.shortLabel,
    nearestHelipadDistM: nearestHp.distance,
  };
}

function createInitialMission(totalCheckpoints: number): MissionStatus {
  return {
    id: 'mission-quynhon-sar',
    title: 'Tuần tra Vịnh Quy Nhơn & Hạ cánh Helipad H',
    objectiveText: 'Bay qua các cổng lộ trình và hạ cánh nhẹ xuống bãi đáp chữ H',
    elapsedSec: 0,
    score: 0,
    checkpointsPassed: 0,
    totalCheckpoints,
    landedOnHelipad: false,
    landedHelipadName: '',
    landingGrade: '',
    completed: false,
  };
}

const BUNDLED_MAP_URL = '/assets/maps/quynhon-le-hong-phong.glb';
const BUNDLED_MAP_FILENAME = 'quynhon-le-hong-phong.glb';

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);

  const [screenState, setScreenState] = useState<AppScreenState>('menu');
  const [vehicleKind, setVehicleKind] = useState<VehicleKind>('helicopter');
  const [scenario, setScenario] = useState<ScenarioId>('airborne');
  const [selectedAirfieldId, setSelectedAirfieldId] = useState<string>(PRIMARY_AIRFIELD.id);
  const [tacticalMapOpen, setTacticalMapOpen] = useState(false);
  const [unityModalOpen, setUnityModalOpen] = useState(false);
  const [sessionLogOpen, setSessionLogOpen] = useState(false);
  const [customMapOpen, setCustomMapOpen] = useState(false);
  const [customMapInfo, setCustomMapInfo] = useState<CustomMapInfo | null>(null);
  const [customMapLoading, setCustomMapLoading] = useState(false);
  const [customMapError, setCustomMapError] = useState<string | null>(null);

  const [cameraMode, setCameraMode] = useState<CameraMode>('chase');
  const [platformMode, setPlatformMode] = useState<PlatformMode>(() => {
    if (typeof window === 'undefined') return 'pc';
    const isCoarse = window.matchMedia?.('(pointer: coarse)').matches ?? false;
    return window.innerWidth < 768 || isCoarse ? 'mobile' : 'pc';
  });
  const [dockCollapsed, setDockCollapsed] = useState(true);
  const [showVectors, setShowVectors] = useState(false);
  const [showVortexTrails, setShowVortexTrails] = useState(true);
  const [showVortexZones, setShowVortexZones] = useState(true);
  const [showHudReticle, setShowHudReticle] = useState(true);
  const [audioEnabled, setAudioEnabled] = useState(false);
  const [webglLost, setWebglLost] = useState(false);

  const [settings, setSettings] = useState<GameSettings>({
    cameraSensitivity: 1.0,
    invertY: false,
    audioVolume: 0.72,
    showHud: true,
    highContrastHud: false,
  });

  const [throttle, setThrottle] = useState(0.5);
  const [flaps, setFlaps] = useState<0 | 1 | 2>(0);
  const [gearDown, setGearDown] = useState(true);
  const [brakes, setBrakes] = useState(false);
  const [antiStallLimiter, setAntiStallLimiter] = useState(true);

  const [weather, setWeather] = useState<WeatherSettings>({
    windSpeedKts: 8,
    windDirectionDeg: 320,
    turbulenceIntensity: 0.2,
    vortexStrength: 1.0,
    airDensityScale: 1.0,
  });

  const [telemetry, setTelemetry] = useState<AeroTelemetry>(() =>
    createInitialTelemetry('helicopter')
  );
  const [gatesState, setGatesState] = useState<CheckpointGate[]>(() =>
    createCourseCheckpoints(PRIMARY_AIRFIELD.id, 0.55)
  );
  const [mission, setMission] = useState<MissionStatus>(() =>
    createInitialMission(8)
  );
  const [logSamples, setLogSamples] = useState<FlightLogSample[]>([]);
  const [logStats, setLogStats] = useState({
    count: 0,
    durationSec: 0,
    distanceKm: 0,
    maxSpeedKmh: 0,
    maxAltM: 0,
  });

  const [isMouseSteering, setIsMouseSteering] = useState(false);
  const [mouseStickOffset, setMouseStickOffset] = useState({ x: 0, y: 0 });
  const [customModelName, setCustomModelName] = useState<string | null>(null);
  const [customModelYaw, setCustomModelYaw] = useState(0);
  const [customModelLoading, setCustomModelLoading] = useState(false);
  const [customModelError, setCustomModelError] = useState<string | null>(null);
  const [aircraftPreset, setAircraftPreset] = useState<AircraftPresetId>('bf109');
  const [camoScheme, setCamoScheme] = useState<CamoSchemeId>('forest_splinter');
  const [designView, setDesignView] = useState<DesignViewPreset>('iso');
  const [exportingGlb, setExportingGlb] = useState(false);

  // Mutable simulation refs so React state updates never recreate the WebGL scene
  const screenStateRef = useRef<AppScreenState>(screenState);
  const vehicleKindRef = useRef<VehicleKind>(vehicleKind);
  const scenarioRef = useRef<ScenarioId>(scenario);
  const selectedAirfieldIdRef = useRef<string>(selectedAirfieldId);
  const cameraModeRef = useRef<CameraMode>(cameraMode);
  const aircraftPresetRef = useRef<AircraftPresetId>(aircraftPreset);
  const platformModeRef = useRef<PlatformMode>(platformMode);
  const showVectorsRef = useRef(showVectors);
  const showVortexTrailsRef = useRef(showVortexTrails);
  const showVortexZonesRef = useRef(showVortexZones);
  const weatherRef = useRef<WeatherSettings>(weather);
  const settingsRef = useRef<GameSettings>(settings);
  const modalOpenRef = useRef(false);

  const inputsRef = useRef<ControlInputs>({
    pitch: 0,
    roll: 0,
    yaw: 0,
    throttle: 0.5,
    flaps: 0,
    gearDown: true,
    brakes: false,
    antiStallLimiter: true,
    collectiveDelta: 0,
    autoHover: false,
  });

  const physicsStateRef = useRef((() => {
    const st = createInitialState('airborne', PRIMARY_AIRFIELD.id);
    resetHelicopterForScenario(st, 'airborne');
    return st;
  })());
  const gatesRef = useRef<CheckpointGate[]>(
    createCourseCheckpoints(PRIMARY_AIRFIELD.id, 0.55)
  );
  const missionRef = useRef<MissionStatus>(createInitialMission(8));
  const loggerRef = useRef<FlightSessionLogger>(new FlightSessionLogger());
  const vorticesRef = useRef(createWorldVortices());
  const audioRef = useRef<FlightAudioEngine | null>(null);
  const aircraftRigRef = useRef<AircraftVisualRig | null>(null);
  const heliRigRef = useRef<HelicopterVisualRig | null>(null);
  const worldRef = useRef<WorldEnvironment | null>(null);
  const isSoftwareGlRef = useRef(false);
  const customMapHandleRef = useRef<LoadedCustomMapHandle | null>(null);
  const customMapInfoRef = useRef<CustomMapInfo | null>(null);
  const pendingDesignOffsetRef = useRef<THREE.Vector3 | null>(null);
  const pendingCameraSnapRef = useRef<boolean>(true);
  const mouseSteerRef = useRef({ active: false, startX: 0, startY: 0, pitch: 0, roll: 0 });
  const cockpitLookRef = useRef({
    dragging: false,
    altLookActive: false,
    hasLastMouse: false,
    lastX: 0,
    lastY: 0,
    yaw: 0,
    pitch: 0,
    targetYaw: 0,
    targetPitch: 0,
    locked: true,
    mobileActive: false,
  });
  const pcAimRef = useRef({
    active: false,
    ndcX: 0,
    ndcY: 0,
    smoothNdcX: 0,
    smoothNdcY: 0,
    wheelThrottleDirty: false,
  });
  const pcAimCircleRef = useRef<HTMLDivElement | null>(null);
  const pcNoseCrosshairRef = useRef<HTMLDivElement | null>(null);
  const pcTetherLineRef = useRef<SVGLineElement | null>(null);

  screenStateRef.current = screenState;
  vehicleKindRef.current = vehicleKind;
  scenarioRef.current = scenario;
  selectedAirfieldIdRef.current = selectedAirfieldId;
  cameraModeRef.current = cameraMode;
  aircraftPresetRef.current = aircraftPreset;
  platformModeRef.current = platformMode;
  showVectorsRef.current = showVectors;
  showVortexTrailsRef.current = showVortexTrails;
  showVortexZonesRef.current = showVortexZones;
  weatherRef.current = weather;
  settingsRef.current = settings;
  customMapInfoRef.current = customMapInfo;
  modalOpenRef.current = tacticalMapOpen || unityModalOpen || sessionLogOpen || customMapOpen;

  const syncLogSnapshot = useCallback(() => {
    setLogSamples([...loggerRef.current.getSamples()]);
    setLogStats(loggerRef.current.getStats());
  }, []);

  const handleChangeMobileHeadLook = useCallback(
    (yawRad: number, pitchRad: number, locked: boolean) => {
      cockpitLookRef.current.mobileActive = true;
      cockpitLookRef.current.targetYaw = yawRad;
      cockpitLookRef.current.targetPitch = pitchRad;
      cockpitLookRef.current.locked = locked;
    },
    []
  );

  const handleResetMobileHeadLook = useCallback(() => {
    cockpitLookRef.current.mobileActive = false;
    cockpitLookRef.current.targetYaw = 0;
    cockpitLookRef.current.targetPitch = 0;
  }, []);

  const handleChangePlatformMode = useCallback((nextMode: PlatformMode) => {
    setPlatformMode(nextMode);
    platformModeRef.current = nextMode;
    mouseSteerRef.current.active = false;
    mouseSteerRef.current.pitch = 0;
    mouseSteerRef.current.roll = 0;
    setIsMouseSteering(false);
    setMouseStickOffset({ x: 0, y: 0 });
    cockpitLookRef.current.dragging = false;
    cockpitLookRef.current.altLookActive = false;
    cockpitLookRef.current.hasLastMouse = false;
    cockpitLookRef.current.mobileActive = false;
    cockpitLookRef.current.yaw = 0;
    cockpitLookRef.current.pitch = 0;
    cockpitLookRef.current.targetYaw = 0;
    cockpitLookRef.current.targetPitch = 0;
    pcAimRef.current.active = false;
    pcAimRef.current.ndcX = 0;
    pcAimRef.current.ndcY = 0;
    pcAimRef.current.smoothNdcX = 0;
    pcAimRef.current.smoothNdcY = 0;
  }, []);

  const applyScenarioPreset = useCallback(
    (
      nextScenario: ScenarioId,
      airfieldIdOverride?: string,
      customAirSpawn?: CustomAirSpawn,
      vehicleOverride?: VehicleKind
    ) => {
      const targetVehicle = vehicleOverride ?? vehicleKindRef.current;
      const targetAirfieldId = airfieldIdOverride ?? selectedAirfieldIdRef.current;
      if (airfieldIdOverride) {
        setSelectedAirfieldId(airfieldIdOverride);
        selectedAirfieldIdRef.current = airfieldIdOverride;
      }
      setScenario(nextScenario);
      scenarioRef.current = nextScenario;

      if (targetVehicle === 'helicopter') {
        resetHelicopterForScenario(physicsStateRef.current, nextScenario, customAirSpawn);
      } else {
        resetStateForScenario(
          physicsStateRef.current,
          nextScenario,
          targetAirfieldId,
          customAirSpawn
        );
      }
      pendingCameraSnapRef.current = true;
      pcAimRef.current.active = false;
      pcAimRef.current.ndcX = 0;
      pcAimRef.current.ndcY = 0;
      pcAimRef.current.smoothNdcX = 0;
      pcAimRef.current.smoothNdcY = 0;

      const nextGates = customMapInfoRef.current
        ? createCustomMapCheckpoints(customMapInfoRef.current)
        : createCourseCheckpoints(
            targetAirfieldId,
            targetVehicle === 'helicopter' ? 0.55 : 1.0
          );
      gatesRef.current = nextGates;
      setGatesState(nextGates);

      const freshMission = createInitialMission(nextGates.length);
      missionRef.current = freshMission;
      setMission(freshMission);

      loggerRef.current.reset();
      syncLogSnapshot();

      if (targetVehicle === 'helicopter') {
        const startCollective =
          nextScenario === 'runway' ? 0.42 : nextScenario === 'approach' ? 0.46 : 0.5;
        inputsRef.current.throttle = startCollective;
        inputsRef.current.flaps = 0;
        inputsRef.current.gearDown = true;
        inputsRef.current.brakes = false;
        setThrottle(startCollective);
        setFlaps(0);
        setGearDown(true);
        setBrakes(false);
      } else if (nextScenario === 'runway') {
        inputsRef.current.throttle = 0.0;
        inputsRef.current.flaps = 1;
        inputsRef.current.gearDown = true;
        inputsRef.current.brakes = false;
        setThrottle(0.0);
        setFlaps(1);
        setGearDown(true);
        setBrakes(false);
      } else if (nextScenario === 'approach') {
        inputsRef.current.throttle = 0.42;
        inputsRef.current.flaps = 1;
        inputsRef.current.gearDown = true;
        inputsRef.current.brakes = false;
        setThrottle(0.42);
        setFlaps(1);
        setGearDown(true);
        setBrakes(false);
      } else {
        inputsRef.current.throttle = 0.75;
        inputsRef.current.flaps = 0;
        inputsRef.current.gearDown = false;
        inputsRef.current.brakes = false;
        setThrottle(0.75);
        setFlaps(0);
        setGearDown(false);
        setBrakes(false);
      }
    },
    [syncLogSnapshot]
  );

  const handleChangeVehicleKind = useCallback(
    (nextKind: VehicleKind) => {
      if (nextKind === vehicleKindRef.current) return;
      setVehicleKind(nextKind);
      vehicleKindRef.current = nextKind;
      applyScenarioPreset(scenarioRef.current, selectedAirfieldIdRef.current, undefined, nextKind);
    },
    [applyScenarioPreset]
  );

  const handleStartNewFlight = useCallback(
    (nextVehicle?: VehicleKind, nextScenario?: ScenarioId) => {
      const targetVehicle = nextVehicle ?? vehicleKindRef.current;
      const targetScenario = nextScenario ?? scenarioRef.current;
      if (targetVehicle !== vehicleKindRef.current) {
        setVehicleKind(targetVehicle);
        vehicleKindRef.current = targetVehicle;
      }
      applyScenarioPreset(targetScenario, selectedAirfieldIdRef.current, undefined, targetVehicle);
      setScreenState('playing');
      screenStateRef.current = 'playing';
      // Auto-enable Web Audio on explicit user Start click if volume > 0
      if (!audioRef.current?.isEnabled() && settingsRef.current.audioVolume > 0) {
        audioRef.current?.setEnabled(true);
        audioRef.current?.setVolume(settingsRef.current.audioVolume);
        setAudioEnabled(true);
      }
    },
    [applyScenarioPreset]
  );

  const handleResumeFlight = useCallback(() => {
    setScreenState('playing');
    screenStateRef.current = 'playing';
  }, []);

  const handleUpdateSettings = useCallback((patch: Partial<GameSettings>) => {
    setSettings((prev) => {
      const next = { ...prev, ...patch };
      settingsRef.current = next;
      if (patch.audioVolume !== undefined) {
        audioRef.current?.setVolume(patch.audioVolume);
      }
      return next;
    });
  }, []);

  const handleSpawnAtAirfield = useCallback(
    (airfieldId: string, nextScenario: ScenarioId) => {
      applyScenarioPreset(nextScenario, airfieldId);
      setScreenState('playing');
      screenStateRef.current = 'playing';
    },
    [applyScenarioPreset]
  );

  const handleSpawnAtLandmark = useCallback(
    (landmark: QuyNhonLandmarkSpec) => {
      applyScenarioPreset('airborne', undefined, {
        x: landmark.x,
        z: landmark.z,
        altM: landmark.flyOverAltM,
        headingDeg: landmark.approachHeadingDeg,
      });
      setScreenState('playing');
      screenStateRef.current = 'playing';
    },
    [applyScenarioPreset]
  );

  const handleSpawnAtHelipad = useCallback(
    (helipad: HelipadSpec) => {
      if (vehicleKindRef.current !== 'helicopter') {
        setVehicleKind('helicopter');
        vehicleKindRef.current = 'helicopter';
      }
      const st = physicsStateRef.current;
      applyScenarioPreset('runway', undefined, undefined, 'helicopter');
      const padY = Math.max(helipad.elevation, groundHeightAt(helipad.x, helipad.z));
      st.position.set(helipad.x, padY + 0.12, helipad.z);
      st.velocity.set(0, 0, 0);
      st.quaternion.setFromEuler(new THREE.Euler(0, -THREE.MathUtils.degToRad(20), 0, 'YXZ'));
      st.onGround = true;
      st.rotorRpm = 0.72;
      pendingCameraSnapRef.current = true;
      setScreenState('playing');
      screenStateRef.current = 'playing';
    },
    [applyScenarioPreset]
  );

  const handleReset = useCallback(() => {
    applyScenarioPreset(scenarioRef.current, selectedAirfieldIdRef.current);
  }, [applyScenarioPreset]);

  const handleToggleCameraV = useCallback(() => {
    setCameraMode((prev) => {
      const next: CameraMode = prev === 'cockpit' ? 'chase' : 'cockpit';
      cameraModeRef.current = next;
      return next;
    });
  }, []);

  const handleChangeThrottle = useCallback((val: number) => {
    const clamped = THREE.MathUtils.clamp(val, 0, 1);
    inputsRef.current.throttle = clamped;
    setThrottle(clamped);
  }, []);

  const handleChangeFlaps = useCallback((stage: 0 | 1 | 2) => {
    inputsRef.current.flaps = stage;
    setFlaps(stage);
  }, []);

  const handleToggleGear = useCallback(() => {
    const next = !inputsRef.current.gearDown;
    inputsRef.current.gearDown = next;
    setGearDown(next);
  }, []);

  const handleToggleBrakes = useCallback(() => {
    const next = !inputsRef.current.brakes;
    inputsRef.current.brakes = next;
    setBrakes(next);
  }, []);

  const handleToggleAntiStall = useCallback(() => {
    const next = !inputsRef.current.antiStallLimiter;
    inputsRef.current.antiStallLimiter = next;
    setAntiStallLimiter(next);
  }, []);

  const handleToggleAudio = useCallback(() => {
    setAudioEnabled((prev) => {
      const next = !prev;
      audioRef.current?.setEnabled(next);
      audioRef.current?.setVolume(settingsRef.current.audioVolume);
      return next;
    });
  }, []);

  const handleUploadCustomModel = useCallback(
    async (file: File) => {
      const rig = aircraftRigRef.current;
      if (!rig) return;
      setCustomModelLoading(true);
      setCustomModelError(null);
      try {
        const res = await rig.loadCustomModelFromFile(file, customModelYaw);
        setCustomModelName(res.name);
        setAircraftPreset('custom');
        setVehicleKind('fixed_wing');
        vehicleKindRef.current = 'fixed_wing';
      } catch (err) {
        const rawMsg = err instanceof Error ? err.message : String(err);
        if (/draco/i.test(rawMsg)) {
          setCustomModelError('Tệp .GLB có nén Draco. Hãy xuất lại không tích Compression.');
        } else {
          setCustomModelError(rawMsg || 'Không đọc được tệp mô hình 3D.');
        }
      } finally {
        setCustomModelLoading(false);
      }
    },
    [customModelYaw]
  );

  const handleRotateCustomModel = useCallback(() => {
    setCustomModelYaw((prev) => {
      const next = (prev + 90) % 360;
      aircraftRigRef.current?.setCustomYawOffset(next);
      return next;
    });
  }, []);

  const handleResetDefaultModel = useCallback(() => {
    aircraftRigRef.current?.resetToDefaultModel();
    setCustomModelName(null);
    setCustomModelYaw(0);
    setCustomModelError(null);
    setAircraftPreset('bf109');
  }, []);

  const handleChangeAircraftPreset = useCallback((preset: AircraftPresetId) => {
    setAircraftPreset(preset);
    aircraftRigRef.current?.setAircraftPreset(preset);
  }, []);

  const handleChangeCamoScheme = useCallback((scheme: CamoSchemeId) => {
    setCamoScheme(scheme);
    aircraftRigRef.current?.setCamoScheme(scheme);
  }, []);

  const handleSelectDesignView = useCallback((view: DesignViewPreset) => {
    setDesignView(view);
    setCameraMode('orbit');
    cameraModeRef.current = 'orbit';
    if (view === 'front') {
      pendingDesignOffsetRef.current = new THREE.Vector3(0, 0.8, -14.5);
    } else if (view === 'top') {
      pendingDesignOffsetRef.current = new THREE.Vector3(0, 15.5, 0.15);
    } else if (view === 'side') {
      pendingDesignOffsetRef.current = new THREE.Vector3(-14.5, 1.0, 0);
    } else {
      pendingDesignOffsetRef.current = new THREE.Vector3(12.5, 5.0, 14.0);
    }
  }, []);

  const handleExportGlb = useCallback(async () => {
    setExportingGlb(true);
    try {
      const isHeli = vehicleKindRef.current === 'helicopter';
      const blob = isHeli
        ? await heliRigRef.current?.exportCurrentModelAsGlb()
        : await aircraftRigRef.current?.exportCurrentModelAsGlb();
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = isHeli
        ? 'helicopter_sar_qn1_3d.glb'
        : aircraftPreset === 'bf109'
        ? `bf109_${camoScheme}_3d.glb`
        : aircraftPreset === 'skywing'
        ? 'skywing_3d.glb'
        : 'custom_aircraft_3d.glb';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      setCustomModelError(
        err instanceof Error ? err.message : 'Không thể xuất tệp .GLB.'
      );
    } finally {
      setExportingGlb(false);
    }
  }, [aircraftPreset, camoScheme]);

  const handleDownloadCsv = useCallback(() => {
    const csv = loggerRef.current.toCsv();
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `quynhon_flight_log_${Date.now()}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }, []);

  const handleDownloadJson = useCallback(() => {
    const json = loggerRef.current.toJson();
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `quynhon_flight_log_${Date.now()}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }, []);

  const handleClearLog = useCallback(() => {
    loggerRef.current.reset();
    syncLogSnapshot();
  }, [syncLogSnapshot]);

  const handleImportCustomMapFiles = useCallback(
    async (files: FileList | File[]) => {
      setCustomMapLoading(true);
      setCustomMapError(null);
      try {
        const handle = await loadCustomMapFromFiles(files, isSoftwareGlRef.current);
        customMapHandleRef.current?.dispose();
        customMapHandleRef.current = handle;

        setCustomTerrainSurface(handle.sampler, handle.info.halfExtentM);
        worldRef.current?.setCustomMapGroup(handle.rootGroup);
        customMapInfoRef.current = handle.info;
        setCustomMapInfo(handle.info);

        applyScenarioPreset('airborne');
        setScreenState('playing');
        screenStateRef.current = 'playing';
        setCustomMapOpen(false);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        setCustomMapError(msg || 'Không đọc được tệp bản đồ 3D.');
      } finally {
        setCustomMapLoading(false);
      }
    },
    [applyScenarioPreset]
  );

  const handleLoadBundledMap = useCallback(
    async (startPlaying: boolean) => {
      setCustomMapLoading(true);
      setCustomMapError(null);
      try {
        const handle = await loadCustomMapFromUrl(
          BUNDLED_MAP_URL,
          BUNDLED_MAP_FILENAME,
          isSoftwareGlRef.current
        );
        customMapHandleRef.current?.dispose();
        customMapHandleRef.current = handle;

        setCustomTerrainSurface(handle.sampler, handle.info.halfExtentM);
        worldRef.current?.setCustomMapGroup(handle.rootGroup);
        customMapInfoRef.current = handle.info;
        setCustomMapInfo(handle.info);

        applyScenarioPreset('airborne');
        if (startPlaying) {
          setScreenState('playing');
          screenStateRef.current = 'playing';
          setCustomMapOpen(false);
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        setCustomMapError(msg || 'Không nạp được bản đồ mặc định.');
      } finally {
        setCustomMapLoading(false);
      }
    },
    [applyScenarioPreset]
  );

  const handleUpdateCustomMapTransform = useCallback((nextTransform: CustomMapTransform) => {
    const handle = customMapHandleRef.current;
    if (!handle) return;
    const { info, sampler } = handle.applyTransform(nextTransform);
    setCustomTerrainSurface(sampler, info.halfExtentM);
    customMapInfoRef.current = info;
    setCustomMapInfo(info);

    const st = physicsStateRef.current;
    const gY = groundHeightAt(st.position.x, st.position.z);
    if (st.position.y < gY + 2.0) {
      st.position.y = gY + 18;
      st.onGround = false;
    }

    const nextGates = createCustomMapCheckpoints(info);
    gatesRef.current = nextGates;
    setGatesState(nextGates);
  }, []);

  const handleRespawnOnCustomMap = useCallback(() => {
    applyScenarioPreset('airborne');
    setScreenState('playing');
    screenStateRef.current = 'playing';
  }, [applyScenarioPreset]);

  const handleResetToQuyNhonMap = useCallback(() => {
    worldRef.current?.setCustomMapGroup(null);
    setCustomTerrainSurface(null);
    customMapHandleRef.current?.dispose();
    customMapHandleRef.current = null;
    customMapInfoRef.current = null;
    setCustomMapInfo(null);
    setCustomMapError(null);
    applyScenarioPreset('airborne', PRIMARY_AIRFIELD.id);
    setCustomMapOpen(false);
  }, [applyScenarioPreset]);

  // Tự động nạp bản đồ Lê Hồng Phong - Quy Nhơn (đóng gói sẵn) khi mở game
  useEffect(() => {
    const t = window.setTimeout(() => {
      if (!customMapHandleRef.current) {
        void handleLoadBundledMap(false);
      }
    }, 0);
    return () => window.clearTimeout(t);
  }, [handleLoadBundledMap]);

  // Main Three.js + Dual-Vehicle Simulation Lifecycle (mounted once)
  useEffect(() => {
    const container = canvasMountRef.current;
    if (!container) return;

    const audio = new FlightAudioEngine();
    audio.setVolume(settingsRef.current.audioVolume);
    audioRef.current = audio;

    // Software WebGL guard
    const isSoftwareGl = (() => {
      const probe = document.createElement('canvas').getContext('webgl2');
      if (!probe) return true;
      const ext = probe.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
      const gpu = String(probe.getParameter(param));
      probe.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();
    isSoftwareGlRef.current = isSoftwareGl;

    const isCompactViewport =
      (window.matchMedia?.('(pointer: coarse)').matches ?? false) || window.innerWidth < 768;

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    const maxDpr = isSoftwareGl ? 1 : isCompactViewport ? 1.35 : 1.75;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = isCompactViewport ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
    container.appendChild(renderer.domElement);

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      setWebglLost(true);
    };
    const handleContextRestored = () => {
      setWebglLost(false);
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);

    const scene = new THREE.Scene();

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envRT = pmremGenerator.fromScene(roomEnv, 0.04);
    scene.environment = envRT.texture;
    roomEnv.dispose();
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(
      62,
      container.clientWidth / Math.max(1, container.clientHeight),
      0.5,
      26000
    );

    const orbitControls = new OrbitControls(camera, renderer.domElement);
    orbitControls.enableDamping = !isSoftwareGl;
    orbitControls.dampingFactor = 0.08;
    orbitControls.minDistance = 8;
    orbitControls.maxDistance = 65;
    orbitControls.enabled = false;

    const maxAnisotropy = renderer.capabilities.getMaxAnisotropy();
    const world = createWorldEnvironment(
      scene,
      vorticesRef.current,
      gatesRef.current,
      isSoftwareGl,
      maxAnisotropy,
      isCompactViewport
    );
    worldRef.current = world;
    if (customMapHandleRef.current) {
      world.setCustomMapGroup(customMapHandleRef.current.rootGroup);
    }

    const aircraftRig = createAircraftVisualRig(isSoftwareGl, maxAnisotropy);
    aircraftRig.setCockpitView(cameraModeRef.current === 'cockpit');
    aircraftRigRef.current = aircraftRig;
    scene.add(aircraftRig.root);
    scene.add(aircraftRig.vectorsGroup);
    scene.add(aircraftRig.vortexGroup);

    const heliRig = createHelicopterVisualRig(isSoftwareGl, maxAnisotropy);
    heliRig.setCockpitView(cameraModeRef.current === 'cockpit');
    heliRigRef.current = heliRig;
    scene.add(heliRig.root);
    scene.add(heliRig.vectorsGroup);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    // Keyboard input tracking
    const pressedKeys = new Set<string>();
    const onKeyDown = (e: KeyboardEvent) => {
      const code = e.code;

      if (code === 'Escape' && !e.repeat) {
        if (modalOpenRef.current) {
          setTacticalMapOpen(false);
          setUnityModalOpen(false);
          setSessionLogOpen(false);
          setCustomMapOpen(false);
          return;
        }
        setScreenState((prev) => {
          const next: AppScreenState = prev === 'playing' ? 'paused' : prev === 'paused' ? 'playing' : 'menu';
          screenStateRef.current = next;
          return next;
        });
        return;
      }

      if ((code === 'AltLeft' || code === 'AltRight') && platformModeRef.current === 'pc') {
        e.preventDefault();
        if (!e.repeat && cameraModeRef.current !== 'orbit') {
          cockpitLookRef.current.altLookActive = true;
          cockpitLookRef.current.targetYaw = cockpitLookRef.current.yaw;
          cockpitLookRef.current.targetPitch = cockpitLookRef.current.pitch;
        }
      }
      if (e.repeat) return;
      pressedKeys.add(code);

      if (code === 'Space' && vehicleKindRef.current === 'helicopter') {
        e.preventDefault();
      }

      if (code === 'KeyV') {
        setCameraMode((prev) => (prev === 'cockpit' ? 'chase' : 'cockpit'));
      } else if (code === 'KeyC') {
        const order: CameraMode[] = ['chase', 'cockpit', 'wingtip', 'orbit'];
        const idx = order.indexOf(cameraModeRef.current);
        setCameraMode(order[(idx + 1) % order.length]);
      } else if (code === 'KeyH') {
        setSettings((prev) => {
          const next = { ...prev, showHud: !prev.showHud };
          settingsRef.current = next;
          return next;
        });
      } else if (code === 'KeyU') {
        setShowVectors((v) => !v);
      } else if (code === 'KeyF' && vehicleKindRef.current === 'fixed_wing') {
        const nextStage = ((inputsRef.current.flaps + 1) % 3) as 0 | 1 | 2;
        inputsRef.current.flaps = nextStage;
        setFlaps(nextStage);
      } else if (code === 'KeyG' && vehicleKindRef.current === 'fixed_wing') {
        const nextGear = !inputsRef.current.gearDown;
        inputsRef.current.gearDown = nextGear;
        setGearDown(nextGear);
      } else if (code === 'KeyB') {
        const nextBrakes = !inputsRef.current.brakes;
        inputsRef.current.brakes = nextBrakes;
        setBrakes(nextBrakes);
      } else if (code === 'KeyM') {
        setTacticalMapOpen((o) => !o);
      } else if (code === 'KeyR') {
        handleReset();
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const code = e.code;
      pressedKeys.delete(code);
      if ((code === 'AltLeft' || code === 'AltRight') && platformModeRef.current === 'pc') {
        e.preventDefault();
        if (!pressedKeys.has('AltLeft') && !pressedKeys.has('AltRight')) {
          cockpitLookRef.current.altLookActive = false;
          if (!cockpitLookRef.current.dragging && !cockpitLookRef.current.mobileActive) {
            cockpitLookRef.current.targetYaw = 0;
            cockpitLookRef.current.targetPitch = 0;
          }
        }
      }
    };

    const onPointerDown = (e: PointerEvent) => {
      if (cameraModeRef.current === 'orbit' || screenStateRef.current !== 'playing') return;
      if (cameraModeRef.current === 'cockpit' && e.button === 2) {
        cockpitLookRef.current.dragging = true;
        cockpitLookRef.current.lastX = e.clientX;
        cockpitLookRef.current.lastY = e.clientY;
        cockpitLookRef.current.hasLastMouse = true;
        return;
      }
      if (platformModeRef.current !== 'mobile') return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      mouseSteerRef.current.active = true;
      mouseSteerRef.current.startX = e.clientX;
      mouseSteerRef.current.startY = e.clientY;
      mouseSteerRef.current.pitch = 0;
      mouseSteerRef.current.roll = 0;
      setIsMouseSteering(true);
      setMouseStickOffset({ x: 0, y: 0 });
    };

    const onPointerMove = (e: PointerEvent) => {
      const look = cockpitLookRef.current;
      const sens = settingsRef.current.cameraSensitivity;
      if (look.dragging) {
        const dx = e.clientX - look.lastX;
        const dy = e.clientY - look.lastY;
        look.lastX = e.clientX;
        look.lastY = e.clientY;
        look.hasLastMouse = true;
        look.yaw = THREE.MathUtils.clamp(look.yaw - dx * 0.0055 * sens, -2.25, 2.25);
        look.pitch = THREE.MathUtils.clamp(look.pitch - dy * 0.005 * sens, -0.85, 0.72);
        look.targetYaw = look.yaw;
        look.targetPitch = look.pitch;
        return;
      }

      if (platformModeRef.current === 'pc' && cameraModeRef.current !== 'orbit') {
        const altHeld = e.altKey || pressedKeys.has('AltLeft') || pressedKeys.has('AltRight');
        if (altHeld) {
          if (!look.altLookActive) {
            look.altLookActive = true;
            look.targetYaw = look.yaw;
            look.targetPitch = look.pitch;
          }
          if (!look.hasLastMouse) {
            look.lastX = e.clientX;
            look.lastY = e.clientY;
            look.hasLastMouse = true;
          }
          const dx = e.clientX - look.lastX;
          const dy = e.clientY - look.lastY;
          look.lastX = e.clientX;
          look.lastY = e.clientY;
          look.targetYaw = THREE.MathUtils.clamp(look.targetYaw - dx * 0.0055 * sens, -2.25, 2.25);
          look.targetPitch = THREE.MathUtils.clamp(look.targetPitch - dy * 0.005 * sens, -0.85, 0.72);
          return;
        }
        if (look.altLookActive) {
          look.altLookActive = false;
          if (!look.mobileActive) {
            look.targetYaw = 0;
            look.targetPitch = 0;
          }
        }
        look.lastX = e.clientX;
        look.lastY = e.clientY;
        look.hasLastMouse = true;
      }

      if (!mouseSteerRef.current.active || platformModeRef.current !== 'mobile') return;
      const maxRadius = window.innerWidth < 640 ? 75 : 110;
      const dx = THREE.MathUtils.clamp(((e.clientX - mouseSteerRef.current.startX) / maxRadius) * sens, -1, 1);
      const dy = THREE.MathUtils.clamp(((e.clientY - mouseSteerRef.current.startY) / maxRadius) * sens, -1, 1);
      mouseSteerRef.current.roll = dx;
      mouseSteerRef.current.pitch = dy;
      setMouseStickOffset({ x: dx, y: dy });
    };

    const onPointerUp = () => {
      cockpitLookRef.current.dragging = false;
      if (!cockpitLookRef.current.altLookActive && !cockpitLookRef.current.mobileActive) {
        cockpitLookRef.current.targetYaw = 0;
        cockpitLookRef.current.targetPitch = 0;
      }
      if (!mouseSteerRef.current.active) return;
      mouseSteerRef.current.active = false;
      mouseSteerRef.current.pitch = 0;
      mouseSteerRef.current.roll = 0;
      setIsMouseSteering(false);
      setMouseStickOffset({ x: 0, y: 0 });
    };

    const onContextMenu = (e: MouseEvent) => {
      if (cameraModeRef.current === 'cockpit') {
        e.preventDefault();
      }
    };

    const onCanvasPointerMove = (e: PointerEvent) => {
      if (
        platformModeRef.current !== 'pc' ||
        cameraModeRef.current === 'orbit' ||
        vehicleKindRef.current === 'helicopter'
      ) {
        return;
      }
      if (
        e.altKey ||
        pressedKeys.has('AltLeft') ||
        pressedKeys.has('AltRight') ||
        cockpitLookRef.current.altLookActive ||
        cockpitLookRef.current.dragging
      ) {
        return;
      }
      const rect = renderer.domElement.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return;
      const ndcX = THREE.MathUtils.clamp(((e.clientX - rect.left) / rect.width) * 2 - 1, -0.96, 0.96);
      const ndcY = THREE.MathUtils.clamp(-(((e.clientY - rect.top) / rect.height) * 2 - 1), -0.92, 0.92);
      pcAimRef.current.active = true;
      pcAimRef.current.ndcX = ndcX;
      pcAimRef.current.ndcY = ndcY;
    };

    const onCanvasPointerLeave = () => {
      if (platformModeRef.current !== 'pc') return;
      pcAimRef.current.active = false;
      pcAimRef.current.ndcX = 0;
      pcAimRef.current.ndcY = 0;
    };

    const onCanvasWheel = (e: WheelEvent) => {
      if (platformModeRef.current !== 'pc' || cameraModeRef.current === 'orbit') return;
      e.preventDefault();
      const step = -Math.sign(e.deltaY) * 0.04;
      if (step !== 0) {
        inputsRef.current.throttle = THREE.MathUtils.clamp(inputsRef.current.throttle + step, 0, 1);
        pcAimRef.current.wheelThrottleDirty = true;
      }
    };

    const onWindowBlur = () => {
      pressedKeys.clear();
      cockpitLookRef.current.altLookActive = false;
      cockpitLookRef.current.hasLastMouse = false;
      cockpitLookRef.current.targetYaw = 0;
      cockpitLookRef.current.targetPitch = 0;
      onPointerUp();
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onWindowBlur);
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    renderer.domElement.addEventListener('pointermove', onCanvasPointerMove);
    renderer.domElement.addEventListener('pointerleave', onCanvasPointerLeave);
    renderer.domElement.addEventListener('wheel', onCanvasWheel, { passive: false });
    renderer.domElement.addEventListener('contextmenu', onContextMenu);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth;
      const h = Math.max(1, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    // Pre-allocated simulation & camera vectors (Zero GC)
    const clock = new THREE.Clock();
    const liveTelemetry = createInitialTelemetry(vehicleKindRef.current);
    const forceVectors: ForceVectorSnapshot = {
      liftWorld: new THREE.Vector3(),
      dragWorld: new THREE.Vector3(),
      thrustWorld: new THREE.Vector3(),
      weightWorld: new THREE.Vector3(),
      vortexTorqueSign: 0,
    };

    const initPos = physicsStateRef.current.position;
    const initFwd = new THREE.Vector3(0, 0, -1).applyQuaternion(physicsStateRef.current.quaternion);
    const _camDesiredPos = new THREE.Vector3();
    const _camDesiredLook = new THREE.Vector3();
    const _camCurrentLook = new THREE.Vector3()
      .copy(initPos)
      .addScaledVector(initFwd, 45)
      .add(new THREE.Vector3(0, 1.9, 0));
    const _camOffset = new THREE.Vector3();
    const _camUp = new THREE.Vector3(0, 1, 0);
    const _prevAircraftPos = new THREE.Vector3().copy(initPos);
    const _aircraftDelta = new THREE.Vector3();
    const _pcAimDirWorld = new THREE.Vector3();
    const _heldAimDirWorld = new THREE.Vector3().copy(initFwd);
    const _heldAimWorldPoint = new THREE.Vector3();
    let hasHeldAimDir = false;
    const _noseAheadWorld = new THREE.Vector3();
    const _cockpitLookLocal = new THREE.Vector3();
    const _cockpitEuler = new THREE.Euler(0, 0, 0, 'YXZ');
    const _instructorOut: InstructorOutput = { pitch: 0, roll: 0, yaw: 0 };
    let hudSyncAccum = 0;
    let logSyncAccum = 0;
    let elapsedTotal = 0;
    let menuOrbitAngle = 0.5;
    let lastCameraMode: CameraMode = cameraModeRef.current;

    camera.position.copy(initPos).addScaledVector(initFwd, -15).add(new THREE.Vector3(0, 3.0, 0));
    camera.lookAt(_camCurrentLook);

    let frameId = 0;
    let disposed = false;

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const tick = () => {
      if (disposed) return;

      const rawDelta = clock.getDelta();
      const dt = Math.min(rawDelta, 0.05) || 1 / 60;
      const curScreen = screenStateRef.current;
      const isPlaying = curScreen === 'playing';
      const isPaused = curScreen === 'paused';
      const isMenu = curScreen === 'menu';
      const isHeli = vehicleKindRef.current === 'helicopter';

      if (!isPaused) {
        elapsedTotal += dt;
      }

      // Toggle vehicle visibility cleanly (zero scene rebuild)
      aircraftRig.root.visible = !isHeli;
      aircraftRig.vectorsGroup.visible = !isHeli && showVectorsRef.current;
      aircraftRig.vortexGroup.visible = !isHeli && showVortexTrailsRef.current;
      heliRig.root.visible = isHeli;
      heliRig.vectorsGroup.visible = isHeli && showVectorsRef.current;

      const phys = physicsStateRef.current;
      _prevAircraftPos.copy(phys.position);

      let throttleChanged = pcAimRef.current.wheelThrottleDirty;
      pcAimRef.current.wheelThrottleDirty = false;
      let gatesUpdated = false;
      let missionUpdated = false;

      if (isPlaying) {
        // 1. Read keyboard / stick / aim inputs
        let pitchIn = 0;
        let rollIn = 0;
        let yawIn = 0;
        let collectiveDelta = 0;

        if (pressedKeys.has('KeyS') || pressedKeys.has('ArrowDown')) pitchIn += 1;
        if (pressedKeys.has('KeyW') || pressedKeys.has('ArrowUp')) pitchIn -= 1;
        if (pressedKeys.has('KeyD') || pressedKeys.has('ArrowRight')) rollIn += 1;
        if (pressedKeys.has('KeyA') || pressedKeys.has('ArrowLeft')) rollIn -= 1;
        if (pressedKeys.has('KeyE')) yawIn += 1;
        if (pressedKeys.has('KeyQ')) yawIn -= 1;

        if (settingsRef.current.invertY) {
          pitchIn = -pitchIn;
        }

        const hasManualKey = pitchIn !== 0 || rollIn !== 0 || yawIn !== 0;

        const lookState = cockpitLookRef.current;
        const isPcFreeLooking =
          platformModeRef.current === 'pc' &&
          (lookState.altLookActive ||
            lookState.dragging ||
            Math.abs(lookState.yaw) > 0.015 ||
            Math.abs(lookState.pitch) > 0.015);

        if (platformModeRef.current === 'mobile') {
          if (mouseSteerRef.current.active) {
            const stickPitch = settingsRef.current.invertY
              ? -mouseSteerRef.current.pitch
              : mouseSteerRef.current.pitch;
            pitchIn = THREE.MathUtils.clamp(pitchIn + stickPitch, -1, 1);
            rollIn = THREE.MathUtils.clamp(rollIn + mouseSteerRef.current.roll, -1, 1);
          }
        } else if (!isHeli) {
          const aim = pcAimRef.current;
          const useInstructor =
            aim.active &&
            !hasManualKey &&
            cameraModeRef.current !== 'orbit' &&
            !phys.crashed;
          if (!isPcFreeLooking) {
            const targetX = useInstructor ? aim.ndcX : 0;
            const targetY = useInstructor ? aim.ndcY : 0;
            const aimAlpha = 1 - Math.exp(-(useInstructor ? 18 : 6) * dt);
            aim.smoothNdcX = THREE.MathUtils.lerp(aim.smoothNdcX, targetX, aimAlpha);
            aim.smoothNdcY = THREE.MathUtils.lerp(aim.smoothNdcY, targetY, aimAlpha);
          }

          if (useInstructor) {
            if (!isPcFreeLooking || !hasHeldAimDir) {
              computeWorldAimDirection(aim.smoothNdcX, aim.smoothNdcY, camera, _pcAimDirWorld);
              _heldAimDirWorld.copy(_pcAimDirWorld);
              hasHeldAimDir = true;
            } else {
              _pcAimDirWorld.copy(_heldAimDirWorld);
            }
            computeInstructorControls(phys, liveTelemetry, _pcAimDirWorld, _instructorOut);
            pitchIn = _instructorOut.pitch;
            rollIn = _instructorOut.roll;
            yawIn = _instructorOut.yaw;
          } else {
            hasHeldAimDir = false;
          }
        }

        const sens = settingsRef.current.cameraSensitivity;
        pitchIn = THREE.MathUtils.clamp(pitchIn * (isHeli ? Math.min(1.25, 0.75 + sens * 0.25) : 1), -1, 1);
        rollIn = THREE.MathUtils.clamp(rollIn * (isHeli ? Math.min(1.25, 0.75 + sens * 0.25) : 1), -1, 1);

        // Collective / Throttle keys
        if (isHeli) {
          if (
            pressedKeys.has('Space') ||
            pressedKeys.has('ShiftLeft') ||
            pressedKeys.has('ShiftRight') ||
            pressedKeys.has('Equal')
          ) {
            collectiveDelta += 1;
            if (inputsRef.current.throttle < 0.62) {
              inputsRef.current.throttle = Math.min(0.62, inputsRef.current.throttle + dt * 0.5);
              throttleChanged = true;
            }
          }
          if (
            pressedKeys.has('ControlLeft') ||
            pressedKeys.has('ControlRight') ||
            pressedKeys.has('KeyZ') ||
            pressedKeys.has('Minus')
          ) {
            collectiveDelta -= 1;
            if (inputsRef.current.throttle > 0.34) {
              inputsRef.current.throttle = Math.max(0.34, inputsRef.current.throttle - dt * 0.4);
              throttleChanged = true;
            }
          }
        } else {
          if (pressedKeys.has('ShiftLeft') || pressedKeys.has('ShiftRight') || pressedKeys.has('Equal')) {
            inputsRef.current.throttle = Math.min(1, inputsRef.current.throttle + dt * 0.45);
            throttleChanged = true;
          }
          if (pressedKeys.has('ControlLeft') || pressedKeys.has('ControlRight') || pressedKeys.has('Minus')) {
            inputsRef.current.throttle = Math.max(0, inputsRef.current.throttle - dt * 0.45);
            throttleChanged = true;
          }
        }

        inputsRef.current.pitch = pitchIn;
        inputsRef.current.roll = rollIn;
        inputsRef.current.yaw = yawIn;
        inputsRef.current.collectiveDelta = collectiveDelta;
        inputsRef.current.autoHover = isHeli && inputsRef.current.brakes;

        // 2. Step Active Physics Solver
        if (isHeli) {
          stepHelicopterPhysics(
            phys,
            inputsRef.current,
            weatherRef.current,
            dt,
            liveTelemetry,
            forceVectors
          );
        } else {
          stepAircraftPhysics(
            phys,
            inputsRef.current,
            weatherRef.current,
            vorticesRef.current,
            dt,
            elapsedTotal,
            liveTelemetry,
            forceVectors
          );
        }

        // 3. Mission Timer, Checkpoint Passages & Helipad Precision Landing
        if (!phys.crashed) {
          missionRef.current.elapsedSec += dt;
          const gates = gatesRef.current;
          for (let i = 0; i < gates.length; i++) {
            if (!gates[i].passed && phys.position.distanceTo(gates[i].position) <= gates[i].radius) {
              gates[i].passed = true;
              gatesUpdated = true;
              missionUpdated = true;
              missionRef.current.checkpointsPassed += 1;
              missionRef.current.score += 250;
              audio.playGateChime();
              loggerRef.current.recordFrame(
                missionRef.current.elapsedSec,
                liveTelemetry,
                cameraModeRef.current,
                missionRef.current.score,
                `Qua cổng #${gates[i].id}`
              );
            }
          }

          if (
            isHeli &&
            phys.onGround &&
            !missionRef.current.landedOnHelipad &&
            missionRef.current.elapsedSec > 4
          ) {
            if (customMapInfoRef.current) {
              missionRef.current.landedOnHelipad = true;
              missionRef.current.landedHelipadName = customMapInfoRef.current.name;
              missionRef.current.landingGrade = 'Hạ cánh bề mặt 3D';
              missionRef.current.score += 500;
              missionRef.current.completed = true;
              missionUpdated = true;
              audio.playMissionSuccessChime();
              loggerRef.current.recordFrame(
                missionRef.current.elapsedSec,
                liveTelemetry,
                cameraModeRef.current,
                missionRef.current.score,
                `Hạ cánh thành công trên Map 3D: ${customMapInfoRef.current.name}`
              );
            } else {
              const nearest = findNearestHelipad(phys.position.x, phys.position.z);
              if (nearest.distance <= nearest.helipad.radius) {
                const isBullseye = nearest.distance <= 8.5;
                missionRef.current.landedOnHelipad = true;
                missionRef.current.landedHelipadName = nearest.helipad.shortLabel;
                missionRef.current.landingGrade = isBullseye
                  ? 'Hạ cánh chuẩn tâm H'
                  : 'Hạ cánh an toàn';
                missionRef.current.score += isBullseye ? 750 : 500;
                missionRef.current.completed = true;
                missionUpdated = true;
                audio.playMissionSuccessChime();
                loggerRef.current.recordFrame(
                  missionRef.current.elapsedSec,
                  liveTelemetry,
                  cameraModeRef.current,
                  missionRef.current.score,
                  `Hạ cánh thành công: ${nearest.helipad.shortLabel}`
                );
              }
            }
          }

          loggerRef.current.recordFrame(
            missionRef.current.elapsedSec,
            liveTelemetry,
            cameraModeRef.current,
            missionRef.current.score
          );
        }
      } else if (isMenu) {
        // Gentle idle rotor/propeller spin while viewing Menu over live 3D Quy Nhon
        phys.propAngle = (phys.propAngle + dt * (isHeli ? 22 : 16)) % (Math.PI * 2);
        phys.tailRotorAngle = (phys.tailRotorAngle + dt * 38) % (Math.PI * 2);
        liveTelemetry.vehicleKind = vehicleKindRef.current;
        liveTelemetry.rotorRpmPct = isHeli ? 82 : 0;
        menuOrbitAngle += dt * 0.14;
      }

      // 4. Update Visual Rig + World
      if (isHeli) {
        heliRig.update(
          phys,
          liveTelemetry,
          forceVectors,
          showVectorsRef.current,
          elapsedTotal
        );
      } else {
        aircraftRig.update(
          phys,
          liveTelemetry,
          forceVectors,
          showVectorsRef.current,
          showVortexTrailsRef.current,
          elapsedTotal,
          isPaused ? 0 : dt
        );
      }

      world.update(
        phys.position,
        weatherRef.current,
        gatesRef.current,
        showVortexZonesRef.current,
        elapsedTotal
      );
      audio.update(liveTelemetry, elapsedTotal);

      // 5. Camera Choreography
      const mode = cameraModeRef.current;
      const modeSwitched = mode !== lastCameraMode;
      lastCameraMode = mode;
      if (modeSwitched) {
        aircraftRig.setCockpitView(mode === 'cockpit');
        heliRig.setCockpitView(mode === 'cockpit');
        cockpitLookRef.current.dragging = false;
        cockpitLookRef.current.altLookActive = false;
        cockpitLookRef.current.mobileActive = false;
        cockpitLookRef.current.yaw = 0;
        cockpitLookRef.current.pitch = 0;
        cockpitLookRef.current.targetYaw = 0;
        cockpitLookRef.current.targetPitch = 0;
      }

      const lookState = cockpitLookRef.current;
      const isPcFreeLooking =
        platformModeRef.current === 'pc' &&
        (lookState.altLookActive ||
          lookState.dragging ||
          Math.abs(lookState.yaw) > 0.015 ||
          Math.abs(lookState.pitch) > 0.015);

      if (platformModeRef.current === 'mobile') {
        const smoothAlpha = 1 - Math.exp(-14 * dt);
        lookState.yaw = THREE.MathUtils.lerp(lookState.yaw, lookState.targetYaw, smoothAlpha);
        lookState.pitch = THREE.MathUtils.lerp(lookState.pitch, lookState.targetPitch, smoothAlpha);
      } else if (lookState.altLookActive) {
        const altAlpha = 1 - Math.exp(-16 * dt);
        lookState.yaw = THREE.MathUtils.lerp(lookState.yaw, lookState.targetYaw, altAlpha);
        lookState.pitch = THREE.MathUtils.lerp(lookState.pitch, lookState.targetPitch, altAlpha);
      } else if (!lookState.dragging) {
        const recenterAlpha = 1 - Math.exp(-8 * dt);
        lookState.yaw = THREE.MathUtils.lerp(lookState.yaw, 0, recenterAlpha);
        lookState.pitch = THREE.MathUtils.lerp(lookState.pitch, 0, recenterAlpha);
      }

      if (isMenu) {
        orbitControls.enabled = false;
        const r = 16.5;
        camera.position.set(
          phys.position.x + Math.cos(menuOrbitAngle) * r,
          phys.position.y + 4.8,
          phys.position.z + Math.sin(menuOrbitAngle) * r
        );
        camera.up.set(0, 1, 0);
        camera.lookAt(phys.position.x, phys.position.y + 1.2, phys.position.z);
      } else if (mode === 'orbit') {
        if (modeSwitched) {
          orbitControls.enabled = true;
          orbitControls.target.copy(phys.position);
          if (!pendingDesignOffsetRef.current) {
            camera.position.copy(phys.position).add(new THREE.Vector3(12.5, 5, 14));
          }
        }
        if (pendingDesignOffsetRef.current) {
          _camOffset.copy(pendingDesignOffsetRef.current).applyQuaternion(phys.quaternion);
          camera.position.copy(phys.position).add(_camOffset);
          camera.up.set(0, 1, 0);
          pendingDesignOffsetRef.current = null;
        }
        _aircraftDelta.subVectors(phys.position, _prevAircraftPos);
        camera.position.add(_aircraftDelta);
        orbitControls.target.copy(phys.position);
        orbitControls.update();
      } else {
        orbitControls.enabled = false;

        if (mode === 'chase') {
          const speedZoom = Math.min(3.5, liveTelemetry.airspeedMs * 0.04);
          const chaseDist = (isHeli ? 14.5 : 13.8) + speedZoom;
          const hasChaseFreeLook =
            platformModeRef.current === 'pc' &&
            (lookState.altLookActive ||
              Math.abs(lookState.yaw) > 0.004 ||
              Math.abs(lookState.pitch) > 0.004);

          if (hasChaseFreeLook) {
            _cockpitEuler.set(lookState.pitch, lookState.yaw, 0, 'YXZ');
            _cockpitLookLocal.set(0, 0, -1).applyEuler(_cockpitEuler);
            _camOffset.copy(_cockpitLookLocal).applyQuaternion(phys.quaternion);
            _camDesiredPos
              .copy(phys.position)
              .addScaledVector(_camOffset, -chaseDist);
            _camDesiredPos.y += isHeli ? 3.3 : 2.4;
            _camDesiredLook.copy(phys.position).addScaledVector(_camOffset, 45);
            _camDesiredLook.y += 1.6;
          } else {
            _camOffset.set(0, 0, -1).applyQuaternion(phys.quaternion);
            _camDesiredPos
              .copy(phys.position)
              .addScaledVector(_camOffset, -chaseDist);
            _camDesiredPos.y += isHeli ? 3.4 : 2.7;
            _camDesiredLook.copy(phys.position).addScaledVector(_camOffset, 45);
            _camDesiredLook.y += isHeli ? 1.5 : 1.9;
          }
          const camGround = groundHeightAt(_camDesiredPos.x, _camDesiredPos.z);
          if (_camDesiredPos.y < camGround + 1.8) _camDesiredPos.y = camGround + 1.8;

          const snapNow = modeSwitched || pendingCameraSnapRef.current;
          pendingCameraSnapRef.current = false;
          const posDamp = snapNow ? 1 : 1 - Math.exp(-(hasChaseFreeLook ? 14 : 8.5) * dt);
          const lookDamp = snapNow ? 1 : 1 - Math.exp(-(hasChaseFreeLook ? 16 : 12) * dt);
          camera.position.lerp(_camDesiredPos, posDamp);
          _camCurrentLook.lerp(_camDesiredLook, lookDamp);
          camera.up.set(0, 1, 0);
          camera.lookAt(_camCurrentLook);
        } else if (mode === 'cockpit') {
          const look = lookState;
          if (isHeli) {
            _camOffset.set(0, 1.48, -0.92).applyQuaternion(phys.quaternion);
            camera.position.copy(phys.position).add(_camOffset);

            _cockpitEuler.set(look.pitch - 0.05, look.yaw, 0, 'YXZ');
            _cockpitLookLocal.set(0, 0, -14).applyEuler(_cockpitEuler);
            _camOffset.set(0, 1.48, -0.92).add(_cockpitLookLocal).applyQuaternion(phys.quaternion);
            _camDesiredLook.copy(phys.position).add(_camOffset);
            _camUp.set(0, 1, 0).applyQuaternion(phys.quaternion);
            camera.up.copy(_camUp);
            camera.lookAt(_camDesiredLook);
          } else if (aircraftPresetRef.current === 'bf109') {
            const gSag = THREE.MathUtils.clamp((1 - liveTelemetry.gLoad) * 0.014, -0.032, 0.024);
            _camOffset.set(0, 0.84 + gSag, 0.38).applyQuaternion(phys.quaternion);
            camera.position.copy(phys.position).add(_camOffset);

            _cockpitEuler.set(look.pitch - 0.06, look.yaw, 0, 'YXZ');
            _cockpitLookLocal.set(0, 0, -14).applyEuler(_cockpitEuler);
            _camOffset.set(0, 0.84 + gSag, 0.38).add(_cockpitLookLocal).applyQuaternion(phys.quaternion);
            _camDesiredLook.copy(phys.position).add(_camOffset);
            _camUp.set(0, 1, 0).applyQuaternion(phys.quaternion);
            camera.up.copy(_camUp);
            camera.lookAt(_camDesiredLook);
          } else {
            _camOffset.set(0, 0.96, -0.05).applyQuaternion(phys.quaternion);
            camera.position.copy(phys.position).add(_camOffset);

            _cockpitEuler.set(look.pitch - 0.02, look.yaw, 0, 'YXZ');
            _cockpitLookLocal.set(0, 0, -14).applyEuler(_cockpitEuler);
            _camOffset.set(0, 0.96, -0.05).add(_cockpitLookLocal).applyQuaternion(phys.quaternion);
            _camDesiredLook.copy(phys.position).add(_camOffset);
            _camUp.set(0, 1, 0).applyQuaternion(phys.quaternion);
            camera.up.copy(_camUp);
            camera.lookAt(_camDesiredLook);
          }
        } else if (mode === 'wingtip') {
          _camOffset.set(-6.4, isHeli ? 2.1 : 1.5, 2.2).applyQuaternion(phys.quaternion);
          camera.position.copy(phys.position).add(_camOffset);
          _camOffset.set(0.8, isHeli ? 1.1 : 0.2, -1.8).applyQuaternion(phys.quaternion);
          _camDesiredLook.copy(phys.position).add(_camOffset);
          _camUp.set(0, 1, 0).applyQuaternion(phys.quaternion);
          camera.up.copy(_camUp);
          camera.lookAt(_camDesiredLook);
        }
      }

      const targetNear = mode === 'cockpit' && !isMenu ? 0.16 : 0.5;
      const targetFov =
        mode === 'cockpit' && !isMenu
          ? 74
          : 58 + Math.min(11, liveTelemetry.airspeedMs * 0.14);
      if (Math.abs(camera.fov - targetFov) > 0.05 || Math.abs(camera.near - targetNear) > 0.01) {
        camera.near = targetNear;
        camera.fov = THREE.MathUtils.damp(camera.fov, targetFov, 8, dt);
        camera.updateProjectionMatrix();
      }

      // 6. Sync React HUD at ~15 Hz
      hudSyncAccum += dt;
      if (hudSyncAccum >= 0.066 || liveTelemetry.crashed || gatesUpdated || throttleChanged || missionUpdated) {
        hudSyncAccum = 0;
        setTelemetry({
          ...liveTelemetry,
          windVectorWorld: liveTelemetry.windVectorWorld.clone(),
        });
        if (throttleChanged) {
          setThrottle(inputsRef.current.throttle);
        }
        if (gatesUpdated) {
          setGatesState(gatesRef.current.map((g) => ({ ...g })));
        }
        if (missionUpdated || (isPlaying && Math.floor(missionRef.current.elapsedSec) !== Math.floor(missionRef.current.elapsedSec - dt))) {
          setMission({ ...missionRef.current });
        }
      }

      logSyncAccum += dt;
      if (logSyncAccum >= 1.0 && (isPlaying || modalOpenRef.current)) {
        logSyncAccum = 0;
        syncLogSnapshot();
      }

      renderer.render(scene, camera);

      // 7. War Thunder PC Aim Reticle (Fixed-Wing PC Mode only)
      if (!isHeli && platformModeRef.current === 'pc' && mode !== 'orbit' && !phys.crashed && isPlaying) {
        const cw = container.clientWidth;
        const ch = container.clientHeight;
        _noseAheadWorld.set(0, 0, -600).applyQuaternion(phys.quaternion).add(phys.position);
        const noseProj = projectWorldPointToViewport(_noseAheadWorld, camera, cw, ch);
        const aim = pcAimRef.current;

        let aimX = cw * 0.5;
        let aimY = ch * 0.48;
        let aimVisible = true;
        if (isPcFreeLooking && hasHeldAimDir) {
          _heldAimWorldPoint.copy(phys.position).addScaledVector(_heldAimDirWorld, 600);
          const heldProj = projectWorldPointToViewport(_heldAimWorldPoint, camera, cw, ch);
          aimX = heldProj.x;
          aimY = heldProj.y;
          aimVisible = heldProj.visible;
        } else {
          aimX = aim.active
            ? (aim.smoothNdcX * 0.5 + 0.5) * cw
            : noseProj.visible
            ? noseProj.x
            : cw * 0.5;
          aimY = aim.active
            ? (-aim.smoothNdcY * 0.5 + 0.5) * ch
            : noseProj.visible
            ? noseProj.y
            : ch * 0.48;
        }

        if (pcAimCircleRef.current) {
          pcAimCircleRef.current.style.opacity = aimVisible ? '1' : '0';
          pcAimCircleRef.current.style.transform = `translate3d(${aimX.toFixed(1)}px, ${aimY.toFixed(1)}px, 0)`;
        }
        if (pcNoseCrosshairRef.current) {
          const nx = noseProj.visible ? noseProj.x : cw * 0.5;
          const ny = noseProj.visible ? noseProj.y : ch * 0.48;
          pcNoseCrosshairRef.current.style.opacity = noseProj.visible ? '1' : '0';
          pcNoseCrosshairRef.current.style.transform = `translate3d(${nx.toFixed(1)}px, ${ny.toFixed(1)}px, 0)`;
          if (pcTetherLineRef.current) {
            const dist = Math.hypot(aimX - nx, aimY - ny);
            pcTetherLineRef.current.setAttribute('x1', nx.toFixed(1));
            pcTetherLineRef.current.setAttribute('y1', ny.toFixed(1));
            pcTetherLineRef.current.setAttribute('x2', aimX.toFixed(1));
            pcTetherLineRef.current.setAttribute('y2', aimY.toFixed(1));
            pcTetherLineRef.current.style.opacity =
              noseProj.visible && aimVisible && dist > 16 ? '1' : '0';
          }
        }
      }

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    if (isSoftwareGl) {
      renderer.render(scene, camera);
      afterDraw(tick);
    } else {
      frameId = requestAnimationFrame(tick);
    }

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onWindowBlur);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      window.removeEventListener('resize', onResize);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      renderer.domElement.removeEventListener('pointermove', onCanvasPointerMove);
      renderer.domElement.removeEventListener('pointerleave', onCanvasPointerLeave);
      renderer.domElement.removeEventListener('wheel', onCanvasWheel);
      renderer.domElement.removeEventListener('contextmenu', onContextMenu);
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);

      orbitControls.dispose();
      aircraftRigRef.current = null;
      heliRigRef.current = null;
      worldRef.current = null;
      aircraftRig.dispose();
      heliRig.dispose();
      setCustomTerrainSurface(null);
      customMapHandleRef.current?.dispose();
      customMapHandleRef.current = null;
      world.dispose();
      envRT.dispose();
      audio.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [handleReset, syncLogSnapshot]);

  return (
    <div className="relative h-[100dvh] w-screen overflow-hidden bg-[#09111d]">
      {/* Dedicated WebGL Mount Container */}
      <div
        ref={canvasMountRef}
        className="fixed inset-0 h-full w-full touch-none cursor-crosshair"
        aria-label="Không gian mô phỏng bay 3D Quy Nhơn"
      />

      {/* WebGL Context Loss Graceful Fallback */}
      {webglLost && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#09111d]/95 p-6 text-center">
          <div className="max-w-md rounded-xl border border-white/15 bg-slate-900 p-6">
            <h2 className="font-display text-xl font-bold text-white">
              Đang khôi phục kết nối đồ họa 3D
            </h2>
            <p className="mt-2 text-sm text-slate-300">
              Ngữ cảnh WebGL tạm thời bị gián đoạn. Hệ thống sẽ tự động khôi phục trong giây lát.
            </p>
          </div>
        </div>
      )}

      {/* 6-Zone Flight HUD Overlay */}
      {screenState === 'playing' && (
        <FlightHudOverlay
          telemetry={telemetry}
          vehicleKind={vehicleKind}
          cameraMode={cameraMode}
          aircraftPreset={aircraftPreset}
          platformMode={platformMode}
          onChangePlatformMode={handleChangePlatformMode}
          scenario={scenario}
          showHudReticle={showHudReticle}
          settings={settings}
          mission={mission}
          gates={gatesState}
          vortices={vorticesRef.current}
          isMouseSteering={isMouseSteering}
          mouseStickOffset={mouseStickOffset}
          pcAimCircleRef={pcAimCircleRef}
          pcNoseCrosshairRef={pcNoseCrosshairRef}
          pcTetherLineRef={pcTetherLineRef}
          selectedAirfieldId={selectedAirfieldId}
          customMap={customMapInfo}
          onOpenFullMap={() => setTacticalMapOpen(true)}
          onOpenCustomMapPortal={() => setCustomMapOpen(true)}
          onOpenMenu={() => setScreenState('paused')}
          onOpenUnityProject={() => setUnityModalOpen(true)}
          onOpenSessionLog={() => {
            syncLogSnapshot();
            setSessionLogOpen(true);
          }}
          onToggleVehicleKind={() =>
            handleChangeVehicleKind(vehicleKind === 'helicopter' ? 'fixed_wing' : 'helicopter')
          }
          onToggleCameraV={handleToggleCameraV}
          onToggleHudVisibility={() => handleUpdateSettings({ showHud: !settings.showHud })}
          onChangeMobileHeadLook={handleChangeMobileHeadLook}
          onResetMobileHeadLook={handleResetMobileHeadLook}
          onResetScenario={handleReset}
        />
      )}

      {/* Main Menu / Pause Overlay */}
      <MenuAndSettingsModal
        screenState={screenState}
        vehicleKind={vehicleKind}
        scenario={scenario}
        settings={settings}
        customMap={customMapInfo}
        onStartNewFlight={handleStartNewFlight}
        onResumeFlight={handleResumeFlight}
        onChangeVehicle={handleChangeVehicleKind}
        onUpdateSettings={handleUpdateSettings}
        onOpenCustomMapPortal={() => setCustomMapOpen(true)}
        onOpenUnityProject={() => setUnityModalOpen(true)}
        onOpenSessionLog={() => {
          syncLogSnapshot();
          setSessionLogOpen(true);
        }}
      />

      {/* Full 15x15 km Quy Nhon OpenStreetMap, Helipad & Landmark Selector */}
      <TacticalMapModal
        open={tacticalMapOpen}
        onClose={() => setTacticalMapOpen(false)}
        aircraftX={telemetry.posX}
        aircraftZ={telemetry.posZ}
        headingDeg={telemetry.headingDeg}
        selectedAirfieldId={selectedAirfieldId}
        onSpawnAtAirfield={handleSpawnAtAirfield}
        onSpawnAtLandmark={handleSpawnAtLandmark}
        onSpawnAtHelipad={handleSpawnAtHelipad}
      />

      {/* 3D Map Import Portal (GLB / GLTF / OBJ / FBX / 3MF) */}
      <CustomMapModal
        open={customMapOpen}
        onClose={() => setCustomMapOpen(false)}
        customMap={customMapInfo}
        loading={customMapLoading}
        error={customMapError}
        onImportFiles={handleImportCustomMapFiles}
        onLoadBundledMap={() => void handleLoadBundledMap(true)}
        onUpdateTransform={handleUpdateCustomMapTransform}
        onRespawnOnCustomMap={handleRespawnOnCustomMap}
        onResetToQuyNhon={handleResetToQuyNhonMap}
      />

      {/* Unity 6 (URP / C#) Complete Project Explorer & ZIP Exporter */}
      <UnityProjectModal
        open={unityModalOpen}
        onClose={() => setUnityModalOpen(false)}
      />

      {/* Flight Session Telemetry Logger & CSV/JSON Export */}
      <SessionLogModal
        open={sessionLogOpen}
        onClose={() => setSessionLogOpen(false)}
        samples={logSamples}
        stats={logStats}
        mission={mission}
        onDownloadCsv={handleDownloadCsv}
        onDownloadJson={handleDownloadJson}
        onClearLog={handleClearLog}
      />

      {/* Mobile Vertical Throttle / Collective Lever */}
      <MobileFlightThrottle
        visible={
          screenState === 'playing' &&
          platformMode === 'mobile' &&
          dockCollapsed &&
          !telemetry.crashed &&
          settings.showHud
        }
        vehicleKind={vehicleKind}
        throttle={throttle}
        brakes={brakes}
        onGround={telemetry.onGround}
        onChangeThrottle={handleChangeThrottle}
        onToggleBrakes={handleToggleBrakes}
      />

      {/* Unified Collapsible Bottom Control Dock */}
      {screenState === 'playing' && settings.showHud && (
        <ControlDock
          collapsed={dockCollapsed}
          onToggleCollapse={() => setDockCollapsed((c) => !c)}
          telemetry={telemetry}
          throttle={throttle}
          onChangeThrottle={handleChangeThrottle}
          flaps={flaps}
          onChangeFlaps={handleChangeFlaps}
          gearDown={gearDown}
          onToggleGear={handleToggleGear}
          brakes={brakes}
          onToggleBrakes={handleToggleBrakes}
          antiStallLimiter={antiStallLimiter}
          onToggleAntiStall={handleToggleAntiStall}
          cameraMode={cameraMode}
          onChangeCamera={setCameraMode}
          platformMode={platformMode}
          onChangePlatformMode={handleChangePlatformMode}
          scenario={scenario}
          onSelectScenario={(s) => applyScenarioPreset(s)}
          weather={weather}
          onChangeWeather={(patch) => setWeather((prev) => ({ ...prev, ...patch }))}
          showVectors={showVectors}
          onToggleVectors={() => setShowVectors((v) => !v)}
          showVortexTrails={showVortexTrails}
          onToggleVortexTrails={() => setShowVortexTrails((v) => !v)}
          showVortexZones={showVortexZones}
          onToggleVortexZones={() => setShowVortexZones((v) => !v)}
          showHudReticle={showHudReticle}
          onToggleHudReticle={() => setShowHudReticle((v) => !v)}
          audioEnabled={audioEnabled}
          onToggleAudio={handleToggleAudio}
          customModelName={customModelName}
          customModelYaw={customModelYaw}
          customModelLoading={customModelLoading}
          customModelError={customModelError}
          onUploadCustomModel={handleUploadCustomModel}
          onRotateCustomModel={handleRotateCustomModel}
          onResetDefaultModel={handleResetDefaultModel}
          aircraftPreset={aircraftPreset}
          onChangeAircraftPreset={handleChangeAircraftPreset}
          camoScheme={camoScheme}
          onChangeCamoScheme={handleChangeCamoScheme}
          designView={designView}
          onSelectDesignView={handleSelectDesignView}
          exportingGlb={exportingGlb}
          onExportGlb={handleExportGlb}
          vehicleKind={vehicleKind}
          onChangeVehicle={handleChangeVehicleKind}
          onSpawnAtHelipad={handleSpawnAtHelipad}
          customMap={customMapInfo}
          onOpenCustomMapPortal={() => setCustomMapOpen(true)}
        />
      )}
    </div>
  );
}
