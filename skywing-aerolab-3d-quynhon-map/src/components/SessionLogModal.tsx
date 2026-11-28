import React, { useMemo } from 'react';
import { Activity, Download, FileSpreadsheet, FileJson, Trash2, X } from 'lucide-react';
import type { FlightLogSample, MissionStatus } from '../sim/types';

interface SessionLogModalProps {
  open: boolean;
  onClose: () => void;
  samples: FlightLogSample[];
  stats: {
    count: number;
    durationSec: number;
    distanceKm: number;
    maxSpeedKmh: number;
    maxAltM: number;
  };
  mission: MissionStatus;
  onDownloadCsv: () => void;
  onDownloadJson: () => void;
  onClearLog: () => void;
}

export const SessionLogModal: React.FC<SessionLogModalProps> = ({
  open,
  onClose,
  samples,
  stats,
  mission,
  onDownloadCsv,
  onDownloadJson,
  onClearLog,
}) => {
  const chartData = useMemo(() => {
    if (samples.length < 2) return null;
    const w = 640;
    const h = 130;
    const maxTime = Math.max(1, samples[samples.length - 1].timeSec);
    const maxAlt = Math.max(100, stats.maxAltM * 1.12);
    const maxSpd = Math.max(80, stats.maxSpeedKmh * 1.15);

    const altPts: string[] = [];
    const spdPts: string[] = [];
    const step = Math.max(1, Math.floor(samples.length / 180));
    for (let i = 0; i < samples.length; i += step) {
      const s = samples[i];
      const x = ((s.timeSec / maxTime) * w).toFixed(1);
      const yAlt = (h - (Math.max(0, s.y) / maxAlt) * (h - 14) - 6).toFixed(1);
      const ySpd = (h - (Math.max(0, s.speedKmh) / maxSpd) * (h - 14) - 6).toFixed(1);
      altPts.push(`${altPts.length === 0 ? 'M' : 'L'} ${x} ${yAlt}`);
      spdPts.push(`${spdPts.length === 0 ? 'M' : 'L'} ${x} ${ySpd}`);
    }
    return {
      altPath: altPts.join(' '),
      spdPath: spdPts.join(' '),
      maxAlt: Math.round(maxAlt),
      maxSpd: Math.round(maxSpd),
    };
  }, [samples, stats.maxAltM, stats.maxSpeedKmh]);

  if (!open) return null;

  const recentRows = samples.slice(-45).reverse();

  const fmtTime = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  return (
    <div
      className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-2.5 sm:p-5"
      onClick={onClose}
    >
      <div
        className="flex max-h-[90dvh] w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-white/15 bg-[#0b1322] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-4 py-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-emerald-400/35 bg-emerald-500/15">
              <Activity className="h-5 w-5 text-emerald-300" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display text-base sm:text-lg font-bold text-white truncate">
                Nhật ký chuyến bay &amp; Dữ liệu đo đạc (Session Logger)
              </h2>
              <p className="text-[11px] sm:text-xs text-slate-400 truncate">
                Ghi nhận tự động tại 2 Hz &amp; sự kiện nhiệm vụ · Đồng bộ cấu trúc với SessionLogger.cs (Unity 6)
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={onDownloadCsv}
              disabled={samples.length === 0}
              className="flex min-h-[34px] items-center gap-1.5 rounded-lg bg-emerald-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-45 cursor-pointer"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              <span>Xuất .CSV</span>
            </button>
            <button
              type="button"
              onClick={onDownloadJson}
              disabled={samples.length === 0}
              className="flex min-h-[34px] items-center gap-1.5 rounded-lg border border-sky-400/50 bg-sky-500/15 px-3 py-1.5 text-xs font-semibold text-sky-200 hover:bg-sky-500/25 disabled:opacity-45 cursor-pointer"
            >
              <FileJson className="h-3.5 w-3.5" />
              <span>Xuất .JSON</span>
            </button>
            <button
              type="button"
              onClick={onClearLog}
              title="Xóa dữ liệu phiên hiện tại"
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-slate-900 text-slate-300 hover:text-red-300 cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Đóng nhật ký bay"
              className="flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-slate-900 text-slate-300 hover:text-white cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Summary KPI Strip */}
        <div className="grid grid-cols-2 gap-2 border-b border-white/10 bg-[#080f1d] p-3 sm:grid-cols-5">
          <div className="rounded-lg border border-white/10 bg-slate-900/75 p-2.5">
            <div className="text-[11px] text-slate-400">Thời gian bay</div>
            <div className="mt-0.5 font-mono-tabular text-base font-bold text-white">
              {fmtTime(stats.durationSec)}
            </div>
          </div>
          <div className="rounded-lg border border-white/10 bg-slate-900/75 p-2.5">
            <div className="text-[11px] text-slate-400">Quãng đường</div>
            <div className="mt-0.5 font-mono-tabular text-base font-bold text-sky-300">
              {stats.distanceKm.toFixed(2)} km
            </div>
          </div>
          <div className="rounded-lg border border-white/10 bg-slate-900/75 p-2.5">
            <div className="text-[11px] text-slate-400">Tốc độ cực đại</div>
            <div className="mt-0.5 font-mono-tabular text-base font-bold text-amber-300">
              {Math.round(stats.maxSpeedKmh)} km/h
            </div>
          </div>
          <div className="rounded-lg border border-white/10 bg-slate-900/75 p-2.5">
            <div className="text-[11px] text-slate-400">Độ cao lớn nhất</div>
            <div className="mt-0.5 font-mono-tabular text-base font-bold text-emerald-300">
              {Math.round(stats.maxAltM)} m
            </div>
          </div>
          <div className="col-span-2 sm:col-span-1 rounded-lg border border-white/10 bg-slate-900/75 p-2.5">
            <div className="text-[11px] text-slate-400">Điểm nhiệm vụ</div>
            <div className="mt-0.5 font-mono-tabular text-base font-bold text-white">
              {mission.score} pts ({mission.checkpointsPassed}/{mission.totalCheckpoints})
            </div>
          </div>
        </div>

        {/* Profile Chart + Table */}
        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3 sm:p-4">
          {chartData ? (
            <div className="rounded-lg border border-white/10 bg-[#060b16] p-3">
              <div className="mb-1.5 flex items-center justify-between text-[11px] text-slate-400">
                <span>Biểu đồ Độ cao &amp; Tốc độ theo thời gian ({stats.count} mẫu)</span>
                <span className="flex items-center gap-3">
                  <span className="text-emerald-400">— Độ cao (max {chartData.maxAlt}m)</span>
                  <span className="text-amber-400">— Tốc độ (max {chartData.maxSpd} km/h)</span>
                </span>
              </div>
              <svg viewBox="0 0 640 130" className="h-28 w-full overflow-visible">
                <line x1={0} y1={65} x2={640} y2={65} stroke="rgba(148,163,184,0.15)" strokeDasharray="4 4" />
                <path d={chartData.spdPath} fill="none" stroke="#f59e0b" strokeWidth="1.8" />
                <path d={chartData.altPath} fill="none" stroke="#10b981" strokeWidth="2.1" />
              </svg>
            </div>
          ) : (
            <div className="rounded-lg border border-white/10 bg-[#060b16] p-4 text-center text-xs text-slate-400">
              Hãy bắt đầu bay vài giây để thu thập biểu đồ quỹ đạo trực tiếp.
            </div>
          )}

          {/* Sample Table */}
          <div className="overflow-x-auto rounded-lg border border-white/10">
            <table className="w-full border-collapse text-left text-[11px] font-mono-tabular">
              <thead className="bg-slate-900 text-slate-400">
                <tr>
                  <th className="px-2.5 py-2">Thời gian</th>
                  <th className="px-2.5 py-2">Phương tiện</th>
                  <th className="px-2.5 py-2">Tốc độ</th>
                  <th className="px-2.5 py-2">ASL / AGL</th>
                  <th className="px-2.5 py-2">Hướng</th>
                  <th className="px-2.5 py-2">GPS Quy Nhơn</th>
                  <th className="px-2.5 py-2">Sự kiện</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5 bg-[#080f1d] text-slate-200">
                {recentRows.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-3 py-4 text-center font-sans text-slate-400">
                      Chưa có mẫu dữ liệu nào được ghi nhận.
                    </td>
                  </tr>
                ) : (
                  recentRows.map((row, i) => (
                    <tr key={`${row.timeSec}-${i}`} className="hover:bg-white/5">
                      <td className="px-2.5 py-1.5 text-slate-300">{row.timeSec.toFixed(1)}s</td>
                      <td className="px-2.5 py-1.5">
                        {row.vehicle === 'helicopter' ? 'Trực thăng' : 'Cánh bằng'}
                      </td>
                      <td className="px-2.5 py-1.5 text-amber-300">{Math.round(row.speedKmh)} km/h</td>
                      <td className="px-2.5 py-1.5 text-emerald-300">
                        {Math.round(row.y)}m / {Math.round(row.aglM)}m
                      </td>
                      <td className="px-2.5 py-1.5">{Math.round(row.headingDeg)}°</td>
                      <td className="px-2.5 py-1.5 text-slate-400">
                        {row.lat.toFixed(4)}, {row.lng.toFixed(4)}
                      </td>
                      <td className="px-2.5 py-1.5 font-sans text-sky-300">
                        {row.event ?? '—'}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Footer tip */}
        <div className="flex items-center justify-between border-t border-white/10 bg-[#080f1d] px-4 py-2 text-[11px] text-slate-400">
          <span>Hiển thị tối đa 45 mẫu gần nhất (Toàn bộ {stats.count} mẫu sẽ có trong tệp CSV/JSON).</span>
          <span className="hidden sm:inline-flex items-center gap-1 text-emerald-300">
            <Download className="h-3 w-3" /> Sẵn sàng xuất báo cáo
          </span>
        </div>
      </div>
    </div>
  );
};
