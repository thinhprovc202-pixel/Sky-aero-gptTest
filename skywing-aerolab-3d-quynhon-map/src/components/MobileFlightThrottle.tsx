import React, { useRef } from 'react';

import type { VehicleKind } from '../sim/types';

interface MobileFlightThrottleProps {
  visible: boolean;
  vehicleKind?: VehicleKind;
  throttle: number;
  brakes: boolean;
  onGround: boolean;
  onChangeThrottle: (val: number) => void;
  onToggleBrakes: () => void;
}

export const MobileFlightThrottle: React.FC<MobileFlightThrottleProps> = ({
  visible,
  vehicleKind = 'helicopter',
  throttle,
  brakes,
  onGround,
  onChangeThrottle,
  onToggleBrakes,
}) => {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const draggingRef = useRef(false);

  if (!visible) return null;

  const updateFromClientY = (clientY: number) => {
    const track = trackRef.current;
    if (!track) return;
    const rect = track.getBoundingClientRect();
    const ratio = 1 - (clientY - rect.top) / Math.max(1, rect.height);
    const clamped = Math.max(0, Math.min(1, ratio));
    onChangeThrottle(clamped);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    draggingRef.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
    updateFromClientY(e.clientY);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return;
    e.stopPropagation();
    updateFromClientY(e.clientY);
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!draggingRef.current) return;
    e.stopPropagation();
    draggingRef.current = false;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const pct = Math.round(throttle * 100);

  return (
    <div
      className="pointer-events-auto fixed bottom-16 left-2.5 z-20 flex flex-col items-center gap-2 select-none"
      onPointerDown={(e) => e.stopPropagation()}
    >
      {/* Draggable Vertical Throttle / Collective Housing */}
      <div className="flex flex-col items-center rounded-xl border border-white/15 bg-[#0b1322]/90 px-2 py-2.5 shadow-xl">
        <span className="font-mono-tabular text-[11px] font-semibold text-sky-300">
          {pct}%
        </span>

        {/* Vertical Drag Track */}
        <div
          ref={trackRef}
          role="slider"
          aria-label={vehicleKind === 'helicopter' ? 'Thanh kéo lực nâng cánh quạt' : 'Thanh kéo công suất động cơ'}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={pct}
          tabIndex={0}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className="relative my-2 h-36 w-9 touch-none flex items-center justify-center cursor-ns-resize"
        >
          {/* Rail */}
          <div className="relative h-full w-2.5 overflow-hidden rounded-full bg-slate-800 border border-white/10">
            <div
              className="absolute bottom-0 left-0 right-0 rounded-full transition-[background-color] duration-150"
              style={{
                height: `${pct}%`,
                backgroundColor: pct > 85 ? '#f59e0b' : '#38bdf8',
              }}
            />
          </div>

          {/* Draggable Knob */}
          <div
            className="pointer-events-none absolute left-1/2 -translate-x-1/2 translate-y-1/2 flex h-7 w-9 items-center justify-center rounded-md border border-white/30 bg-slate-100 shadow-md"
            style={{ bottom: `${pct}%` }}
          >
            <div className="h-0.5 w-4 rounded-full bg-slate-700" />
          </div>
        </div>

        <span className="text-[10px] font-semibold tracking-wider text-slate-400">
          {vehicleKind === 'helicopter' ? 'NÂNG' : 'GA'}
        </span>
      </div>

      {/* Quick Hover / Brake Button */}
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onToggleBrakes();
        }}
        className={`min-h-[38px] w-full rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition-colors cursor-pointer ${
          brakes
            ? 'border-red-400/70 bg-red-500/25 text-red-200'
            : onGround
            ? 'border-amber-400/50 bg-[#0b1322]/90 text-amber-200'
            : 'border-white/15 bg-[#0b1322]/90 text-slate-300'
        }`}
      >
        {vehicleKind === 'helicopter'
          ? brakes
            ? 'Giữ treo'
            : 'Treo'
          : brakes
          ? 'Đang phanh'
          : 'Phanh'}
      </button>
    </div>
  );
};
