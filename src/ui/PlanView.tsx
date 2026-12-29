import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { checkProject } from '../core/checks';
import { measure, measureLabelAt, snapPoint } from '../core/measure';
import { pointInPolygon, type Vec } from '../core/geometry';
import { doorSwingPolygon, openingRect } from '../core/openings';
import { wallFrames } from '../core/room';
import type { Project, StraightUnit } from '../core/types';
import { layerOf, unitFootprint } from '../core/units';
import { updateUnit } from '../model/commands';
import { planSvg } from '../render2d/planSvg';
import { snapAlong } from './logic';
import type { Store } from './store';

interface VB { x: number; y: number; w: number; h: number }

function viewBoxOf(svg: string): VB {
  const m = /viewBox="([-\d.]+) ([-\d.]+) ([\d.]+) ([\d.]+)"/.exec(svg);
  if (!m) return { x: 0, y: 0, w: 5000, h: 5000 };
  return { x: +m[1]!, y: +m[2]!, w: +m[3]!, h: +m[4]! };
}

/**
 * Fit the plan into the stage, then give it air: the zoom buttons, the legend and the issue button sit on
 * top of the stage, and the panel below it covers the bottom edge, so the drawing is pulled in far enough
 * that no overlay lands on a dimension chain.
 */
function fit(vb: VB, aspect: number): VB {
  let { w, h } = vb;
  if (w / h < aspect) w = h * aspect; else h = w / aspect;
  const mx = w * 0.07;
  const my = h * 0.09;
  return { x: vb.x + vb.w / 2 - w / 2 - mx, y: vb.y + vb.h / 2 - h / 2 - my * 0.6, w: w + mx * 2, h: h + my * 2 };
}

const poly = (pts: Vec[]) => pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');

export function PlanView({ store, project, fitSignal }: { store: Store; project: Project; fitSignal: number }) {
  const box = useRef<HTMLDivElement>(null);
  const baseRef = useRef<HTMLDivElement>(null);
  const overlay = useRef<SVGSVGElement>(null);
  const [vb, setVb] = useState<VB | null>(null);
  const [px, setPx] = useState(390);
  const svgText = useMemo(() => planSvg(project, { fontScale: 2.4 }), [project]);
  /**
   * The red outline on the plan is for a unit that is WRONG — a corner that cannot be built, a unit outside its wall.
   * A warning is not wrong: «باقي 140 مم» is a note about the wall, not a fault in the cabinet, and drawing the whole run
   * in red made a healthy kitchen look broken and put red lines under the worktop edge. Errors only.
   */
  const issueIds = useMemo(() => new Set(checkProject(project).filter((i) => i.severity === 'error').flatMap((i) => i.unitIds)), [project]);
  const ptrs = useRef(new Map<number, { x: number; y: number }>());
  const gesture = useRef<null | { kind: 'pan' | 'drag' | 'pinch' | 'freedrag'; [k: string]: unknown }>(null);

  // (re)fit when the project is switched or the user taps fit
  const fitKey = project.id + ':' + fitSignal + ':' + project.room.map((p) => `${p.x},${p.y}`).join(';');
  useEffect(() => {
    const r = box.current?.getBoundingClientRect();
    if (!r || !r.width) return;
    setPx(r.width);
    const aspect = r.width / r.height;
    const fromViewBox = (): void => {
      setVb(fit(viewBoxOf(planSvg(store.history.present, { fontScale: 2.4 })), aspect));
    };
    // The SVG's own viewBox is the room, not the drawing: the dimension chains sit outside it, and on a phone the
    // top band was cut off - the window's 1200 was not on screen at all. The drawn content's real bounds include
    // those lines, so the fit is measured off the rendered drawing instead. One frame later, because the fit has to
    // happen after the svg is in the DOM to be measured.
    const raf = requestAnimationFrame(() => {
      const el = baseRef.current?.querySelector('svg') as SVGSVGElement | null;
      try {
        const b = el?.getBBox();
        if (b && b.width > 0 && b.height > 0) {
          setVb(fit({ x: b.x, y: b.y, w: b.width, h: b.height }, aspect));
          return;
        }
      } catch { /* not laid out yet: fall back to the viewBox */ }
      fromViewBox();
    });
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fitKey]);

  useLayoutEffect(() => {
    const svg = baseRef.current?.querySelector('svg');
    if (!svg || !vb) return;
    svg.setAttribute('viewBox', `${vb.x} ${vb.y} ${vb.w} ${vb.h}`);
    svg.setAttribute('width', '100%');
    svg.setAttribute('height', '100%');
    svg.removeAttribute('style');
  }, [vb, svgText]);

  const toWorld = (cx: number, cy: number): Vec => {
    const r = box.current!.getBoundingClientRect();
    return { x: vb!.x + ((cx - r.left) / r.width) * vb!.w, y: vb!.y + ((cy - r.top) / r.height) * vb!.h };
  };

  const hit = (w: Vec): { unit?: string; opening?: string } => {
    const p = store.project;
    const units = [...p.units].sort((a, b) => Number(layerOf(b) === 'wall') - Number(layerOf(a) === 'wall'));
    for (const u of units) if (pointInPolygon(w, unitFootprint(p.room, u))) return { unit: u.id };
    for (const o of p.openings) {
      if (pointInPolygon(w, openingRect(p.room, o, 260))) return { opening: o.id };
      const sw = doorSwingPolygon(p.room, o);
      if (sw && pointInPolygon(w, sw)) return { opening: o.id };
    }
    return {};
  };

  const onDown = (e: React.PointerEvent) => {
    if (!vb) return;
    try { (e.currentTarget as Element).setPointerCapture(e.pointerId); } catch { /* synthetic pointer: nothing to capture */ }
    ptrs.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (ptrs.current.size === 2) {
      const [a, b] = [...ptrs.current.values()] as [{ x: number; y: number }, { x: number; y: number }];
      gesture.current = { kind: 'pinch', d: Math.hypot(a.x - b.x, a.y - b.y), vb };
      return;
    }
    const w = toWorld(e.clientX, e.clientY);
    if (store.ui.measure.on) {
      // the tape takes the nearest corner or jamb within a thumb's reach, then the second point
      const at = snapPoint(store.project, w, 14 * (vb!.w / (box.current?.clientWidth || 390)));
      const m = store.ui.measure;
      if (!m.a || m.b) store.setUi({ measure: { on: true, a: at, b: null } });
      else store.setUi({ measure: { on: true, a: m.a, b: at } });
      return;
    }
    const h = hit(w);
    if (h.unit) {
      store.setUi({ selUnit: h.unit, selOpening: null });
      const u = store.project.units.find((x) => x.id === h.unit);
      if (u && u.shape === 'straight') {
        const f = wallFrames(store.project.room)[u.wall]!;
        const x = (w.x - f.a.x) * f.u.x + (w.y - f.a.y) * f.u.y;
        gesture.current = { kind: 'drag', id: u.id, off: x - u.along, sx: e.clientX, sy: e.clientY, moved: false };
        return;
      }
      if (u && u.shape === 'free') {
        gesture.current = { kind: 'freedrag', id: u.id, at: { x: u.pos.x, y: u.pos.y }, from: w, sx: e.clientX, sy: e.clientY, moved: false };
        return;
      }
    } else if (h.opening) {
      store.setUi({ selOpening: h.opening, selUnit: null });
    } else {
      store.setUi({ selUnit: null, selOpening: null });
    }
    gesture.current = { kind: 'pan', sx: e.clientX, sy: e.clientY, vb };
  };

  const onMove = (e: React.PointerEvent) => {
    if (!ptrs.current.has(e.pointerId) || !vb) return;
    ptrs.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const g = gesture.current;
    const r = box.current!.getBoundingClientRect();
    if (!g) return;
    if (g.kind === 'pinch' && ptrs.current.size >= 2) {
      const [a, b] = [...ptrs.current.values()] as [{ x: number; y: number }, { x: number; y: number }];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      const v0 = g.vb as VB;
      const f = (g.d as number) / d;
      const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
      const cx = v0.x + ((mx - r.left) / r.width) * v0.w, cy = v0.y + ((my - r.top) / r.height) * v0.h;
      const w = v0.w * f, h = v0.h * f;
      setVb({ x: cx - ((mx - r.left) / r.width) * w, y: cy - ((my - r.top) / r.height) * h, w, h });
    } else if (g.kind === 'pan') {
      const v0 = g.vb as VB, k = v0.w / r.width;
      setVb({ ...v0, x: v0.x - (e.clientX - (g.sx as number)) * k, y: v0.y - (e.clientY - (g.sy as number)) * k });
    } else if (g.kind === 'freedrag') {
      if (!g.moved && Math.hypot(e.clientX - (g.sx as number), e.clientY - (g.sy as number)) < 6) return;
      g.moved = true;
      const w = toWorld(e.clientX, e.clientY);
      const from = g.from as Vec, at = g.at as Vec;
      const pos = { x: Math.round(at.x + (w.x - from.x)), y: Math.round(at.y + (w.y - from.y)) };
      g.pos = pos;
      store.setDraft(updateUnit(g.id as string, { pos }));
    } else if (g.kind === 'drag') {
      if (!g.moved && Math.hypot(e.clientX - (g.sx as number), e.clientY - (g.sy as number)) < 6) return;
      g.moved = true;
      const cur = store.history.present.units.find((x) => x.id === g.id);
      if (!cur || cur.shape !== 'straight') return;
      const w = toWorld(e.clientX, e.clientY);
      const f = wallFrames(store.history.present.room)[cur.wall]!;
      const x = (w.x - f.a.x) * f.u.x + (w.y - f.a.y) * f.u.y - (g.off as number);
      const along = snapAlong(store.history.present, cur as StraightUnit, x, 14 * (vb.w / r.width));
      g.along = along;
      store.setDraft(updateUnit(cur.id, { along }));
    }
  };

  const onUp = (e: React.PointerEvent) => {
    ptrs.current.delete(e.pointerId);
    const g = gesture.current;
    if (g?.kind === 'freedrag' && g.moved && g.pos) store.apply(updateUnit(g.id as string, { pos: g.pos as Vec }));
    else if (g?.kind === 'drag' && g.moved && typeof g.along === 'number') store.apply(updateUnit(g.id as string, { along: g.along }));
    else if (g?.kind === 'drag' || g?.kind === 'freedrag') store.setDraft(null);
    if (ptrs.current.size < 2 && g?.kind === 'pinch') gesture.current = null;
    if (ptrs.current.size === 0) gesture.current = null;
  };

  const zoom = (f: number) => {
    if (!vb) return;
    const cx = vb.x + vb.w / 2, cy = vb.y + vb.h / 2;
    setVb({ x: cx - (vb.w * f) / 2, y: cy - (vb.h * f) / 2, w: vb.w * f, h: vb.h * f });
  };
  const onWheel = (e: React.WheelEvent) => zoom(e.deltaY > 0 ? 1.15 : 0.87);

  const selU = project.units.find((u) => u.id === store.ui.selUnit);
  const selO = project.openings.find((o) => o.id === store.ui.selOpening);
  const sw = vb ? vb.w / (box.current?.clientWidth || 390) : 10; // mm per px
  const mA = store.ui.measure.a, mB = store.ui.measure.b;
  const measureNow = mA && mB ? measure(mA, mB) : null;
  const pendingPoint = mA && !mB ? mA : null;

  return (
    <div className="plan" ref={box}>
      <div className="plan-base" ref={baseRef} dangerouslySetInnerHTML={{ __html: svgText }} />
      {vb && (
        <svg
          ref={overlay}
          className="plan-over"
          viewBox={`${vb.x} ${vb.y} ${vb.w} ${vb.h}`}
          onPointerDown={onDown}
          onPointerMove={onMove}
          onPointerUp={onUp}
          onPointerCancel={onUp}
          onWheel={onWheel}
          data-testid="plan-overlay"
        >
          {project.units.filter((u) => issueIds.has(u.id)).map((u) => (
            <polygon key={u.id} points={poly(unitFootprint(project.room, u))} fill="none" stroke="#d92d20" strokeWidth={3 * sw} />
          ))}
          {selU && <polygon points={poly(unitFootprint(project.room, selU))} fill="#c8963e33" stroke="#c8780a" strokeWidth={3 * sw} />}
          {selO && <polygon points={poly(openingRect(project.room, selO, 260))} fill="#1565C033" stroke="#1565C0" strokeWidth={3 * sw} />}
          {measureNow && (
            <g data-testid="measure-draw" stroke="#0f766e" fill="#0f766e">
              <line x1={measureNow.a.x} y1={measureNow.a.y} x2={measureNow.b.x} y2={measureNow.b.y} strokeWidth={2.5 * sw} />
              <line x1={measureNow.a.x - 60 * sw} y1={measureNow.a.y} x2={measureNow.a.x + 60 * sw} y2={measureNow.a.y} strokeWidth={2.5 * sw} />
              <line x1={measureNow.b.x - 60 * sw} y1={measureNow.b.y} x2={measureNow.b.x + 60 * sw} y2={measureNow.b.y} strokeWidth={2.5 * sw} />
              <circle cx={measureNow.a.x} cy={measureNow.a.y} r={5 * sw} />
              <circle cx={measureNow.b.x} cy={measureNow.b.y} r={5 * sw} />
              <text
                x={measureLabelAt(measureNow).x}
                y={measureLabelAt(measureNow).y - 12 * sw}
                fontSize={15 * sw}
                textAnchor="middle"
                stroke="#ffffff"
                strokeWidth={3.5 * sw}
                paintOrder="stroke"
                data-testid="measure-label"
              >{measureNow.text}</text>
            </g>
          )}
          {pendingPoint && <circle cx={pendingPoint.x} cy={pendingPoint.y} r={6 * sw} fill="#0f766e" />}
        </svg>
      )}
      <div className="plan-legend" data-testid="plan-legend">
        <span><i className="lg-b" />سفلي</span>
        <span><i className="lg-u" />علوي</span>
      </div>
      <div className="zoom">
        <button
          className={store.ui.measure.on ? 'pri' : ''}
          data-testid="measure-toggle"
          onClick={() => store.setUi({ measure: { on: !store.ui.measure.on, a: null, b: null } })}
          aria-label="measure"
        >متر</button>
        {store.ui.measure.a && (
          <button data-testid="measure-clear" onClick={() => store.setUi({ measure: { on: true, a: null, b: null } })} aria-label="clear measure">×</button>
        )}
        <button onClick={() => zoom(0.7)} aria-label="zoom in">＋</button>
        <button onClick={() => zoom(1.4)} aria-label="zoom out">－</button>
      </div>
    </div>
  );
}
