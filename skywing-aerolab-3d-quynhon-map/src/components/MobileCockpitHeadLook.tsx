import React, { useRef, useState } from 'react';
import { Eye, Lock, Unlock, Crosshair } from 'lucide-react';

interface MobileCockpitHeadLookProps {
  onChangeLook: (yawRad: number, pitchRad: number, locked: boolean) => void;
  onResetLook: () => void;
}

const MAX_YAW_RAD = 2.25; // ~129 deg left/right
const MAX_PITCH_RAD = 0.85; // ~49 deg up/down

export const MobileCockpitHeadLook: React.FC<MobileCockpitHeadLookProps> = ({
  onChangeLook,
  onResetLook,
}) => {
  const padRef = useRef<HTMLDivElement | null>(null);
  const pointerIdRef = useRef<number | null>(null);
  const [normPos, setNormPos] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [locked, setLocked] = useState(true);

  const applyClientPoint = (clientX: number, clientY: number, nextLocked = locked) => {
    const el = padRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width * 0.5;
    const cy = rect.top + rect.height * 0.5;
    const radius = Math.max(12, rect.width * 0.44);
    let nx = (clientX - cx) / radius;
    let ny = (clientY - cy) / radius;
    const dist = Math.hypot(nx, ny);
    if (dist > 1) {
      nx /= dist;
      ny /= dist;
    }
    setNormPos({ x: nx, y: ny });
    // Negative X drag (left) -> positive Three.js YXZ yaw (turn head left)
    // Negative Y drag (up) -> positive pitch (look up)
    onChangeLook(-nx * MAX_YAW_RAD, -ny * MAX_PITCH_RAD, nextLocked);
  };

  const handleReset = (e: React.SyntheticEvent) => {
    e.stopPropagation();
    setNormPos({ x: 0, y: 0 });
    onResetLook();
  };

  const handleToggleLock = (e: React.SyntheticEvent) => {
    e.stopPropagation();
    const next = !locked;
    setLocked(next);
    if (!next) {
      setNormPos({ x: 0, y: 0 });
      onChangeLook(0, 0, false);
    } else {
      onChangeLook(-normPos.x * MAX_YAW_RAD, -normPos.y * MAX_PITCH_RAD, true);
    }
  };

  const yawDeg = Math.round(-normPos.x * (MAX_YAW_RAD * 180 / Math.PI));
  const yawLabel =
    Math.abs(yawDeg) < 4 ? '0°' : yawDeg > 0 ? `T ${yawDeg}°` : `P ${Math.abs(yawDeg)}°`;

  return (
    <div
      className="pointer-events-auto flex w-[96px] sm:w-[112px] flex-col items-center gap-1.5 rounded-xl border border-white/15 bg-[#0b1322]/90 p-2 shadow-lg touch-none select-none"
      onPointerDown={(e) => e.stopPropagation()}
      onPointerMove={(e) => e.stopPropagation()}
      onPointerUp={(e) => e.stopPropagation()}
    >
      <div className="flex w-full items-center justify-between text-[10px] font-medium text-slate-300">
        <span className="flex items-center gap-1 text-sky-300">
          <Eye className="h-3 w-3 shrink-0" />
          <span>Ngoái đầu</span>
        </span>
        <span className="font-mono-tabular text-[10px] text-amber-300">{yawLabel}</span>
      </div>

      {/* Circular Touch Dome for Head Yaw / Pitch */}
      <div
        ref={padRef}
        role="slider"
        aria-label="Điều chỉnh góc ngoái đầu phi công"
        aria-valuetext={yawLabel}
        onPointerDown={(e) => {
          e.stopPropagation();
          pointerIdRef.current = e.pointerId;
          e.currentTarget.setPointerCapture(e.pointerId);
          applyClientPoint(e.clientX, e.clientY);
        }}
        onPointerMove={(e) => {
          if (pointerIdRef.current !== e.pointerId) return;
          e.stopPropagation();
          applyClientPoint(e.clientX, e.clientY);
        }}
        onPointerUp={(e) => {
          if (pointerIdRef.current !== e.pointerId) return;
          e.stopPropagation();
          pointerIdRef.current = null;
          if (!locked) {
            setNormPos({ x: 0, y: 0 });
            onChangeLook(0, 0, false);
          }
        }}
        onPointerCancel={(e) => {
          if (pointerIdRef.current !== e.pointerId) return;
          e.stopPropagation();
          pointerIdRef.current = null;
          if (!locked) {
            setNormPos({ x: 0, y: 0 });
            onChangeLook(0, 0, false);
          }
        }}
        className="relative h-[74px] w-[74px] sm:h-[82px] sm:w-[82px] rounded-full border border-sky-400/35 bg-slate-950/85 shadow-inner touch-none cursor-grab active:cursor-grabbing"
      >
        {/* Crosshair guides */}
        <div className="pointer-events-none absolute inset-x-2 top-1/2 h-px bg-white/10" />
        <div className="pointer-events-none absolute inset-y-2 left-1/2 w-px bg-white/10" />
        <span className="pointer-events-none absolute left-1 top-1/2 -translate-y-1/2 text-[8px] font-bold text-slate-500">
          T
        </span>
        <span className="pointer-events-none absolute right-1 top-1/2 -translate-y-1/2 text-[8px] font-bold text-slate-500">
          P
        </span>
        <span className="pointer-events-none absolute left-1/2 top-0.5 -translate-x-1/2 text-[8px] text-slate-500">
          ▲
        </span>
        <span className="pointer-events-none absolute left-1/2 bottom-0.5 -translate-x-1/2 text-[8px] text-slate-500">
          ▼
        </span>

        {/* Live Head Gaze Puck */}
        <div
          className="pointer-events-none absolute h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.7)]"
          style={{
            left: `${50 + normPos.x * 40}%`,
            top: `${50 + normPos.y * 40}%`,
          }}
        />
      </div>

      {/* Hold/Lock Gaze + Center Reset Buttons */}
      <div className="flex w-full items-center gap-1">
        <button
          type="button"
          onClick={handleToggleLock}
          title={locked ? 'Đang giữ góc nhìn khi thả tay' : 'Tự hồi nhìn thẳng khi thả tay'}
          className={`flex flex-1 min-h-[26px] items-center justify-center gap-0.5 rounded-md border px-1 text-[10px] font-medium cursor-pointer ${
            locked
              ? 'border-amber-400/45 bg-amber-500/15 text-amber-200'
              : 'border-white/12 bg-slate-900/80 text-slate-300'
          }`}
        >
          {locked ? <Lock className="h-2.5 w-2.5 shrink-0" /> : <Unlock className="h-2.5 w-2.5 shrink-0" />}
          <span>{locked ? 'Giữ' : 'Hồi'}</span>
        </button>
        <button
          type="button"
          onClick={handleReset}
          title="Nhìn thẳng về tâm kính ngắm"
          className="flex flex-1 min-h-[26px] items-center justify-center gap-0.5 rounded-md border border-white/15 bg-slate-900/90 px-1 text-[10px] font-medium text-sky-200 active:bg-slate-800 cursor-pointer"
        >
          <Crosshair className="h-2.5 w-2.5 shrink-0" />
          <span>Tâm</span>
        </button>
      </div>
    </div>
  );
};
