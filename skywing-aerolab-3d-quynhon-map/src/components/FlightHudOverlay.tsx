import React from 'react';
import {
  Activity,
  AlertTriangle,
  Box,
  Camera,
  CheckCircle2,
  Code2,
  Compass,
  EyeOff,
  Flag,
  Map as MapIcon,
  Menu,
  Monitor,
  Navigation,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  Smartphone,
  Wind,
} from 'lucide-react';
import { getAirfieldById } from '../sim/airfields';
import type {
  AeroTelemetry,
  AircraftPresetId,
  CameraMode,
  CheckpointGate,
  CustomMapInfo,
  GameSettings,
  MissionStatus,
  PlatformMode,
  ScenarioId,
  VehicleKind,
  VortexField,
} from '../sim/types';
import { Minimap } from './Minimap';
import { MobileCockpitHeadLook } from './MobileCockpitHeadLook';

interface FlightHudOverlayProps {
  telemetry: AeroTelemetry;
  vehicleKind: VehicleKind;
  cameraMode: CameraMode;
  aircraftPreset: AircraftPresetId;
  platformMode: PlatformMode;
  onChangePlatformMode: (mode: PlatformMode) => void;
  scenario: ScenarioId;
  showHudReticle: boolean;
  settings: GameSettings;
  mission: MissionStatus;
  gates: CheckpointGate[];
  vortices: VortexField[];
  isMouseSteering: boolean;
  mouseStickOffset: { x: number; y: number };
  pcAimCircleRef: React.RefObject<HTMLDivElement | null>;
  pcNoseCrosshairRef: React.RefObject<HTMLDivElement | null>;
  pcTetherLineRef: React.RefObject<SVGLineElement | null>;
  selectedAirfieldId: string;
  customMap: CustomMapInfo | null;
  onOpenFullMap: () => void;
  onOpenCustomMapPortal: () => void;
  onOpenMenu: () => void;
  onOpenUnityProject: () => void;
  onOpenSessionLog: () => void;
  onToggleVehicleKind: () => void;
  onToggleCameraV: () => void;
  onToggleHudVisibility: () => void;
  onChangeMobileHeadLook: (yawRad: number, pitchRad: number, locked: boolean) => void;
  onResetMobileHeadLook: () => void;
  onResetScenario: () => void;
}

export const FlightHudOverlay: React.FC<FlightHudOverlayProps> = ({
  telemetry,
  vehicleKind,
  cameraMode,
  aircraftPreset,
  platformMode,
  onChangePlatformMode,
  scenario,
  showHudReticle,
  settings,
  mission,
  gates,
  vortices,
  isMouseSteering,
  mouseStickOffset,
  pcAimCircleRef,
  pcNoseCrosshairRef,
  pcTetherLineRef,
  selectedAirfieldId,
  customMap,
  onOpenFullMap,
  onOpenCustomMapPortal,
  onOpenMenu,
  onOpenUnityProject,
  onOpenSessionLog,
  onToggleVehicleKind,
  onToggleCameraV,
  onToggleHudVisibility,
  onChangeMobileHeadLook,
  onResetMobileHeadLook,
  onResetScenario,
}) => {
  const passedCount = gates.filter((g) => g.passed).length;
  const nextGate = gates.find((g) => !g.passed);
  const activeAirfield = getAirfieldById(selectedAirfieldId);

  const pitchOffsetPx = Math.max(-70, Math.min(70, telemetry.pitchDeg * 2.2));
  const rollRad = (telemetry.rollDeg * Math.PI) / 180;

  const isHeli = vehicleKind === 'helicopter';
  const scenarioLabel = customMap
    ? `Map 3D · ${customMap.name}`
    : scenario === 'runway'
    ? isHeli
      ? 'Bãi đáp H1 TT Y tế'
      : `Đường băng ${activeAirfield.gridLabel}`
    : scenario === 'airborne'
    ? 'Quy Nhơn 15km'
    : scenario === 'vortex_canyon'
    ? 'Cầu Thị Nại'
    : isHeli
    ? 'Hạ cánh bãi H1'
    : `Hạ cánh ${activeAirfield.gridLabel}`;

  const showWarThunderAim =
    !isHeli && platformMode === 'pc' && cameraMode !== 'orbit' && !telemetry.crashed;

  const hc = settings.highContrastHud;
  const cardSurface = hc
    ? 'border-amber-300/60 bg-black/92 text-white'
    : 'border-white/12 bg-[#0b1322]/90 text-slate-100';

  const fmtTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  const cameraBadgeLabel =
    cameraMode === 'cockpit'
      ? 'Buồng lái'
      : cameraMode === 'chase'
      ? 'Góc nhìn thứ 3'
      : cameraMode === 'wingtip'
      ? 'Góc cánh'
      : 'Quan sát 360°';

  // Minimal floating pill when HUD is toggled off via [H]
  if (!settings.showHud && !telemetry.crashed) {
    return (
      <div className="pointer-events-none fixed inset-0 z-10 flex items-start justify-end p-3 sm:p-5">
        <button
          type="button"
          onClick={onToggleHudVisibility}
          className="pointer-events-auto flex min-h-[34px] items-center gap-1.5 rounded-lg border border-white/20 bg-[#0b1322]/90 px-3 py-1.5 text-xs font-medium text-slate-200 hover:text-white cursor-pointer"
        >
          <EyeOff className="h-3.5 w-3.5 text-sky-400" />
          <span>Hiện HUD (H)</span>
        </button>
      </div>
    );
  }

  return (
    <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between p-2.5 sm:p-4">
      {/* Top 3 Zones: Top-Left (Minimap + Telemetry), Top-Center (Compass), Top-Right (Mission + Actions) */}
      <div className="flex flex-col gap-1.5 lg:flex-row lg:items-start lg:justify-between lg:gap-3">
        {/* ZONE 1: Top-Left Cluster (Minimap + Telemetry Readout) */}
        <div className="flex w-full lg:w-auto items-start gap-2 sm:gap-2.5">
          <div className="flex flex-col items-start gap-2 shrink-0">
            <Minimap
              aircraftX={telemetry.posX}
              aircraftZ={telemetry.posZ}
              headingDeg={telemetry.headingDeg}
              gates={gates}
              vortices={vortices}
              selectedAirfieldId={selectedAirfieldId}
              customMap={customMap}
              onOpenFullMap={customMap ? onOpenCustomMapPortal : onOpenFullMap}
            />
            {platformMode === 'mobile' && cameraMode === 'cockpit' && !telemetry.crashed && (
              <MobileCockpitHeadLook
                onChangeLook={onChangeMobileHeadLook}
                onResetLook={onResetMobileHeadLook}
              />
            )}
          </div>

          <div className={`pointer-events-auto min-w-0 flex-1 lg:flex-initial rounded-xl border px-2.5 py-2 sm:px-3.5 sm:py-2 shadow-lg ${cardSurface}`}>
            {/* Row 1: Vehicle + Scenario + Gate Counter */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-x-1.5 sm:gap-x-2">
                <span
                  className={`rounded px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider shrink-0 ${
                    isHeli
                      ? 'bg-amber-400 text-slate-950'
                      : 'bg-sky-500 text-slate-950'
                  }`}
                >
                  {isHeli ? 'Trực thăng' : 'Cánh bằng'}
                </span>
                <h1 className="font-display text-xs sm:text-sm font-bold tracking-wide text-white whitespace-nowrap truncate">
                  {isHeli ? 'SAR-QN1' : aircraftPreset === 'bf109' ? 'Bf 109 G' : 'SkyWing'}
                </h1>
                <span className="text-slate-600 hidden sm:inline" aria-hidden="true">·</span>
                <span className={`hidden sm:inline text-[11px] font-medium whitespace-nowrap truncate ${hc ? 'text-amber-300' : 'text-sky-300'}`}>
                  {scenarioLabel}
                </span>
              </div>
              <span className="font-mono-tabular text-[11px] sm:text-xs font-semibold text-emerald-300 whitespace-nowrap shrink-0 sm:ml-2">
                {passedCount}/{gates.length}
              </span>
            </div>

            {/* Mobile Quick Action Row */}
            <div className="mt-1.5 flex sm:hidden items-center gap-1">
              <button
                type="button"
                onClick={onOpenMenu}
                className="flex flex-1 min-h-[28px] items-center justify-center gap-1 rounded-md border border-white/15 bg-slate-900/90 px-1.5 py-1 text-[10px] font-medium text-white cursor-pointer"
              >
                <Menu className="h-3 w-3 text-sky-400" />
                <span>Menu</span>
              </button>
              <button
                type="button"
                onClick={onToggleVehicleKind}
                className="flex flex-1 min-h-[28px] items-center justify-center gap-1 rounded-md border border-amber-400/40 bg-amber-500/15 px-1.5 py-1 text-[10px] font-medium text-amber-200 cursor-pointer"
              >
                <RefreshCw className="h-3 w-3 text-amber-300" />
                <span>{isHeli ? 'Đổi MB' : 'Đổi TT'}</span>
              </button>
              <button
                type="button"
                onClick={onOpenCustomMapPortal}
                className={`flex flex-1 min-h-[28px] items-center justify-center gap-1 rounded-md border px-1.5 py-1 text-[10px] font-medium cursor-pointer ${
                  customMap
                    ? 'border-emerald-400/50 bg-emerald-500/20 text-emerald-200'
                    : 'border-sky-400/35 bg-sky-500/15 text-sky-200'
                }`}
              >
                <Box className="h-3 w-3 text-emerald-300" />
                <span>Map 3D</span>
              </button>
              <button
                type="button"
                onClick={onOpenFullMap}
                className="flex flex-1 min-h-[28px] items-center justify-center gap-1 rounded-md border border-sky-400/35 bg-sky-500/15 px-1.5 py-1 text-[10px] font-medium text-sky-200 cursor-pointer"
              >
                <MapIcon className="h-3 w-3 text-sky-300" />
                <span>Bản đồ</span>
              </button>
              <button
                type="button"
                onClick={onResetScenario}
                className="flex min-h-[28px] items-center justify-center rounded-md border border-white/15 bg-slate-900/90 px-2 py-1 text-[10px] font-medium text-slate-100 cursor-pointer"
                aria-label="Đặt lại"
              >
                <RotateCcw className="h-3 w-3 text-sky-400" />
              </button>
            </div>

            {/* Row 2: Crisp Telemetry Readout */}
            <div className="mt-1.5 grid grid-cols-2 gap-x-2 gap-y-0.5 border-t border-white/10 pt-1.5 sm:flex sm:items-center sm:gap-x-3 sm:border-t-0 sm:pt-0 text-[11px] sm:text-xs font-mono-tabular">
              <div className="truncate">
                <span className={hc ? 'text-amber-200' : 'text-slate-400'}>SPD </span>
                <strong className="text-white">{Math.round(telemetry.airspeedKmh)}</strong>
                <span className="text-[10px] text-slate-400"> km/h</span>
              </div>
              <div className="truncate">
                <span className={hc ? 'text-amber-200' : 'text-slate-400'}>ALT </span>
                <strong className="text-white">{Math.round(telemetry.altitudeM)}</strong>
                <span className="text-[10px] text-slate-400">m</span>
                <span className="hidden md:inline text-[10px] text-emerald-300"> ({Math.round(telemetry.aglM)} AGL)</span>
              </div>
              {isHeli ? (
                <>
                  <div className="truncate">
                    <span className={hc ? 'text-amber-200' : 'text-slate-400'}>RPM </span>
                    <strong className="text-emerald-400">{Math.round(telemetry.rotorRpmPct)}%</strong>
                  </div>
                  <div className="truncate">
                    <span className={hc ? 'text-amber-200' : 'text-slate-400'}>V/S </span>
                    <strong className="text-sky-300">
                      {telemetry.verticalSpeedMs >= 0 ? '+' : ''}
                      {telemetry.verticalSpeedMs.toFixed(1)}
                    </strong>
                  </div>
                </>
              ) : (
                <>
                  <div className="truncate">
                    <span className={hc ? 'text-amber-200' : 'text-slate-400'}>AoA </span>
                    <strong
                      className={
                        telemetry.isStalling
                          ? 'text-red-400'
                          : telemetry.stallWarning
                          ? 'text-amber-400'
                          : 'text-emerald-400'
                      }
                    >
                      {telemetry.aoaDeg.toFixed(1)}°
                    </strong>
                  </div>
                  <div className="truncate">
                    <span className={hc ? 'text-amber-200' : 'text-slate-400'}>L/D </span>
                    <strong className="text-sky-300">{telemetry.liftToDrag.toFixed(1)}</strong>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>

        {/* ZONE 2: Top-Center Compact Compass Heading & Roll Tape */}
        <div className="hidden xl:flex flex-col items-center">
          <div className={`pointer-events-auto flex items-center gap-3 rounded-xl border px-3.5 py-1.5 shadow-lg font-mono-tabular text-xs ${cardSurface}`}>
            <span className="text-slate-400">HDG</span>
            <strong className="text-sm font-bold text-amber-300">
              {String(Math.round(telemetry.headingDeg)).padStart(3, '0')}°
            </strong>
            <span className="text-slate-600">|</span>
            <span className="text-slate-400">NGHIÊNG</span>
            <strong className="text-white">{Math.round(telemetry.rollDeg)}°</strong>
            <span className="text-slate-600">|</span>
            <span className="text-emerald-300 flex items-center gap-1 font-sans text-[11px] font-medium">
              <Navigation className="h-3 w-3 shrink-0" />
              <span>
                {telemetry.nearestHelipadName} ({Math.round(telemetry.nearestHelipadDistM)}m)
              </span>
            </span>
          </div>
        </div>

        {/* ZONE 3: Top-Right Mission Status + Quick Toolbar */}
        <div className="pointer-events-auto flex flex-col items-end gap-1.5 shrink-0">
          <div className="hidden sm:flex items-center gap-1.5 flex-wrap justify-end">
            <button
              type="button"
              onClick={onOpenMenu}
              title="Menu chính & Cài đặt (Esc)"
              className="flex min-h-[34px] items-center gap-1.5 rounded-lg border border-white/15 bg-[#0b1322]/90 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <Menu className="h-3.5 w-3.5 text-sky-400" />
              <span>Menu</span>
            </button>

            <button
              type="button"
              onClick={onToggleVehicleKind}
              title="Đổi nhanh giữa Trực thăng 3D và Máy bay cánh bằng"
              className="flex min-h-[34px] items-center gap-1.5 rounded-lg border border-amber-400/45 bg-[#0b1322]/90 px-2.5 py-1.5 text-xs font-medium text-amber-200 hover:bg-amber-500/20 transition-colors cursor-pointer whitespace-nowrap"
            >
              <RefreshCw className="h-3.5 w-3.5 text-amber-400" />
              <span>{isHeli ? 'Đổi sang Cánh bằng' : 'Đổi sang Trực thăng'}</span>
            </button>

            <button
              type="button"
              onClick={onOpenUnityProject}
              title="Xem mã nguồn Unity 6 (URP • C#) và tải gói dự án .ZIP"
              className="flex min-h-[34px] items-center gap-1.5 rounded-lg border border-sky-400/45 bg-[#0b1322]/90 px-2.5 py-1.5 text-xs font-medium text-sky-200 hover:bg-sky-500/20 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Code2 className="h-3.5 w-3.5 text-sky-400" />
              <span>Unity 6 C#</span>
            </button>

            <button
              type="button"
              onClick={onOpenSessionLog}
              title="Nhật ký telemetry chuyến bay (CSV / JSON)"
              className="flex min-h-[34px] items-center gap-1.5 rounded-lg border border-emerald-400/40 bg-[#0b1322]/90 px-2.5 py-1.5 text-xs font-medium text-emerald-200 hover:bg-emerald-500/20 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Activity className="h-3.5 w-3.5 text-emerald-400" />
              <span>Log bay</span>
            </button>

            {/* Platform Switcher */}
            <div
              className="hidden md:flex items-center rounded-lg border border-white/15 bg-[#0b1322]/90 p-0.5 text-xs"
              role="group"
              aria-label="Chọn nền tảng điều khiển"
            >
              <button
                type="button"
                onClick={() => onChangePlatformMode('mobile')}
                className={`flex min-h-[28px] items-center gap-1 rounded-md px-2 py-1 font-medium transition-colors cursor-pointer ${
                  platformMode === 'mobile'
                    ? 'bg-sky-500 text-slate-950 font-semibold'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <Smartphone className="h-3 w-3" />
              </button>
              <button
                type="button"
                onClick={() => onChangePlatformMode('pc')}
                className={`flex min-h-[28px] items-center gap-1 rounded-md px-2 py-1 font-medium transition-colors cursor-pointer ${
                  platformMode === 'pc'
                    ? 'bg-amber-400 text-slate-950 font-semibold'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <Monitor className="h-3 w-3" />
              </button>
            </div>

            <button
              type="button"
              onClick={onOpenCustomMapPortal}
              title="Cổng nạp file Map 3D (.GLB / .GLTF / .OBJ / .FBX / .3MF)"
              className={`flex min-h-[34px] items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                customMap
                  ? 'border-emerald-400/60 bg-emerald-500/20 text-emerald-200 hover:bg-emerald-500/30'
                  : 'border-sky-400/45 bg-[#0b1322]/90 text-sky-200 hover:bg-sky-500/20'
              }`}
            >
              <Box className="h-3.5 w-3.5 text-emerald-400" />
              <span>{customMap ? 'Đổi Map 3D' : 'Nạp Map 3D'}</span>
            </button>

            <button
              type="button"
              onClick={onOpenFullMap}
              title="Mở bản đồ Quy Nhơn 15x15 km & Bãi đáp (M)"
              className="flex min-h-[34px] items-center gap-1.5 rounded-lg border border-amber-400/40 bg-[#0b1322]/90 px-2.5 py-1.5 text-xs font-medium text-amber-200 hover:bg-amber-500/20 transition-colors cursor-pointer whitespace-nowrap"
            >
              <MapIcon className="h-3.5 w-3.5 text-amber-400" />
              <span>Bản đồ</span>
            </button>

            <button
              type="button"
              onClick={onResetScenario}
              title="Đặt lại chuyến bay (R)"
              className="flex min-h-[34px] items-center gap-1 rounded-lg border border-white/15 bg-[#0b1322]/90 px-2.5 py-1.5 text-xs font-medium text-slate-100 hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5 text-sky-400" />
            </button>
          </div>

          {/* Active Mission Strip */}
          <div className={`hidden sm:flex items-center gap-2.5 rounded-lg border px-3 py-1.5 text-[11px] ${cardSurface}`}>
            <Flag className="h-3.5 w-3.5 text-amber-400 shrink-0" />
            <span className="truncate max-w-[230px] font-medium">
              {mission.completed
                ? `Hoàn thành (${mission.landingGrade})`
                : nextGate
                ? nextGate.label
                : 'Hạ cánh lên bãi đáp H gần nhất'}
            </span>
            <span className="font-mono-tabular text-slate-400">{fmtTimer(mission.elapsedSec)}</span>
            <span className="font-mono-tabular font-bold text-emerald-300">{mission.score} pts</span>
          </div>

          {/* Flight Safety / Aerodynamic Callouts */}
          {telemetry.stallWarning && !telemetry.crashed && (
            <div
              className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] sm:text-xs font-semibold ${
                telemetry.isStalling
                  ? 'border-red-500/60 bg-red-950/92 text-red-200'
                  : 'border-amber-500/50 bg-amber-950/92 text-amber-200'
              }`}
            >
              <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
              <span className="whitespace-nowrap">
                {telemetry.isStalling
                  ? `THẤT TỐC · AoA ${telemetry.aoaDeg.toFixed(1)}°`
                  : `Góc tấn cao · ${telemetry.aoaDeg.toFixed(1)}°`}
              </span>
            </div>
          )}

          {telemetry.antiStallActive && !telemetry.stallWarning && !telemetry.crashed && !isHeli && (
            <div className="flex items-center gap-1.5 rounded-lg border border-sky-400/45 bg-[#0b1322]/90 px-2.5 py-1 text-[11px] sm:text-xs font-medium text-sky-200">
              <ShieldCheck className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
              <span>Chống thất tốc · AoA {telemetry.aoaDeg.toFixed(1)}°</span>
            </div>
          )}

          {telemetry.activeVortexName && !telemetry.crashed && (
            <div className="flex items-center gap-1.5 rounded-lg border border-sky-400/40 bg-[#0b1322]/90 px-2.5 py-1 text-[11px] sm:text-xs font-medium text-sky-200">
              <Wind className="h-3.5 w-3.5 text-sky-400 shrink-0" />
              <span className="whitespace-nowrap">
                {telemetry.activeVortexName}
                {telemetry.inThermalMs > 1.2
                  ? ` (+${telemetry.inThermalMs.toFixed(1)} m/s)`
                  : ` (${Math.round(telemetry.inVortexIntensity * 100)}%)`}
              </span>
            </div>
          )}

          {telemetry.groundEffectFactor > 0.25 && !telemetry.onGround && !telemetry.crashed && (
            <div className="hidden sm:block rounded-lg border border-emerald-500/35 bg-[#0b1322]/88 px-3 py-1 text-xs font-medium text-emerald-300">
              {isHeli
                ? `Hiệu ứng đệm khí mặt đất (+${Math.round(telemetry.groundEffectFactor * 18)}% lực nâng)`
                : `Hiệu ứng mặt đất · Giảm lực cản cảm ứng ${Math.round(telemetry.groundEffectFactor * 48)}%`}
            </div>
          )}
        </div>
      </div>

      {/* ZONE 6: Center Subtle Horizon / Attitude Reticle */}
      {showHudReticle && !telemetry.crashed && !(cameraMode === 'cockpit' && aircraftPreset === 'bf109' && !isHeli) && (
        <div
          className={`pointer-events-none fixed inset-0 flex items-center justify-center transition-opacity duration-200 ${
            cameraMode === 'cockpit'
              ? 'opacity-80'
              : isHeli
              ? 'opacity-30'
              : platformMode === 'pc'
              ? 'opacity-22'
              : 'opacity-38'
          }`}
        >
          <svg
            width="220"
            height="170"
            viewBox="-140 -110 280 220"
            className="overflow-visible"
            aria-hidden="true"
          >
            <g transform={`rotate(${THREE_DEG(rollRad)}) translate(0, ${pitchOffsetPx})`}>
              <line x1="-68" y1="0" x2="-24" y2="0" stroke="#38bdf8" strokeWidth="1.5" />
              <line x1="24" y1="0" x2="68" y2="0" stroke="#38bdf8" strokeWidth="1.5" />
              <line x1="-32" y1="-22" x2="-12" y2="-22" stroke="#38bdf8" strokeWidth="1" strokeDasharray="3 3" />
              <line x1="12" y1="-22" x2="32" y2="-22" stroke="#38bdf8" strokeWidth="1" strokeDasharray="3 3" />
              <line x1="-32" y1="22" x2="-12" y2="22" stroke="#38bdf8" strokeWidth="1" strokeDasharray="3 3" />
              <line x1="12" y1="22" x2="32" y2="22" stroke="#38bdf8" strokeWidth="1" strokeDasharray="3 3" />
            </g>
            {(platformMode === 'mobile' || isHeli) && (
              <>
                <path
                  d="M -16 0 L -6 0 L 0 6 L 6 0 L 16 0"
                  fill="none"
                  stroke="#fbbf24"
                  strokeWidth="1.8"
                />
                <circle cx="0" cy="0" r="1.8" fill="#fbbf24" />
              </>
            )}
          </svg>
        </div>
      )}

      {/* War Thunder Aim Reticle (Fixed-Wing PC Mode) */}
      {showWarThunderAim && (
        <div className="pointer-events-none fixed inset-0 z-10 overflow-hidden" aria-hidden="true">
          <svg className="h-full w-full">
            <line
              ref={pcTetherLineRef}
              x1="0"
              y1="0"
              x2="0"
              y2="0"
              stroke="rgba(255,255,255,0.38)"
              strokeWidth="1.25"
              strokeDasharray="4 4"
            />
          </svg>
          <div
            ref={pcNoseCrosshairRef}
            className="fixed left-0 top-0 -ml-4 -mt-4 h-8 w-8 will-change-transform"
            style={{ transform: 'translate3d(50vw, 50vh, 0)' }}
          >
            <svg viewBox="-16 -16 32 32" className="h-full w-full overflow-visible drop-shadow-[0_1px_2px_rgba(0,0,0,0.85)]">
              <line x1="-11" y1="0" x2="-4" y2="0" stroke="#fbbf24" strokeWidth="1.8" strokeLinecap="round" />
              <line x1="4" y1="0" x2="11" y2="0" stroke="#fbbf24" strokeWidth="1.8" strokeLinecap="round" />
              <line x1="0" y1="-9" x2="0" y2="-3.5" stroke="#fbbf24" strokeWidth="1.8" strokeLinecap="round" />
              <line x1="0" y1="3.5" x2="0" y2="9" stroke="#fbbf24" strokeWidth="1.8" strokeLinecap="round" />
              <circle cx="0" cy="0" r="1.5" fill="#fbbf24" />
            </svg>
          </div>
          <div
            ref={pcAimCircleRef}
            className="fixed left-0 top-0 -ml-6 -mt-6 h-12 w-12 will-change-transform"
            style={{ transform: 'translate3d(50vw, 50vh, 0)' }}
          >
            <svg viewBox="-24 -24 48 48" className="h-full w-full overflow-visible drop-shadow-[0_1px_2px_rgba(0,0,0,0.8)]">
              <circle cx="0" cy="0" r="20" fill="rgba(255,255,255,0.04)" stroke="rgba(255,255,255,0.88)" strokeWidth="1.6" />
              <circle cx="0" cy="0" r="3.2" fill="none" stroke="rgba(255,255,255,0.92)" strokeWidth="1.4" />
              <line x1="0" y1="-23" x2="0" y2="-16" stroke="rgba(255,255,255,0.9)" strokeWidth="1.5" />
              <line x1="0" y1="16" x2="0" y2="23" stroke="rgba(255,255,255,0.9)" strokeWidth="1.5" />
              <line x1="-23" y1="0" x2="-16" y2="0" stroke="rgba(255,255,255,0.9)" strokeWidth="1.5" />
              <line x1="16" y1="0" x2="23" y2="0" stroke="rgba(255,255,255,0.9)" strokeWidth="1.5" />
            </svg>
          </div>
        </div>
      )}

      {/* Virtual Yoke Indicator in Mobile mode */}
      {platformMode === 'mobile' && isMouseSteering && !telemetry.crashed && (
        <div className="pointer-events-none fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
          <div className="relative h-28 w-28 rounded-full border border-sky-400/40 bg-sky-950/15">
            <div
              className="absolute h-5 w-5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-sky-400"
              style={{
                left: `${50 + mouseStickOffset.x * 40}%`,
                top: `${50 + mouseStickOffset.y * 40}%`,
              }}
            />
          </div>
        </div>
      )}

      {/* Mission Completed Toast */}
      {mission.completed && !telemetry.crashed && (
        <div className="pointer-events-auto mx-auto mb-16 flex items-center gap-2 rounded-lg border border-emerald-400/50 bg-[#0b1322]/95 px-3.5 py-2 text-xs sm:text-sm font-medium text-emerald-300 shadow-xl">
          <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
          <span>
            Hoàn thành nhiệm vụ tại {mission.landedHelipadName || 'Quy Nhơn'} · {mission.landingGrade} ({mission.score} điểm)!
          </span>
        </div>
      )}

      {/* ZONES 4 & 5: Bottom-Left Helipad Compass Pill + Bottom-Right Camera Switch [V] */}
      <div className="flex items-end justify-between gap-2 pb-12 sm:pb-1">
        <div className="hidden lg:flex pointer-events-auto items-center gap-2 rounded-lg border border-white/12 bg-[#0b1322]/88 px-2.5 py-1.5 text-[11px] text-slate-300">
          <Compass className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
          <span>
            {customMap ? 'Điểm tâm:' : 'Bãi H gần nhất:'}{' '}
            <strong className="text-emerald-300">{telemetry.nearestHelipadName}</strong> (
            {Math.round(telemetry.nearestHelipadDistM)}m)
          </span>
        </div>

        <div className="pointer-events-auto ml-auto flex items-center gap-1.5">
          {isHeli && platformMode === 'pc' && (
            <div className="hidden xl:block rounded-lg border border-white/10 bg-[#0b1322]/85 px-2.5 py-1.5 text-[10px] text-slate-300">
              <strong className="text-amber-300">W/S/A/D</strong> nghiêng · <strong className="text-amber-300">Q/E</strong> xoay · <strong className="text-emerald-300">Space/Ctrl</strong> lên/xuống
            </div>
          )}
          <button
            type="button"
            onClick={onToggleCameraV}
            title="Chuyển nhanh Góc nhìn thứ 3 <-> Buồng lái (V)"
            className="flex min-h-[34px] items-center gap-1.5 rounded-lg border border-sky-400/40 bg-[#0b1322]/92 px-3 py-1.5 text-xs font-medium text-sky-200 hover:bg-sky-500/20 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Camera className="h-3.5 w-3.5 text-sky-400 shrink-0" />
            <span>{cameraBadgeLabel}</span>
            <span className="rounded bg-slate-800 px-1 py-0.5 font-mono-tabular text-[10px] text-amber-300">
              V
            </span>
          </button>
        </div>
      </div>

      {/* Crash / Incident Modal */}
      {telemetry.crashed && (
        <div className="pointer-events-auto fixed inset-0 z-30 flex items-center justify-center bg-black/55 p-4">
          <div className="w-full max-w-md rounded-xl border border-red-500/40 bg-[#0b1322] p-5 sm:p-6 text-center shadow-2xl">
            <AlertTriangle className="mx-auto h-10 w-10 text-red-400" />
            <h2 className="font-display mt-3 text-2xl font-bold text-white">
              Chuyến bay bị gián đoạn
            </h2>
            <p className="mt-2 text-sm text-slate-300">
              Nguyên nhân: <span className="font-medium text-red-300">{telemetry.crashReason}</span>
            </p>
            <div className="mt-4 grid grid-cols-3 gap-2 rounded-lg border border-white/10 bg-slate-900/70 p-3 text-xs font-mono-tabular">
              <div>
                <div className="text-slate-400">Tốc độ</div>
                <div className="mt-0.5 font-semibold text-white">{Math.round(telemetry.airspeedKmh)} km/h</div>
              </div>
              <div>
                <div className="text-slate-400">{isHeli ? 'RPM Rotor' : 'AoA'}</div>
                <div className="mt-0.5 font-semibold text-white">
                  {isHeli ? `${Math.round(telemetry.rotorRpmPct)}%` : `${telemetry.aoaDeg.toFixed(1)}°`}
                </div>
              </div>
              <div>
                <div className="text-slate-400">V/S</div>
                <div className="mt-0.5 font-semibold text-white">{telemetry.verticalSpeedMs.toFixed(1)} m/s</div>
              </div>
            </div>
            <button
              type="button"
              onClick={onResetScenario}
              className="mt-5 inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg bg-sky-500 px-5 py-2.5 text-sm font-semibold text-slate-950 hover:bg-sky-400 transition-colors cursor-pointer"
            >
              <RotateCcw className="h-4 w-4" />
              <span>Khởi động lại chuyến bay</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};

function THREE_DEG(rad: number): number {
  return (rad * 180) / Math.PI;
}
