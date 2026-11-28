import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Box,
  CheckCircle2,
  FolderOpen,
  Layers,
  MapPin,
  RotateCcw,
  RotateCw,
  Upload,
  X,
} from 'lucide-react';
import type { CustomMapInfo, CustomMapTransform } from '../sim/types';

interface CustomMapModalProps {
  open: boolean;
  onClose: () => void;
  customMap: CustomMapInfo | null;
  loading: boolean;
  error: string | null;
  onImportFiles: (files: FileList | File[]) => void;
  onLoadBundledMap: () => void;
  onUpdateTransform: (next: CustomMapTransform) => void;
  onRespawnOnCustomMap: () => void;
  onResetToQuyNhon: () => void;
}

export const CustomMapModal: React.FC<CustomMapModalProps> = ({
  open,
  onClose,
  customMap,
  loading,
  error,
  onImportFiles,
  onLoadBundledMap,
  onUpdateTransform,
  onRespawnOnCustomMap,
  onResetToQuyNhon,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [scaleInput, setScaleInput] = useState('1');

  useEffect(() => {
    if (customMap) {
      setScaleInput(String(customMap.transform.scale));
    }
  }, [customMap]);

  if (!open) return null;

  const currentTransform: CustomMapTransform = customMap?.transform ?? {
    scale: 1,
    yawDeg: 0,
    yOffsetM: 0,
  };

  const applyScaleValue = (nextScale: number) => {
    if (!customMap || !Number.isFinite(nextScale) || nextScale <= 0) return;
    const clamped = Math.max(0.01, Math.min(1000, Number(nextScale.toFixed(3))));
    setScaleInput(String(clamped));
    onUpdateTransform({
      ...currentTransform,
      scale: clamped,
    });
  };

  const handleAutoNormalize3Km = () => {
    if (!customMap) return;
    const maxRawSpan = Math.max(customMap.rawWidthM, customMap.rawDepthM, 0.1);
    applyScaleValue(3000 / maxRawSpan);
  };

  const handleRotate90 = () => {
    if (!customMap) return;
    const nextYaw = (((currentTransform.yawDeg + 90) % 360) as 0 | 90 | 180 | 270);
    onUpdateTransform({
      ...currentTransform,
      yawDeg: nextYaw,
    });
  };

  const handleYOffsetChange = (nextY: number) => {
    if (!customMap) return;
    onUpdateTransform({
      ...currentTransform,
      yOffsetM: Math.max(-200, Math.min(500, Math.round(nextY))),
    });
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      onImportFiles(e.dataTransfer.files);
    }
  };

  return (
    <div
      className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-3 sm:p-5"
      onClick={onClose}
    >
      <div
        className="flex max-h-[92dvh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-white/15 bg-[#0b1322] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-white/10 bg-[#080f1d] px-5 py-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="rounded bg-sky-500 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-slate-950">
                Cổng Nạp Map 3D
              </span>
              <span className="text-xs font-medium text-emerald-300">
                GLB · GLTF · OBJ (+MTL) · FBX · 3MF
              </span>
            </div>
            <h2 className="font-display mt-1 text-lg sm:text-xl font-bold text-white truncate">
              Nạp Bản đồ 3D &amp; Tự động Nhận diện Bề mặt Hạ cánh
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng cổng nạp map 3D"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/15 bg-slate-900 text-slate-300 hover:text-white cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="min-h-0 flex-1 overflow-y-auto p-5 space-y-4">
          {/* Drag-and-Drop / File Picker */}
          <input
            ref={fileInputRef}
            type="file"
            multiple
            accept=".glb,.gltf,.obj,.fbx,.3mf,.mtl,.bin,.png,.jpg,.jpeg,.webp,.tga,.bmp"
            className="hidden"
            onChange={(e) => {
              if (e.target.files && e.target.files.length > 0) {
                onImportFiles(e.target.files);
              }
              e.target.value = '';
            }}
          />

          <div
            onDragEnter={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={(e) => {
              e.preventDefault();
              setIsDragging(false);
            }}
            onDrop={handleDrop}
            className={`flex flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed p-6 text-center transition-colors ${
              isDragging
                ? 'border-sky-400 bg-sky-500/15'
                : 'border-white/20 bg-slate-900/65 hover:border-sky-400/50'
            }`}
          >
            <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-sky-400/40 bg-sky-500/15 text-sky-300">
              <Upload className="h-6 w-6" />
            </div>
            <div className="space-y-1">
              <div className="text-sm font-semibold text-white">
                {loading
                  ? 'Đang giải mã & quét lưới va chạm 3D...'
                  : 'Kéo thả tệp bản đồ 3D vào đây hoặc chọn từ máy tính'}
              </div>
              <p className="text-xs text-slate-400 max-w-md">
                Khi nạp map mới, toàn bộ bản đồ Quy Nhơn sẽ được thay thế bằng không gian 3D của bạn và hệ thống tự động tính chiều cao bề mặt để hạ cánh trực thăng / máy bay. Tệp <strong className="text-slate-200">.3MF</strong> sẽ được tự xoay trục Z-up sang Y-up và chuẩn hóa kích thước; nếu dùng <strong className="text-slate-200">.OBJ</strong> hoặc <strong className="text-slate-200">.GLTF</strong> rời, hãy chọn cùng lúc tệp <strong className="text-slate-200">.MTL / .BIN / ảnh texture</strong>.
              </p>
            </div>
            <button
              type="button"
              disabled={loading}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-sky-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-sky-400 disabled:opacity-50 transition-colors cursor-pointer"
            >
              <FolderOpen className="h-4 w-4" />
              <span>{loading ? 'Đang xử lý...' : 'Chọn tệp Map 3D (.GLB / .GLTF / .OBJ / .FBX / .3MF)'}</span>
            </button>
            <button
              type="button"
              disabled={loading}
              onClick={onLoadBundledMap}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-emerald-400/50 bg-emerald-500/15 px-4 py-2 text-xs font-bold text-emerald-200 hover:bg-emerald-500/25 disabled:opacity-50 transition-colors cursor-pointer"
            >
              <span>Nạp map Lê Hồng Phong – Quy Nhơn (mặc định)</span>
            </button>
          </div>

          {/* Error Banner */}
          {error && (
            <div className="flex items-start gap-2.5 rounded-xl border border-red-500/45 bg-red-950/75 p-3.5 text-xs text-red-200">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
              <div className="space-y-0.5">
                <div className="font-semibold text-red-100">Không thể nạp bản đồ 3D</div>
                <div>{error}</div>
              </div>
            </div>
          )}

          {/* Active Custom Map Diagnostics & Live Transform Controls */}
          {customMap ? (
            <div className="space-y-4 rounded-xl border border-emerald-400/35 bg-slate-900/75 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-3">
                <div className="flex items-center gap-2 min-w-0">
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                  <span className="truncate font-display text-sm font-bold text-white">
                    {customMap.name}
                  </span>
                  <span className="rounded bg-emerald-500/20 border border-emerald-400/40 px-1.5 py-0.5 font-mono-tabular text-[10px] font-bold text-emerald-300">
                    {customMap.format}
                  </span>
                </div>
                {customMap.autoNormalized && (
                  <span className="rounded bg-amber-500/15 border border-amber-400/40 px-2 py-0.5 text-[10px] font-medium text-amber-200">
                    Đã tự chuẩn hóa tỉ lệ bay ({customMap.transform.scale}x)
                  </span>
                )}
              </div>

              {/* Metrics Grid */}
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 text-xs font-mono-tabular">
                <div className="rounded-lg border border-white/10 bg-slate-950/70 p-2.5">
                  <div className="font-sans text-[10px] text-slate-400">Kích thước (R × D)</div>
                  <div className="mt-0.5 font-semibold text-white">
                    {Math.round(customMap.widthM)} × {Math.round(customMap.depthM)} m
                  </div>
                </div>
                <div className="rounded-lg border border-white/10 bg-slate-950/70 p-2.5">
                  <div className="font-sans text-[10px] text-slate-400">Độ cao bề mặt</div>
                  <div className="mt-0.5 font-semibold text-sky-300">
                    {customMap.minY.toFixed(1)} .. {customMap.maxY.toFixed(1)} m
                  </div>
                </div>
                <div className="rounded-lg border border-white/10 bg-slate-950/70 p-2.5">
                  <div className="font-sans text-[10px] text-slate-400">Số khối Mesh</div>
                  <div className="mt-0.5 font-semibold text-white">{customMap.meshCount}</div>
                </div>
                <div className="rounded-lg border border-white/10 bg-slate-950/70 p-2.5">
                  <div className="font-sans text-[10px] text-slate-400">Tam giác (Tris)</div>
                  <div className="mt-0.5 font-semibold text-emerald-300">
                    {customMap.triangleCount.toLocaleString('vi-VN')}
                  </div>
                </div>
              </div>

              {/* Scale Controls */}
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="flex items-center gap-1.5 font-medium text-slate-200">
                    <Box className="h-3.5 w-3.5 text-sky-400" />
                    <span>Tỉ lệ kích thước Map (Scale)</span>
                  </span>
                  <span className="font-mono-tabular text-sky-300 font-semibold">
                    {currentTransform.scale}x
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {[0.1, 1, 5, 10, 50].map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => applyScaleValue(preset)}
                      className={`min-h-[32px] rounded-md border px-2.5 py-1 font-mono-tabular text-xs font-medium transition-colors cursor-pointer ${
                        Math.abs(currentTransform.scale - preset) < 0.01
                          ? 'border-sky-400 bg-sky-500 text-slate-950 font-bold'
                          : 'border-white/10 bg-slate-950 text-slate-300 hover:text-white'
                      }`}
                    >
                      {preset}x
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={handleAutoNormalize3Km}
                    className="min-h-[32px] rounded-md border border-amber-400/45 bg-amber-500/15 px-2.5 py-1 text-xs font-medium text-amber-200 hover:bg-amber-500/25 transition-colors cursor-pointer"
                  >
                    Tự chuẩn ~3 km
                  </button>
                  <div className="ml-auto flex items-center gap-1">
                    <input
                      type="number"
                      step="0.1"
                      min="0.01"
                      max="1000"
                      value={scaleInput}
                      onChange={(e) => setScaleInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') applyScaleValue(Number(scaleInput));
                      }}
                      className="w-20 rounded-md border border-white/15 bg-slate-950 px-2 py-1 font-mono-tabular text-xs text-white focus:border-sky-400 focus:outline-none"
                      aria-label="Nhập tỉ lệ tùy chỉnh"
                    />
                    <button
                      type="button"
                      onClick={() => applyScaleValue(Number(scaleInput))}
                      className="min-h-[30px] rounded-md border border-white/15 bg-slate-800 px-2.5 py-1 text-xs font-medium text-white hover:bg-slate-700 cursor-pointer"
                    >
                      Áp dụng
                    </button>
                  </div>
                </div>
              </div>

              {/* Rotation & Floor Offset */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 border-t border-white/10 pt-3">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="flex items-center gap-1.5 font-medium text-slate-200">
                      <RotateCw className="h-3.5 w-3.5 text-amber-400" />
                      <span>Xoay hướng bản đồ</span>
                    </span>
                    <span className="font-mono-tabular text-amber-300 font-semibold">
                      {currentTransform.yawDeg}°
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={handleRotate90}
                    className="flex min-h-[34px] w-full items-center justify-center gap-1.5 rounded-lg border border-white/15 bg-slate-950 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800 cursor-pointer"
                  >
                    <RotateCw className="h-3.5 w-3.5 text-amber-400" />
                    <span>Xoay +90° quanh tâm (0, 0)</span>
                  </button>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="flex items-center gap-1.5 font-medium text-slate-200">
                      <Layers className="h-3.5 w-3.5 text-emerald-400" />
                      <span>Cao độ đáy map (Offset Y)</span>
                    </span>
                    <span className="font-mono-tabular text-emerald-300 font-semibold">
                      {currentTransform.yOffsetM >= 0 ? '+' : ''}
                      {currentTransform.yOffsetM} m
                    </span>
                  </div>
                  <input
                    type="range"
                    min={-100}
                    max={250}
                    step={5}
                    value={currentTransform.yOffsetM}
                    onChange={(e) => handleYOffsetChange(Number(e.target.value))}
                    className="aero-slider w-full"
                    aria-label="Điều chỉnh cao độ đáy map"
                  />
                </div>
              </div>

              {/* Action Buttons */}
              <div className="flex flex-wrap items-center gap-2 border-t border-white/10 pt-3">
                <button
                  type="button"
                  onClick={() => {
                    onRespawnOnCustomMap();
                    onClose();
                  }}
                  className="flex min-h-[40px] flex-1 items-center justify-center gap-2 rounded-lg bg-emerald-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-emerald-400 transition-colors cursor-pointer"
                >
                  <MapPin className="h-4 w-4" />
                  <span>Đặt máy bay lên Map mới &amp; Bay ngay</span>
                </button>
                <button
                  type="button"
                  onClick={onResetToQuyNhon}
                  className="flex min-h-[40px] items-center justify-center gap-2 rounded-lg border border-white/15 bg-slate-950 px-3.5 py-2 text-xs font-semibold text-slate-200 hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5 text-amber-400" />
                  <span>Quay về Map Quy Nhơn 15×15 km</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="rounded-xl border border-white/10 bg-slate-900/60 p-3.5 text-xs text-slate-300 flex items-center justify-between gap-3">
              <span>
                Đang chạy bản đồ mặc định: <strong className="text-sky-300">TP. Quy Nhơn 15 × 15 km</strong>.
              </span>
              <span className="font-mono-tabular text-[11px] text-slate-400 shrink-0">
                1:1 GPS OSM
              </span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
