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
import { clampView, fitToStage, zoomAt, type Box } from '../render2d/viewport';
import { nearestWall } from '../render2d/wallPick';
import { snapAlong } from './logic';
import { closesOn } from '../core/roomDraw';
import { parseLengthMm, wallEnd } from '../core/wallEntry';
import { fmtMm } from '../core/format';
import { closeRoom, tapPlan } from './drawActions';
import type { Store } from './store';

interface VB { x: number; y: number; w: number; h: number }

function viewBoxOf(svg: string): VB {
  const m = /viewBox="([-\d.]+) ([-\d.]+) ([\d.]+) ([\d.]+)"/.exec(svg);
  if (!m) return { x: 0, y: 0, w: 5000, h: 5000 };
  return { x: +m[1]!, y: +m[2]!, w: +m[3]!, h: +m[4]! };
}

/**
 * The stage a drawing is fitted into, and the drawing's own bounds: the whole answer is in `render2d/viewport`, where
 * the numbers can be checked without a screen. This file only feeds it what it measured.
 */
const stageOf = (el: HTMLDivElement | null): { w: number; h: number } => {
  const r = el?.getBoundingClientRect();
  return { w: r?.width ?? 390, h: r?.height ?? 390 };
};

const poly = (pts: Vec[]) => pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');


/**
 * What is actually drawn, the paper excluded.
 *
 * `getBBox()` on the svg returned the sheet's own white rectangle as if it were ink, so the fit framed the padded box
 * instead of the kitchen: measured by pixels on an 800x360 phone the drawing was 123.5 of 182 px of stage (67.9%) while
 * the fit believed it was 92%. The paper is a background, not a line.
 */
function inkBox(svg: SVGSVGElement): Box | null {
  let box: Box | null = null;
  const add = (r: { x: number; y: number; width: number; height: number }): void => {
    if (!(r.width > 0) || !(r.height > 0)) return;
    box = box
      ? { x: Math.min(box.x, r.x), y: Math.min(box.y, r.y), w: Math.max(box.x + box.w, r.x + r.width) - Math.min(box.x, r.x), h: Math.max(box.y + box.h, r.y + r.height) - Math.min(box.y, r.y) }
      : { x: r.x, y: r.y, w: r.width, h: r.height };
  };
  for (const el of Array.from(svg.querySelectorAll('*'))) {
    const tag = el.tagName.toLowerCase();
    if (tag === 'defs' || tag === 'pattern' || tag === 'clippath' || tag === 'style') continue;
    if ((el as Element).getAttribute('data-kind') === 'paper') continue;
    const cs = (el as Element).getAttribute('display');
    if (cs === 'none') continue;
    try { add((el as SVGGraphicsElement).getBBox()); } catch { /* not rendered */ }
  }
  return box;
}

export function PlanView({ store, project, fitSignal, onAspect, zoomApi }: {
  store: Store; project: Project; fitSignal: number; onAspect?: (a: number | null) => void;
  /** The zoom controls live in the band, outside the drawing's box: a control inside it covers a line he reads. */
  zoomApi?: (api: { zoom: (f: number) => void }) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const baseRef = useRef<HTMLDivElement>(null);
  const overlay = useRef<SVGSVGElement>(null);
  const [vb, setVb] = useState<VB | null>(null);
  /** What is actually drawn, chains included. Every fit and every clamp is measured against this. */
  const content = useRef<Box | null>(null);
  /** The user has zoomed or panned: a resize must not throw his view away. */
  const touched = useRef(false);
  const [px, setPx] = useState(390);
  const selWall = store.ui.selWall;
  const svgText = useMemo(() => planSvg(project, { fontScale: 2.4, selectedWall: selWall }), [project, selWall]);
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
    const fitTo = (c: Box): void => {
      content.current = c;
      touched.current = false; // a fit is the one view the user has not chosen
      onAspect?.(c.w / c.h);
      // Centred, not pinned to the top: the stage now has a band of its own at the foot, so the paper above and below
      // the drawing is split evenly - a drawing glued to the top of an empty strip reads as a broken screen, not a big one.
      setVb(fitToStage(c, { w: r.width, h: r.height }, undefined, 'center'));
    };
    const fromViewBox = (): void => {
      fitTo(viewBoxOf(planSvg(store.history.present, { fontScale: 2.4 })));
    };
    // The SVG's own viewBox is the room, not the drawing: the dimension chains sit outside it, and on a phone the
    // top band was cut off - the window's 1200 was not on screen at all. The drawn content's real bounds include
    // those lines, so the fit is measured off the rendered drawing instead. One frame later, because the fit has to
    // happen after the svg is in the DOM to be measured.
    const raf = requestAnimationFrame(() => {
      const el = baseRef.current?.querySelector('svg') as SVGSVGElement | null;
      const b = el ? inkBox(el) : null;
      if (b) { fitTo(b); return; }
      fromViewBox();
    });
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fitKey]);

  /**
   * The container's size at the moment of the fit is not its size a frame later.
   *
   * The fit ran once, off the width the stage had while the phone's bottom sheet was still settling: measured at 600 and
   * laid out at 720, the drawing came out at 83% of the screen instead of the 92% it was fitted to, and nothing put it
   * right until the user tapped «ملاءمة». So the stage is watched: whenever its size changes and the user has not moved
   * the view himself, the drawing is fitted again to the box it actually has.
   */
  useEffect(() => {
    const el = box.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const last = { w: 0, h: 0 };
    const ro = new ResizeObserver((entries) => {
      const r = entries[entries.length - 1]?.contentRect;
      if (!r || !r.width || !r.height || !content.current) return;
      // Measure the ink again, not only the box it was fitted to. The first fit can land before the svg has been laid
      // out, and `getBBox()` then returns the whole declared box - a 6.3 x 5.8 m frame round a 4.1 x 3.6 m room. Fitted
      // to that, the kitchen came out 85 px wide in a 217 px stage on a landscape phone, and a resize that reused the
      // stale box kept it there for ever: a small drawing in a big empty stage is exactly what he called «الرسمة صغيرة».
      const el = baseRef.current?.querySelector('svg');
      const ink = el ? inkBox(el) : null;
      if (ink) content.current = ink;
      if (Math.abs(r.width - last.w) < 0.5 && Math.abs(r.height - last.h) < 0.5) return; // the same box: nothing to do
      // The phone turned. A zoom is a share of the frame it was made in, and that frame is gone: the view is refitted
      // and the user's zoom is dropped, because keeping it would show him a piece of the kitchen he did not choose.
      const turned = last.w > 0 && Math.abs(r.width / r.height - last.w / last.h) > 0.02;
      last.w = r.width;
      last.h = r.height;
      if (turned) touched.current = false;
      else if (touched.current) return; // a width change alone keeps the view he set
      setPx(r.width);
      setVb(fitToStage(content.current, { w: r.width, h: r.height }, undefined, 'center'));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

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
    // Drawing the room by hand: the finger says where the corner is and which way the wall goes, and the keypad says
    // how long it is. A tap on the first corner closes the outline. Nothing enters the document until it closes - a
    // half-drawn room would put every unit on a wall that does not exist yet.
    const drawing = store.ui.drawRoom;
    if (drawing) {
      const tol = 14 * (vb!.w / (box.current?.clientWidth || 390));
      if (drawing.length >= 3 && closesOn(drawing, w, tol)) closeRoom(store);
      else tapPlan(store, w);
      return;
    }
    const h = hit(w);
    if (h.unit) {
      store.setUi({ selUnit: h.unit, selOpening: null, selWall: null });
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
      // Nothing under the finger but the room: the nearest wall within a thumb, or no wall at all. A plan is read wall
      // by wall - «الحيطة دي كام؟» - and the tap used to clear everything and say nothing.
      const wallHit = nearestWall(store.project, w, 300 * (vb!.w / (box.current?.clientWidth || 390)));
      store.setUi({ selUnit: null, selOpening: null, selWall: wallHit ? wallHit.wall : null });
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
      touched.current = true;
      const [a, b] = [...ptrs.current.values()] as [{ x: number; y: number }, { x: number; y: number }];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      const v0 = g.vb as VB;
      const f = (g.d as number) / d;
      const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
      const cx = v0.x + ((mx - r.left) / r.width) * v0.w, cy = v0.y + ((my - r.top) / r.height) * v0.h;
      const w = v0.w * f, h = v0.h * f;
      setVb(clampView({ x: cx - ((mx - r.left) / r.width) * w, y: cy - ((my - r.top) / r.height) * h, w, h }, content.current ?? { x: cx, y: cy, w, h }));
    } else if (g.kind === 'pan') {
      touched.current = true;
      const v0 = g.vb as VB, k = v0.w / r.width;
      setVb(clampView({ ...v0, x: v0.x - (e.clientX - (g.sx as number)) * k, y: v0.y - (e.clientY - (g.sy as number)) * k }, content.current ?? v0));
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
    // Zoom about the middle of what is on screen, then hold the drawing in view: five taps used to take the whole
    // kitchen out of the frame and leave a blank screen.
    const focus = { x: vb.x + vb.w / 2, y: vb.y + vb.h / 2 };
    touched.current = true;
    setVb(zoomAt(vb, f, focus, content.current ?? undefined));
  };

  // The band owns the zoom buttons, so the plan hands it the handle. A ref keeps the published api stable while the
  // function behind it is the latest one.
  const zoomFn = useRef(zoom);
  zoomFn.current = zoom;
  useEffect(() => {
    zoomApi?.({ zoom: (f: number) => zoomFn.current(f) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const onWheel = (e: React.WheelEvent) => {
    if (!vb) return;
    touched.current = true;
    setVb(zoomAt(vb, e.deltaY > 0 ? 1.15 : 0.87, toWorld(e.clientX, e.clientY), content.current ?? undefined));
  };

  const selU = project.units.find((u) => u.id === store.ui.selUnit);
  const selO = project.openings.find((o) => o.id === store.ui.selOpening);
  const sw = vb ? vb.w / (box.current?.clientWidth || 390) : 10; // mm per px
  const mA = store.ui.measure.a, mB = store.ui.measure.b;
  const measureNow = mA && mB ? measure(mA, mB) : null;
  const pendingPoint = mA && !mB ? mA : null;
  const drawRoom = store.ui.drawRoom;
  // The wall the keypad holds, in the same numbers the keypad shows: the last corner, the direction, the length typed.
  const drawWall = store.ui.drawWall;
  const wallPreview = (() => {
    if (!drawRoom || drawRoom.length === 0 || !drawWall) return null;
    const from = drawRoom[drawRoom.length - 1]!;
    const typed = parseLengthMm(drawWall.text, drawWall.unit);
    const mm = typed !== null && typed >= 100 ? typed : 1200;
    return { from, to: wallEnd(from, drawWall.dirDeg, mm), mm };
  })();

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
          {drawRoom && drawRoom.length > 0 && (
            <g data-testid="room-draw">
              <polyline points={poly(drawRoom)} fill="none" stroke="#0f766e" strokeWidth={4 * sw} strokeLinejoin="round" />
              {drawRoom.map((c, i) => (
                <circle key={i} cx={c.x} cy={c.y} r={(i === 0 ? 9 : 5) * sw} fill={i === 0 ? '#0f766e' : '#ffffff'} stroke="#0f766e" strokeWidth={3 * sw} />
              ))}
              {/* The wall he is entering, drawn before it exists: the direction he picked and the length he typed, so
                  the number on the keypad and the line on the drawing are the same wall. */}
              {wallPreview && (
                <g data-testid="wall-preview">
                  <line
                    x1={wallPreview.from.x} y1={wallPreview.from.y} x2={wallPreview.to.x} y2={wallPreview.to.y}
                    stroke="#c8963e" strokeWidth={4 * sw} strokeDasharray={`${14 * sw} ${9 * sw}`}
                  />
                  <circle cx={wallPreview.to.x} cy={wallPreview.to.y} r={5 * sw} fill="#c8963e" />
                  <text
                    x={(wallPreview.from.x + wallPreview.to.x) / 2}
                    y={(wallPreview.from.y + wallPreview.to.y) / 2 - 16 * sw}
                    fontSize={15 * sw}
                    textAnchor="middle"
                    stroke="#ffffff"
                    strokeWidth={3.5 * sw}
                    paintOrder="stroke"
                    fill="#8a4b12"
                    data-testid="room-draw-length"
                  >{`${fmtMm(wallPreview.mm)} مم`}</text>
                </g>
              )}
            </g>
          )}
        </svg>
      )}
      <div className="plan-legend" data-testid="plan-legend">
        <span><i className="lg-b" />سفلي</span>
        <span><i className="lg-u" />علوي</span>
      </div>
    </div>
  );
}
