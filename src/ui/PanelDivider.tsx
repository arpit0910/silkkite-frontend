import { useRef } from 'react';

interface PanelDividerProps {
  label: string;
  vertical: boolean;
  /** Which side of the divider the resizable panel occupies. */
  before?: boolean;
  size: number;
  min: number;
  max: number;
  onResize: (pixels: number) => void;
  onReset: () => void;
  className?: string;
}

export function PanelDivider({ label, vertical, before, size, min, max, onResize, onReset, className }: PanelDividerProps) {
  const drag = useRef<{ origin: number; size: number; pointer: number } | null>(null);
  const upper = Math.max(min, max);
  const current = Math.max(min, Math.min(size, upper));
  const resize = (start: number, delta: number) =>
    onResize(Math.max(min, Math.min(upper, start + (before ? delta : -delta))));
  return <div
    className={`panel-divider ${className ?? ''}`}
    role="separator"
    tabIndex={0}
    aria-label={label}
    aria-orientation={vertical ? 'vertical' : 'horizontal'}
    aria-valuemin={min}
    aria-valuemax={upper}
    aria-valuenow={Math.round(current)}
    aria-valuetext={`${Math.round(current)} pixels`}
    title="Drag or use arrow keys to resize. Double-click or press Enter to reset."
    onDoubleClick={onReset}
    onKeyDown={event => {
      const backward = vertical ? 'ArrowLeft' : 'ArrowUp';
      const forward = vertical ? 'ArrowRight' : 'ArrowDown';
      if (event.key === 'Enter') onReset();
      else if (event.key === 'Home') onResize(min);
      else if (event.key === 'End') onResize(upper);
      else if (event.key === backward || event.key === forward) resize(current, event.key === backward ? -16 : 16);
      else return;
      event.preventDefault();
    }}
    onPointerDown={event => {
      if (event.button !== 0 || !event.isPrimary) return;
      event.preventDefault();
      event.currentTarget.setPointerCapture(event.pointerId);
      drag.current = { origin: vertical ? event.clientX : event.clientY, size: current, pointer: event.pointerId };
    }}
    onPointerMove={event => {
      const start = drag.current;
      if (start?.pointer === event.pointerId) resize(start.size, (vertical ? event.clientX : event.clientY) - start.origin);
    }}
    onLostPointerCapture={() => { drag.current = null; }}
  />;
}
