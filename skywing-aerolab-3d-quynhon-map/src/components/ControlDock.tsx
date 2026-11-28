import React, { useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Volume2,
  VolumeX,
  Eye,
  Wind,
  Gauge,
  Plane,
  Keyboard,
  Camera,
  Upload,
  RotateCw,
  RotateCcw,
  Palette,
  Download,
  Smartphone,
  Monitor,
  Box,
} from 'lucide-react';
import { computeAirfoilCoefficients } from '../sim/aerodynamics';
import { HELIPADS } from '../sim/airfields';
import { CAMO_PALETTES } from '../sim/bf109Model';
import type {
  AeroTelemetry,
  AircraftPresetId,
  CameraMode,
  CamoSchemeId,
  DesignViewPreset,
  HelipadSpec,
  PlatformMode,
  ScenarioId,
  VehicleKind,
  WeatherSettings,
  CustomMapInfo,
} from '../sim/types';

type DockTab = 'design' | 'flight' | 'aero' | 'weather' | 'controls';

interface ControlDockProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
  telemetry: AeroTelemetry;
  throttle: number;
  onChangeThrottle: (val: number) => void;
  flaps: 0 | 1 | 2;
  onChangeFlaps: (val: 0 | 1 | 2) => void;
  gearDown: boolean;
  onToggleGear: () => void;
  brakes: boolean;
  onToggleBrakes: () => void;
  antiStallLimiter: boolean;
  onToggleAntiStall: () => void;
  cameraMode: CameraMode;
  onChangeCamera: (mode: CameraMode) => void;
  platformMode: PlatformMode;
  onChangePlatformMode: (mode: PlatformMode) => void;
  scenario: ScenarioId;
  onSelectScenario: (id: ScenarioId) => void;
  weather: WeatherSettings;
  onChangeWeather: (patch: Partial<WeatherSettings>) => void;
  showVectors: boolean;
  onToggleVectors: () => void;
  showVortexTrails: boolean;
  onToggleVortexTrails: () => void;
  showVortexZones: boolean;
  onToggleVortexZones: () => void;
  showHudReticle: boolean;
  onToggleHudReticle: () => void;
  audioEnabled: boolean;
  onToggleAudio: () => void;
  customModelName: string | null;
  customModelYaw: number;
  customModelLoading: boolean;
  customModelError: string | null;
  onUploadCustomModel: (file: File) => void;
  onRotateCustomModel: () => void;
  onResetDefaultModel: () => void;
  aircraftPreset: AircraftPresetId;
  onChangeAircraftPreset: (preset: AircraftPresetId) => void;
  camoScheme: CamoSchemeId;
  onChangeCamoScheme: (scheme: CamoSchemeId) => void;
  designView: DesignViewPreset;
  onSelectDesignView: (view: DesignViewPreset) => void;
  exportingGlb: boolean;
  onExportGlb: () => void;
  vehicleKind: VehicleKind;
  onChangeVehicle: (kind: VehicleKind) => void;
  onSpawnAtHelipad: (helipad: HelipadSpec) => void;
  customMap: CustomMapInfo | null;
  onOpenCustomMapPortal: () => void;
}

export const ControlDock: React.FC<ControlDockProps> = ({
  collapsed,
  onToggleCollapse,
  telemetry,
  throttle,
  onChangeThrottle,
  flaps,
  onChangeFlaps,
  gearDown,
  onToggleGear,
  brakes,
  onToggleBrakes,
  antiStallLimiter,
  onToggleAntiStall,
  cameraMode,
  onChangeCamera,
  platformMode,
  onChangePlatformMode,
  scenario,
  onSelectScenario,
  weather,
  onChangeWeather,
  showVectors,
  onToggleVectors,
  showVortexTrails,
  onToggleVortexTrails,
  showVortexZones,
  onToggleVortexZones,
  showHudReticle,
  onToggleHudReticle,
  audioEnabled,
  onToggleAudio,
  customModelName,
  customModelYaw,
  customModelLoading,
  customModelError,
  onUploadCustomModel,
  onRotateCustomModel,
  onResetDefaultModel,
  aircraftPreset,
  onChangeAircraftPreset,
  camoScheme,
  onChangeCamoScheme,
  designView,
  onSelectDesignView,
  exportingGlb,
  onExportGlb,
  vehicleKind,
  onChangeVehicle,
  onSpawnAtHelipad,
  customMap,
  onOpenCustomMapPortal,
}) => {
  const isHeli = vehicleKind === 'helicopter';
  const [activeTab, setActiveTab] = useState<DockTab>('flight');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const polarPaths = useMemo(() => {
    const clPts: string[] = [];
    const cdPts: string[] = [];
    const w = 240;
    const h = 110;
    const minA = -10;
    const maxA = 26;

    const mapX = (aDeg: number) => ((aDeg - minA) / (maxA - minA)) * w;
    const mapYCl = (cl: number) => h - ((cl + 0.6) / 2.6) * h;
    const mapYCd = (cd: number) => h - (cd / 1.2) * h;

    for (let a = minA; a <= maxA; a += 1) {
      const rad = (a * Math.PI) / 180;
      const { cl, cdProfile } = computeAirfoilCoefficients(rad, flaps);
      const cdTotal = 0.025 + (cl * cl) / (Math.PI * 8.14 * 0.82) + cdProfile;
      const x = mapX(a).toFixed(1);
      clPts.push(`${a === minA ? 'M' : 'L'} ${x} ${mapYCl(cl).toFixed(1)}`);
      cdPts.push(`${a === minA ? 'M' : 'L'} ${x} ${mapYCd(cdTotal).toFixed(1)}`);
    }

    return { clPath: clPts.join(' '), cdPath: cdPts.join(' '), mapX, mapYCl, mapYCd };
  }, [flaps]);

  const clampedAoa = Math.max(-10, Math.min(26, telemetry.aoaDeg));
  const dotX = polarPaths.mapX(clampedAoa);
  const dotY = Math.max(4, Math.min(106, polarPaths.mapYCl(telemetry.cl)));

  const cycleCamera = () => {
    const order: CameraMode[] = ['chase', 'cockpit', 'wingtip', 'orbit'];
    const idx = order.indexOf(cameraMode);
    onChangeCamera(order[(idx + 1) % order.length]);
  };

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-20 flex justify-center px-2.5 pb-2.5 sm:px-4 sm:pb-4">
      <div
        className="pointer-events-auto w-full max-w-[940px] transition-transform duration-300 ease-out"
        style={{
          transform: collapsed ? 'translateY(calc(100% - 44px))' : 'translateY(0)',
        }}
      >
        {/* Top Handle + One-Thumb / Quick Bar (44px high when collapsed) */}
        <div className="flex items-center justify-center gap-1.5">
          {collapsed && (
            <div className="flex items-center gap-1 rounded-t-lg border border-b-0 border-white/15 bg-[#0b1322]/94 px-2 py-1">
              <button
                type="button"
                onClick={() => onChangeVehicle(isHeli ? 'fixed_wing' : 'helicopter')}
                className={`min-h-[36px] sm:min-h-[30px] rounded-md px-2 text-[11px] font-semibold transition-colors cursor-pointer ${
                  isHeli
                    ? 'bg-amber-400 text-slate-950'
                    : 'bg-sky-500 text-slate-950'
                }`}
              >
                {isHeli ? 'Trực thăng' : 'Cánh bằng'}
              </button>
              {platformMode === 'pc' && (
                <span className="hidden sm:inline-flex min-h-[30px] items-center rounded-md bg-slate-900 px-2 font-mono-tabular text-[11px] font-semibold text-sky-300">
                  {isHeli ? 'NÂNG' : 'GA'} {Math.round(throttle * 100)}%
                </span>
              )}
              {!isHeli ? (
                <>
                  <button
                    type="button"
                    onClick={() => onChangeFlaps(((flaps + 1) % 3) as 0 | 1 | 2)}
                    className={`min-h-[36px] sm:min-h-[30px] rounded-md px-2 text-[11px] font-medium transition-colors cursor-pointer ${
                      flaps > 0 ? 'bg-amber-500 text-slate-950 font-semibold' : 'bg-slate-800 text-slate-200'
                    }`}
                  >
                    Tà {flaps * 15}°
                  </button>
                  <button
                    type="button"
                    onClick={onToggleGear}
                    className={`min-h-[36px] sm:min-h-[30px] rounded-md px-2 text-[11px] font-medium transition-colors cursor-pointer ${
                      gearDown ? 'bg-emerald-500/25 text-emerald-300 border border-emerald-400/40' : 'bg-slate-800 text-slate-200'
                    }`}
                  >
                    {gearDown ? 'Càng: Hạ' : 'Càng: Thu'}
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={onToggleBrakes}
                  className={`min-h-[36px] sm:min-h-[30px] rounded-md px-2 text-[11px] font-medium transition-colors cursor-pointer ${
                    brakes
                      ? 'bg-emerald-500/25 text-emerald-300 border border-emerald-400/40'
                      : 'bg-slate-800 text-slate-200'
                  }`}
                >
                  {brakes ? 'Giữ treo: Bật' : 'Giữ treo'}
                </button>
              )}
              <button
                type="button"
                onClick={cycleCamera}
                aria-label="Đổi góc nhìn"
                className="flex min-h-[36px] sm:min-h-[30px] w-9 items-center justify-center rounded-md bg-slate-800 text-slate-200 active:bg-slate-700 cursor-pointer"
              >
                <Camera className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={onToggleCollapse}
            className="flex min-h-[44px] sm:min-h-[36px] items-center gap-1.5 rounded-t-lg border border-b-0 border-white/15 bg-[#0b1322]/94 px-4 py-1.5 text-xs font-medium text-slate-200 hover:text-white transition-colors cursor-pointer whitespace-nowrap"
          >
            {collapsed ? (
              <>
                <ChevronUp className="h-3.5 w-3.5 text-sky-400" />
                <span>Bảng điều khiển</span>
              </>
            ) : (
              <>
                <ChevronDown className="h-3.5 w-3.5 text-sky-400" />
                <span>Thu gọn</span>
              </>
            )}
          </button>
        </div>

        {/* Unified Dock Body (No backdrop-blur; scrollable cap on short mobile viewports) */}
        <div className="max-h-[46vh] overflow-y-auto sm:max-h-none sm:overflow-visible rounded-xl border border-white/15 bg-[#0b1322]/94 p-3 sm:p-3.5 shadow-2xl">
          {/* Dock Navigation Header */}
          <div className="flex flex-col gap-2 border-b border-white/10 pb-2.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="grid grid-cols-5 sm:flex items-center gap-1 rounded-lg bg-slate-900/90 p-1">
              <button
                type="button"
                onClick={() => setActiveTab('design')}
                className={`flex min-h-[38px] sm:min-h-[32px] items-center justify-center gap-1.5 rounded-md px-1.5 sm:px-3 py-1.5 text-[10px] sm:text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  activeTab === 'design'
                    ? 'bg-amber-400 text-slate-950 font-semibold'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <Palette className="h-3.5 w-3.5 shrink-0 hidden sm:block" />
                <span className="truncate sm:hidden">Mẫu 3D</span>
                <span className="truncate hidden sm:inline">Thiết kế 3D</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('flight')}
                className={`flex min-h-[38px] sm:min-h-[32px] items-center justify-center gap-1.5 rounded-md px-1.5 sm:px-3 py-1.5 text-[10px] sm:text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  activeTab === 'flight'
                    ? 'bg-sky-500 text-slate-950 font-semibold'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <Plane className="h-3.5 w-3.5 shrink-0 hidden sm:block" />
                <span className="truncate sm:hidden">Bay</span>
                <span className="truncate hidden sm:inline">Điều khiển</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('aero')}
                className={`flex min-h-[38px] sm:min-h-[32px] items-center justify-center gap-1.5 rounded-md px-1.5 sm:px-3 py-1.5 text-[10px] sm:text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  activeTab === 'aero'
                    ? 'bg-sky-500 text-slate-950 font-semibold'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <Gauge className="h-3.5 w-3.5 shrink-0 hidden sm:block" />
                <span className="truncate">Khí động</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('weather')}
                className={`flex min-h-[38px] sm:min-h-[32px] items-center justify-center gap-1.5 rounded-md px-1.5 sm:px-3 py-1.5 text-[10px] sm:text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  activeTab === 'weather'
                    ? 'bg-sky-500 text-slate-950 font-semibold'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <Wind className="h-3.5 w-3.5 shrink-0 hidden sm:block" />
                <span className="truncate sm:hidden">Gió</span>
                <span className="truncate hidden sm:inline">Gió & Xoáy</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('controls')}
                className={`flex min-h-[38px] sm:min-h-[32px] items-center justify-center gap-1.5 rounded-md px-1.5 sm:px-3 py-1.5 text-[10px] sm:text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  activeTab === 'controls'
                    ? 'bg-sky-500 text-slate-950 font-semibold'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <Keyboard className="h-3.5 w-3.5 shrink-0 hidden sm:block" />
                <span className="truncate sm:hidden">Mẹo</span>
                <span className="truncate hidden sm:inline">Hướng dẫn</span>
              </button>
            </div>

            {/* Quick Platform, Vector & Audio Toggles */}
            <div className="grid grid-cols-2 sm:flex items-center gap-1.5 sm:gap-2">
              <div className="col-span-2 sm:col-span-1 flex items-center rounded-md border border-white/10 bg-slate-900/90 p-0.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => onChangePlatformMode('mobile')}
                  className={`flex flex-1 sm:flex-initial min-h-[34px] sm:min-h-[28px] items-center justify-center gap-1 rounded px-2 py-1 font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    platformMode === 'mobile'
                      ? 'bg-sky-500 text-slate-950 font-semibold'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <Smartphone className="h-3 w-3 shrink-0" />
                  <span>Điện thoại</span>
                </button>
                <button
                  type="button"
                  onClick={() => onChangePlatformMode('pc')}
                  className={`flex flex-1 sm:flex-initial min-h-[34px] sm:min-h-[28px] items-center justify-center gap-1 rounded px-2 py-1 font-medium transition-colors cursor-pointer whitespace-nowrap ${
                    platformMode === 'pc'
                      ? 'bg-amber-400 text-slate-950 font-semibold'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <Monitor className="h-3 w-3 shrink-0" />
                  <span>Máy tính</span>
                </button>
              </div>
              <button
                type="button"
                onClick={onOpenCustomMapPortal}
                className={`flex min-h-[38px] sm:min-h-[32px] items-center justify-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  customMap
                    ? 'border-emerald-400/60 bg-emerald-500/20 text-emerald-200'
                    : 'border-amber-400/45 bg-amber-500/12 text-amber-200 hover:bg-amber-500/20'
                }`}
              >
                <Box className="h-3.5 w-3.5 shrink-0" />
                <span>{customMap ? 'Map 3D' : 'Nạp Map 3D'}</span>
              </button>
              <button
                type="button"
                onClick={onToggleVectors}
                className={`flex min-h-[38px] sm:min-h-[32px] items-center justify-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  showVectors
                    ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-300'
                    : 'border-white/10 bg-slate-900/80 text-slate-400 hover:text-slate-200'
                }`}
              >
                <Eye className="h-3.5 w-3.5 shrink-0" />
                <span>Véc-tơ lực 3D</span>
              </button>
              <button
                type="button"
                onClick={onToggleAudio}
                title={audioEnabled ? 'Tắt âm thanh' : 'Bật âm thanh động cơ & gió'}
                className={`flex min-h-[38px] sm:min-h-[32px] items-center justify-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  audioEnabled
                    ? 'border-sky-400/50 bg-sky-500/15 text-sky-300'
                    : 'border-white/10 bg-slate-900/80 text-slate-400 hover:text-slate-200'
                }`}
              >
                {audioEnabled ? <Volume2 className="h-3.5 w-3.5 shrink-0" /> : <VolumeX className="h-3.5 w-3.5 shrink-0" />}
                <span>{audioEnabled ? 'Âm thanh: Bật' : 'Âm thanh: Tắt'}</span>
              </button>
            </div>
          </div>

          {/* Tab 0: 3D Design Board, Vehicle Switcher, Camouflage Paint & GLB Export */}
          {activeTab === 'design' && (
            <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-12">
              {/* Vehicle Mode + Blueprint Reference Card */}
              <div className="md:col-span-4 flex flex-col justify-between gap-2 rounded-lg border border-white/10 bg-slate-900/75 p-2.5">
                <div className="grid grid-cols-2 gap-1 rounded-md bg-slate-950 p-0.5 text-[11px]">
                  <button
                    type="button"
                    onClick={() => onChangeVehicle('helicopter')}
                    className={`min-h-[28px] rounded px-2 py-1 font-semibold transition-colors cursor-pointer ${
                      isHeli ? 'bg-amber-400 text-slate-950' : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    Trực thăng 3D
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeVehicle('fixed_wing')}
                    className={`min-h-[28px] rounded px-2 py-1 font-semibold transition-colors cursor-pointer ${
                      !isHeli ? 'bg-sky-500 text-slate-950' : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    Cánh bằng
                  </button>
                </div>
                {isHeli ? (
                  <div className="space-y-1 text-xs">
                    <div className="font-semibold text-amber-300">
                      Trực thăng Cứu hộ SAR-QN1 (Unity 6 Spec)
                    </div>
                    <div className="text-[11px] text-slate-300 leading-relaxed">
                      Pivot đặt tại đáy càng đáp (y=0), rotor chính 4 lá + đĩa mờ, rotor đuôi, kính buồng lái 3 màn hình HUD &amp; chế độ chuyển V.
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center gap-3">
                    <img
                      src="/assets/aistudio/IMG_ebee39dc-d6c7-4e9b-99b2-e1fcc16f2693_4e3a5ee6.jpg"
                      alt="Bản vẽ kỹ thuật 3 chiều Bf 109"
                      className="h-20 w-16 shrink-0 rounded border border-white/15 bg-white object-contain p-0.5"
                    />
                    <div className="min-w-0 space-y-1 text-xs">
                      <div className="font-semibold text-amber-300 truncate">
                        Bảng thiết kế 3D · Bf 109 G
                      </div>
                      <div className="text-[11px] text-slate-300 leading-relaxed">
                        Cánh thấp thuôn nhọn, tản nhiệt cằm, bầu súng mũi, bình dầu 300L &amp; càng đáp 16°.
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Aircraft Preset & Camo Color Selector */}
              <div className="md:col-span-4 flex flex-col justify-between gap-2 border-t border-white/10 pt-2.5 md:border-l md:border-t-0 md:pl-3 md:pt-0">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-slate-300">
                    {isHeli ? 'Khung trực thăng' : 'Khung máy bay'}
                  </span>
                  {isHeli ? (
                    <span className="rounded bg-emerald-500/20 border border-emerald-400/40 px-2 py-0.5 text-[11px] font-semibold text-emerald-300">
                      SAR-QN1 (Y=0 Skid Pivot)
                    </span>
                  ) : (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onChangeAircraftPreset('bf109')}
                        className={`min-h-[30px] rounded px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                          aircraftPreset === 'bf109'
                            ? 'bg-amber-400 text-slate-950 font-semibold'
                            : 'bg-slate-900 text-slate-300 hover:text-white'
                        }`}
                      >
                        Bf 109 Camo
                      </button>
                      <button
                        type="button"
                        onClick={() => onChangeAircraftPreset('skywing')}
                        className={`min-h-[30px] rounded px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                          aircraftPreset === 'skywing'
                            ? 'bg-sky-500 text-slate-950 font-semibold'
                            : 'bg-slate-900 text-slate-300 hover:text-white'
                        }`}
                      >
                        SkyWing
                      </button>
                    </div>
                  )}
                </div>

                <div className="space-y-1.5">
                  <span className="block text-[11px] font-medium text-slate-400">
                    Màu sơn ngụy trang (Camouflage)
                  </span>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(Object.keys(CAMO_PALETTES) as CamoSchemeId[]).map((id) => {
                      const pal = CAMO_PALETTES[id];
                      const active = camoScheme === id && aircraftPreset === 'bf109';
                      return (
                        <button
                          key={id}
                          type="button"
                          onClick={() => {
                            onChangeAircraftPreset('bf109');
                            onChangeCamoScheme(id);
                          }}
                          className={`flex flex-col items-start gap-1 rounded-md border p-1.5 text-left transition-colors cursor-pointer ${
                            active
                              ? 'border-amber-400 bg-amber-500/15 text-white'
                              : 'border-white/10 bg-slate-900 text-slate-300 hover:border-white/25'
                          }`}
                        >
                          <div className="flex items-center gap-1">
                            <span
                              className="h-3 w-3 rounded-sm border border-white/20"
                              style={{ backgroundColor: pal.camoBase }}
                            />
                            <span
                              className="h-3 w-3 rounded-sm border border-white/20"
                              style={{ backgroundColor: pal.camoSecondary }}
                            />
                            <span
                              className="h-3 w-3 rounded-sm border border-white/20"
                              style={{ backgroundColor: pal.underside }}
                            />
                          </div>
                          <span className="text-[10px] font-medium leading-tight truncate w-full">
                            {id === 'forest_splinter'
                              ? 'Rừng Splinter'
                              : id === 'desert_ochre'
                                ? 'Sa mạc'
                                : 'Nhiệt đới'}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* 3D Blueprint Inspection Views & Export / Import GLB */}
              <div className="md:col-span-4 flex flex-col justify-between gap-2 border-t border-white/10 pt-2.5 md:border-l md:border-t-0 md:pl-3 md:pt-0">
                <div className="space-y-1.5">
                  <span className="block text-xs font-medium text-slate-300">
                    Góc soi thiết kế 3D (Quay 360°)
                  </span>
                  <div className="grid grid-cols-4 gap-1">
                    {(
                      [
                        ['iso', '3D 360°'],
                        ['front', 'Mặt trước'],
                        ['top', 'Từ trên'],
                        ['side', 'Mặt ngang'],
                      ] as Array<[DesignViewPreset, string]>
                    ).map(([vId, label]) => (
                      <button
                        key={vId}
                        type="button"
                        onClick={() => onSelectDesignView(vId)}
                        className={`min-h-[32px] rounded px-1.5 py-1 text-[11px] font-medium transition-colors cursor-pointer truncate ${
                          cameraMode === 'orbit' && designView === vId
                            ? 'bg-sky-500 text-slate-950 font-semibold'
                            : 'bg-slate-900 text-slate-300 hover:bg-slate-800 hover:text-white'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  <button
                    type="button"
                    disabled={exportingGlb}
                    onClick={onExportGlb}
                    className="flex min-h-[34px] flex-1 items-center justify-center gap-1.5 rounded-md border border-emerald-400/50 bg-emerald-500/15 px-2.5 py-1 text-xs font-medium text-emerald-200 hover:bg-emerald-500/25 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
                  >
                    <Download className="h-3.5 w-3.5 shrink-0" />
                    <span>{exportingGlb ? 'Đang xuất...' : 'Xuất .GLB'}</span>
                  </button>

                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".glb,.gltf,.obj,.3mf"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) {
                        onUploadCustomModel(file);
                      }
                      e.target.value = '';
                    }}
                  />
                  <button
                    type="button"
                    disabled={customModelLoading}
                    onClick={() => fileInputRef.current?.click()}
                    title="Nạp mô hình máy bay (.GLB / .GLTF / .OBJ / .3MF)"
                    className="flex min-h-[34px] items-center justify-center gap-1.5 rounded-md border border-sky-400/50 bg-sky-500/15 px-2.5 py-1 text-xs font-medium text-sky-200 hover:bg-sky-500/25 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
                  >
                    <Upload className="h-3.5 w-3.5 shrink-0" />
                    <span>{customModelLoading ? 'Đang nạp...' : 'Nạp 3D'}</span>
                  </button>

                  {customModelName && aircraftPreset === 'custom' && (
                    <>
                      <button
                        type="button"
                        onClick={onRotateCustomModel}
                        className="flex min-h-[34px] items-center gap-1 rounded-md border border-white/15 bg-slate-900 px-2 py-1 text-xs text-slate-200 hover:bg-slate-800 cursor-pointer"
                        title="Xoay hướng mũi 90°"
                      >
                        <RotateCw className="h-3.5 w-3.5 text-amber-300" />
                        <span>{customModelYaw}°</span>
                      </button>
                      <button
                        type="button"
                        onClick={onResetDefaultModel}
                        className="flex min-h-[34px] items-center gap-1 rounded-md border border-white/15 bg-slate-900 px-2 py-1 text-xs text-slate-300 hover:text-white cursor-pointer"
                        title="Về Bf 109 Camo"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                      </button>
                    </>
                  )}
                </div>
                {customModelError && (
                  <div className="text-[11px] text-red-300">{customModelError}</div>
                )}
              </div>
            </div>
          )}

          {/* Tab 1: Flight Controls, Camera, Scenarios / Helipads */}
          {activeTab === 'flight' && (
            <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-12">
              {/* Throttle / Collective + Surfaces */}
              <div className="md:col-span-5 flex flex-col justify-between gap-2.5">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-xs font-medium text-slate-300 whitespace-nowrap">
                    {isHeli ? 'Lực nâng cánh quạt (Collective)' : 'Công suất ga (Throttle)'}
                  </span>
                  <span className="font-mono-tabular text-xs font-semibold text-sky-300">
                    {Math.round(throttle * 100)}% · {(telemetry.thrustN / 1000).toFixed(2)} kN
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={Math.round(throttle * 100)}
                  onChange={(e) => onChangeThrottle(Number(e.target.value) / 100)}
                  className="aero-slider w-full"
                  aria-label={isHeli ? 'Lực nâng cánh quạt' : 'Công suất động cơ'}
                />
                {isHeli ? (
                  <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                    <button
                      type="button"
                      onClick={onToggleBrakes}
                      className={`min-h-[32px] rounded-md border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer ${
                        brakes
                          ? 'border-emerald-400/60 bg-emerald-500/20 text-emerald-300'
                          : 'border-white/10 bg-slate-900 text-slate-300 hover:text-white'
                      }`}
                    >
                      Giữ treo ổn định (Auto-Hover): {brakes ? 'BẬT' : 'TẮT'}
                    </button>
                    {HELIPADS.map((hp) => (
                      <button
                        key={hp.id}
                        type="button"
                        onClick={() => onSpawnAtHelipad(hp)}
                        className="min-h-[32px] rounded-md border border-emerald-400/35 bg-emerald-500/12 px-2 py-1 text-[11px] font-medium text-emerald-200 hover:bg-emerald-500/22 transition-colors cursor-pointer"
                      >
                        {hp.shortLabel}
                      </button>
                    ))}
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-1.5 sm:flex sm:flex-wrap sm:items-center sm:gap-2 pt-0.5">
                    <div className="grid grid-cols-4 items-center gap-1 rounded-md bg-slate-900 p-0.5 text-xs">
                      <span className="px-2 text-slate-400 truncate">Cánh tà</span>
                      {([0, 1, 2] as const).map((stage) => (
                        <button
                          key={stage}
                          type="button"
                          onClick={() => onChangeFlaps(stage)}
                          className={`min-h-[34px] sm:min-h-[28px] rounded px-2 py-1 font-mono-tabular transition-colors cursor-pointer ${
                            flaps === stage
                              ? 'bg-amber-500 text-slate-950 font-semibold'
                              : 'text-slate-300 hover:text-white'
                          }`}
                        >
                          {stage === 0 ? '0°' : stage === 1 ? '15°' : '30°'}
                        </button>
                      ))}
                    </div>
                    <div className="grid grid-cols-3 gap-1.5 sm:flex sm:items-center sm:gap-2">
                      <button
                        type="button"
                        onClick={onToggleGear}
                        className={`min-h-[36px] sm:min-h-[30px] rounded-md border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                          gearDown
                            ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-300'
                            : 'border-white/10 bg-slate-900 text-slate-400 hover:text-white'
                        }`}
                      >
                        Càng: {gearDown ? 'Hạ' : 'Thu'}
                      </button>
                      <button
                        type="button"
                        onClick={onToggleBrakes}
                        className={`min-h-[36px] sm:min-h-[30px] rounded-md border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                          brakes
                            ? 'border-red-400/60 bg-red-500/20 text-red-300'
                            : 'border-white/10 bg-slate-900 text-slate-400 hover:text-white'
                        }`}
                      >
                        Phanh: {brakes ? 'Bật' : 'Tắt'}
                      </button>
                      <button
                        type="button"
                        onClick={onToggleAntiStall}
                        title="Giới hạn chống thất tốc khi kéo mũi (S) hoặc chúc đầu (W)"
                        className={`min-h-[36px] sm:min-h-[30px] rounded-md border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                          antiStallLimiter
                            ? 'border-sky-400/55 bg-sky-500/15 text-sky-300'
                            : 'border-white/10 bg-slate-900 text-slate-400 hover:text-white'
                        }`}
                      >
                        Chống thất tốc: {antiStallLimiter ? 'Bật' : 'Tắt'}
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Camera Angle Selector */}
              <div className="md:col-span-3 flex flex-col justify-between gap-2 border-t border-white/10 pt-2.5 md:border-l md:border-t-0 md:pl-3 md:pt-0">
                <span className="text-xs font-medium text-slate-300">Góc nhìn Camera (V / C)</span>
                <div className="grid grid-cols-2 gap-1.5">
                  {(
                    [
                      ['chase', isHeli ? 'Thứ 3 (V)' : 'Đuôi máy bay'],
                      ['cockpit', 'Buồng lái (V)'],
                      ['wingtip', isHeli ? 'Bên hông' : 'Đầu cánh'],
                      ['orbit', 'Quan sát 360°'],
                    ] as Array<[CameraMode, string]>
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => onChangeCamera(id)}
                      className={`min-h-[36px] sm:min-h-[30px] rounded-md px-2 py-1.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap truncate ${
                        cameraMode === id
                          ? 'bg-sky-500 text-slate-950 font-semibold'
                          : 'bg-slate-900 text-slate-300 hover:bg-slate-800 hover:text-white'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Flight Scenario Presets */}
              <div className="md:col-span-4 flex flex-col justify-between gap-2 border-t border-white/10 pt-2.5 md:border-l md:border-t-0 md:pl-3 md:pt-0">
                <span className="text-xs font-medium text-slate-300">Kịch bản thử nghiệm</span>
                <div className="grid grid-cols-2 gap-1.5">
                  {(
                    [
                      ['runway', isHeli ? 'Bãi H1 TT Y tế' : 'Đường băng'],
                      ['airborne', 'Vịnh Quy Nhơn'],
                      ['vortex_canyon', 'Cầu Thị Nại'],
                      ['approach', isHeli ? 'Hạ cánh bãi H1' : 'Tiếp cận hạ cánh'],
                    ] as Array<[ScenarioId, string]>
                  ).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => onSelectScenario(id)}
                      className={`min-h-[36px] sm:min-h-[30px] rounded-md px-2 py-1.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap truncate ${
                        scenario === id
                          ? 'border border-amber-400/60 bg-amber-500/20 text-amber-200'
                          : 'bg-slate-900 text-slate-300 hover:bg-slate-800 hover:text-white'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Tab 2: Live Aerodynamics Lab & Polar Curve */}
          {activeTab === 'aero' && (
            <div className="mt-2.5 grid grid-cols-1 gap-2.5 md:grid-cols-12 items-center">
              <div className="md:col-span-5 rounded-lg border border-white/10 bg-slate-950/75 p-2 sm:p-2.5">
                <div className="flex items-center justify-between text-[11px] text-slate-400 mb-1">
                  <span>Đồ thị CL & CD theo AoA</span>
                  <span className="font-mono-tabular text-sky-300">Cánh tà {flaps * 15}°</span>
                </div>
                <svg viewBox="0 0 240 110" className="w-full h-20 sm:h-24 overflow-visible">
                  <rect
                    x={polarPaths.mapX(14.5)}
                    y={0}
                    width={240 - polarPaths.mapX(14.5)}
                    height={110}
                    fill="rgba(239, 68, 68, 0.14)"
                  />
                  <line
                    x1={0}
                    y1={polarPaths.mapYCl(0)}
                    x2={240}
                    y2={polarPaths.mapYCl(0)}
                    stroke="rgba(148,163,184,0.22)"
                    strokeDasharray="3 3"
                  />
                  <path d={polarPaths.cdPath} fill="none" stroke="#f97316" strokeWidth="1.6" />
                  <path d={polarPaths.clPath} fill="none" stroke="#10b981" strokeWidth="2" />
                  <line
                    x1={dotX}
                    y1={0}
                    x2={dotX}
                    y2={110}
                    stroke="rgba(56,189,248,0.45)"
                    strokeWidth="1"
                  />
                  <circle cx={dotX} cy={dotY} r="4.5" fill="#38bdf8" stroke="#0f172a" strokeWidth="1.5" />
                </svg>
                <div className="mt-1 flex items-center justify-between text-[11px] text-slate-400">
                  <span className="text-emerald-400">CL {telemetry.cl.toFixed(2)}</span>
                  <span className="text-orange-400">CD {telemetry.cd.toFixed(3)}</span>
                  <span className="text-red-300">Thất tốc &gt;15°</span>
                </div>
              </div>

              <div className="md:col-span-7 grid grid-cols-2 sm:grid-cols-3 gap-1.5 sm:gap-2 text-xs font-mono-tabular">
                <div className="rounded-lg border border-white/10 bg-slate-900/70 p-2 sm:p-2.5">
                  <div className="text-[11px] text-slate-400 font-sans truncate">Lực nâng (Lift)</div>
                  <div className="mt-0.5 text-sm sm:text-base font-semibold text-emerald-400">
                    {(telemetry.liftN / 1000).toFixed(2)} kN
                  </div>
                  <div className="text-[10px] sm:text-[11px] text-slate-400">Tải {telemetry.gLoad.toFixed(2)} G</div>
                </div>
                <div className="rounded-lg border border-white/10 bg-slate-900/70 p-2 sm:p-2.5">
                  <div className="text-[11px] text-slate-400 font-sans truncate">Lực cản (Drag)</div>
                  <div className="mt-0.5 text-sm sm:text-base font-semibold text-orange-400">
                    {Math.round(telemetry.dragN)} N
                  </div>
                  <div className="text-[10px] sm:text-[11px] text-slate-400 truncate">
                    Di {Math.round(telemetry.inducedDragN)} · D0 {Math.round(telemetry.parasiticDragN)}
                  </div>
                </div>
                <div className="rounded-lg border border-white/10 bg-slate-900/70 p-2 sm:p-2.5">
                  <div className="text-[11px] text-slate-400 font-sans truncate">Xoáy cánh (Γ)</div>
                  <div className="mt-0.5 text-sm sm:text-base font-semibold text-sky-300">
                    {telemetry.vortexCirculation.toFixed(1)} m²/s
                  </div>
                  <div className="text-[10px] sm:text-[11px] text-slate-400 truncate">Kutta-Joukowski</div>
                </div>
                <div className="rounded-lg border border-white/10 bg-slate-900/70 p-2 sm:p-2.5">
                  <div className="text-[11px] text-slate-400 font-sans truncate">Mật độ khí (ρ)</div>
                  <div className="mt-0.5 text-sm font-semibold text-white">
                    {telemetry.airDensity.toFixed(3)} kg/m³
                  </div>
                </div>
                <div className="rounded-lg border border-white/10 bg-slate-900/70 p-2 sm:p-2.5">
                  <div className="text-[11px] text-slate-400 font-sans truncate">Trượt ngang (β)</div>
                  <div className="mt-0.5 text-sm font-semibold text-white">
                    {telemetry.sideslipDeg.toFixed(1)}°
                  </div>
                </div>
                <div className="rounded-lg border border-white/10 bg-slate-900/70 p-2 sm:p-2.5">
                  <div className="text-[11px] text-slate-400 font-sans truncate">Vận tốc đứng</div>
                  <div className="mt-0.5 text-sm font-semibold text-white">
                    {telemetry.verticalSpeedMs >= 0 ? '+' : ''}
                    {telemetry.verticalSpeedMs.toFixed(1)} m/s
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Tab 3: Wind, Turbulence & Vortex Physics Controls */}
          {activeTab === 'weather' && (
            <div className="mt-2.5 grid grid-cols-2 gap-2.5 lg:grid-cols-4 sm:gap-3">
              <div className="space-y-1.5">
                <div className="flex justify-between text-[11px] sm:text-xs">
                  <span className="text-slate-300 truncate">Tốc độ gió</span>
                  <span className="font-mono-tabular text-sky-300 shrink-0">{weather.windSpeedKts} kt</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={35}
                  value={weather.windSpeedKts}
                  onChange={(e) => onChangeWeather({ windSpeedKts: Number(e.target.value) })}
                  className="aero-slider w-full"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex justify-between text-[11px] sm:text-xs">
                  <span className="text-slate-300 truncate">Hướng gió từ</span>
                  <span className="font-mono-tabular text-sky-300 shrink-0">{weather.windDirectionDeg}°</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={355}
                  step={5}
                  value={weather.windDirectionDeg}
                  onChange={(e) => onChangeWeather({ windDirectionDeg: Number(e.target.value) })}
                  className="aero-slider w-full"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex justify-between text-[11px] sm:text-xs">
                  <span className="text-slate-300 truncate">Gió giật</span>
                  <span className="font-mono-tabular text-amber-300 shrink-0">
                    {Math.round(weather.turbulenceIntensity * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={Math.round(weather.turbulenceIntensity * 100)}
                  onChange={(e) =>
                    onChangeWeather({ turbulenceIntensity: Number(e.target.value) / 100 })
                  }
                  className="aero-slider w-full"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex justify-between text-[11px] sm:text-xs">
                  <span className="text-slate-300 truncate">Dòng xoáy</span>
                  <span className="font-mono-tabular text-emerald-300 shrink-0">
                    {weather.vortexStrength.toFixed(1)}x
                  </span>
                </div>
                <input
                  type="range"
                  min={3}
                  max={20}
                  value={Math.round(weather.vortexStrength * 10)}
                  onChange={(e) => onChangeWeather({ vortexStrength: Number(e.target.value) / 10 })}
                  className="aero-slider w-full"
                />
              </div>

              <div className="col-span-2 lg:col-span-4 grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-1.5 sm:gap-2 pt-2 border-t border-white/10">
                <button
                  type="button"
                  onClick={onToggleVectors}
                  className={`min-h-[36px] rounded-md border px-2.5 py-1.5 text-[11px] sm:text-xs font-medium transition-colors cursor-pointer truncate ${
                    showVectors
                      ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-300'
                      : 'border-white/10 bg-slate-900 text-slate-400'
                  }`}
                >
                  Véc-tơ Lực 3D
                </button>
                <button
                  type="button"
                  onClick={onToggleVortexTrails}
                  className={`min-h-[36px] rounded-md border px-2.5 py-1.5 text-[11px] sm:text-xs font-medium transition-colors cursor-pointer truncate ${
                    showVortexTrails
                      ? 'border-sky-400/50 bg-sky-500/15 text-sky-300'
                      : 'border-white/10 bg-slate-900 text-slate-400'
                  }`}
                >
                  Vệt xoáy đầu cánh
                </button>
                <button
                  type="button"
                  onClick={onToggleVortexZones}
                  className={`min-h-[36px] rounded-md border px-2.5 py-1.5 text-[11px] sm:text-xs font-medium transition-colors cursor-pointer truncate ${
                    showVortexZones
                      ? 'border-amber-400/50 bg-amber-500/15 text-amber-300'
                      : 'border-white/10 bg-slate-900 text-slate-400'
                  }`}
                >
                  Trường xoáy 3D
                </button>
                <button
                  type="button"
                  onClick={onToggleHudReticle}
                  className={`min-h-[36px] rounded-md border px-2.5 py-1.5 text-[11px] sm:text-xs font-medium transition-colors cursor-pointer truncate ${
                    showHudReticle
                      ? 'border-sky-400/50 bg-sky-500/15 text-sky-300'
                      : 'border-white/10 bg-slate-900 text-slate-400'
                  }`}
                >
                  Thước HUD
                </button>
              </div>
            </div>
          )}

          {/* Tab 4: Controls & Physics Guide */}
          {activeTab === 'controls' && (
            <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-3 text-xs text-slate-300">
              <div className="rounded-lg border border-white/10 bg-slate-900/70 p-2.5 space-y-1">
                <div className="font-semibold text-white">
                  {isHeli
                    ? 'Điều khiển Trực thăng 3D'
                    : platformMode === 'pc'
                    ? 'Chế độ Máy tính (War Thunder Aim)'
                    : 'Chế độ Điện thoại (Cần lái ảo)'}
                </div>
                {isHeli ? (
                  <>
                    <div>
                      <strong className="text-amber-300 font-mono-tabular">W/S · A/D</strong> — Chúi mũi tiến / lùi &amp; nghiêng trái / phải
                    </div>
                    <div>
                      <strong className="text-emerald-300 font-mono-tabular">Q / E</strong> — Xoay đuôi (Yaw) sang trái / phải
                    </div>
                    <div>
                      <strong className="text-sky-300 font-mono-tabular">Space/Shift · Ctrl/Z</strong> — Bay lên / Hạ độ cao
                    </div>
                  </>
                ) : platformMode === 'pc' ? (
                  <>
                    <div>
                      <strong className="text-amber-300">Di chuyển chuột</strong> — Đưa ô tròn mục tiêu tới hướng muốn bay
                    </div>
                    <div>
                      <strong className="text-emerald-300 font-mono-tabular">Giữ Alt + Di chuột</strong> — Ngoái đầu quan sát
                    </div>
                    <div>
                      <strong className="text-sky-300 font-mono-tabular">W/S · A/D · Q/E</strong> — Đè lái thủ công
                    </div>
                  </>
                ) : (
                  <>
                    <div>
                      <strong className="text-sky-300">Chạm &amp; Kéo màn hình</strong> — Cần lái ảo
                    </div>
                    <div>
                      <strong className="text-sky-300">Thanh kéo bên trái</strong> — Tăng/giảm ga &amp; Phanh nhanh
                    </div>
                  </>
                )}
              </div>
              <div className="rounded-lg border border-white/10 bg-slate-900/70 p-2.5 space-y-1">
                <div className="font-semibold text-white">Camera &amp; Hệ thống</div>
                <div>
                  <strong className="text-amber-300 font-mono-tabular">V</strong> — Đổi mượt Góc nhìn thứ 3 &harr; Buồng lái
                </div>
                <div><strong className="text-amber-300 font-mono-tabular">H / Esc</strong> — Ẩn/Hiện HUD · Tạm dừng/Menu</div>
                <div><strong className="text-amber-300 font-mono-tabular">M / U / R</strong> — Bản đồ · Véc-tơ lực · Đặt lại</div>
              </div>
              <div className="rounded-lg border border-white/10 bg-slate-900/70 p-2.5 space-y-1">
                <div className="font-semibold text-white">
                  {isHeli ? 'Phạm vi mô phỏng Arcade' : 'Khí động học thực tế'}
                </div>
                {isHeli ? (
                  <>
                    <div>• Giới hạn nghiêng tối đa <strong>21°–25°</strong> &amp; tự giảm chấn hover khi thả phím.</div>
                    <div>• Hạ cánh nhẹ (<strong>|V/S| &lt; 3.5 m/s</strong>) lên bãi đáp <strong>H</strong> để hoàn thành nhiệm vụ.</div>
                  </>
                ) : (
                  <>
                    <div>• <strong className="text-sky-300">Giới hạn chống thất tốc</strong> tự giữ AoA an toàn khi ấn <strong>S / W</strong>.</div>
                    <div>• Vượt quá 15° AoA khi tắt giới hạn sẽ gây <strong className="text-red-300">Thất tốc (Stall)</strong>.</div>
                  </>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
