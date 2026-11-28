import React, { useState } from 'react';
import {
  Activity,
  BookOpen,
  Box,
  Code2,
  Compass,
  Eye,
  Play,
  RotateCcw,
  Settings,
  ShieldAlert,
  Sliders,
  Volume2,
  X,
} from 'lucide-react';
import type {
  AppScreenState,
  CustomMapInfo,
  GameSettings,
  ScenarioId,
  VehicleKind,
} from '../sim/types';

interface MenuAndSettingsModalProps {
  screenState: AppScreenState;
  vehicleKind: VehicleKind;
  scenario: ScenarioId;
  settings: GameSettings;
  customMap: CustomMapInfo | null;
  onStartNewFlight: (nextVehicle?: VehicleKind, nextScenario?: ScenarioId) => void;
  onResumeFlight: () => void;
  onChangeVehicle: (kind: VehicleKind) => void;
  onUpdateSettings: (patch: Partial<GameSettings>) => void;
  onOpenCustomMapPortal: () => void;
  onOpenUnityProject: () => void;
  onOpenSessionLog: () => void;
}

type MenuSubView = 'main' | 'settings' | 'guide';

export const MenuAndSettingsModal: React.FC<MenuAndSettingsModalProps> = ({
  screenState,
  vehicleKind,
  scenario,
  settings,
  customMap,
  onStartNewFlight,
  onResumeFlight,
  onChangeVehicle,
  onUpdateSettings,
  onOpenCustomMapPortal,
  onOpenUnityProject,
  onOpenSessionLog,
}) => {
  const [subView, setSubView] = useState<MenuSubView>('main');

  if (screenState === 'playing') return null;

  const isPaused = screenState === 'paused';

  return (
    <div className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-black/68 p-3 sm:p-5">
      <div className="flex max-h-[92dvh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-white/15 bg-[#0b1322] shadow-2xl">
        {/* Top Banner */}
        <div className="flex items-center justify-between gap-3 border-b border-white/10 bg-[#080f1d] px-5 py-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="rounded bg-amber-400 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-950">
                Unity 6 URP + Web 3D
              </span>
              <span className={`text-xs font-medium truncate ${customMap ? 'text-emerald-300' : 'text-sky-300'}`}>
                {customMap ? `Map 3D: ${customMap.name}` : 'Quy Nhơn 15 × 15 km'}
              </span>
            </div>
            <h1 className="font-display mt-1 text-xl sm:text-2xl font-bold text-white truncate">
              {isPaused ? 'Tạm dừng chuyến bay' : 'Mô phỏng Trực thăng & Khí động học 3D'}
            </h1>
          </div>

          {isPaused && (
            <button
              type="button"
              onClick={onResumeFlight}
              aria-label="Tiếp tục bay"
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/15 bg-slate-900 text-slate-300 hover:text-white cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {/* Sub-navigation Tabs */}
        <div className="flex items-center gap-1 border-b border-white/10 bg-slate-950/60 px-5 py-2">
          <button
            type="button"
            onClick={() => setSubView('main')}
            className={`flex min-h-[34px] items-center gap-1.5 rounded-md px-3 py-1 text-xs font-medium transition-colors cursor-pointer ${
              subView === 'main'
                ? 'bg-sky-500 text-slate-950 font-semibold'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <Compass className="h-3.5 w-3.5" />
            <span>{isPaused ? 'Điều hướng' : 'Menu chính'}</span>
          </button>
          <button
            type="button"
            onClick={() => setSubView('settings')}
            className={`flex min-h-[34px] items-center gap-1.5 rounded-md px-3 py-1 text-xs font-medium transition-colors cursor-pointer ${
              subView === 'settings'
                ? 'bg-sky-500 text-slate-950 font-semibold'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <Settings className="h-3.5 w-3.5" />
            <span>Cài đặt</span>
          </button>
          <button
            type="button"
            onClick={() => setSubView('guide')}
            className={`flex min-h-[34px] items-center gap-1.5 rounded-md px-3 py-1 text-xs font-medium transition-colors cursor-pointer ${
              subView === 'guide'
                ? 'bg-sky-500 text-slate-950 font-semibold'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            <BookOpen className="h-3.5 w-3.5" />
            <span>Hướng dẫn phím</span>
          </button>
        </div>

        {/* Body Content */}
        <div className="min-h-0 flex-1 overflow-y-auto p-5 space-y-4">
          {subView === 'main' && (
            <>
              {/* Vehicle Selector Cards */}
              <div>
                <div className="mb-2 flex items-center justify-between text-xs font-medium text-slate-300">
                  <span>Chọn phương tiện điều khiển</span>
                  <span className="text-[11px] text-slate-400">Có thể đổi trực tiếp khi đang bay</span>
                </div>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => onChangeVehicle('helicopter')}
                    className={`flex flex-col items-start gap-1 rounded-xl border p-3.5 text-left transition-colors cursor-pointer ${
                      vehicleKind === 'helicopter'
                        ? 'border-amber-400 bg-amber-500/15 text-white'
                        : 'border-white/10 bg-slate-900/75 text-slate-300 hover:border-white/25'
                    }`}
                  >
                    <div className="flex w-full items-center justify-between">
                      <span className="font-display text-sm font-bold text-amber-300">
                        Trực thăng 3D (SAR-QN1)
                      </span>
                      <span className="rounded bg-amber-400/20 px-1.5 py-0.5 text-[10px] font-semibold text-amber-200">
                        Mặc định PDF
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-300 leading-relaxed">
                      Cất hạ cánh thẳng đứng trên bãi đáp chữ H, nghiêng cánh quạt ổn định, giữ thăng bằng hover &amp; góc buồng lái 3D.
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => onChangeVehicle('fixed_wing')}
                    className={`flex flex-col items-start gap-1 rounded-xl border p-3.5 text-left transition-colors cursor-pointer ${
                      vehicleKind === 'fixed_wing'
                        ? 'border-sky-400 bg-sky-500/15 text-white'
                        : 'border-white/10 bg-slate-900/75 text-slate-300 hover:border-white/25'
                    }`}
                  >
                    <div className="flex w-full items-center justify-between">
                      <span className="font-display text-sm font-bold text-sky-300">
                        Máy bay cánh bằng (Bf 109 / SkyWing)
                      </span>
                      <span className="rounded bg-sky-400/20 px-1.5 py-0.5 text-[10px] font-semibold text-sky-200">
                        6-DOF AeroLab
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-300 leading-relaxed">
                      Mô phỏng khí động học 6 bậc tự do, góc tấn AoA, lực nâng/cản, vệt xoáy đầu cánh &amp; đường băng cất hạ cánh.
                    </p>
                  </button>
                </div>
              </div>

              {/* Mission Launch Scenarios */}
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {(
                  [
                    ['runway', vehicleKind === 'helicopter' ? 'Bãi đáp H1 TT Y tế' : 'Đường băng cất cánh'],
                    ['airborne', 'Tuần tra Vịnh Quy Nhơn'],
                    ['vortex_canyon', 'Qua Cầu Thị Nại'],
                    ['approach', vehicleKind === 'helicopter' ? 'Hạ cánh bãi H1' : 'Tiếp cận hạ cánh'],
                  ] as Array<[ScenarioId, string]>
                ).map(([sId, sLabel]) => (
                  <button
                    key={sId}
                    type="button"
                    onClick={() => onStartNewFlight(vehicleKind, sId)}
                    className={`rounded-lg border px-2.5 py-2 text-left text-xs font-medium transition-colors cursor-pointer ${
                      scenario === sId
                        ? 'border-emerald-400/60 bg-emerald-500/15 text-emerald-200'
                        : 'border-white/10 bg-slate-900/70 text-slate-300 hover:border-white/25 hover:text-white'
                    }`}
                  >
                    <div className="text-[10px] uppercase tracking-wider text-slate-400">Kịch bản</div>
                    <div className="mt-0.5 truncate font-semibold">{sLabel}</div>
                  </button>
                ))}
              </div>

              {/* Primary Action Buttons */}
              <div className="flex flex-wrap items-center gap-2.5 pt-1">
                {isPaused ? (
                  <>
                    <button
                      type="button"
                      onClick={onResumeFlight}
                      className="flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-emerald-500 px-5 py-2.5 text-sm font-bold text-slate-950 hover:bg-emerald-400 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Play className="h-4 w-4 fill-current" />
                      <span>Tiếp tục bay (Esc)</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onStartNewFlight(vehicleKind, scenario)}
                      className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-white/15 bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <RotateCcw className="h-4 w-4 text-sky-400" />
                      <span>Chơi mới</span>
                    </button>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => onStartNewFlight(vehicleKind, scenario)}
                    className="flex min-h-[46px] flex-1 items-center justify-center gap-2 rounded-xl bg-amber-400 px-6 py-2.5 text-sm font-bold text-slate-950 hover:bg-amber-300 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Play className="h-4 w-4 fill-current" />
                    <span>Chơi mới · Cất cánh ngay</span>
                  </button>
                )}
              </div>

              {/* Unity 6, 3D Map Import Portal & Telemetry Log Deliverables Strip */}
              <div className="grid grid-cols-1 gap-2 border-t border-white/10 pt-3 sm:grid-cols-3">
                <button
                  type="button"
                  onClick={onOpenCustomMapPortal}
                  className={`flex min-h-[42px] items-center justify-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                    customMap
                      ? 'border-emerald-400/60 bg-emerald-500/20 text-emerald-100 hover:bg-emerald-500/30'
                      : 'border-amber-400/50 bg-amber-500/12 text-amber-200 hover:bg-amber-500/22'
                  }`}
                >
                  <Box className="h-4 w-4 text-amber-300 shrink-0" />
                  <span>{customMap ? 'Quản lý Map 3D đã nạp' : 'Cổng Nạp Map 3D'}</span>
                </button>
                <button
                  type="button"
                  onClick={onOpenUnityProject}
                  className="flex min-h-[42px] items-center justify-center gap-2 rounded-xl border border-sky-400/45 bg-sky-500/12 px-3 py-2 text-xs font-semibold text-sky-200 hover:bg-sky-500/22 transition-colors cursor-pointer"
                >
                  <Code2 className="h-4 w-4 text-sky-300 shrink-0" />
                  <span>Code Unity 6 URP (.ZIP)</span>
                </button>
                <button
                  type="button"
                  onClick={onOpenSessionLog}
                  className="flex min-h-[42px] items-center justify-center gap-2 rounded-xl border border-emerald-400/45 bg-emerald-500/12 px-3 py-2 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/22 transition-colors cursor-pointer"
                >
                  <Activity className="h-4 w-4 text-emerald-300 shrink-0" />
                  <span>Log bay &amp; CSV/JSON</span>
                </button>
              </div>

              {/* Mandatory Scope Boundary Framing (PDF Section 2) */}
              <div className="flex items-start gap-2 rounded-lg border border-white/10 bg-slate-950/70 px-3 py-2 text-[11px] text-slate-400">
                <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-400" />
                <span>
                  Phạm vi giáo dục &amp; giải trí (Arcade/Educational): sử dụng giới hạn góc nghiêng, trần bay và giảm chấn hover ổn định để dễ làm quen; không dùng cho huấn luyện bay thực tế.
                </span>
              </div>
            </>
          )}

          {subView === 'settings' && (
            <div className="space-y-4">
              <div className="rounded-xl border border-white/10 bg-slate-900/70 p-4 space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="flex items-center gap-1.5 font-medium text-slate-200">
                    <Sliders className="h-3.5 w-3.5 text-sky-400" />
                    <span>Độ nhạy điều khiển &amp; Camera</span>
                  </span>
                  <span className="font-mono-tabular font-semibold text-sky-300">
                    {settings.cameraSensitivity.toFixed(2)}x
                  </span>
                </div>
                <input
                  type="range"
                  min={40}
                  max={200}
                  step={5}
                  value={Math.round(settings.cameraSensitivity * 100)}
                  onChange={(e) =>
                    onUpdateSettings({ cameraSensitivity: Number(e.target.value) / 100 })
                  }
                  className="aero-slider w-full"
                />
              </div>

              <div className="rounded-xl border border-white/10 bg-slate-900/70 p-4 space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="flex items-center gap-1.5 font-medium text-slate-200">
                    <Volume2 className="h-3.5 w-3.5 text-emerald-400" />
                    <span>Âm lượng động cơ &amp; Cánh quạt</span>
                  </span>
                  <span className="font-mono-tabular font-semibold text-emerald-300">
                    {Math.round(settings.audioVolume * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={Math.round(settings.audioVolume * 100)}
                  onChange={(e) =>
                    onUpdateSettings({ audioVolume: Number(e.target.value) / 100 })
                  }
                  className="aero-slider w-full"
                />
              </div>

              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                <button
                  type="button"
                  onClick={() => onUpdateSettings({ invertY: !settings.invertY })}
                  className={`flex min-h-[42px] items-center justify-between rounded-xl border px-3.5 py-2 text-xs font-medium transition-colors cursor-pointer ${
                    settings.invertY
                      ? 'border-amber-400/55 bg-amber-500/15 text-amber-200'
                      : 'border-white/10 bg-slate-900 text-slate-300'
                  }`}
                >
                  <span>Đảo trục Y (Invert Pitch)</span>
                  <span className="font-bold">{settings.invertY ? 'BẬT' : 'TẮT'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => onUpdateSettings({ showHud: !settings.showHud })}
                  className={`flex min-h-[42px] items-center justify-between rounded-xl border px-3.5 py-2 text-xs font-medium transition-colors cursor-pointer ${
                    settings.showHud
                      ? 'border-sky-400/55 bg-sky-500/15 text-sky-200'
                      : 'border-white/10 bg-slate-900 text-slate-300'
                  }`}
                >
                  <span>Hiển thị HUD (H)</span>
                  <span className="font-bold">{settings.showHud ? 'BẬT' : 'TẮT'}</span>
                </button>

                <button
                  type="button"
                  onClick={() =>
                    onUpdateSettings({ highContrastHud: !settings.highContrastHud })
                  }
                  className={`flex min-h-[42px] items-center justify-between rounded-xl border px-3.5 py-2 text-xs font-medium transition-colors cursor-pointer ${
                    settings.highContrastHud
                      ? 'border-emerald-400/55 bg-emerald-500/15 text-emerald-200'
                      : 'border-white/10 bg-slate-900 text-slate-300'
                  }`}
                >
                  <span className="flex items-center gap-1.5">
                    <Eye className="h-3.5 w-3.5" />
                    <span>HUD Tương phản cao</span>
                  </span>
                  <span className="font-bold">{settings.highContrastHud ? 'BẬT' : 'TẮT'}</span>
                </button>
              </div>
            </div>
          )}

          {subView === 'guide' && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 text-xs text-slate-300">
              <div className="rounded-xl border border-white/10 bg-slate-900/75 p-3.5 space-y-1.5">
                <div className="font-semibold text-amber-300">Điều khiển Trực thăng 3D</div>
                <div><strong className="text-white font-mono-tabular">W / S</strong> (hoặc ↑ / ↓) — Chúi mũi bay tiến / Ngóc mũi hãm lùi</div>
                <div><strong className="text-white font-mono-tabular">A / D</strong> (hoặc ← / →) — Nghiêng trượt trái / phải</div>
                <div><strong className="text-white font-mono-tabular">Q / E</strong> — Xoay đuôi sang trái / phải (Yaw)</div>
                <div><strong className="text-emerald-300 font-mono-tabular">Space / Shift</strong> — Tăng lực nâng (Bay lên)</div>
                <div><strong className="text-emerald-300 font-mono-tabular">Ctrl / Z</strong> — Giảm lực nâng (Hạ độ cao)</div>
              </div>

              <div className="rounded-xl border border-white/10 bg-slate-900/75 p-3.5 space-y-1.5">
                <div className="font-semibold text-sky-300">Camera, HUD &amp; Nhiệm vụ</div>
                <div><strong className="text-white font-mono-tabular">V</strong> — Đổi tức thì giữa <strong>Góc nhìn thứ 3</strong> &amp; <strong>Buồng lái</strong></div>
                <div><strong className="text-white font-mono-tabular">C</strong> — Xoay 4 góc camera (Đuôi · Buồng lái · Cạnh · 360°)</div>
                <div><strong className="text-white font-mono-tabular">H</strong> — Bật / Tắt toàn bộ lớp HUD 6 vùng</div>
                <div><strong className="text-white font-mono-tabular">Esc</strong> — Tạm dừng / Mở Menu &amp; Cài đặt</div>
                <div><strong className="text-white font-mono-tabular">M / R / U</strong> — Bản đồ Quy Nhơn · Đặt lại · Véc-tơ lực</div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
