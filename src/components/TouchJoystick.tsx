import React, { useRef, useState } from 'react';
import { FighterActionType } from '../game/combat';

interface TouchJoystickProps {
  accentColor: string;
  onHoldMove: (dir: 'f' | 'b' | null) => void;
  onAction: (type: FighterActionType) => void;
}

export const TouchJoystick: React.FC<TouchJoystickProps> = ({
  accentColor,
  onHoldMove,
  onAction,
}) => {
  const padRef = useRef<HTMLDivElement | null>(null);
  const activeDirRef = useRef<'f' | 'b' | null>(null);
  const lastGestureRef = useRef<'a' | 'd' | null>(null);
  const [knob, setKnob] = useState<{ x: number; y: number; active: boolean }>({ x: 0, y: 0, active: false });

  const updateFromPointer = (clientX: number, clientY: number) => {
    const el = padRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const maxR = rect.width * 0.36;
    let dx = clientX - cx;
    let dy = clientY - cy;
    const dist = Math.hypot(dx, dy);
    if (dist > maxR) {
      dx = (dx / dist) * maxR;
      dy = (dy / dist) * maxR;
    }
    setKnob({ x: dx, y: dy, active: true });

    const nx = dx / maxR;
    const ny = dy / maxR;
    const nextDir: 'f' | 'b' | null = nx > 0.28 ? 'f' : nx < -0.28 ? 'b' : null;
    if (nextDir !== activeDirRef.current) {
      activeDirRef.current = nextDir;
      onHoldMove(nextDir);
    }

    if (ny < -0.62 && lastGestureRef.current !== 'a') {
      lastGestureRef.current = 'a';
      onAction('a');
    } else if (ny > 0.62 && lastGestureRef.current !== 'd') {
      lastGestureRef.current = 'd';
      onAction('d');
    } else if (Math.abs(ny) < 0.35) {
      lastGestureRef.current = null;
    }
  };

  const resetStick = () => {
    activeDirRef.current = null;
    lastGestureRef.current = null;
    onHoldMove(null);
    setKnob({ x: 0, y: 0, active: false });
  };

  return (
    <div className="flex items-end gap-2.5 pointer-events-auto">
      <div
        ref={padRef}
        data-testid="mobile-joystick"
        aria-label="Movement joystick"
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          updateFromPointer(e.clientX, e.clientY);
        }}
        onPointerMove={(e) => {
          if (knob.active || e.buttons > 0) {
            updateFromPointer(e.clientX, e.clientY);
          }
        }}
        onPointerUp={resetStick}
        onPointerCancel={resetStick}
        className="relative grid h-28 w-28 place-items-center rounded-full border-2 bg-[#0a0b15]/80 touch-none select-none shadow-xl"
        style={{ borderColor: `${accentColor}77` }}
      >
        {/* Crosshair guides */}
        <div className="pointer-events-none absolute inset-x-3 h-px bg-white/10" />
        <div className="pointer-events-none absolute inset-y-3 w-px bg-white/10" />
        <span className="pointer-events-none absolute left-2 text-[9px] font-bold text-white/45">B</span>
        <span className="pointer-events-none absolute right-2 text-[9px] font-bold text-white/45">F</span>
        <span className="pointer-events-none absolute top-1.5 text-[9px] font-bold text-white/45">ATK</span>
        <span className="pointer-events-none absolute bottom-1.5 text-[9px] font-bold text-white/45">DEF</span>

        {/* Thumb Puck */}
        <div
          className="h-11 w-11 rounded-full border border-white/40 transition-transform duration-75"
          style={{
            backgroundColor: accentColor,
            boxShadow: `0 0 18px ${accentColor}aa`,
            transform: `translate3d(${knob.x}px, ${knob.y}px, 0)`,
          }}
        />
      </div>

      {/* Dedicated quick mobile Attack & Defend touch buttons */}
      <div className="flex flex-col gap-1.5">
        <button
          type="button"
          onClick={() => onAction('a')}
          className="min-h-[44px] min-w-[54px] rounded-xl border border-white/25 bg-[#17192d]/90 px-3 text-xs font-bold text-white active:scale-95 cursor-pointer"
        >
          ATK
        </button>
        <button
          type="button"
          onClick={() => onAction('d')}
          className="min-h-[44px] min-w-[54px] rounded-xl border border-white/20 bg-[#0d0e1b]/90 px-3 text-xs font-semibold text-[#eef0ff] active:scale-95 cursor-pointer"
        >
          DEF
        </button>
      </div>
    </div>
  );
};
