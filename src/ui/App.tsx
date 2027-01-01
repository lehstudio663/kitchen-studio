import { APP_NAME } from '../brand';
import { useEffect, useMemo, useState, useSyncExternalStore, type ReactElement , useRef} from 'react';

// The last export, as the phone itself measured it: how long it took, how many pages it drew, and how many it had
// promised. The sheet is a minute and a half on his phone and nobody has ever seen that number on his hardware, so
// this is the one place it is recorded - the diagnostics sheet prints it, and it stays until the next export.
const lastExport = { ms: 0, pages: 0, total: 0, at: '', failedAtPage: 0, why: '' };

// The diagnostics line. Every field is measured on the phone that runs it - the timings come from the view's own
// stopwatch, the render numbers from the renderer's own counters, and the GL line from a context this function opens
// and throws away. Nothing here is a number this build already knew; a phone with no WebGL reports no GL line rather
// than a guess.
function diagReport(): string {
  const w = window as unknown as { __three?: { info?: () => unknown; timings?: () => unknown } };
  let gl = '';
  try {
    const c = document.createElement('canvas');
    const ctx = (c.getContext('webgl2') ?? c.getContext('webgl')) as WebGLRenderingContext | null;
    const ext = ctx?.getExtension('WEBGL_debug_renderer_info');
    if (ctx && ext) gl = `${String(ctx.getParameter(ext.UNMASKED_VENDOR_WEBGL))} / ${String(ctx.getParameter(ext.UNMASKED_RENDERER_WEBGL))}`;
  } catch { gl = ''; }
  return JSON.stringify({
    build: typeof __BUILD__ === 'string' ? __BUILD__ : '',
    gl,
    screen: `${window.screen.width}x${window.screen.height}@${window.devicePixelRatio}`,
    ua: navigator.userAgent,
    timings: w.__three?.timings?.() ?? null,
    render: w.__three?.info?.() ?? null,
    export: lastExport.ms ? { ...lastExport } : null,
    // The export page by page: the last one written is the page the next one died on, and that is the number he reads
    // to us when the screen goes dead. Without it «التصدير وقع» is a guess.
    exportPages: exportLog.slice(-14),
    exportLastPage: exportLog.length ? exportLog[exportLog.length - 1]!.n : 0,
  });
}
import { exportBlocks, preflight, ruleGroup } from '../core/preflight';
import { checkProject } from '../core/checks';
import { doorFace, frontLayout, frontsProblemData } from '../core/fronts';
import { frontsOf, frontSpan } from '../core/fronts2';
import { flapAdvice } from '../core/liftMechanisms';
import { DRAWER_BOXES, type DrawerBoxId } from '../core/drawerBoxes';
import { lRoom, rectRoom, slantedRoom, uRoom, wallFrames } from '../core/room';
import { cancelDraw, startDraw, undoCorner } from './drawActions';
import { WallEntrySheet } from './WallEntrySheet';
import { wallLabel } from '../core/wallLabel';
import type { CornerMech, CornerUnit, Opening, Project, ServicePoint, StraightUnit, Unit } from '../core/types';
import { cornerGrip, cornerMechInfo, cornerMechOf, cornerMechsFor, cornerMechProblem } from '../core/corner';
import { formatFrontProblem, formatIssue, type Lang } from '../i18n/messages';
import { addRunFiller,
  addColumn, addOpening, addSeparator, addUnit, removeColumn, removeOpening, removeUnit, renameProject, replaceRoom, resizeRoom, resizeWall, setClient, setSettings, setWorktopThickness, setWallThickness,
  rotateUnit, setCeilingHeight, setPlinthEverywhere, removePlinthEverywhere, updateColumn, updateOpening, updateUnit,
} from '../model/commands';
import { applyTemplate, fillWall, freeIntervals, wallLeftover, LABELS_AR, LABELS_EN, type TemplateKind } from '../model/templates';
import { columnsOf, newId, recordOverrides, roomDimensions, serializeProject, settingsOf } from '../model/project';
import { fmtMm } from '../core/format';
import { backupFileName, isPrev, type VersionRow } from './store';
import { describeFileError, fileError, onFileError, safeFileName, SAVE_DIRECTORY } from './files';
import { sampleKitchen } from '../model/sample';
import { sheetPdf, sheetPageTotal, planPng, droppedPages, lastPageFrames, exportLog, lastSheetEvidence } from '../export/sheet';
import { SheetCancelled } from '../export/progress';
import { arCount } from './plural';
import { paperFrameFor } from '../export/paperFrame';
import { lastPaperShot, lastPaperShotSig, lastSceneListing, paperFrameCount, setPaperCapture } from './ThreeView';
import { elevationSvg } from '../render2d/elevationSvg';
import { planSvg } from '../render2d/planSvg';
import { PlanView } from './PlanView';
import { BidiName } from './bidi';
import { measure } from '../core/measure';
import { byFamily, catalogueSummary, isUsable, priceRange, widthRange } from '../core/accessories';
import { includedGroups } from '../core/included';
import { MATERIAL_SECTIONS, materialLabel, materialsByCompany, materialsSummary, searchMaterials, statusLabel } from '../core/materials';
import { centroid } from '../core/geometry';
import { exportGlb } from '../render3d/glb';
import { sceneJson } from '../render3d/sceneExport';
import { ThreeView, type ViewPreset } from './ThreeView';
import { DEFAULT_VIEW_3D, withFlat, withFullShot, withTechnical, type View3d } from './viewMode';
import { CATALOGUE, newOpening, newUnitOr, snapAlong } from './logic';
import { openingEnds, openingHeight, withOpeningHeight } from '../core/openings';
import { POINT_KINDS, pointEnds, pointsOf } from '../core/points';
import { CUSTOM_FINISH_NAME, FINISH_PRESETS, finishesOf, JOINT_SIZES, TILE_SIZES, TRIM_SIZES, WORKTOP_MATERIALS, type Finishes } from '../core/finish';
import { applyEntry, catalogueOf, DOOR_FAMILIES, DOOR_FINISHES, entryById, sizeLabel, stoneEntries, SURFACE_KINDS, tileEntries, type CatalogueEntry } from '../core/catalogue';
import { STONE_THICKNESSES, useLabel } from '../core/stone';
import { CERAMIC_BRANDS, COMMON_TILE_SIZES, ROYAL_COLLECTIONS, TILE_STYLES } from '../core/ceramic';
import { ALUMINIUM_FINISHES } from '../core/aluminiumColours';
import { worktopOf } from '../core/worktop';
import { applianceKindOf } from '../core/applianceNames';
import { canPlinth, hasSinkBase, hexColour, isSinkUnit, PLINTH_HEIGHT, plinthColour, plinthHeight, SINK_COLOUR, sinkBandHeight, sinkTopHeight } from '../core/baseDetails';
import { designTakeoff, designTakeoffCsv, takeoffMm, type TakeoffLabels } from '../core/takeoff';
import { addPoint, removePoint, updatePoint, setFinish, setFinishes } from '../model/commands';
import { Store, type Tab } from './store';
import { strings, type Strings } from './strings';
import { NumField, OptionalNumField, Select } from './widgets';

export function useStore(store: Store): void {
  useSyncExternalStore(store.subscribe, store.getVersion);
}

interface CapacitorLike { isNativePlatform?: () => boolean; Plugins?: { Filesystem?: { writeFile: (o: object) => Promise<{ uri: string }> }; Share?: { share: (o: object) => Promise<unknown> } } }
const cap = (): CapacitorLike | undefined => (window as unknown as { Capacitor?: CapacitorLike }).Capacitor;

/**
 * Write the file and hand it to the share sheet.
 *
 * The documents folder first: the cache folder is Android's own scratch space and it empties it without asking, so a
 * backup written there was gone the next day. A device that refuses the documents folder still gets the file, from
 * the cache, and if both fail the error line says so instead of the tap doing nothing.
 */
function writeAndShare(fname: string, data: string): void {
  const { Filesystem, Share } = cap()!.Plugins!;
  const share = (uri: string): Promise<unknown> => Share!.share({ title: fname, files: [uri] });
  void Filesystem!.writeFile({ path: fname, data, directory: SAVE_DIRECTORY })
    .then((r) => share(r.uri))
    .catch(() => Filesystem!.writeFile({ path: fname, data, directory: 'CACHE' })
      .then((r) => share(r.uri))
      .catch((e) => fileError(describeFileError(e))));
}

/**
 * Browser: a normal download. Inside the Android app (Capacitor): write the file where it stays and open the share
 * sheet. A failure goes to the app's error line: a save that did not happen must never look like one that did.
 */
function download(name: string, text: string, mime: string): void {
  const c = cap();
  if (c?.isNativePlatform?.() && c.Plugins?.Filesystem && c.Plugins.Share) {
    writeAndShare(safeFileName(name), btoa(unescape(encodeURIComponent(text))));
    return;
  }
  const url = URL.createObjectURL(new Blob([text], { type: mime }));
  const a = document.createElement('a');
  a.href = url; a.download = name; document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 1500);
}

/** Same delivery path as download(), for binary results (PDF, PNG). */
function downloadBytes(name: string, bytes: Uint8Array, mime: string): void {
  const c = cap();
  if (c?.isNativePlatform?.() && c.Plugins?.Filesystem && c.Plugins?.Share) {
    let bin = '';
    for (const b of bytes) bin += String.fromCharCode(b);
    writeAndShare(safeFileName(name), btoa(bin));
    return;
  }
  const blob = new Blob([bytes as unknown as BlobPart], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = name; document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 1500);
}

/* ---------------- Room ---------------- */
function RoomTab({ store, p, t, lang }: { store: Store; p: Project; t: Strings; lang: 'ar' | 'en' }) {
  const dims = roomDimensions(p);
  const rect = p.room.length === 4;
  const [nw, setNw] = useState(1200), [nd, setNd] = useState(1000);
  const frames = wallFrames(p.room);
  const wallOpts: Array<[number, string]> = frames.map((_, i) => [i, `${t.wall} ${i}`]);
  /** One rule for anything that would throw away placed work. */
  const mayReplace = () => (p.units.length || p.openings.length) ? confirm(t.resetWarn) : true;
  const preset = (kind: 'rect' | 'l' | 'u' | 'slant') => {
    if (!mayReplace()) return;
    const room = kind === 'rect' ? rectRoom(dims.width, dims.length)
      : kind === 'l' ? lRoom(dims.width, dims.length, nw, nd)
      : kind === 'slant' ? slantedRoom(dims.width, dims.length, nw, nd)
      : uRoom(dims.width, dims.length, nw, nd);
    store.apply(replaceRoom(room));
  };
  return (
    <>
      <h3>{t.room}</h3>
      {rect ? (
        <div className="grid2">
          <NumField testId="room-width" label={`${t.width} (mm)`} value={dims.width} min={500} onCommit={(n) => store.apply(resizeRoom(n, dims.length))} />
          <NumField testId="room-length" label={`${t.length} (mm)`} value={dims.length} min={500} onCommit={(n) => store.apply(resizeRoom(dims.width, n))} />
        </div>
      ) : <div className="muted">{t.rectOnly}</div>}
      <div className="grid2" style={{ marginTop: 8 }}>
        <NumField label={`${t.ceiling} (mm)`} value={p.ceilingHeight} min={2000} onCommit={(n) => store.apply(setCeilingHeight(n))} />
        {/* The wall's own thickness. It was a number in the file with no control at all, so every room was 100 mm and the
            owner had no way to say otherwise. The three the trade builds are offered; any other number still loads. */}
        <Select label="سمك الحيطة" value={p.wallThickness} options={[[100, '١٠ سم'], [150, '١٥ سم'], [200, '٢٠ سم']]}
          testId="wall-thickness" onChange={(v) => store.apply(setWallThickness(v))} />
      </div>
      {/* The wall he picked on the plan, sized from here. The tap on the plan already names the wall; before this the
          number was only in the wall tab, and «الحيطة دي كام؟» on the drawing had no answer where he asked it. */}
      {store.ui.selWall !== null && wallFrames(p.room)[store.ui.selWall] && (
        <div className="grid2" style={{ marginTop: 8 }} data-testid="picked-wall">
          <NumField testId="picked-wall-length" label={`طول الحيطة ${store.ui.selWall + 1} (مم)`}
            value={Math.round(wallFrames(p.room)[store.ui.selWall]!.length)} min={300}
            onCommit={(n) => store.apply(resizeWall(store.ui.selWall!, n))} />
        </div>
      )}
      {/* Drawing the room by hand, like the owner asked: «أنا اللي أحط الجدران بتاعته… زي كيتشن درو». The templates stay
          where they are - a room that is already a rectangle is not worth drawing again.
          The finger places the corner and says which way the wall goes; the length is typed on a keypad and the corner
          comes out exactly 90° - «الخط ونازل بزاوية ٩٠ طالع بزاوية ٩٠». */}
      <h3>رسم الأوضة</h3>
      {store.ui.drawRoom === null ? (
        <>
          <div className="muted">دوس «ارسم الأوضة»، بعد كده دوس على المسقط تحط أول راس. كل حيطة بتتكتب: الطول من لوحة الأرقام، والاتجاه من الأسهم — والزاوية ٩٠ مقفولة إلا لو كتبت غير كده.</div>
          <button className="btn" data-testid="draw-room-start" style={{ marginTop: 6 }}
            onClick={() => { if (!mayReplace()) return; startDraw(store); }}>ارسم الأوضة</button>
        </>
      ) : (
        <>
          <div className="muted" data-testid="draw-status">
            {store.ui.drawRoom.length === 0
              ? 'دوس على المسقط تحط أول راس.'
              : `${store.ui.drawRoom.length} راس · اكتب الطول في لوحة الأرقام تحت المسقط`}
          </div>
          <div style={{ display: 'flex', gap: 8, marginTop: 6 }}>
            <button className="btn" data-testid="draw-room-undo" onClick={() => undoCorner(store)}>شيل آخر راس</button>
            <button className="btn" data-testid="draw-room-cancel" onClick={() => cancelDraw(store)}>إلغاء الرسم</button>
          </div>
        </>
      )}
      <h3>{t.plinth}</h3>
      <div className="muted">{t.plinthAllHint}</div>
      <div style={{ display: 'flex', gap: 8, marginTop: 6 }}>
        <button className="btn" data-testid="plinth-all"
          onClick={() => store.apply(setPlinthEverywhere(PLINTH_HEIGHT, finishesOf(p).base.colour))}>{t.plinthAll}</button>
        <button className="btn" data-testid="plinth-none" onClick={() => store.apply(removePlinthEverywhere)}>{t.plinthAllOff}</button>
      </div>
      {/* The height is his to set. 80 is the default and the one the trade builds; 60, 100 and 120 are the ones that
          come up. The body moves with it, so the worktop keeps its level. */}
      <div className="grid2" style={{ marginTop: 8 }}>
        <NumField testId="plinth-height" label="ارتفاع السوكلو (mm)" value={plinthHeightOf(p)} min={40}
          onCommit={(n) => store.apply(setPlinthEverywhere(n, finishesOf(p).base.colour))} />
      </div>
      <h3>{t.settings}</h3>
      <div className="grid2" data-testid="fill-settings">
        <NumField label={t.winClear} value={settingsOf(p).windowClearance} min={0} onCommit={(n) => store.apply(setSettings({ windowClearance: n }))} />
        <NumField label={t.minUnit} value={settingsOf(p).minUnitWidth} min={0} onCommit={(n) => store.apply(setSettings({ minUnitWidth: n }))} />
        {/* «طول البار»: the stock length the bars are bought in. It was a constant 6000 printed as a fact; it is a
            purchase order, so it is a field he fills — and the cut list says «فرض» until he does. */}
        <OptionalNumField testId="bar-length" label="طول البار (مم)" value={settingsOf(p).barMm} min={500} emptyLabel="مش متحدد — فرض ٦٠٠٠"
          hint="الطول اللي بتشتري بيه البار. فاضي = ٦٠٠٠ مفترض، والقايمة بتقول إنه فرض." onCommit={(n) => store.apply(setSettings({ barMm: n }))} />
        <button
          data-testid="quality-toggle"
          onClick={() => store.apply(setSettings({ quality: (settingsOf(p).quality ?? 'normal') === 'high' ? 'normal' : 'high' }))}
        >{(settingsOf(p).quality ?? 'normal') === 'high' ? 'جودة عالية ✓' : 'جودة عادية'}</button>
        <NumField label={t.worktopT} value={worktopOf(p).thickness} min={0} testId="worktop-thickness" onCommit={(n) => store.apply(setWorktopThickness(n))} />
        <Select label="حرف الرخام" value={worktopOf(p).edge} options={[['round', 'مدور'], ['square', 'مستقيم']]}
          onChange={(v) => store.apply((pr) => ({ ...pr, worktop: { ...worktopOf(pr), edge: v === 'square' ? 'square' : 'round' } }))} />
      </div>
      <h3>{t.finishes}</h3>
      <div className="grid2" data-testid="finishes">
        {(['base', 'wall'] as const).map((layer) => {
          const fin = finishesOf(p)[layer];
          const label = layer === 'base' ? t.baseRun : t.upperRun;
          return (
            <div key={layer} className="card">
              <div className="muted">{label}</div>
              <input
                type="color"
                data-testid={`finish-colour-${layer}`}
                value={fin.colour}
                onChange={(e) => store.apply(setFinish(layer, { colour: e.target.value }))}
                style={{ width: '100%', height: 34, border: '1px solid #cfc7b8', borderRadius: 6 }}
              />
              <input
                className="inp"
                data-testid={`finish-name-${layer}`}
                value={fin.name}
                onChange={(e) => store.apply(setFinish(layer, { name: e.target.value }))}
                style={{ marginTop: 6, width: '100%' }}
              />
              <div className="grid2" style={{ marginTop: 6 }}>
                <button className={`btn${fin.face === 'panel' ? ' pri' : ''}`} data-testid={`finish-panel-${layer}`}
                  onClick={() => store.apply(setFinish(layer, { face: 'panel' }))}>{t.panelFace}</button>
                <button className={`btn${fin.face === 'glass' ? ' pri' : ''}`} data-testid={`finish-glass-${layer}`}
                  onClick={() => store.apply(setFinish(layer, { face: 'glass' }))}>{t.glassFace}</button>
              </div>
            </div>
          );
        })}
      </div>
      <h3>{t.template}</h3>
      <div className="grid4">
        {(['straight', 'l', 'u', 'galley'] as TemplateKind[]).map((k) => (
          <button key={k} className="btn" data-testid={`tpl-${k}`} onClick={() => {
            if (!mayReplace()) return;
            store.apply((cur) => applyTemplate(k, cur, lang === 'ar' ? LABELS_AR : LABELS_EN));
          }}>{k === 'straight' ? t.straight : k === 'l' ? t.lTpl : k === 'u' ? t.uTpl : t.galley}</button>
        ))}
      </div>
      <h3>{t.rect} / L / U</h3>
      <div className="grid2">
        <NumField label={t.notchW} value={nw} min={100} onCommit={setNw} />
        <NumField label={t.notchD} value={nd} min={100} onCommit={setNd} />
      </div>
      <div className="muted" style={{ marginTop: 4 }}>{t.shapeNote}</div>
      <div className="grid3" style={{ marginTop: 6 }}>
        <button className="btn pri" data-testid="preset-rect" onClick={() => preset('rect')}>{t.rect}</button>
        <button className="btn" data-testid="preset-l" onClick={() => preset('l')}>{t.lShape}</button>
        <button className="btn" data-testid="preset-u" onClick={() => preset('u')}>{t.uShape}</button>
        <button className="btn" data-testid="preset-slant" onClick={() => preset('slant')}>{t.slantShape}</button>
      </div>
      <h3>{t.walls}</h3>
      <div className="muted">{t.wallLenNote}</div>
      <div className="grid2" style={{ marginTop: 6 }}>
        {frames.map((f) => (
          <NumField key={f.index} testId={`wall-${f.index}`} label={`${t.wall} ${f.index} (mm)`} value={f.length} min={100}
            onCommit={(n) => store.apply(resizeWall(f.index, n))} />
        ))}
      </div>
      <h3>{t.openings}</h3>
      <div className="grid2">
        <button className="btn" data-testid="add-door" onClick={() => { const o = newOpening(p, 'door', 0); store.apply(addOpening(o)); store.setUi({ selOpening: o.id, selUnit: null }); }}>{t.addDoor}</button>
        <button className="btn" data-testid="add-window" onClick={() => { const o = newOpening(p, 'window', 0); store.apply(addOpening(o)); store.setUi({ selOpening: o.id, selUnit: null }); }}>{t.addWindow}</button>
      </div>
      {p.openings.map((o) => <OpeningCard key={o.id} store={store} o={o} t={t} wallOpts={wallOpts} ceiling={p.ceilingHeight} sel={store.ui.selOpening === o.id} />)}
      <h3>{t.columns}</h3>
      <div className="row" style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <button className="btn" data-testid="add-column" onClick={() => {
          // Placed at the room's centre, so a new column lands where it can be seen and dragged from there.
          const c = centroid(p.room);
          const col = { id: newId('col'), x: Math.round(c.x), y: Math.round(c.y), w: 300, d: 300 };
          store.apply(addColumn(col));
        }}>{t.addColumn}</button>
      </div>
      {columnsOf(p).map((c) => (
        <div className="card" key={c.id} data-testid="column-card">
          <div className="grid2">
            <NumField label={`${t.colX} (mm)`} value={c.x} onCommit={(n) => store.apply(updateColumn(c.id, { x: n }))} />
            <NumField label={`${t.colY} (mm)`} value={c.y} onCommit={(n) => store.apply(updateColumn(c.id, { y: n }))} />
            <NumField label={`${t.colW} (mm)`} value={c.w} min={50} onCommit={(n) => store.apply(updateColumn(c.id, { w: n }))} />
            <NumField label={`${t.colD} (mm)`} value={c.d} min={50} onCommit={(n) => store.apply(updateColumn(c.id, { d: n }))} />
            <NumField label={`${t.colRot} (°)`} value={c.rot ?? 0} onCommit={(n) => store.apply(updateColumn(c.id, { rot: n }))} />
          </div>
          <button className="btn sm" data-testid="del-column" onClick={() => store.apply(removeColumn(c.id))}>{t.delete}</button>
        </div>
      ))}
      <h3>{t.points}</h3>
      <div className="grid3">
        {POINT_KINDS.map((k) => (
          <button key={k.key} className="btn" data-testid={`add-point-${k.key}`} onClick={() => {
            // land the new point where it is visible: clear of the points already on that wall
            const onWall = pointsOf(store.project).filter((x) => x.wall === 0);
            let along = 600;
            while (onWall.some((x) => Math.abs(x.along - along) < 500) && along < wallFrames(store.project.room)[0]!.length) along += 600;
            const pt: ServicePoint = { id: newId('pt'), kind: k.key, wall: 0, along, height: k.key === 'electric' ? 1100 : 300 };
            store.apply(addPoint(pt));
          }}>{`＋ ${lang === 'ar' ? k.ar : k.en}`}</button>
        ))}
      </div>
      <div className="muted" style={{ marginTop: 4 }}>{t.pointNote}</div>
      <div data-testid="points-list">
        {pointsOf(p).map((pt) => <PointCard key={pt.id} store={store} p={p} pt={pt} t={t} wallOpts={wallOpts} />)}
      </div>
    </>
  );
}

/** Centimetres, the way he reads a window: 1500 mm is 150 سم, not 1.5 متر. */
function cmLabel(mm: number): string {
  const cm = mm / 10;
  return Number.isInteger(cm) ? String(cm) : (Math.round(cm * 10) / 10).toFixed(1);
}

/** A quiet warning, never a block: a draft with an odd number is still his to keep. */
function openWarn(o: Opening, t: Strings, ceiling: number): string {
  const h = openingHeight(o);
  if (h <= 0) return t.warnHead;
  if (o.head > ceiling) return `${t.warnAboveCeiling} ${cmLabel(o.head - ceiling)} ${t.cm}`;
  if (h < 400) return t.warnShort;
  if (h > 2500) return t.warnTall;
  return '';
}

function OpeningCard({ store, o, t, wallOpts, sel, ceiling }: { store: Store; o: Opening; t: Strings; wallOpts: Array<[number, string]>; sel: boolean; ceiling: number }) {
  const [armedKey, confirmTap] = useConfirm();
  const up = (patch: Partial<Opening>) => store.apply(updateOpening(o.id, patch));
  const ends = openingEnds(store.project.room, o);
  return (
    <div className={'card' + (sel ? ' sel' : '')} onClick={() => store.setUi({ selOpening: o.id, selUnit: null })}>
      <div className="cardh"><span>{o.kind === 'door' ? t.door : t.window}</span>
        <button className="btn sm red" onClick={() => { if (!confirmTap('del-' + o.id)) return; store.apply(removeOpening(o.id)); }}>{armedKey === 'del-' + o.id ? t.confirmDelete : t.delete}</button></div>
      <div className="grid2">
        <Select label={t.wall} value={o.wall} options={wallOpts} onChange={(v) => up({ wall: v })} />
        <NumField label={`${t.along}`} value={o.along} min={0} onCommit={(n) => up({ along: n })} />
        <NumField label={t.width} value={o.width} min={100} onCommit={(n) => up({ width: n })} />
        <NumField label={t.sill} value={o.sill} min={0} hint={t.sillHint} onCommit={(n) => up({ sill: n })} />
        <NumField label={o.kind === 'door' ? t.heightDoor : t.heightWin} value={openingHeight(o)} min={100} hint={t.heightHint} onCommit={(n) => store.apply(updateOpening(o.id, withOpeningHeight(o, n)))} />
        {o.kind === 'door' && <Select label={t.hinge} value={o.hinge ?? 'start'} options={[['start', t.start], ['end', t.end]]} onChange={(v) => up({ hinge: v })} />}
        {o.kind === 'door' && <Select label={t.swing} value={o.swing ?? 'in'} options={[['in', t.inside], ['out', t.outside]]} onChange={(v) => up({ swing: v })} />}
      </div>
      <div className="opening-size" data-testid={`opening-ends-${o.id}`}>
        {t.along}: {fmtMm(ends.fromStart)} مم · {t.fromEnd}: {fmtMm(ends.fromEnd)} مم
      </div>
      <div className="opening-size" data-testid={`opening-size-${o.id}`}>
        {t.headReadOnly}: {cmLabel(o.head)} {t.cm}
        {openWarn(o, t, ceiling) ? <span className="warn" data-testid={`opening-warn-${o.id}`}>{openWarn(o, t, ceiling)}</span> : null}
      </div>
    </div>
  );
}

function PointCard({ store, p, pt, t, wallOpts }: { store: Store; p: Project; pt: ServicePoint; t: Strings; wallOpts: Array<[number, string]> }) {
  const [armedKey, confirmTap] = useConfirm();
  const up = (patch: Partial<ServicePoint>) => store.apply(updatePoint(pt.id, patch));
  const k = POINT_KINDS.find((x) => x.key === pt.kind);
  const ends = pointEnds(p, pt);
  return (
    <div className="card">
      <div className="cardh"><span>{k ? k.ar : pt.kind}</span>
        <button className="btn sm red" onClick={() => { if (!confirmTap('del-' + pt.id)) return; store.apply(removePoint(pt.id)); }}>{armedKey === 'del-' + pt.id ? t.confirmDelete : t.delete}</button></div>
      <div className="grid2">
        <Select label={t.wall} value={pt.wall} options={wallOpts} onChange={(v) => up({ wall: v })} />
        <NumField label={`${t.along} (مم)`} testId={`point-along-${pt.id}`} value={pt.along} min={0} onCommit={(n) => up({ along: n })} />
        <NumField label={t.pointHeight} testId={`point-height-${pt.id}`} value={pt.height} min={0} onCommit={(n) => up({ height: n })} />
      </div>
      <div className="opening-size" data-testid={`point-ends-${pt.id}`}>
        {t.along}: {fmtMm(ends.fromStart)} مم · {t.fromEnd}: {fmtMm(ends.fromEnd)} مم
      </div>
    </div>
  );
}

/**
 * What the app says when a catalogue unit cannot be added, and the unit that stands in the way.
 *
 * One function for both doors: the catalogue's add button and the band's quick «+ وحدة» refuse for the same reasons,
 * and a refusal that reads two different ways is two rules. The unit named here is what the «show me» button jumps to.
 */
function refusalOf(
  r: NonNullable<ReturnType<typeof newUnitOr>['refusal']>,
  t: Strings,
): { message: string; who: { id: string; name: string } | null } {
  const who = r.blocker ?? r.widest;
  const corner = r.cornerTaker
    ? t.cornerBy
        .replace('{cw}', String(r.cornerTaker.width))
        .replace('{cname}', r.cornerTaker.name)
        .replace('{cn}', String(r.cornerTaker.wall))
    : '';
  const fill = (tpl: string): string =>
    tpl
      .replace('{n}', String(r.wall))
      .replace('{w}', String(r.width))
      .replace('{c}', String(r.count ?? 0))
      .replace('{u}', String(r.used ?? 0))
      .replace('{a}', String(r.available ?? 0))
      .replace('{f}', String(r.largestGap ?? 0))
      .replace('{corner}', corner)
      .replace('{nw}', String(who?.width ?? r.width))
      .replace('{name}', who?.name ?? '');
  const tpl =
    r.reason === 'wall-full'
      ? r.widest
        ? t.wallFull
        : t.wallFullPlain
      : r.reason === 'corner-short'
        ? t.wallFullCorner
        : r.reason === 'corner-taken'
          ? r.blocker
            ? t.cornerTaken
            : t.cornerTakenPlain
          : t.noRoomMiddle;
  return { message: fill(tpl), who: who ? { id: who.id, name: who.name } : null };
}

/* ---------------- Units ---------------- */
function UnitsTab({ store, p, t, lang }: { store: Store; p: Project; t: Strings; lang: 'ar' | 'en' }) {
  const [refusal, setRefusal] = useState<{ id: string; name: string } | null>(null);
  const frames = wallFrames(p.room);
  const wall = Math.min(store.ui.wall, Math.max(0, frames.length - 1));
  const setWall = (w: number) => store.setUi({ wall: w });
  /** Fill says what it did, and says why when there is nothing to fill. */
  const fill = (layer: 'floor' | 'wall') => {
    const before = p.units.length;
    const okRun = store.apply(fillWall(wall, layer, lang === 'ar' ? LABELS_AR : LABELS_EN));
    if (!okRun) return;
    const added = store.project.units.length - before;
    if (added === 0) {
      const free = freeIntervals(p, wall, layer).reduce((a, [x, y2]) => a + (y2 - x), 0);
      store.setUi({ message: free < 300 ? t.fillFull : t.fillTight });
    } else {
      store.setUi({ message: '' });
    }
  };
  const sel = p.units.find((u) => u.id === store.ui.selUnit) ?? null;
  const add = (key: (typeof CATALOGUE)[number]['key'], label: string) => {
    const made = newUnitOr(p, key, wall, label);
    if (!made.unit) {
      const { message, who } = refusalOf(made.refusal, t);
      setRefusal(who);
      store.setUi({ message });
      return;
    }
    setRefusal(null);
    store.apply(addUnit(made.unit));
    store.setUi({ selUnit: made.unit.id, selOpening: null, selWall: null });
  };
  return (
    <>
      {refusal && (
        <div style={{ display: 'flex', gap: 8, marginBottom: 8 }} data-testid="message-actions">
          <button className="btn pri" data-testid="jump-to-blocker" onClick={() => { store.setUi({ selUnit: refusal.id, tab: 'units', message: '' }); setRefusal(null); }}>{t.jumpTo}: {refusal.name}</button>
          <button className="btn" data-testid="dismiss-message" onClick={() => { store.setUi({ message: '' }); setRefusal(null); }}>{t.clearMsg}</button>
        </div>
      )}
      <h3>{t.catalogue} {t.onWall} {wall}</h3>
      <div className="chips">
        {frames.map((f) => <button key={f.index} className={'chip' + (wall === f.index ? ' on' : '')} onClick={() => setWall(f.index)}>{t.wall} {f.index}</button>)}
      </div>
      <div className="muted" data-testid="wall-leftover" style={{ marginTop: 4 }}>
        {`${t.leftover} ${wall}: ${Math.round(wallLeftover(p, wall, 'floor'))} مم سفلي · ${Math.round(wallLeftover(p, wall, 'wall'))} مم علوي`}
      </div>
      <div className="grid2" style={{ marginBottom: 8 }}>
        <button className="btn" data-testid="fill-floor" disabled={Math.round(wallLeftover(p, wall, 'floor')) <= 0} onClick={() => fill('floor')}>{t.fillWall}</button>
        <button className="btn" data-testid="fill-wall" disabled={Math.round(wallLeftover(p, wall, 'wall')) <= 0} onClick={() => fill('wall')}>{t.fillUpper}</button>
      </div>
      <div className="pal">
        {CATALOGUE.map((c) => <button key={c.key} data-testid={`add-${c.key}`} onClick={() => add(c.key, lang === 'ar' ? c.ar : c.en)}><ApplianceGlyph kind={c.key} />{lang === 'ar' ? c.ar : c.en}</button>)}
      </div>
      {sel && <UnitEditor store={store} p={p} u={sel} t={t} lang={lang} />}
      <h3>{t.units} ({p.units.length})</h3>
      {p.units.length === 0 && <div className="muted">{t.none}</div>}
      {p.units.map((u) => (
        <div key={u.id} className={'card' + (u.id === store.ui.selUnit ? ' sel' : '')} onClick={() => store.setUi({ selUnit: u.id, selOpening: null, selWall: null })}>
          <div className="cardh"><span>{u.name}</span>
            <span className="muted">{u.shape === 'straight' ? `${t.wall} ${u.wall} · ${u.along}` : u.shape === 'corner' ? `${t.corner} ${u.vertex}` : `${u.rot}°`}</span></div>
          <div className="muted">{u.shape === 'corner' ? `${u.legA}/${u.legB} · ${u.height}` : `${u.width}×${u.depth}×${u.height}`} · {u.elevation}</div>
        </div>
      ))}
    </>
  );
}

function UnitEditor({ store, p, u, t, lang }: { store: Store; p: Project; u: Unit; t: Strings; lang: 'ar' | 'en' }) {
  const [armedKey, confirmTap] = useConfirm();
  const up = (patch: Partial<Unit>) => store.apply(updateUnit(u.id, patch));
  // The separator command hands the project back unchanged when it cannot pay for the panel. A button that does
  // nothing and says nothing is the worst answer, so the app says why instead.
  const addSep = (side: 'before' | 'after') => {
    const now = store.project;
    const next = addSeparator(u.id, side, newId('u'))(now);
    if (next === now) { store.note(t.sepNoRoom); return; }
    store.apply(() => next);
  };
  const optNum = (label: string, key: 'doors' | 'drawers' | 'shelves', testId?: string) => (
    <NumField label={label} testId={testId} value={u[key] ?? 0} min={0} onCommit={(n) => up({ [key]: Math.round(n) } as Partial<Unit>)} />
  );
  const sink = hasSinkBase(u) ? u.sinkUnit : null;
  const front = sink ? null : frontsProblemData(u);
  return (
    <div className="card sel" data-testid="unit-editor">
      <div className="cardh"><span>{t.selected}</span>
        <button className="btn sm red" data-testid="delete-unit" onClick={() => {
          if (!confirmTap('del-unit')) return;
          store.apply(removeUnit(u.id)); store.setUi({ selUnit: null });
        }}>{armedKey === 'del-unit' ? t.confirmDelete : t.delete}</button></div>
      <div className="muted" data-testid="unit-wall-span">
        {u.shape === 'straight'
          ? `${t.takesWall} ${u.width} ${t.takesWallEnd} ${u.wall}`
          : u.shape === 'corner'
            ? `${t.takesBoth}: ${u.legA} + ${u.legB}`
            : `${t.takesWall} ${u.width} ${t.takesWallEnd}`}
      </div>
      <label className="f">{t.name}<input className="txt" value={u.name} onChange={(e) => up({ name: e.target.value })} /></label>
      {canPlinth(u) && <fieldset data-testid="unit-plinth" className="card" style={{ marginTop: 8 }}>
        <legend>{t.plinth}</legend>
        {!u.plinth ? <button className="btn sm" data-testid="plinth-add" onClick={() => up({ plinth: {height:Math.min(PLINTH_HEIGHT,u.height-50),colour:finishesOf(p).base.colour} })}>{t.plinthAdd}</button> : <>
          <div className="grid2">
            <NumField testId="plinth-height" label={t.plinthHeight} value={plinthHeight(u)} min={1} onCommit={(n) => up({ plinth: { height: Math.min(Math.round(n), Math.max(1, u.height - (sink ? sinkBandHeight(u) + 60 : 50))), colour: plinthColour(u) } })} />
            <label className="f">{t.plinthColour}<input data-testid="plinth-colour" type="color" value={plinthColour(u)} onChange={(e) => up({ plinth: { height:plinthHeight(u), colour:e.target.value } })} /></label>
          </div>
          <button className="btn sm" data-testid="plinth-remove" onClick={() => up({ plinth:undefined })}>{t.plinthRemove}</button>
        </>}
        <div className="muted">{t.plinthHint}</div>
      </fieldset>}
      {sink && <fieldset className="card" data-testid="sink-base-controls" style={{ marginTop: 8 }}>
        <legend>{t.sinkBase}</legend>
        <div className="grid2">
          <NumField testId="sink-band-height" label={t.sinkBandHeight} value={sinkBandHeight(u)} min={1} onCommit={(n) => up({ sinkUnit: {...sink, bandHeight:Math.min(Math.round(n), u.height-plinthHeight(u)-55)} })} />
          <label className="f">{t.sinkBowlColour}<input type="color" data-testid="sink-bowl-colour" value={hexColour(sink.colour,SINK_COLOUR)} onChange={(e) => up({ sinkUnit:{...sink,colour:e.target.value} })} /></label>
        </div>
        <div className="muted">{t.sinkUnitHint}</div>
      </fieldset>}
      {u.shape === 'straight' && u.category === 'appliance' && !u.panel && (
        <div data-testid="separator-buttons" style={{ marginTop: 8 }}>
          <div className="grid2">
            <button className="btn sm" data-testid="sep-before" onClick={() => addSep('before')}>{t.sepBefore}</button>
            <button className="btn sm" data-testid="sep-after" onClick={() => addSep('after')}>{t.sepAfter}</button>
          </div>
          <div className="muted" style={{ marginTop: 4 }}>{t.sepHint}</div>
        </div>
      )}
      <div className="grid2" style={{ marginTop: 8 }}>
        {u.shape === 'free' ? (
          <>
            <NumField label={`${t.pos} X`} value={u.pos.x} onCommit={(n) => up({ pos: { x: n, y: (u as typeof u & { pos: { x: number; y: number } }).pos.y } })} />
            <NumField label={`${t.pos} Y`} value={u.pos.y} onCommit={(n) => up({ pos: { x: (u as typeof u & { pos: { x: number; y: number } }).pos.x, y: n } })} />
            <NumField testId="unit-rot" label={t.rot} value={u.rot} onCommit={(n) => up({ rot: n })} />
            <NumField testId="unit-width" label={t.width} value={u.width} min={sink ? 160 : 50} onCommit={(n) => up({ width: n })} />
            <NumField testId="unit-depth" label={t.depth} value={u.depth} min={sink ? 160 : 50} onCommit={(n) => up({ depth: n })} />
          </>
        ) : u.shape === 'straight' ? (
          <>
            <NumField testId="unit-width" label={t.width} value={u.width} min={sink ? 160 : 50} onCommit={(n) => up({ width: n })} />
            <NumField testId="unit-depth" label={t.depth} value={u.depth} min={sink ? 160 : 50} onCommit={(n) => up({ depth: n })} />
            <NumField testId="unit-along" label={t.along} value={u.along} min={0} onCommit={(n) => up({ along: n })} />
            <Select label={t.wall} value={u.wall} options={wallFrames(p.room).map((f): [number, string] => [f.index, `${t.wall} ${f.index}`])} onChange={(v) => up({ wall: v, along: 0 })} />
          </>
        ) : (
          <>
            <NumField label={t.legA} value={(u as CornerUnit).legA} min={100} onCommit={(n) => up({ legA: n })} />
            <NumField label={t.legB} value={(u as CornerUnit).legB} min={100} onCommit={(n) => up({ legB: n })} />
            <NumField label={t.depthA} value={(u as CornerUnit).depthA} min={50} onCommit={(n) => up({ depthA: n })} />
            <NumField label={t.depthB} value={(u as CornerUnit).depthB} min={50} onCommit={(n) => up({ depthB: n })} />
          </>
        )}
      {applianceKindOf(u) === 'hood' && (
        <fieldset className="card" data-testid="hood-kind" style={{ marginTop: 8 }}>
          <legend>نوع الشفاط</legend>
          <Select label="نوع الشفاط" value={u.hoodKind ?? 'wall'} options={[['wall', 'حائطي بقناة للسقف'], ['ceiling', 'سحاب مدموج تحت الدولاب']]} onChange={(v) => up({ hoodKind: v === 'ceiling' ? 'ceiling' : 'wall' })} />
        </fieldset>
      )}
      {applianceKindOf(u) === 'washer' && (
        <fieldset className="card" data-testid="washer-kind" style={{ marginTop: 8 }}>
          <legend>{t.washerKind}</legend>
          <Select label={t.washerKind} value={u.washerKind === 'top' ? 'top' : 'front'} options={[['front', t.washerFront], ['top', t.washerTop]]} onChange={(v) => up({ washerKind: v === 'top' ? 'top' : 'front' })} />
          <div className="muted">{t.washerHint}</div>
        </fieldset>
      )}
      {isSinkUnit(u) && (
        <fieldset className="card" data-testid="sink-top-controls" style={{ marginTop: 8 }}>
          <legend>{t.sinkTopStrip}</legend>
          <div className="grid2">
            <Select label={t.sinkTopPresent} value={sinkTopHeight(u) > 0 ? 'yes' : 'no'} options={[['yes', t.yes], ['no', t.no]]} onChange={(v) => up({ sinkTop: { present: v === 'yes', height: sinkTopHeight(u) > 0 ? sinkTopHeight(u) : 200 } })} />
            <NumField testId="sink-top-height" label={t.sinkTopHeight} value={sinkTopHeight(u)} min={0} onCommit={(n) => up({ sinkTop: { present: Math.round(n) > 0, height: Math.round(n) } })} />
          </div>
          <div className="muted">{t.sinkTopHint}</div>
        </fieldset>
      )}
      {u.shape === 'straight' && !u.panel && !sink && (
        <div data-testid="unit-radius" style={{ marginTop: 8 }}>
          {(['start', 'end'] as const).map((end) => {
            const r = u.endRadius?.[end] ?? 0;
            const cap = Math.floor(u.width / 2);
            const setR = (n: number) => {
              const v = Math.max(0, Math.min(Math.round(n), cap));
              up({ endRadius: end === 'start' ? { ...u.endRadius, start: v } : { ...u.endRadius, end: v } } as Partial<Unit>);
            };
            return (
              <div key={end} style={{ marginTop: 6 }}>
                <NumField testId={`unit-radius-${end}`} label={end === 'start' ? t.radiusStart : t.radiusEnd} value={r} min={0} onCommit={setR} />
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 4, marginTop: 4 }}>
                  {[0, 100, 150].map((v) => (
                    <button key={v} className={`btn sm${r === Math.min(v, cap) ? ' pri' : ''}`} data-testid={`radius-${end}-${v}`} onClick={() => setR(v)}>
                      {v === 0 ? t.squareEnd : String(v)}
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
          <div className="muted" style={{ marginTop: 6 }}>{t.radiusHint}</div>
        </div>
      )}
        <NumField testId="unit-height" label={t.height} value={u.height} min={sink ? Math.max(160, plinthHeight(u) + 90) : 50} onCommit={(n) => up({ height: n })} />
        {!sink && <NumField testId="unit-elevation" label={t.elevation} value={u.elevation} min={0} onCommit={(n) => up({ elevation: n })} />}
        {!sink && optNum(t.drawers, 'drawers', 'unit-drawers')}{!sink && optNum(t.shelves, 'shelves')}
        {!sink ? (
          <>
            {!u.flap && <NumField testId="unit-leaves" label={t.leaves} value={u.leaves ?? u.doors ?? 0} min={0} onCommit={(n) => up({ leaves: Math.round(n), doors: Math.round(n), leafWidths: undefined })} />}
            {/* «ناحية المفصلة» per leaf: the pair default is left and right on the outer edges, and his own choice wins
                where he made one. The workshop hangs from this, so it is a field on the unit and not a guess on site. */}
            {!u.flap && (u.leaves ?? u.doors ?? 0) > 0 && (
              <div data-testid="unit-leaf-hinges" style={{ marginTop: 4 }}>
                <div className="muted">ناحية المفصلة</div>
                <div className="grid2">
                  {Array.from({ length: Math.min(4, Math.max(1, Math.round(u.leaves ?? u.doors ?? 1))) }, (_, i) => (
                    <Select key={i} testId={`unit-leaf-hinge-${i}`} label={`${t.leafW} ${i + 1}`}
                      // «مش متحدد» is the state of a leaf nobody has chosen a side for. The field used to show the
                      // drawing's own left/right alternation as if it were his choice, so a unit that needed a decision
                      // looked finished — and the paper printed «شمال» on a side no one had picked.
                      value={u.leafHinges?.[i] ?? ''}
                      options={[['', 'مش متحدد'], ['left', 'شمال'], ['right', 'يمين']] as Array<['' | 'left' | 'right', string]>}
                      onChange={(v) => {
                        const n = Math.max(1, Math.round(u.leaves ?? u.doors ?? 1));
                        const cur: Array<'left' | 'right' | null> = Array.from({ length: n }, (_, k) => u.leafHinges?.[k] ?? null);
                        cur[i] = v === '' ? null : v;
                        up({ leafHinges: cur });
                      }} />
                  ))}
                </div>
              </div>
            )}
            <div className="grid2" data-testid="unit-colour">
              <label className="muted" style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                <span>لون الوحدة</span>
                <span data-testid="unit-colour-swatch" aria-label={u.colour ?? (u.elevation >= 1000 ? '#EDE7DA' : finishesOf(p).base.colour)}
                  style={{ width: 24, height: 24, flex: '0 0 24px', borderRadius: 5, background: u.colour ?? (u.elevation >= 1000 ? '#EDE7DA' : finishesOf(p).base.colour), border: '1px solid #9b9488' }} />
                <input type="color" data-testid="unit-colour-input" value={u.colour ?? (u.elevation >= 1000 ? '#EDE7DA' : finishesOf(p).base.colour)}
                  onChange={(e) => up({ colour: e.target.value })} />
                {u.colour ? <button className="btn sm" data-testid="unit-colour-clear" onClick={() => up({ colour: undefined })}>زي الطبقة</button>
                  : <span style={{ fontSize: 11 }}>(زي الطبقة)</span>}
              </label>
              <label className="muted" style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                <span>لون الإطار</span>
                <span data-testid="unit-frame-swatch" aria-label={u.frameColour ?? '#B8BDC2'}
                  style={{ width: 24, height: 24, flex: '0 0 24px', borderRadius: 5, background: u.frameColour ?? '#B8BDC2', border: '1px solid #9b9488' }} />
                <input type="color" data-testid="unit-frame-input" value={u.frameColour ?? '#B8BDC2'}
                  onChange={(e) => up({ frameColour: e.target.value })} />
                {u.frameColour ? <button className="btn sm" onClick={() => up({ frameColour: undefined })}>زي التشطيب</button> : null}
              </label>
            </div>
            {u.category === 'base' && u.shape === 'straight' && (
              <div className="grid2" data-testid="baskets">
                <button className="btn sm" data-testid="baskets-toggle"
                  onClick={() => up({ baskets: u.baskets ? undefined : { count: 3, open: false } })}>
                  {u.baskets ? 'شيل سلات الخضار' : 'ضيف ٣ سلات خضار سحب'}
                </button>
                {u.baskets && (
                  <button className="btn sm" data-testid="baskets-open" onClick={() => up({ baskets: { ...u.baskets!, open: !u.baskets!.open } })}>
                    {u.baskets.open ? 'رجّع الضلفة' : 'سيبها مفتوحة (بانوه مشبّك)'}
                  </button>
                )}
              </div>
            )}
            {(u.category === 'tall' || u.category === 'base') && u.shape === 'straight' && (
              <div className="grid2" data-testid="open-shelves">
                <button className="btn sm" data-testid="open-shelves-toggle" onClick={() => up({ openShelves: !u.openShelves })}>
                  {u.openShelves ? 'رجّع الوش' : 'عمود رفوف مفتوح'}
                </button>
                <button className="btn sm" data-testid="rail-toggle" onClick={() => up({ rail: !u.rail })}>
                  {u.rail ? 'شيل ماسورة الأدوات' : 'ماسورة أدوات حائطية'}
                </button>
              </div>
            )}
            {u.category === 'base' && u.shape === 'straight' && (
              <div className="grid2" data-testid="stone-splash">
                <button className="btn sm" data-testid="stone-splash-toggle" onClick={() => up({ stoneSplash: !u.stoneSplash })}>
                  {u.stoneSplash ? 'شيل الرخام الطالع' : 'رخام طالع على الحيطة'}
                </button>
              </div>
            )}
            {u.category !== 'wall' && (
              <div className="grid2" data-testid="appliance-niche">
                <button className="btn sm" data-testid="appliance-niche-toggle" onClick={() => up({ niche: !u.niche })}>
                  {u.niche ? 'رجّع الوش' : 'فتحة جهاز مفتوحة (نيش)'}
                </button>
              </div>
            )}
            {u.category === 'tall' && (
              <div className="grid1" data-testid="integrated-fridge">
                <button className="btn sm" data-testid="grille-toggle"
                  onClick={() => up({ integration: { grille: !u.integration?.grille, topDoor: u.integration?.topDoor ?? false } })}>
                  {u.integration?.grille ? 'شيل شبكة التهوية' : 'شبكة تهوية فوق التلاجة'}
                </button>
                <button className="btn sm" data-testid="top-door-toggle"
                  onClick={() => up({ integration: { grille: u.integration?.grille ?? false, topDoor: !u.integration?.topDoor } })}>
                  {u.integration?.topDoor ? 'شيل الضلفة العلوية' : 'ضلفة فوق التلاجة'}
                </button>
              </div>
            )}
            {u.category === 'wall' && (
              <div className="grid1" data-testid="display-row">
                <button className="btn sm" data-testid="display-row-toggle"
                  onClick={() => up({ displayRow: u.displayRow ? undefined : { heightMm: 380, led: true } })}>
                  {u.displayRow ? 'شيل صف العرض الزجاج' : 'ضيف صف عرض زجاج (٣٨ سم)'}
                </button>
                <button className="btn sm" data-testid="niche-toggle" onClick={() => up({ niche: !u.niche })}>
                  {u.niche ? 'رجّع الوش' : 'نيش مفتوح بإضاءة'}
                </button>
                <button className="btn sm" data-testid="top-box-toggle"
                  onClick={() => up({ topBox: u.topBox ? undefined : { heightMm: 180 } })}>
                  {u.topBox ? 'شيل البوكس العلوي' : 'ضيف بوكس علوي (١٨ سم)'}
                </button>
              </div>
            )}
            {/* «من غير مقبض» was what the control showed for a unit whose handle was never chosen: the default read
                as a decision, so he had no way to see that the kitchen still needed one. Empty is its own state now. */}
            <Select label="المقبض" value={u.handleStyle ?? ''} options={[['', 'مش متحدد'], ['none', 'من غير مقبض ظاهر'], ['integrated', 'مدمج — بروفايل بعرض الضلفة'], ['bar', 'بار (نحاس / فضي / أسود)']] as Array<['' | 'none' | 'integrated' | 'bar', string]>} onChange={(v) => up({ handleStyle: v === '' ? undefined : v, barColour: v === 'bar' ? (u.barColour ?? '#B08D57') : undefined })} />
            {u.handleStyle === 'bar' && (
              <Select label="لون البار" value={u.barColour ?? '#B08D57'} options={[['#B08D57', 'نحاس'], ['#C3C7CB', 'فضي'], ['#141414', 'أسود']]} onChange={(v) => up({ barColour: v })} />
            )}
            <Select label={t.doorType} value={doorFace(u)} options={[['panel', t.panelF], ['glass', t.glassF]]} onChange={(v) => up(v === 'glass' && Math.max(0, Math.round(u.leaves ?? u.doors ?? 0)) === 0
              // A door type the front layout cannot see is a control that lies: choosing glass also sets the
              // leaf, so the unit cannot end up stored as glass and drawn as a drawer.
              ? { doorType: v, doors: 1, leaves: 1, drawers: 0 }
              : { doorType: v })} />
          </>
        ) : null}
        {!sink && u.category === 'wall' && (
          // Uppers only, and it sets the leaf count with itself: a flap is one leaf by definition, so the field
          // that would contradict it is not shown while it is on.
          <button
            className={`btn sm${u.flap ? ' pri' : ''}`}
            data-testid="unit-flap"
            style={{ marginTop: 8 }}
            onClick={() => up(u.flap ? { flap: false } : { flap: true, leaves: 1, doors: 1, drawers: 0, leafWidths: undefined })}
          >
            {t.flap}
          </button>
        )}
        {!sink && u.category === 'wall' && u.flap && (
          <Select
            label={t.flapMech}
            value={u.flapMechanism ?? 'lift'}
            options={[['lift', t.flapLift], ['stay', t.flapStay], ['biFold', t.flapBiFold], ['HK', t.flapHK], ['HL', t.flapHL]]}
            onChange={(v) => up({ flapMechanism: v as 'lift' | 'stay' | 'biFold' | 'HK' | 'HL' })}
          />
        )}
        {!sink && u.category === 'wall' && u.flap && (() => {
          // The flap's own face: its span across the unit and the leaves' height together, so the area is the area
          // that is actually made, not the unit's outside size.
          const faceH = frontsOf(u).reduce((a, f) => a + f.height, 0);
          const advice = flapAdvice(frontSpan(u), faceH);
          return (
            <div style={{ display: 'block', gridColumn: '1 / -1', width: '100%', clear: 'both' }}>
              <div className="muted" data-testid="flap-advice" style={{ marginTop: 4 }}>{advice.text}</div>
              {advice.code && u.flapMechanism !== advice.code && (
                <button className="btn sm" data-testid="flap-use-fit" style={{ marginTop: 6 }} onClick={() => up({ flapMechanism: advice.code as 'HK' | 'HL' })}>{t.flapUseFit}</button>
              )}
            </div>
          );
        })()}
        {u.shape === 'corner' ? (
          <fieldset className="card" data-testid="corner-mech" style={{ marginTop: 8 }}>
            <legend>{t.cornerMech}</legend>
            <Select
              label={t.cornerMech}
              value={cornerMechOf(u)}
              options={cornerMechsFor(u).map((m): [string, string] => [m.id, lang === 'ar' ? m.ar : m.en])}
              onChange={(v) => up({ mech: v as CornerMech })}
            />
            <div className="muted" data-testid="corner-mech-how">{lang === 'ar' ? cornerMechInfo(cornerMechOf(u)).howAr : cornerMechInfo(cornerMechOf(u)).howEn}</div>
            {cornerMechInfo(cornerMechOf(u)).door === 'two' ? (
              <>
                <Select label={`${t.doorType} — ${t.leafW} 1`} value={u.leafTypes?.[0] ?? doorFace(u)} options={[['panel', t.panelF], ['glass', t.glassF]]} onChange={(v) => up({ leafTypes: [v, u.leafTypes?.[1] ?? doorFace(u)] })} />
                <Select label={`${t.doorType} — ${t.leafW} 2`} value={u.leafTypes?.[1] ?? doorFace(u)} options={[['panel', t.panelF], ['glass', t.glassF]]} onChange={(v) => up({ leafTypes: [u.leafTypes?.[0] ?? doorFace(u), v] })} />
                <Select testId="corner-door-side" label={t.cornerDoorSide} value={u.doorSide ?? 'A'} options={[['A', t.legA], ['B', t.legB]]} onChange={(v) => up({ doorSide: v === 'B' ? 'B' : 'A' })} />
              </>
            ) : null}
            {cornerMechInfo(cornerMechOf(u)).door === 'blind' ? (
              <>
                <Select testId="corner-door-side" label={t.cornerDoorSide} value={u.doorSide ?? 'A'} options={[['A', t.legA], ['B', t.legB]]} onChange={(v) => up({ doorSide: v === 'B' ? 'B' : 'A' })} />
                <Select label={t.cornerHinge} value={u.hinge ?? 'corner'} options={[['corner', t.hingeCorner], ['end', t.hingeEnd]]} onChange={(v) => up({ hinge: v === 'end' ? 'end' : 'corner' })} />
                <div className="muted">{t.cornerBlindNote}</div>
              </>
            ) : null}
            {cornerMechInfo(cornerMechOf(u)).door === 'face' || cornerMechInfo(cornerMechOf(u)).door === 'drawers' ? (
              <Select label={t.cornerHinge} value={u.hinge ?? 'corner'} options={[['corner', t.hingeCorner], ['end', t.hingeEnd]]} onChange={(v) => up({ hinge: v === 'end' ? 'end' : 'corner' })} />
            ) : null}
            <div className="muted" data-testid="corner-grip-note">
              {(() => {
                const g = cornerGrip(u);
                return g
                  ? `${t.cornerGrip}: ${g.side} · ${Math.round(g.alongMm)} ${t.mmFromLeafStart} · ${Math.round(g.heightMm)} ${t.mmFromBottom}`
                  : t.cornerGripNone;
              })()}
            </div>
            {cornerMechProblem(u) ? <div className="err" data-testid="corner-mech-problem">{t.cornerMechProblem}: {cornerMechProblem(u)}</div> : null}
          </fieldset>
        ) : null}
        {!sink && !u.panel && u.category === 'base' && u.shape !== 'corner' && (
          <>
            <button
              className={`btn sm${u.pullout ? ' pri' : ''}`}
              data-testid="unit-pullout"
              style={{ marginTop: 8 }}
              onClick={() => up(u.pullout
                ? { pullout: undefined }
                : { pullout: { appliance: 'generic' }, drawers: 1, leaves: 0, doors: 0, drawerHeights: undefined })}
            >
              {t.pullout}
            </button>
            {u.pullout ? (
              <>
                <Select label={t.pulloutAppliance} value={u.pullout.appliance ?? 'generic'} options={[['generic', t.applianceGeneric], ['none', t.applianceNone]]} onChange={(v) => up({ pullout: { appliance: v === 'none' ? 'none' : 'generic' } })} />
                <div className="muted">{t.pulloutHint}</div>
              </>
            ) : null}
          </>
        )}
        {(u.drawers ?? 0) > 0 ? (
          <Select label={t.drawersAt} value={u.drawerAt ?? 'top'} options={[['top', t.topB], ['bottom', t.bottomB]]} onChange={(v) => up({ drawerAt: v })} />
        ) : null}
      </div>
      {!sink && (u.leaves ?? u.doors ?? 0) > 1 && (
        <div className="grid3" style={{ marginTop: 8 }} data-testid="leaf-widths">
          {frontLayout(u).filter((s2) => s2.kind === 'door').map((s2, i) => (
            <NumField
              key={i}
              label={`${t.leafW} ${i + 1}`}
              value={s2.w}
              min={50}
              onCommit={(n) => {
                const cur = frontLayout(u).filter((s3) => s3.kind === 'door').map((s3) => s3.w);
                cur[i] = n;
                up({ leafWidths: cur });
              }}
            />
          ))}
        </div>
      )}
      {(u.drawers ?? 0) > 0 && (
        <div className="grid3" style={{ marginTop: 8 }} data-testid="drawer-heights">
          {frontLayout(u).filter((s2) => s2.kind === 'drawer').map((s2, i) => (
            <NumField
              key={i}
              label={`${t.drawerH} ${i + 1}`}
              value={s2.h}
              min={30}
              onCommit={(n) => {
                const cur = frontLayout(u).filter((s3) => s3.kind === 'drawer').map((s3) => s3.h);
                cur[i] = n;
                up({ drawerHeights: cur });
              }}
            />
          ))}
        </div>
      )}
      {(u.drawers ?? 0) > 0 && (
        // What carries the drawers. The study's own boxes, with the length the unit has to take: a box that does not
        // fit is refused on the warnings line, not silently drawn.
        <Select
          label={t.drawerBox}
          value={u.drawerBox ?? ''}
          options={[['', t.drawerBoxNone], ...DRAWER_BOXES.map((b) => [b.id, b.nameAr] as [string, string])]}
          onChange={(v) => up({ drawerBox: v ? (v as DrawerBoxId) : undefined })}
        />
      )}
      {front && <div className="err" data-testid="front-problem" style={{ marginTop: 8 }}>{t.frontProblem}: {formatFrontProblem(front, lang)}</div>}
      {u.shape === 'free' && (
        <div className="grid4" style={{ marginTop: 8 }}>
          <button className="btn sm" data-testid="rot-90" onClick={() => store.apply(rotateUnit(u.id, 90))}>+90°</button>
          <button className="btn sm" onClick={() => store.apply(rotateUnit(u.id, 15))}>+15°</button>
          <button className="btn sm" onClick={() => store.apply(rotateUnit(u.id, -15))}>-15°</button>
          <button className="btn sm" data-testid="rot-45" onClick={() => store.apply(rotateUnit(u.id, 45))}>+45°</button>
        </div>
      )}
      {u.shape === 'straight' && (
        <div className="grid2" style={{ marginTop: 8 }}>
          <button className="btn sm" onClick={() => up({ along: 0 })}>⇤</button>
          <button className="btn sm" onClick={() => up({ along: snapAlong(p, u as StraightUnit, (wallFrames(p.room)[u.wall]?.length ?? 0) - u.width, 1) })}>⇥</button>
        </div>
      )}
    </div>
  );
}

/* ---------------- Elevations ---------------- */
// 900, not 700: below 900 the panel is a bottom sheet and the drawing has the whole width (017).
const WIDE_QUERY = '(min-width: 900px)';

function useWide(): boolean {
  const read = (): boolean => (typeof window !== 'undefined' && typeof window.matchMedia === 'function' ? window.matchMedia(WIDE_QUERY).matches : false);
  const [wide, setWide] = useState<boolean>(read);
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia(WIDE_QUERY);
    const on = (): void => setWide(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return wide;
}

/**
 * One wall, with its own zoom. A side elevation is read for detail — a 600 door, a 20 gap, a drawer stack — and at
 * phone width the whole wall in one screen is too small to read any of it. The buttons are the obvious path; two
 * fingers work too, because that is what a hand does on a drawing.
 */
function ElevZoom({ svg, testId, tall, fitLabel }: { svg: string; testId: string; tall?: boolean; fitLabel: string }) {
  // The panel shows the WALL, not the sheet. The sheet is mostly dimension margin and a schedule column, so 1:1 on a
  // phone drew the kitchen at half the panel and the unit names were unreadable. «١:١» is still there for the page.
  const [zoom, setZoom] = useState(1);
  const [fit, setFit] = useState(1);
  const zoomRef = useRef(1);
  zoomRef.current = zoom;
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const box = useRef<HTMLDivElement | null>(null);
  const pinch = useRef<{ d: number; z: number } | null>(null);
  const drag = useRef<{ x: number; y: number; l: number; t: number } | null>(null);
  // The fit is measured off the drawing, not read off its declared width: the sheet carries a level column on one
  // side and a schedule on the other, so the wall is a fraction of the page that only the DOM knows. The wall's own
  // rect is scaled to the panel, less a margin, and that level becomes the opening zoom for this wall.
  useEffect(() => {
    const el = box.current;
    const sheetEl = sheetRef.current;
    if (!el || !sheetEl) return;
    const wall = sheetEl.querySelector('[data-kind="wall"]') as SVGGraphicsElement | null;
    if (!wall) return;
    const measure = (): void => {
      const w = wall.getBoundingClientRect().width;
      const sh = sheetEl.getBoundingClientRect().height;
      if (!w || !sh || !el.clientWidth || !el.clientHeight) return;
      const z = zoomRef.current;
      // Two fits, and the opening view takes the smaller. The width fit is the wall filling the panel; the height fit
      // is the whole sheet in the panel. On a phone the width fit alone cut the chains above the wall or the table
      // under it, and a drawing that opens with a piece missing is worse than one a little smaller: nothing is lost,
      // and «ملء الحيطة» is one tap away for the level that fills the width.
      const widthFit = Math.min(4, Math.max(1, Math.round(z * ((el.clientWidth * 0.94) / w) * 100) / 100));
      const heightFit = Math.min(4, Math.max(1, Math.round(z * ((el.clientHeight - 8) / sh) * 100) / 100));
      setFit(widthFit);
      setZoom(Math.min(widthFit, heightFit));
    };
    measure();
    // The svg has no box on the first frame; the same measurement runs once more after layout.
    const raf = requestAnimationFrame(measure);
    return () => cancelAnimationFrame(raf);
  }, [svg]);
  // Zooming keeps the drawing in the middle of the panel instead of leaving the eye in its empty margin.
  useEffect(() => {
    const el = box.current;
    const sheetEl = sheetRef.current;
    if (!el || !sheetEl) return;
    // The wall's top edge, not the middle of the page: a phone panel is shorter than the sheet, and the thing being
    // read is the wall. Its top lands a few pixels down from the panel's top edge, and it stays centred across.
    const put = (): void => {
      const wall = sheetEl.querySelector('[data-kind="wall"]') as SVGGraphicsElement | null;
      if (!wall) return;
      const sr = sheetEl.getBoundingClientRect();
      const wr = wall.getBoundingClientRect();
      el.scrollLeft = Math.max(0, (wr.left - sr.left) + wr.width / 2 - el.clientWidth / 2);
      // The chains above the wall are part of reading it — the overall width and the run under it — so the top of the
      // panel is the top of the sheet's own ink over the wall, not the wall's top edge. Measured off the elements
      // themselves: the sheet's margin is empty, and its ink above the wall is exactly the measurement chains.
      let top = wr.top;
      // Every mark above the wall that sits over it horizontally. The sheet's own header note is up there too, so the
      // blocks that belong to the page (the facing note, the title block, the legend, the scale) are left out: what
      // remains above the wall is its measurement chains, and the top of those is where the panel starts.
      const pageBlocks = new Set(['elevation-facing', 'title-block', 'legend', 'legend-glass', 'sheet-scale', 'elevation-unit-schedule']);
      const above = (r: DOMRect): boolean => r.height > 0 && r.bottom <= wr.top + 2 && r.left < wr.right && r.right > wr.left;
      for (const node of Array.from(sheetEl.querySelectorAll('text,line'))) {
        const kind = node.getAttribute('data-kind');
        if (kind && pageBlocks.has(kind)) continue;
        const r = node.getBoundingClientRect();
        if (above(r) && r.top < top) top = r.top;
      }
      el.scrollTop = Math.max(0, top - sr.top - 4);
    };
    put();
    const raf = requestAnimationFrame(put);
    return () => cancelAnimationFrame(raf);
  }, [zoom, svg]);

  // A wheel is how a drawing is zoomed on a desk, and the browser's own ctrl+wheel page zoom would shrink the whole
  // app instead. Registered by hand because React's wheel listener cannot cancel the default.
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const onWheel = (e: WheelEvent): void => {
      if (Math.abs(e.deltaY) < 1) return;
      e.preventDefault();
      setZoom((z) => Math.min(4, Math.max(1, Math.round(z * (e.deltaY < 0 ? 1.12 : 1 / 1.12) * 100) / 100)));
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);
  const clamp = (z: number): number => Math.min(4, Math.max(1, Math.round(z * 100) / 100));
  const dist = (t: { readonly [i: number]: { clientX: number; clientY: number }; length: number }): number =>
    Math.hypot(t[0]!.clientX - t[1]!.clientX, t[0]!.clientY - t[1]!.clientY);
  return (
    <div className="elev-zoom" data-testid={testId}>
      <div className="elev-tools">
        <button className="btn sm" data-testid={`${testId}-out`} onClick={() => setZoom((z) => clamp(z / 1.4))} aria-label="−">−</button>
        <span className="elev-level" data-testid={`${testId}-level`}>×{zoom.toFixed(1)}</span>
        <button className="btn sm" data-testid={`${testId}-in`} onClick={() => setZoom((z) => clamp(z * 1.4))} aria-label="+">+</button>
        <button className="btn sm" data-testid={`${testId}-fit`} onClick={() => setZoom(fit)}>{fitLabel}</button>
        <button className="btn sm" data-testid={`${testId}-reset`} onClick={() => setZoom(1)}>١:١</button>
      </div>
      <div
        ref={box}
        className={'elev-scroll' + (tall ? ' tall' : '')}
        onTouchStart={(e) => { if (e.touches.length === 2) pinch.current = { d: dist(e.touches), z: zoom }; }}
        onTouchMove={(e) => {
          const st = pinch.current;
          if (!st || e.touches.length !== 2 || st.d <= 0) return;
          setZoom(clamp((st.z * dist(e.touches)) / st.d));
        }}
        onTouchEnd={() => { pinch.current = null; }}
        onPointerDown={(e) => {
          const el = box.current;
          if (!el || zoom <= 1 || e.pointerType === 'touch') return;
          drag.current = { x: e.clientX, y: e.clientY, l: el.scrollLeft, t: el.scrollTop };
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          const el = box.current;
          if (!d || !el) return;
          el.scrollLeft = d.l - (e.clientX - d.x);
          el.scrollTop = d.t - (e.clientY - d.y);
        }}
        onPointerUp={() => { drag.current = null; }}
        onPointerLeave={() => { drag.current = null; }}
      >
        <div ref={sheetRef} className="elev" style={{ width: `${zoom * 100}%` }} dangerouslySetInnerHTML={{ __html: svg }} />
      </div>
    </div>
  );
}

/* All four walls side by side, used on tablet-sized screens where the stage is free. */
function ElevationsStage({ p, t }: { p: Project; t: Strings }) {
  const frames = wallFrames(p.room);
  return (
    <div className="elev-grid" data-testid="elev-grid">
      {frames.map((f) => (
        <div key={f.index} className="elev-cell" data-testid={`elev-cell-${f.index}`}>
          <div className="elev-cap">{t.wall} {f.index}</div>
          <ElevZoom svg={elevationSvg(p, f.index, { fontScale: 2 })} testId={`elev-zoom-${f.index}`} fitLabel={t.fitWall} />
        </div>
      ))}
    </div>
  );
}

function ElevationsTab({ p, t, lang, big, setBig }: { p: Project; t: Strings; lang: 'ar' | 'en'; big: boolean; setBig: (v: boolean) => void }) {
  const [wall, setWall] = useState(0);
  const wide = useWide();
  const frames = wallFrames(p.room);
  const svg = elevationSvg(p, wall, { fontScale: 2 });
  if (wide) {
    return (
      <>
        <div className="grid2" style={{ marginBottom: 8 }}>
          {frames.map((f) => (
            <button key={f.index} className="btn sm" data-testid={`elev-svg-${f.index}`} onClick={() => download(`wall-${f.index}.svg`, elevationSvg(p, f.index, { fontScale: 2 }), 'image/svg+xml')}>⬇ {t.wall} {f.index}</button>
          ))}
        </div>
        <div className="muted">{t.elevNoteWide}</div>
      </>
    );
  }
  return (
    <>
      <div className="elev-head">
        <div className="chips">
          {frames.map((f) => <button key={f.index} className={'chip' + (wall === f.index ? ' on' : '')} data-testid={`elev-wall-${f.index}`} onClick={() => setWall(f.index)}>{t.wall} {f.index}</button>)}
        </div>
        {/* The plan above the drawing takes half a phone screen, and the drawing is what this tab is for. One tap
            gives the drawing the whole screen and the plan comes back with the same tap. */}
        <button className={'btn sm elev-bigbtn' + (big ? ' pri' : '')} data-testid="elev-big" onClick={() => setBig(!big)}>
          {big ? `⤡ ${t.elevSmall}` : `⤢ ${t.elevBig}`}
        </button>
      </div>
      <div data-testid="elevation"><ElevZoom svg={svg} testId="elev-zoom" tall fitLabel={t.fitWall} /></div>
      <div className="grid2" style={{ marginTop: 8 }}>
        <button className="btn" data-testid="elev-svg" onClick={() => download(`wall-${wall}.svg`, svg, 'image/svg+xml')}>{t.exportSvg}</button>
      </div>
      <div className="muted" style={{ marginTop: 8 }}>{t.elevNote}</div>
    </>
  );
}

/** Two-tap delete: the first tap asks, the second one deletes. No dialog that can be missed on a phone. */
function useConfirm(): [string, (key: string) => boolean] {
  const [key, setKey] = useState('');
  useEffect(() => {
    if (!key) return;
    const timer = setTimeout(() => setKey(''), 4000);
    return () => clearTimeout(timer);
  }, [key]);
  const tap = (k: string): boolean => {
    if (key === k) { setKey(''); return true; }
    setKey(k);
    return false;
  };
  return [key, tap];
}


/** A small drawing of the appliance, so a washing machine reads as a washing machine at a glance. */
function ApplianceGlyph({ kind }: { kind: string }): ReactElement | null {
  const box = { width: 22, height: 22, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.6, 'aria-hidden': true } as const;
  switch (kind) {
    case 'washer':
      return <svg {...box}><rect x="3" y="3" width="18" height="18" rx="2" /><circle cx="12" cy="13" r="5" /><line x1="6" y1="7" x2="9" y2="7" /></svg>;
    case 'fridge':
      return <svg {...box}><rect x="6" y="2" width="12" height="20" rx="2" /><line x1="6" y1="9" x2="18" y2="9" /><line x1="9" y1="5" x2="9" y2="7" /></svg>;
    case 'cooker':
      return <svg {...box}><rect x="3" y="4" width="18" height="17" rx="2" /><circle cx="8" cy="9" r="1.6" /><circle cx="16" cy="9" r="1.6" /><line x1="3" y1="13" x2="21" y2="13" /></svg>;
    case 'hood':
      return <svg {...box}><path d="M4 6h16l-3 6H7L4 6z" /><line x1="12" y1="12" x2="12" y2="18" /><line x1="7" y1="18" x2="17" y2="18" /></svg>;
    case 'duct':
      return <svg {...box}><rect x="7" y="2" width="10" height="20" rx="1" /><line x1="7" y1="7" x2="17" y2="7" /><line x1="7" y1="17" x2="17" y2="17" /></svg>;
    case 'sinkUnit':
    case 'sink':
      return <svg {...box}><rect x="3" y="9" width="18" height="11" rx="2" /><path d="M12 9V5a2 2 0 0 1 4 0" /></svg>;
    default:
      return null;
  }
}

/* ---------------- 3D ---------------- */
function ThreeDTab({ p, t, view, setView, selUnit, onSelect, tapeText, selSize }: {
  p: Project; t: Strings; view: View3d;
  setView: (v: View3d) => void;
  selUnit: string | null; onSelect: (id: string | null) => void; tapeText: string;
  /** The picked unit's drawn size, w x d x h in mm, from the 3D view itself. */
  selSize: { w: number; d: number; h: number } | null;
}) {
  const [busy, setBusy] = useState('');
  const preset = (k: ViewPreset): void => setView({ ...view, preset: k, signal: view.signal + 1 });
  return (
    <>
      <h3>{t.threeD}</h3>
      {/* The two display modes come first, and they are the only thing on this tab the owner changes every time: «الـ3D
          يفتح على الرسم الهندسي، ومود تاني ملوّن مسطّح». They were below the eight camera buttons and the PNG button,
          inside a sheet that the 3D stage leaves 224 px of, so «ألوان مسطّحة» sat 390 px past the bottom of the phone
          (measured on 360x800: y 912 in an 800 px screen). A control that decides what the drawing IS does not belong
          under the controls that decide where the camera stands. */}
      <div className="grid2" data-testid="three-modes">
        <button
          className={'btn' + (view.technical ? ' pri' : '')}
          data-testid="toggle-technical"
          // The two display modes are exclusive: a drawing and a colouring of the same geometry, not two switches
          // that can both be on.
          onClick={() => setView(withTechnical(view, !view.technical))}
        >{t.technicalView}</button>
        {/* The flat mode is NOT here. It was the second button in this grid, and on a phone it sat below the fold of a
            sheet that has to be opened first: measured at 390x844, y = 922 in an 844 px screen with `pointer-events:
            none` from the closed panel, and `elementFromPoint` on its centre returned nothing. The mode itself works
            and has a control that is always on the picture - «ملوّن» on the stage's own mode bar
            (`viewmode-flat`, 47x44 at y = 92, inside the viewport). Two controls for one mode, one of them
            unreachable, is a button that reads as broken; the reachable one stays (owner, 1 Jan). */}
      </div>
      {/* Not drawn while the tab shows the plan: the camera is not on screen there, so these two would move
          nothing (owner, 1 Jan). The front views below stay, and they are the way out of it. */}
      {view.preset !== 'top' ? <div className="grid2" data-testid="three-presets" style={{ marginTop: 8 }}>
        {/* «لقطة كاملة»: the fit, from anywhere. He can orbit, pan and pinch the drawing away from the frame, and the
            presets are the only way back — and none of them was the fit he opened on. This is that way back, and it
            is first in the list because it is the one a thumb reaches for after a wrong drag. */}
        <button
          className={'btn' + (view.preset === 'paper' ? ' pri' : '')}
          data-testid="view-full"
          onClick={() => setView(withFullShot(view))}
        >{t.fullShot}</button>
        <button className="btn" data-testid="view-corner" onClick={() => preset('corner')}>{t.viewCorner}</button>
        <button className="btn" data-testid="view-top" onClick={() => preset('top')}>{t.viewTop}</button>
        <button className="btn" data-testid="view-eye" onClick={() => preset('eye')}>{t.viewEye}</button>
      </div>
      : null}
      <div className="grid2" style={{ marginTop: 8 }}>
        {[0, 1, 2, 3].map((w) => (
          <button key={w} className="btn" data-testid={`view-front-${w}`} onClick={() => preset(('front' + w) as ViewPreset)}>{t.viewFront} {w + 1}</button>
        ))}
      </div>
      {/* The frame on the screen, saved as a picture: the 3D is the one thing a client asks to see, and asking him to
          screenshot his own phone is not a feature. The canvas is readable because the renderer keeps its buffer. */}
      <button className="btn" style={{ marginTop: 8, width: '100%' }} data-testid="shot-png" onClick={() => {
        const c = document.querySelector('.stage canvas') as HTMLCanvasElement | null;
        if (!c) return;
        const a = document.createElement('a');
        a.href = c.toDataURL('image/png');
        a.download = `${p.name}-3d.png`;
        a.click();
      }}>{t.shotPng}</button>
      <div className="grid2" style={{ marginTop: 8 }}>
        <button
          className={'btn' + (view.ceiling ? ' pri' : '')}
          data-testid="toggle-ceiling"
          disabled={view.preset === 'top' || view.technical}
          aria-disabled={view.preset === 'top' || view.technical}
          onClick={() => setView({ ...view, ceiling: !view.ceiling })}
        >{t.ceilingOn}</button>
        <button className={'btn' + (view.walls ? ' pri' : '')} data-testid="toggle-walls" onClick={() => setView({ ...view, walls: !view.walls })}>{t.wallsOn}</button>
      </div>
      {/* How the fronts stand. A workshop asks for a particular shape of the same kitchen: all shut, all open, or
          the one unit it is talking about — so it is a control, and the picked unit is what «الباب المحدد» opens. */}
      <div className="grid2" style={{ marginTop: 8 }}>
        {(['closed', 'all', 'one'] as const).map((m) => (
          <button
            key={m}
            className={'btn' + (view.swing === m ? ' pri' : '')}
            data-testid={`toggle-swing-${m}`}
            onClick={() => setView({ ...view, swing: m })}
          >{m === 'closed' ? t.swingClosed : m === 'all' ? t.swingAll : t.swingOne}</button>
        ))}
        <button
          className={'btn' + (view.transparent ? ' pri' : '')}
          data-testid="toggle-transparent"
          disabled={!view.technical}
          aria-disabled={!view.technical}
          onClick={() => setView({ ...view, transparent: !view.transparent })}
        >{t.transparentOn}</button>
      </div>
      {view.transparent && !view.technical ? <p className="note">{t.transparentNeedsTechnical}</p> : null}
      {/* A flap hangs on its top edge, and the 3D builds every surface from a plan polygon plus a height: a leaf that
          lifts cannot be drawn there without a shape that reads as a shelf from the side. Saying so is cheaper than a
          picture that looks open and is not. The owner's ruling, 25 Dec: honesty over a pretty wrong shape. */}
      {(view.swing === 'all' || view.swing === 'one') && hasFlap(p) ? <p className="note" data-testid="flap-note">{t.flapNote}</p> : null}
      {view.preset === 'top' ? <p className="note" data-testid="ceiling-top-off">{t.ceilingTopOff}</p> : null}
      {view.preset !== 'top' && view.technical ? <p className="note" data-testid="ceiling-tech-off">{t.ceilingTechOff}</p> : null}
      <button
        className="btn pri"
        style={{ marginTop: 8, width: '100%' }}
        data-testid="render-still"
        disabled={busy !== ''}
        onClick={() => {
          // The still is the view he is standing in: he picks the corner, the button pictures it. It used to
          // force «مستوى العين» first, which threw away the angle he had chosen.
          setBusy(t.rendering);
          // 2000x1500 first; a phone that cannot allocate that canvas gets a second, smaller try before the app
          // tells him rendering does not work. Null from the first size is memory, not a missing feature.
          void saveStill(2000, 1500).then((r) => (r === 'fail' ? saveStill(1200, 900) : r)).then((r) => {
            if (r === 'saved') setBusy(t.renderSaved);
            else if (r === 'shared') setBusy(t.renderShareOnly);
            else if (r === 'nosave') setBusy(t.renderNoSave);
            else setBusy(t.renderFail);
            // The label clears itself so the button can be pressed again: a stuck «مش شغال» reads as broken.
            window.setTimeout(() => setBusy(''), r === 'saved' ? 2500 : 4500);
          });
        }}
      >{busy || t.renderStill}</button>
      {tapeText && <div className="card" style={{ marginTop: 8 }} data-testid="three-measure">{t.measureChip} {tapeText}</div>}
      <div className="muted" style={{ marginTop: 8 }}>{t.threeDNote}</div>
      <div className="muted" style={{ marginTop: 6 }} data-testid="three-selected">{selUnit
        ? `${p.units.find((u) => u.id === selUnit)?.name ?? ''}${selSize ? ` · ${selSize.w}×${selSize.d}×${selSize.h} مم` : ''}`
        : t.threeNoPick}</div>
    </>
  );
}

/* ---------------- Render a still ---------------- */

/**
 * Save a still of the 3D view as a real file on the phone. In the browser that is a download; in the Android
 * build it is written to Documents and handed to the share sheet, so he can open it, send it, or print it. The
 * picture is rendered by the same scene he is looking at, at print width rather than screen width.
 */
async function saveStill(width: number, height: number): Promise<'saved' | 'shared' | 'nosave' | 'fail'> {
  const api = (window as unknown as { __three?: { still?: (w: number, h: number) => Promise<Blob | null> } }).__three;
  const blob = (await api?.still?.(width, height)) ?? null;
  if (!blob) return 'fail';
  const name = `render-${new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-')}.png`;
  const cap = (window as unknown as {
    Capacitor?: { Plugins?: {
      Filesystem?: { writeFile: (o: Record<string, unknown>) => Promise<{ uri: string }> };
      Share?: { share: (o: Record<string, unknown>) => Promise<unknown> };
    } };
  }).Capacitor;
  const fs = cap?.Plugins?.Filesystem;
  const share = cap?.Plugins?.Share;
  if (fs && share) {
    // The blob goes to the file as a blob. Handing Filesystem a base64 string writes it as text, which is a
    // PNG file full of base64 and will not open: this path had never run on a phone.
    let uri = '';
    // Two shapes, because the plugin's contract differs by version and by platform: some builds take the Blob,
    // and the Android native side wants the same bytes as a base64 string. The first that answers with a uri
    // wins. Handing it a Blob it cannot read threw, the catch left uri empty, and the share sheet was then asked
    // to send nothing - which is the "rendering does not work on your phone" the user saw after the loading state.
    const base64 = async (b: Blob): Promise<string> => {
      const bytes = new Uint8Array(await b.arrayBuffer());
      let bin = '';
      for (let i = 0; i < bytes.length; i += 0x8000) {
        bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
      }
      return btoa(bin);
    };
    try {
      const res = await fs.writeFile({ path: name, data: blob as unknown as string, directory: 'DOCUMENTS', recursive: true });
      uri = res.uri;
    } catch {
      try {
        const res = await fs.writeFile({ path: name, data: await base64(blob), directory: 'DOCUMENTS', recursive: true });
        uri = res.uri;
      } catch {
        uri = '';
      }
    }
    // The share sheet opens either way: if the write failed, sending it from here is the way he still gets it.
    try {
      await share.share(uri ? { title: name, files: [uri], url: uri } : { title: name });
      return uri ? 'saved' : 'shared';
    } catch {
      // The picture was made and still could not leave the app: that is a save problem, not a render problem,
      // and telling the user "rendering does not work" sent him looking at the wrong thing.
      return uri ? 'saved' : 'nosave';
    }
  }
  // Browser: a plain download, named the same way.
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 10000);
  return 'saved';
}

/* ---------------- Export / placeholders ---------------- */
/**
 * The last few saves of the open project, and a way back to one of them. A project that has been damaged - a bad
 * drag, a wrong import - can be rolled back one step without a file on the phone.
 */
function VersionsList({ store, t }: { store: Store; t: Strings }) {
  const [rows, setRows] = useState<VersionRow[]>([]);
  const [used, setUsed] = useState<number | null>(null);
  const load = async (): Promise<void> => {
    setRows(await store.versions());
    setUsed(await store.storageBytes());
  };
  useEffect(() => { void load(); }, [store, store.version]);
  // To the second, not the minute: five saves inside one minute all read the same otherwise, and the whole point
  // of the list is telling one save from another.
  const when = (ts: number): string => {
    const d = new Date(ts);
    const pad = (n: number): string => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  };
  // What is in that version, so he can pick the one he wants without opening each: how many units and how big.
  const contents = (json: string): string => {
    let units = 0;
    try {
      const parsed = JSON.parse(json) as { units?: unknown[] };
      units = Array.isArray(parsed.units) ? parsed.units.length : 0;
    } catch { units = 0; }
    const kb = Math.max(1, Math.round(json.length / 1024));
    return `${units} وحدة · ${kb} كيلوبايت`;
  };
  return (
    <div style={{ marginTop: 10 }} data-testid="versions">
      <div className="muted">{t.versionsTitle}</div>
      {rows.length === 0 && <div className="muted" data-testid="versions-empty">{t.versionsEmpty}</div>}
      {rows.filter(isPrev).map((r) => (
        <div key={r.key} className="row" style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 6 }}>
          <span className="muted" data-testid="version-prev" style={{ flex: 1 }}>
            <b>{t.versionsPrev}</b> · <span dir="ltr" style={{ unicodeBidi: 'isolate' }}>{when(r.ts)}</span> · {contents(r.json)}
          </span>
          <button className="btn sm" data-testid="restore-prev" onClick={() => { void store.restoreVersion(r.key).then(load); }}>{t.restore}</button>
        </div>
      ))}
      {rows.filter((r) => !isPrev(r)).map((r) => (
        <div key={r.key} className="row" style={{ display: 'flex', gap: 8, alignItems: 'center', marginTop: 6 }}>
          <span className="muted" data-testid={`version-${r.ts}`} style={{ flex: 1 }}>
            <span dir="ltr" style={{ unicodeBidi: 'isolate' }}>{when(r.ts)}</span> · {contents(r.json)}
          </span>
          <button className="btn sm" data-testid={`restore-${r.ts}`} onClick={() => { void store.restoreVersion(r.key).then(load); }}>{t.restore}</button>
        </div>
      ))}
      <div className="muted" style={{ marginTop: 8 }} data-testid="versions-note">{t.versionsNote}</div>
      {used !== null && <div className="muted" style={{ marginTop: 8 }} data-testid="storage-line">{t.storageLine.replace('{mb}', (used / 1048576).toFixed(2))}</div>}
    </div>
  );
}

/** Does any unit in this kitchen have a top-hinged front? Those are the ones the 3D cannot open. */
function hasFlap(p: Project): boolean {
  return p.units.some((u) => u.shape === 'straight' && frontsOf(u).some((f) => f.hinge === 'top'));
}

function ExportTab({ store, p, t, onShot, onEquirect }: { store: Store; p: Project; t: Strings; onShot: () => Promise<{ dataUrl: string; width: number; height: number } | null>; onEquirect: () => Promise<{ dataUrl: string; width: number; height: number } | null> }) {
  const [busy, setBusy] = useState<'' | 'pdf' | 'png' | 'glb'>(() => '');
  // The sheet is a hundred seconds of work on a phone, and a screen that shows nothing for a hundred seconds reads as
  // a crashed app. The page count is the honest measure of progress: the sheet knows how many pages it has finished.
  const [page, setPage] = useState<{ done: number; label: string; total: number } | null>(null);
  const stopExport = useRef(false);
  const exportSheet = async (): Promise<void> => {
    // «الورقة الناقصة متطلعش من التطبيق أصلًا»: a rule that failed stops the PDF and names itself. «صدّر على أي حال»
    // is still his call to make — the gate asks, it does not lock the door.
    const failed = exportBlocks(p);
    if (failed.length && !window.confirm(`قايمة الفحص فيها ${failed.length} قاعدة فاشلة:\n${failed.slice(0, 5).map((r) => `${r.rule}. ${r.titleAr}${r.messageAr ? ` — ${r.messageAr}` : ''}`).join('\n')}\n\nتصدّر على أي حال؟`)) return;
    // His answer is saved with the project: the sheet refuses to print past a blocking rule unless the file itself says
    // he decided to. A decision that lives only in this call is a decision the next export does not have.
    if (failed.length) store.apply((cur) => recordOverrides(cur, failed.map((r) => r.rule)));
    // The export reads the project that CARRIES his answer.
    //
    // `store.apply` writes a new project into the store, and `p` is the one this handler closed over — the file from
    // before the question was asked. Measured: on a project with a blocking rule, confirming «صدّر على أي حال» recorded
    // the decision and then the export threw «التصدير متوقف: قاعدة مانعة بدون تجاوز صريح» — the button he pressed did
    // nothing but write a note to a file it was not reading. The decision and the sheet have to be the same file.
    const forExport = store.project;
    setBusy('pdf');
    const startedAt = performance.now();
    let drawn = 0;
    stopExport.current = false;
    setPage({ done: 0, label: '', total: 0 });
    try {
      // The frame comes from the view the app already has. The detached render this used to call mounted a SECOND
      // WebGL view for every capture, and the second mount took the tab down (`Target closed` at 16.8 s) - which is
      // «التطبيق وقع» the second time he exports. One context, the live one, is the only one this page gets.
      const { shot, stale } = await paperFrameFor(forExport, onShot, lastPaperShot, lastPaperShotSig);
      // The end of the bar, worked out from the model before the first page is drawn: a count with no total is a
      // spinner with a number in it.
      const total = sheetPageTotal(forExport, { shot: !!shot });
      setPage({ done: 0, label: '', total });
      const bytes = await sheetPdf(forExport, shot, undefined, {
        // The bar's end is an estimate made before the first page is drawn, and a page the estimate did not expect
        // would leave the bar short of its own end. It grows to meet the pages that actually arrive: the count is the
        // truth, the estimate is only what we thought it would be.
        onPage: (done, label) => { drawn = done; setPage({ done, label, total: Math.max(total, done) }); },
        cancelled: () => stopExport.current,
        // The set is promised with the perspective page in it. A frame that comes back blank is asked for once more
        // from the live view, and if that fails too the export stops and names the page instead of shipping a set
        // with a page missing - the one fault the client cannot see and the workshop pays for.
        requireShot: true,
        recapture: () => onShot(),
        // A set exported past a red rule says so on every page it carries.
        overriddenRules: failed.map((r) => r.rule),
      });
      downloadBytes(`${forExport.name}-sheet.pdf`, bytes, 'application/pdf');
      // Recorded after the file is handed over, so the number covers the whole job and not just the drawing of it.
      lastExport.ms = Math.round(performance.now() - startedAt);
      lastExport.pages = drawn;
      lastExport.total = total;
      lastExport.at = new Date().toISOString();
      lastExport.failedAtPage = 0;
      lastExport.why = '';
      // A dropped page must be spoken, not swallowed: he sends a set believing it is complete and nobody tells him.
      // The PDF stays clean — a client does not read an apology on page 4 — and this line is for him alone. A STALE
      // frame is said differently from a missing one, because the fix is different: one is «open the 3D tab», the
      // other is «the capture failed on this device».
      const gone = droppedPages.find((d) => d.name === 'المنظور');
      if (stale) store.setUi({ message: 'صورة المنظور قديمة — المطبخ اتغيّر بعد آخر رسم، فالصفحة ما اتحطتش. افتح تاب 3D واستنى الرسم يخلص وبعدها صدّر.' });
      else if (gone) store.setUi({ message: `صفحة «المنظور» مش اتولدت على الجهاز ده (${gone.why}) — الشيت طلع من غيرها، والترقيم مشي على كده.` });
    } catch (e) {
      // A cancel is his own hand, not a fault: saying «اتلغى» and «مفيش ملف» is the whole point of offering it.
      // A real failure is recorded with the page it died on, so the diagnostics screen names it instead of guessing.
      if (!(e instanceof SheetCancelled)) {
        lastExport.failedAtPage = exportLog.length + 1;
        lastExport.why = String((e as Error)?.message ?? e).slice(0, 160);
        lastExport.at = new Date().toISOString();
        lastExport.ms = Math.round(performance.now() - startedAt);
      }
      store.setUi({ message: e instanceof SheetCancelled ? t.exportCancelled : describeFileError(e) });
    } finally {
      setBusy('');
      setPage(null);
    }
  };
  const exportSceneGlb = async (): Promise<void> => {
    setBusy('glb');
    try {
      const buf = await exportGlb(p);
      downloadBytes(`${p.name}-scene.glb`, new Uint8Array(buf), 'model/gltf-binary');
    } catch (e) {
      store.setUi({ message: describeFileError(e) });
    } finally {
      setBusy('');
    }
  };
  const exportEquirect = async (): Promise<void> => {
    setBusy('png');
    try {
      const shot = await onEquirect();
      if (!shot) { store.setUi({ message: 'مقدرتش أصوّر الأوضة — جرّب تفتح تاب 3D الأول.' }); return; }
      const bin = atob(shot.dataUrl.split(',')[1] ?? '');
      const bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
      downloadBytes(`${p.name}-360.png`, bytes, 'image/png');
    } catch (e) {
      store.setUi({ message: describeFileError(e) });
    } finally {
      setBusy('');
    }
  };
  const exportPlanPng = async (): Promise<void> => {
    setBusy('png');
    try {
      const png = await planPng(p);
      downloadBytes(`${p.name}-plan.png`, png.bytes, 'image/png');
    } catch (e) {
      store.setUi({ message: describeFileError(e) });
    } finally {
      setBusy('');
    }
  };
  return (
    <>
      <h3>{t.export}</h3>
      {/* Before anything leaves the app: every warning the kitchen carries, on the page he exports from. A mechanism
          outside its published range that only lives in the checks tab ships as a PDF nobody read. */}
      <ExportWarnings p={p} />
      <PreflightPanel store={store} p={p} />
      <div className="muted" data-testid="backup-real" style={{ marginBottom: 6 }}><b>{t.backupReal}</b></div>
      <div className="grid2">
        <button className="btn pri tall" data-testid="export-json" onClick={() => download(`${p.name}.kcad.json`, serializeProject(p), 'application/json')}>{t.exportJson}</button>
        <button className="btn pri tall" data-testid="backup-kcad" onClick={() => download(backupFileName(p.name), serializeProject(p), 'application/json')}>{t.backup}</button>
        <button className="btn tall" data-testid="export-svg" onClick={() => download(`${p.name}-plan.svg`, planSvg(p, { legend: true }), 'image/svg+xml')}>{t.exportSvg}</button>
      </div>
      <div className="grid2" style={{ marginTop: 8 }}>
        <button className="btn pri tall" data-testid="export-pdf" onClick={() => void exportSheet()}>{t.exportPdf}</button>
        <button className="btn tall" data-testid="export-png" onClick={() => void exportPlanPng()}>{t.exportPng}</button>
        <button className="btn tall" data-testid="export-360" onClick={() => void exportEquirect()}>{t.export360}</button>
      </div>
      <div className="grid2" style={{ marginTop: 8 }}>
        <button className="btn pri tall" data-testid="export-scene-json" onClick={() => download(`${p.name}-scene.json`, sceneJson(p), 'application/json')}>{t.exportSceneJson}</button>
        <button className="btn tall" data-testid="export-glb" onClick={() => void exportSceneGlb()}>{t.exportGlb}</button>
      </div>
      {page && (
        <div data-testid="export-progress" style={{ marginTop: 8 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ flex: 1 }} data-testid="export-count">{t.exportPages.replace('{n}', String(page.done)).replace('{m}', String(page.total))}</span>
            {page.total > 0 && (
              <span className="muted" style={{ minWidth: 44, textAlign: 'center' }} data-testid="export-pct">{Math.min(100, Math.round((page.done / page.total) * 100))}%</span>
            )}
            <button className="btn sm" data-testid="export-cancel" onClick={() => { stopExport.current = true; }}>{t.exportCancel}</button>
          </div>
          <div className="muted" style={{ fontSize: 12 }}>{page.label}</div>
        </div>
      )}
      <div className="muted" style={{ marginTop: 10 }}>{busy ? t.exportWorking : t.exportNote}</div>
      <VersionsList store={store} t={t} />
      <div className="muted" style={{ marginTop: 4 }}>{t.exportSceneNote}</div>
      <DesignTakeoffView p={p} t={t} />
    </>
  );
}


/**
 * «افحص قبل التصدير»: twenty rules, PASS / WARN / FAIL, and every FAIL names the place to go and fix it. A rule the
 * model cannot answer yet says «مفيش بيانات» in those words — the sheet must not leave the app looking checked when
 * nobody could check it.
 */
function PreflightPanel({ store, p }: { store: Store; p: Project }) {
  const [open, setOpen] = useState(false);
  // The sheet rules answer from the last export's own evidence: after a set has been made, «مش متاح» about the pages
  // is not true any more — the pages exist and were measured. Before any export the evidence is empty and the rules
  // say when they will answer, which is the honest answer.
  const rs = useMemo(() => preflight(p, lastSheetEvidence.pages.length ? lastSheetEvidence : undefined), [p]);
  const fails = rs.filter((r) => r.status === 'fail');
  const warns = rs.filter((r) => r.status === 'warn');
  const missing = rs.filter((r) => r.status === 'nodata');
  // «محتاج بيانات»: a field the model does not hold. It does not block the sheet and it is not red.
  const needs = rs.filter((r) => r.status === 'need');
  // Two lists, not one list half grey: what the check can answer now, and what it answers at export — each line
  // saying when, so «بعدين» never reads as «مش قادر».
  const byGroup = {
    now: rs.filter((r) => ruleGroup(r.rule, r.status) === 'now'),
    sheet: rs.filter((r) => ruleGroup(r.rule, r.status) === 'sheet'),
    data: rs.filter((r) => ruleGroup(r.rule, r.status) === 'data'),
    note: rs.filter((r) => ruleGroup(r.rule, r.status) === 'note'),
  };
  const colour = (st: string): { bg: string; bd: string } => st === 'fail'
    ? { bg: '#fdecec', bd: '#b91c1c' }
    : st === 'warn' ? { bg: '#fffbeb', bd: '#b45309' }
      : st === 'nodata' ? { bg: '#f4f4f5', bd: '#9ca3af' }
        : st === 'need' ? { bg: '#f6f7f9', bd: '#9ca3af' } : { bg: '#eef7ee', bd: '#15803d' };
  // Where a rule is fixed: the tab that owns the number, and the unit when the rule names one.
  // Each rule knows the control that fixes it, so «إصلاح» lands on the field: the width of the unit that overruns, the
  // corner's door side, a point's level, the leaf product that is wood, the worktop thickness.
  const FIELD: Record<number, string> = {
    1: 'unit-width', 2: 'unit-width', 4: 'corner-door-side', 5: 'unit-leaf-hinges', 7: 'points-list',
    10: 'finish-door-product', 19: 'unit-width',
  };
  const goto = (rule: number, unitId?: string): void => {
    const tab: Tab = rule === 10 ? 'materials' : rule === 9 ? 'elev' : [3, 7, 11, 12, 13, 14].includes(rule) ? 'room'
      : [15, 16, 17, 20].includes(rule) ? 'export' : 'units';
    store.setUi({ tab, ...(unitId ? { selUnit: unitId } : {}), focusField: FIELD[rule] ?? null });
  };
  return (
    <div data-testid="preflight" style={{ marginBottom: 10 }}>
      <button className="btn pri" data-testid="preflight-btn" onClick={() => setOpen((v) => !v)}>
        {open ? 'اقفل قايمة الفحص'
          : `افحص قبل التصدير (بيمنع: ${fails.length} · تحذير: ${warns.length} · محتاج بيانات: ${needs.length} · وقت التصدير: ${byGroup.sheet.length})`}
      </button>
      {open && (
        <div style={{ marginTop: 8 }}>
          <div data-testid="preflight-now-head" style={{ fontWeight: 700, fontSize: 13, margin: '2px 0 6px' }}>
            فحص سريع — بيشتغل دلوقتي ({byGroup.now.length})
          </div>
          {byGroup.now.map((r) => {
            const c = colour(r.status);
            return (
              <div key={r.rule} data-testid={`preflight-${r.rule}`} data-status={r.status}
                style={{ border: `1px solid ${c.bd}`, background: c.bg, borderRadius: 8, padding: 8, marginBottom: 6 }}>
                <div style={{ fontWeight: 700, fontSize: 14 }}>{r.rule}. {r.titleAr}</div>
                {r.messageAr && <div style={{ fontSize: 13, marginTop: 2 }}>{r.messageAr}</div>}
                {r.status === 'need' ? (
                  // Not «إصلاح»: nothing is broken. One button per unit, labelled with its generated ref, so two
                  // cabinets with the same name are two doors and not a coin toss.
                  <div style={{ marginTop: 6, display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    {r.unitIds.map((id, k) => (
                      <button key={id} className="btn sm" data-testid={`preflight-fix-${r.rule}${k === 0 ? '' : `-${k}`}`} onClick={() => goto(r.rule, id)}>
                        افتح الحقل — {r.unitRefs?.[k] ?? r.unitNames?.[k] ?? 'الوحدة'}
                      </button>
                    ))}
                  </div>
                ) : r.status !== 'pass' && (
                    <button className="btn sm" style={{ marginTop: 6 }} data-testid={`preflight-fix-${r.rule}`} onClick={() => goto(r.rule, r.unitIds[0])}>إصلاح</button>
                  )}
              </div>
            );
          })}
          {byGroup.sheet.length > 0 && (
            <div data-testid="preflight-sheet" style={{ marginTop: 10 }}>
              <div style={{ fontWeight: 700, fontSize: 13, marginBottom: 6 }}>
                فحص الورقة — بيتعمل وقت التصدير ({byGroup.sheet.length})
              </div>
              {byGroup.sheet.map((r) => (
                <div key={r.rule} data-testid={`preflight-${r.rule}`} data-status={r.status}
                  style={{ border: '1px solid #cbd5e1', background: '#f8fafc', borderRadius: 8, padding: 8, marginBottom: 6 }}>
                  <div style={{ fontWeight: 700, fontSize: 14 }}>{r.rule}. {r.titleAr}</div>
                  <div style={{ fontSize: 13, marginTop: 2 }}>بيتعمل وقت التصدير — أول ما الورقة تطلع بتتفحص وبتقول نتيجتها هنا</div>
                </div>
              ))}
            </div>
          )}
          {byGroup.data.length > 0 && (
            <div data-testid="preflight-missing" style={{ fontSize: 13, color: '#4b5563', marginTop: 8 }}>
              <b>{byGroup.data.length} قاعدة مستنية بيانات في الموديل</b> — مش محسوبة في المشاكل، والتصدير مش بيملّاها:
              {' '}{byGroup.data.map((r) => `${r.rule} ${r.titleAr}`).join(' · ')}
            </div>
          )}
          {byGroup.note.map((r) => (
            <div key={r.rule} data-testid="preflight-note" style={{ fontSize: 12, color: '#4b5563', marginTop: 6 }}>
              {r.messageAr}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/** The warnings that would otherwise be exported unseen: a mechanism out of its published range, a bad corner. */
function ExportWarnings({ p }: { p: Project }) {
  const bad = checkProject(p).filter((i) => i.data?.reason || i.code === 'BAD_CORNER_UNIT');
  if (!bad.length) return null;
  return (
    <div data-testid="export-warnings" style={{ border: '1px solid #b45309', background: '#fffbeb', borderRadius: 10, padding: 10, marginBottom: 10 }}>
      <div style={{ fontWeight: 700, marginBottom: 6 }}>قبل ما تصدّر — {bad.length} ملاحظة على المطبخ</div>
      {bad.map((i, n) => (
        <div key={n} style={{ fontSize: 14, marginBottom: 4 }}>• {String(i.data?.reason ?? i.code)}</div>
      ))}
    </div>
  );
}

/** The plinth height the kitchen is built at now: the most common height on its base units, 80 when it has none. */
function plinthHeightOf(p: Project): number {
  const heights = p.units.filter((u) => u.plinth).map((u) => u.plinth!.height);
  if (!heights.length) return PLINTH_HEIGHT;
  const counts = new Map<number, number>();
  for (const h of heights) counts.set(h, (counts.get(h) ?? 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1])[0]![0];
}

/** «إيه اللي موجود»: the checklist he asked for, inside the app, read off the same list the code is held to. */
function WhatsIncluded(): ReactElement {
  const [open, setOpen] = useState(false);
  return (
    <div data-testid="whats-included" style={{ marginTop: 10 }}>
      <button className="btn" data-testid="whats-included-toggle" onClick={() => setOpen((v) => !v)}>
        {open ? 'اقفل قايمة «إيه اللي موجود»' : 'إيه اللي موجود في التطبيق؟'}
      </button>
      {open && includedGroups().map((g) => (
        <div key={g.group} className="card" data-testid={`included-${g.group}`} style={{ marginTop: 8 }}>
          <b>{g.group}</b>
          <ul style={{ margin: '4px 0 0', paddingInlineStart: 18 }}>
            {g.items.map((w) => <li key={w} style={{ fontSize: 14, marginBottom: 3 }}>{w}</li>)}
          </ul>
        </div>
      ))}
    </div>
  );
}

function DesignTakeoffView({ p, t }: { p: Project; t: Strings }) {
  const takeoff = designTakeoff(p);
  const labels: TakeoffLabels = {
    title: t.takeoff, disclaimer: t.takeoffDisclaimer, omitted: t.takeoffOmitted,
    unit: t.takeoffUnit, part: t.takeoffPart, kind: t.takeoffKind, width: t.takeoffWidth,
    height: t.takeoffHeight, thickness: t.takeoffThick, nominal: t.takeoffNominal, total: t.takeoffTotal,
    band: t.takeoffBand, usage: t.takeoffUsage,
    kinds: { leaf: t.takeoffLeaf, drawer: t.takeoffDrawer, panel: t.takeoffPanel, separator: t.takeoffSeparator },
  };
  return (
    <>
      <h3>{labels.title}</h3>
      {/* The mark first, in one line: the long paragraph under it is read once, the mark is what has to be seen every time. */}
      <div className="card band" data-testid="takeoff-band"><b>{labels.band}</b></div>
      <div className="card" data-testid="takeoff-disclaimer"><b>{labels.disclaimer}</b></div>
      <div className="muted" style={{ marginTop: 8 }}>{t.takeoffIntro}</div>
      {takeoff.omittedUnitNames.length > 0 && <div className="muted" data-testid="takeoff-omitted" style={{ marginTop: 8 }}>
        {t.takeoffOmitted} {takeoff.omittedUnitNames.map((name, i) => <span key={i}>{i > 0 ? '، ' : ' '}<bdi>{name}</bdi></span>)}
      </div>}
      {takeoff.rows.length === 0 ? <div className="muted">{t.takeoffEmpty}</div> : <>
        <div className="card" style={{ marginTop: 8 }} data-testid="takeoff-total">
          {labels.total}: <bdi>{takeoffMm(takeoff.totalNominalMm)}</bdi>
        </div>
        <button className="btn pri tall" style={{ marginTop: 8 }} data-testid="takeoff-csv" onClick={() => download(`${p.name}-takeoff.csv`, designTakeoffCsv(p, labels), 'text/csv;charset=utf-8')}>{t.takeoffDownload}</button>
        <ul className="takeoff-rows" data-testid="takeoff-rows">
          {takeoff.rows.map((r) => <li className="card" key={`${r.unitId}:${r.part}`} data-testid="takeoff-row">
            <b><bdi>{r.unitName}</bdi> · {labels.kinds[r.kind]} <bdi>{r.part}</bdi></b>
            <div>{labels.width}: <bdi>{takeoffMm(r.width)}</bdi> · {labels.height}: <bdi>{takeoffMm(r.height)}</bdi></div>
            {r.thickness !== null && <div>{labels.thickness}: <bdi>{takeoffMm(r.thickness)}</bdi></div>}
            {r.nominalProfileMm !== null && <div>{labels.nominal}: <bdi>{takeoffMm(r.nominalProfileMm)}</bdi></div>}
          </li>)}
        </ul>
      </>}
    </>
  );
}

/* The two finishes confirmed in the current design, plus custom finishes. */


/**
 * The suppliers' material catalogue: four sections, each one grouped by the company that publishes it.
 *
 * A row shows what the catalogue printed and nothing else. The name is the supplier's English name; a row that has
 * none shows its code, because the code is what a workshop orders by, and a row with neither shows «—». No Arabic
 * name is invented: none of these suppliers published one, and a translation in the company's column would be this
 * app talking, not the catalogue.
 */
function MaterialsCatalogue({ t, lang, store }: { t: Strings; lang: Lang; store: Store }): ReactElement {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [onlyConfirmed, setOnlyConfirmed] = useState(false);
  const s = materialsSummary();
  const selectedUnit = store.project.units.find((u) => u.id === store.ui.selUnit) ?? null;
  const isApplied = (hex: string): boolean => {
    const visible = selectedUnit
      ? selectedUnit.colour ?? (selectedUnit.elevation >= 1000 ? '#EDE7DA' : finishesOf(store.project).base.colour)
      : finishesOf(store.project).base.colour;
    return visible.toLowerCase() === hex.toLowerCase();
  };
  const summary = t.matCatSummary
    .replace('{total}', String(s.total))
    .replace('{companies}', String(s.companies))
    .replace('{categories}', String(MATERIAL_SECTIONS.length))
    .replace('{internal}', String(s.internalCodes))
    .replace('{pending}', String(s.unconfirmed));
  const rowsFor = (id: (typeof MATERIAL_SECTIONS)[number]['id']) => {
    const rows = searchMaterials(query, id);
    return onlyConfirmed ? rows.filter((r) => r.confirmed) : rows;
  };
  return (
    <div data-testid="materials-catalogue-suppliers">
      <h3>{t.matCatTitle}</h3>
      <div className="muted" data-testid="matcat-summary">{summary}</div>
      <button className="btn" data-testid="matcat-toggle" onClick={() => setOpen((v) => !v)}>{open ? t.matCatHide : t.matCatShow}</button>
      {open && (
        <div style={{ marginTop: 8 }}>
          <input className="inp" data-testid="matcat-search" value={query} placeholder={t.matCatSearch}
            onChange={(e) => setQuery(e.target.value)} style={{ width: '100%' }} />
          <label className="muted" style={{ display: 'flex', gap: 6, alignItems: 'center', marginTop: 6 }}>
            <input type="checkbox" data-testid="matcat-only-confirmed" checked={onlyConfirmed}
              onChange={(e) => setOnlyConfirmed(e.target.checked)} />
            {t.matCatConfirmed}
          </label>
        </div>
      )}
      {open && MATERIAL_SECTIONS.map((sec) => {
        const rows = rowsFor(sec.id);
        if (!rows.length) return null;
        return (
          <div key={sec.id} className="card" data-testid={`matcat-section-${sec.id}`}>
            <b>{lang === 'ar' ? sec.nameAr : sec.nameEn}</b>
            <span className="muted" dir="ltr" style={{ marginInlineStart: 6 }}>({rows.length})</span>
            {materialsByCompany(sec.id)
              .map((g) => ({ company: g.company, rows: g.rows.filter((r) => rows.includes(r)) }))
              .filter((g) => g.rows.length)
              .map((g) => (
                <div key={g.company} style={{ marginTop: 8 }} data-testid={`matcat-company-${sec.id}`}>
                  <div style={{ fontWeight: 600 }}>{g.company}</div>
                  <ul style={{ listStyle: 'none', padding: 0, margin: '4px 0 0' }}>
                    {g.rows.map((row) => (
                      <li key={`${row.company}-${row.code}-${row.nameEn}-${row.modelNo}`} data-testid="matcat-row"
                        style={{ display: 'flex', gap: 8, alignItems: 'flex-start', padding: '3px 0' }}>
                        <span
                          data-testid="matcat-swatch"
                          data-approx={row.swatchApprox ? 'true' : 'false'}
                          role="img"
                          aria-label={row.swatchApprox
                            ? `${materialLabel(row)}: ${lang === 'ar' ? 'لون تقريبي' : 'approximate colour'}`
                            : `${materialLabel(row)}: ${lang === 'ar' ? 'لون الكتالوج' : 'catalogue colour'}`}
                          title={row.swatchApprox ? t.matCatApprox : (lang === 'ar' ? 'لون الكتالوج' : 'Catalogue colour')}
                          style={{
                            position: 'relative', width: 38, height: 38, borderRadius: 7, flex: '0 0 38px', marginTop: 1,
                            background: row.swatch, border: '1px solid rgba(0,0,0,.28)',
                            boxShadow: row.swatchApprox ? 'inset 0 0 0 3px rgba(255,255,255,.7)' : 'inset 0 0 0 1px rgba(255,255,255,.25)',
                          }}
                        >
                          {row.swatchApprox ? <span aria-hidden="true" style={{
                            position: 'absolute', insetInlineEnd: -5, top: -6, width: 18, height: 18, borderRadius: 10,
                            background: '#fff', color: '#6b4b16', border: '1px solid #b68a35', fontSize: 13,
                            fontWeight: 800, lineHeight: '16px', textAlign: 'center',
                          }}>≈</span> : null}
                        </span>
                        <div style={{ minWidth: 0, opacity: row.confirmed ? 1 : 0.7 }}>
                          <div>
                            {materialLabel(row)}
                            {row.swatchApprox ? <span style={{ marginInlineStart: 5, fontSize: 11, color: '#74551b', fontWeight: 700 }}>
                              ({lang === 'ar' ? 'تقريبي' : 'approx.'})
                            </span> : null}
                            {!row.confirmed ? <span className="muted" style={{ fontSize: 11 }}> · {statusLabel(row)}</span> : null}
                            {row.codeInternal ? (
                              <span data-testid="matcat-internal-badge" title={t.matCatInternal}
                                style={{ marginInlineStart: 6, fontSize: 11, padding: '1px 6px', borderRadius: 6, background: '#fde68a', color: '#7c2d12' }}>
                                {t.matCatInternal.split(' — ')[0]}
                              </span>
                            ) : null}
                          </div>
                          <div className="muted" dir="ltr" style={{ fontSize: 12 }}>
                            {row.code || t.matCatNoCode} · {row.finish || t.matCatMissing}
                            {row.modelNo ? ` · ${row.modelNo}` : ''}
                            {row.size ? ` · ${row.size}` : ''}
                            {row.source.startsWith('http') ? (
                              <a style={{ marginInlineStart: 6 }} href={row.source} target="_blank" rel="noreferrer"
                                title={row.source}>{t.matCatSource} ↗</a>
                            ) : null}
                          </div>
                        </div>
                        <button className={`btn sm${isApplied(row.swatch) ? ' pri' : ''}`} style={{ marginInlineStart: 'auto', flex: '0 0 auto' }}
                          data-testid="matcat-apply"
                          aria-pressed={isApplied(row.swatch)}
                          onClick={() => {
                            // With a unit selected the colour goes on THAT unit, and its layer is left alone; with
                            // nothing selected it goes on the base finish, which every unit without its own colour
                            // follows. That is the difference between «لون الوحدة» and «لون الطبقة».
                            const sel = store.ui.selUnit;
                            if (sel) store.apply(updateUnit(sel, { colour: row.swatch }));
                            else store.apply(setFinish('base', { colour: row.swatch, name: materialLabel(row) }));
                            // The finish is only useful if he can see the unit it changed. Keep the selected id and
                            // open the 3D view so the result is on screen in the same tap.
                            store.setUi({ tab: '3d' });
                          }}>
                          {t.matCatApply}
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
          </div>
        );
      })}
      {open && s.approximateSwatches > 0 ? <div className="muted" data-testid="matcat-approx-note">{t.matCatApprox}</div> : null}
    </div>
  );
}

/**
 * The accessories catalogue, as the supplier's report has it.
 *
 * A pending row is shown and disabled: the motion is known and the numbers are not, so it is listed (nobody types it
 * again) and it can never be picked, counted or quoted. The badge says which, on the row itself.
 */
function AccessoriesCatalogue({ t }: { t: Strings }): ReactElement {
  const [open, setOpen] = useState(false);
  const s = catalogueSummary();
  return (
    <div data-testid="accessories">
      <h3>{t.accTitle}</h3>
      <div className="muted" data-testid="acc-summary">{t.accSummary.replace('{total}', String(s.total)).replace('{usable}', String(s.usable)).replace('{pending}', String(s.pending))}</div>
      <button className="btn" data-testid="acc-toggle" onClick={() => setOpen((v) => !v)}>{open ? t.accHide : t.accShow}</button>
      {open && byFamily().map((g) => (
        <div key={g.family} className="card" data-testid="acc-family">
          <b>{g.family}</b>
          <ul style={{ listStyle: 'none', padding: 0, margin: '6px 0 0' }}>
            {g.items.map((a) => {
              const ok = isUsable(a);
              const w = widthRange(a);
              const price = priceRange(a);
              return (
                <li key={a.id} data-testid={`acc-${a.id}`} style={{ opacity: ok ? 1 : 0.55, padding: '4px 0' }}>
                  <div>{a.name}{a.code ? <span className="muted" dir="ltr"> · {a.code}</span> : null}</div>
                  <div className="muted" dir="ltr" style={{ fontSize: 12 }}>{a.motionType}</div>
                  <div className="muted" style={{ fontSize: 12 }}>
                    {t.accWidth}: {w ? `${w.min}–${w.max}` : '—'} · {t.accPrice}: {price ? `${price.min}–${price.max}` : '—'}
                  </div>
                  {!ok && <div className="err" data-testid={`acc-pending-${a.id}`} style={{ fontSize: 12 }}>{t.accPending}</div>}
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </div>
  );
}

function MaterialsTab({ store, p, t, lang }: { store: Store; p: Project; t: Strings; lang: Lang }) {
  const fin = finishesOf(p);
  /**
   * Which surface the catalogue is being picked for. A catalogue that applies every name to the floor is not a
   * catalogue: a stone is chosen for the worktop, a tile for the floor or the splashback, a colour for the aluminium
   * and a product for the leaf — four different decisions, four different channels in the model.
   */
  const [catTarget, setCatTarget] = useState<'floor' | 'splash' | 'worktop' | 'alu' | 'door'>('floor');
  const top = worktopOf(p);

  /** The catalogue id the chosen surface already carries, so the list shows what is on the kitchen. */
  const chosenId = catTarget === 'floor' ? fin.floor.catalogueId
    : catTarget === 'splash' ? fin.backsplash.catalogueId
      : catTarget === 'worktop' ? fin.worktop.catalogueId
        : catTarget === 'door' ? fin.door.finishId
          : fin.glassFrame.kind;

  const pickTile = (e: CatalogueEntry): void => {
    const patch = applyEntry(e.id);
    if (!patch) return;
    if (catTarget === 'floor') {
      store.apply(setFinishes({
        floor: { ...fin.floor, kind: 'tile', colour: patch.colour, catalogueId: patch.catalogueId, tileMm: patch.tileMm ?? fin.floor.tileMm },
      }));
    } else {
      store.apply(setFinishes({
        backsplash: { ...fin.backsplash, kind: 'tile', colour: patch.colour, catalogueId: patch.catalogueId },
      }));
    }
  };

  /**
   * A stone on the worktop: the entry carries the whole surface (colour, vein, gloss) and the slab keeps the
   * thickness already set, so choosing «جلالة فص» does not silently change a 3 cm top to something else.
   */
  const pickStone = (e: CatalogueEntry): void => {
    if (catTarget !== 'worktop') { pickTile(e); return; }
    store.apply((proj) => setFinishes({
      worktop: {
        ...fin.worktop, material: 'custom', catalogueId: e.id, colour: e.look.base,
        kind: 'veined', veinColour: e.look.vein, veinDensity: e.look.veins,
      },
      gloss: { ...fin.gloss, worktop: e.look.finish },
    } as Partial<Finishes>)(proj));
  };

  const pickDoor = (d: (typeof DOOR_FINISHES)[number]): void => {
    store.apply(setFinishes({
      door: { name: d.nameAr, colour: d.colour, face: d.family === 'glass' ? 'glass' : 'panel', finishId: d.id },
    }));
  };

  /** The thumbnail of a surface, drawn from the entry's own look: a marble reads as a marble because of its veins. */
  const swatch = (e: CatalogueEntry) => ({
    width: 38, height: 38, borderRadius: 6, flex: '0 0 auto', border: '1px solid #cfc7b8',
    background: `repeating-linear-gradient(${e.look.bands ? 90 : 118}deg, ${e.look.base} 0 6px, ${e.look.vein} 6px ${e.look.bands ? 8 : 7}px, ${e.look.base} ${e.look.bands ? 8 : 7}px 13px)`,
    boxShadow: e.look.speckle ? `inset 0 0 0 100px rgba(0,0,0,${0.02 + e.look.speckle * 0.05})` : undefined,
  });

  // The name on one line and what it is for on the next: half a phone's width is not enough for «رخام جلالة فص ·
  // أرضية» on one line, and a label that spills out of its own border is not a list you can read. `.tall` lets the
  // row grow instead of clipping the second line.
  const row = (e: CatalogueEntry, onPick: () => void, extra = '') => (
    <button key={e.id} className={'btn sm tall' + (chosenId === e.id ? ' pri' : '')} data-testid={`catalogue-${e.id}`}
      aria-pressed={chosenId === e.id} onClick={onPick}
      style={{ display: 'flex', alignItems: 'center', gap: 6, justifyContent: 'flex-start', textAlign: 'start' }}>
      <span style={swatch(e)} />
      <span style={{ display: 'flex', flexDirection: 'column', lineHeight: 1.25 }}>
        <span>{e.nameAr}{e.sizeMm ? ` · ${sizeLabel(e.sizeMm)}` : ''}</span>
        {extra ? <span style={{ fontSize: 11, opacity: 0.7 }}>{extra}</span> : null}
      </span>
    </button>
  );

  const stones = stoneEntries();
  const tiles = tileEntries();
  const styleName = (e: CatalogueEntry): string => {
    const s = TILE_STYLES.find((x) => x.id === e.style);
    return s ? s.nameAr : '';
  };

  return (
    <>
      <h3>{t.materials}</h3>
      <div className="muted" data-testid="materials-intro">{t.materialsIntro}</div>
      {(['base', 'wall'] as const).map((layer) => {
        const cur = fin[layer];
        const label = layer === 'base' ? t.baseRun : t.upperRun;
        return (
          <section key={layer} className="card finish-section" aria-labelledby={`finish-${layer}-heading`} data-testid={`materials-${layer}`}>
            <h4 id={`finish-${layer}-heading`}>{label}</h4>
            <div className="muted">{t.materialsCurrent}</div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 4 }}>
              <span data-testid={`finish-current-swatch-${layer}`} aria-label={cur.colour} style={{ width: 32, height: 32, flex: '0 0 32px', borderRadius: 7, background: cur.colour, border: '1px solid #cfc7b8' }} />
              <b data-testid={`materials-now-${layer}`}>{cur.name}</b>
            </div>
            <div className="muted" style={{ marginTop: 8 }}>{t.materialsLib}</div>
            <div className="grid2" style={{ marginTop: 4 }}>
              {/* The palette is the three finishes he starts from, not every surface's default: reading
                  Object.values(DEFAULT_FINISHES) put the worktop, the floor and the ceiling in the base-run palette
                  as unnamed colours, and React keyed them all on undefined. */}
              {FINISH_PRESETS.map((preset) => (
                <button
                  key={preset.name}
                  className={`btn${cur.name === preset.name && cur.colour.toLowerCase() === preset.colour.toLowerCase() ? ' pri' : ''}`}
                  data-testid={`preset-${layer}-${preset.name}`}
                  aria-pressed={cur.name === preset.name && cur.colour.toLowerCase() === preset.colour.toLowerCase()}
                  onClick={() => store.apply(setFinish(layer, { name: preset.name, colour: preset.colour }))}
                  style={{ display: 'flex', alignItems: 'center', gap: 6, justifyContent: 'center' }}
                >
                  <span data-testid={`preset-swatch-${layer}-${preset.name}`} aria-label={preset.colour} style={{ width: 22, height: 22, flex: '0 0 22px', borderRadius: 6, background: preset.colour, border: '1px solid #a39a89' }} />
                  {preset.name}
                </button>
              ))}
            </div>
            <div className="grid2 finish-custom">
              <label className="btn finish-picker">
                <span className="finish-picker-swatch" style={{ background: cur.colour }} aria-hidden="true" />
                <span>{t.materialsChooseColour}</span>
                <input type="color" data-testid={`materials-colour-${layer}`} value={cur.colour}
                  onChange={(e) => store.apply(setFinish(layer, { colour: e.target.value }))} />
              </label>
              <label className="finish-custom-name">
                <span>{t.materialsColourName}</span>
                <input className="inp" data-testid={`materials-name-${layer}`} value={cur.name}
                  onChange={(e) => store.apply(setFinish(layer, { name: e.target.value }))} />
              </label>
            </div>
          </section>
        );
      })}
      <div className="muted" style={{ marginTop: 8 }}>{t.materialsWorktopNote}</div>
      <MaterialsCatalogue t={t} lang={lang} store={store} />
      <AccessoriesCatalogue t={t} />

      {/* A catalogue of names, not a colour wheel: a client asks for «جلالة فص» أو «ستاتواريو 60.5×121», and the name
          is the product. The names are the market's own, read off factory and yard catalogues (docs/materials-sources.md),
          and each one is applied to the surface it is actually sold for. */}
      <section className="card" data-testid="materials-catalogue">
        <h4>{lang === 'ar' ? 'كتالوج الخامات' : 'Materials catalogue'}</h4>
        <div className="muted">{lang === 'ar'
          ? 'أسماء السوق المصري: رخام وجرانيت بالمقاسات والاستخدام، سيراميك وبورسلين بأسماء المصانع، ألوان الألومنيوم، وأنواع الضلف. اختار السطح الأول، وبعدين الخامة.'
          : 'Egyptian market names: marble and granite with uses and cuts, ceramic by factory, aluminium colours, door types. Pick the surface first, then the material.'}</div>
        <div className="grid2" style={{ marginTop: 6 }} data-testid="catalogue-target">
          {([
            ['floor', 'الأرضية', 'Floor'],
            ['splash', 'السيراميك', 'Splashback'],
            ['worktop', 'سطح العمل', 'Worktop'],
            ['door', 'الضلف', 'Doors'],
            ['alu', 'الألومنيوم', 'Aluminium'],
          ] as const).map(([k, ar, en]) => (
            <button key={k} className={'btn sm' + (catTarget === k ? ' pri' : '')} data-testid={`catalogue-target-${k}`}
              aria-pressed={catTarget === k} onClick={() => setCatTarget(k)}>{lang === 'ar' ? ar : en}</button>
          ))}
        </div>
        {chosenId && (
          <div className="muted" style={{ marginTop: 6 }} data-testid="catalogue-current">
            {lang === 'ar' ? 'المختار: ' : 'Chosen: '}
            <b>{entryById(chosenId)?.nameAr
              ?? DOOR_FINISHES.find((d) => d.id === chosenId)?.nameAr
              ?? ALUMINIUM_FINISHES.find((a) => a.id === chosenId)?.nameAr
              ?? chosenId}</b>
          </div>
        )}

        {/* The slab's cut: 2, 2.5, 3 and 4 cm, the owner's own range. It sits under the stone because the two are
            chosen together, and it is the number the sheet prints. */}
        {catTarget === 'worktop' && (
          <div style={{ marginTop: 8 }} data-testid="catalogue-thicknesses">
            <div className="muted">{lang === 'ar' ? 'سُمك الرخامة' : 'Slab thickness'}</div>
            <div className="grid2" style={{ marginTop: 4 }}>
              {STONE_THICKNESSES.map((mm) => (
                <button key={mm} className={'btn sm' + (top.thickness === mm ? ' pri' : '')} data-testid={`catalogue-thickness-${mm}`}
                  aria-pressed={top.thickness === mm} onClick={() => store.apply(setWorktopThickness(mm))}>
                  {mm / 10} {lang === 'ar' ? 'سم' : 'cm'}
                </button>
              ))}
            </div>
          </div>
        )}

        {(catTarget === 'floor' || catTarget === 'splash') && (
          <>
            {['Cleopatra', 'Lecico', 'Gawhara'].map((brand) => (
              <div key={brand} style={{ marginTop: 8 }} data-testid={`catalogue-group-${brand.toLowerCase()}`}>
                <div className="muted">{brand === 'Cleopatra' ? 'كليوباترا' : brand === 'Lecico' ? 'ليسيكو' : 'الجوهرة'}</div>
                <div className="grid2" style={{ marginTop: 4 }}>
                  {tiles.filter((e) => e.brand === brand).map((e) => row(e, () => pickTile(e), styleName(e)))}
                </div>
              </div>
            ))}
            <div style={{ marginTop: 8 }} data-testid="catalogue-group-marble-floor">
              <div className="muted">{lang === 'ar' ? 'رخام الأرضيات' : 'Marble floors'}</div>
              <div className="grid2" style={{ marginTop: 4 }}>
                {stones.filter((e) => e.use?.includes('floor') && e.kind === 'marble').map((e) => row(e, () => pickStone(e)))}
              </div>
            </div>
          </>
        )}

        {catTarget === 'worktop' && (
          <>
            {(['marble', 'granite'] as const).map((kind) => (
              <div key={kind} style={{ marginTop: 8 }} data-testid={`catalogue-group-${kind}`}>
                <div className="muted">{kind === 'marble' ? 'رخام' : 'جرانيت'}</div>
                <div className="grid2" style={{ marginTop: 4 }}>
                  {stones.filter((e) => e.kind === kind).map((e) => row(e, () => pickStone(e), useLabel([e.use?.includes('worktop') ? 'worktop' : (e.use?.[0] ?? 'floor')])))}
                </div>
              </div>
            ))}
          </>
        )}

        {catTarget === 'door' && (
          <>
            {DOOR_FAMILIES.map((fam) => (
              <div key={fam.id} style={{ marginTop: 8 }} data-testid={`door-family-${fam.id}`}>
                <div className="muted">{lang === 'ar' ? fam.nameAr : fam.nameEn}</div>
                <div className="grid2" style={{ marginTop: 4 }}>
                  {DOOR_FINISHES.filter((d) => d.family === fam.id).map((d) => (
                    <button key={d.id} className={'btn sm tall' + (fin.door.finishId === d.id ? ' pri' : '')} data-testid={`door-finish-${d.id}`}
                      aria-pressed={fin.door.finishId === d.id} onClick={() => pickDoor(d)}
                      style={{ display: 'flex', alignItems: 'center', gap: 6, justifyContent: 'flex-start', textAlign: 'start' }}>
                      <span data-testid={`door-swatch-${d.id}`} aria-label={d.colour} style={{ width: 30, height: 30, borderRadius: 6, background: d.colour, border: '1px solid #cfc7b8', flex: '0 0 30px' }} />
                      <span style={{ lineHeight: 1.25 }}>{d.nameAr}</span>
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </>
        )}

        {catTarget === 'alu' && (
          <div style={{ marginTop: 8 }} data-testid="catalogue-group-alu">
            <div className="muted">{lang === 'ar' ? 'ألوان بروفيل الألومنيوم' : 'Aluminium profile colours'}</div>
            <div className="grid2" style={{ marginTop: 4 }}>
              {ALUMINIUM_FINISHES.map((a) => (
                <button key={a.id} className={'btn sm' + (fin.glassFrame.kind === a.id ? ' pri' : '')} data-testid={`catalogue-${a.id}`}
                  aria-pressed={fin.glassFrame.kind === a.id}
                  onClick={() => store.apply(setFinishes({ glassFrame: { colour: a.colour, kind: a.id } }))}
                  style={{ display: 'flex', alignItems: 'center', gap: 6, justifyContent: 'flex-start' }}>
                  <span data-testid={`aluminium-swatch-${a.id}`} aria-label={a.colour} style={{ width: 30, height: 30, borderRadius: 6, background: a.colour, border: '1px solid #cfc7b8', flex: '0 0 30px' }} />
                  <span>{lang === 'ar' ? a.nameAr : a.nameEn}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* The factories and the sizes, so a name that is not in the list is still a name the market knows. Kept
            folded: the catalogue above is what is chosen from, this is what it is chosen against. */}
        <details style={{ marginTop: 10 }} data-testid="catalogue-brands">
          <summary className="muted">{lang === 'ar' ? 'مصانع السيراميك والمقاسات المتداولة' : 'Ceramic factories and common sizes'}</summary>
          <div className="muted" style={{ marginTop: 6 }}>{CERAMIC_BRANDS.map((b) => b.nameAr).join(' · ')}</div>
          <div className="muted" style={{ marginTop: 6 }}>
            {COMMON_TILE_SIZES.map((z) => `${z.w / 10}×${z.h / 10}`).join(' · ')}
          </div>
          <div className="muted" style={{ marginTop: 6 }}>
            {ROYAL_COLLECTIONS.map((c) => `${c.nameAr} (${c.kindAr})`).join(' · ')}
          </div>
        </details>
      </section>

      {/* Every other surface the drawing has. Without these the app exported the defaults and the client could
          not give a kitchen its own stone, floor or aluminium - the file was complete, the kitchen was not his. */}
      <section className="card" data-testid="materials-surfaces">
        <h4>{t.surfaces}</h4>
        {([
          ['worktop', t.surfWorktop],
          ['floor', t.surfFloor],
          ['backsplash', t.surfBacksplash],
          ['carcass', t.surfCarcass],
          ['door', t.surfDoor],
          ['sides', t.surfSides],
          ['ceiling', t.surfCeiling],
          ['aluminium', t.surfAluminium],
          ['glassFrame', t.surfGlassFrame],
        ] as const).map(([key, label]) => {
          const surf = fin[key];
          return (
            <div key={key} style={{ marginTop: 10 }} data-testid={`surface-${key}`}>
              <div className="muted">{label}</div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 4 }}>
                <span data-testid={`surface-current-swatch-${key}`} aria-label={surf.colour} style={{ width: 32, height: 32, flex: '0 0 32px', borderRadius: 7, background: surf.colour, border: '1px solid #cfc7b8' }} />
                <label className="btn finish-picker" style={{ flex: 1 }}>
                  <span>{t.colourLabel}</span>
                  <input type="color" data-testid={`surface-colour-${key}`} value={surf.colour}
                    onChange={(e) => store.apply(setFinishes({ [key]: key === 'worktop'
                      ? { ...surf, colour: e.target.value, material: 'custom' as const }
                      // The leaf is a named finish: a preset name owns its colour, so a hand-picked colour has to
                      // drop the name or the file would open in «بنّي» again.
                      : key === 'door'
                        ? { ...surf, name: CUSTOM_FINISH_NAME, colour: e.target.value }
                        : { ...surf, colour: e.target.value } } as Partial<Finishes>))} />
                </label>
              </div>
              {key === 'worktop' && (
                <>
                  {/* The stone first: a client picks quartz or granite before anything else about the top, and a
                      colour alone cannot say which one it is. Picking one carries its colour, its veining and its
                      gloss, because that is the whole surface, not a tint. */}
                  <div className="muted" style={{ marginTop: 8 }}>{t.worktopMaterial}</div>
                  <div className="grid2" style={{ marginTop: 4 }} data-testid="worktop-materials">
                    {WORKTOP_MATERIALS.map((m) => {
                      const on = fin.worktop.material === m.id;
                      return (
                        <button
                          key={m.id}
                          className={'btn sm' + (on ? ' pri' : '')}
                          data-testid={`worktop-material-${m.id}`}
                          aria-pressed={on}
                          style={{ display: 'flex', alignItems: 'center', gap: 6, justifyContent: 'center' }}
                          onClick={() => store.apply(setFinishes({
                            worktop: { ...fin.worktop, material: m.id, colour: m.colour, kind: m.kind, veinColour: m.veinColour, veinDensity: m.veinDensity },
                            gloss: { ...fin.gloss, worktop: m.gloss },
                          } as Partial<Finishes>))}
                        >
                          <span data-testid={`worktop-swatch-${m.id}`} aria-label={m.colour} style={{ width: 22, height: 22, flex: '0 0 22px', borderRadius: 6, background: m.colour, border: '1px solid #cfc7b8' }} />
                          {lang === 'ar' ? m.name : m.nameEn}
                        </button>
                      );
                    })}
                  </div>
                  <div className="grid2" style={{ marginTop: 6 }}>
                    <button className={'btn sm' + (fin.worktop.kind === 'veined' ? ' pri' : '')} data-testid="worktop-veined"
                      onClick={() => store.apply(setFinishes({ worktop: { ...fin.worktop, kind: 'veined' } }))}>{t.veined}</button>
                    <button className={'btn sm' + (fin.worktop.kind === 'plain' ? ' pri' : '')} data-testid="worktop-plain"
                      onClick={() => store.apply(setFinishes({ worktop: { ...fin.worktop, kind: 'plain' } }))}>{t.plainStone}</button>
                  </div>
                  {fin.worktop.kind === 'veined' && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 6 }}>
                      <span className="muted">{t.veinedColour}</span>
                      <input type="color" data-testid="worktop-vein-colour" value={fin.worktop.veinColour}
                        onChange={(e) => store.apply(setFinishes({ worktop: { ...fin.worktop, veinColour: e.target.value } }))} />
                      <span className="muted">{t.veinDensity}</span>
                      <input className="inp" style={{ width: 70 }} type="number" min={0} max={1} step={0.05}
                        data-testid="worktop-vein-density" value={fin.worktop.veinDensity}
                        onChange={(e) => store.apply(setFinishes({ worktop: { ...fin.worktop, veinDensity: Number(e.target.value) } }))} />
                    </div>
                  )}
                </>
              )}
              {key === 'floor' && (
                <div className="grid2" style={{ marginTop: 6 }}>
                  <button className={'btn sm' + (fin.floor.kind === 'tile' ? ' pri' : '')} data-testid="floor-tile"
                    onClick={() => store.apply(setFinishes({ floor: { ...fin.floor, kind: 'tile' } }))}>{t.tileFloor}</button>
                  <button className={'btn sm' + (fin.floor.kind === 'plain' ? ' pri' : '')} data-testid="floor-plain"
                    onClick={() => store.apply(setFinishes({ floor: { ...fin.floor, kind: 'plain' } }))}>{t.plainFloor}</button>
                  <label className="finish-custom-name">
                    <span>{t.tileMm}</span>
                    <input className="inp" type="number" min={100} step={50} data-testid="floor-tile-mm" value={fin.floor.tileMm}
                      onChange={(e) => store.apply(setFinishes({ floor: { ...fin.floor, tileMm: Number(e.target.value) } }))} />
                  </label>
                  {/* The joint is the other half of a tiled floor: 2, 3 and 5 mm are what is sold, and a wide joint
                      reads as a different floor at the same tile size. */}
                  {fin.floor.kind === 'tile' && (
                    <div className="grid2" style={{ marginTop: 6 }} data-testid="floor-joints">
                      {JOINT_SIZES.map((j) => (
                        <button key={j} className={'btn sm' + (fin.floor.jointMm === j ? ' pri' : '')} data-testid={`floor-joint-${j}`}
                          aria-pressed={fin.floor.jointMm === j}
                          onClick={() => store.apply(setFinishes({ floor: { ...fin.floor, jointMm: j } }))}>{j} {lang === 'ar' ? 'مم' : 'mm'}</button>
                      ))}
                    </div>
                  )}
                </div>
              )}
              {key === 'backsplash' && (
                <>
                  {/* Tiles, one plain colour, or the wall itself — and if tiles, which tile: the same colour at
                      60x30 and at 30x90 is two different kitchens, and the three sizes here are the three that are
                      actually sold. */}
                  <div className="grid2" style={{ marginTop: 6 }} data-testid="backsplash-kinds">
                    {([['tile', t.surfTile], ['plain', t.plainStone], ['wall', t.sameAsWall]] as const).map(([k, label]) => (
                      <button key={k} className={'btn sm' + (fin.backsplash.kind === k ? ' pri' : '')} data-testid={`backsplash-${k}`}
                        aria-pressed={fin.backsplash.kind === k}
                        onClick={() => store.apply(setFinishes({ backsplash: { ...fin.backsplash, kind: k, tile: fin.backsplash.tile ?? '600x300' } }))}>{label}</button>
                    ))}
                  </div>
                  {fin.backsplash.kind === 'tile' && (
                    <div className="grid2" style={{ marginTop: 6 }} data-testid="backsplash-sizes">
                      {TILE_SIZES.map((z) => {
                        const on = (fin.backsplash.tile ?? '600x300') === z.id;
                        return (
                          <button key={z.id} className={'btn sm' + (on ? ' pri' : '')} data-testid={`backsplash-tile-${z.id}`}
                            aria-pressed={on}
                            onClick={() => store.apply(setFinishes({ backsplash: { ...fin.backsplash, kind: 'tile', tile: z.id } }))}>
                            {lang === 'ar' ? z.name : z.nameEn}
                          </button>
                        );
                      })}
                    </div>
                  )}
                  {fin.backsplash.kind === 'tile' && (
                    <div className="grid2" style={{ marginTop: 6 }} data-testid="backsplash-joints">
                      {JOINT_SIZES.map((j) => (
                        <button key={j} className={'btn sm' + ((fin.backsplash.jointMm ?? 3) === j ? ' pri' : '')} data-testid={`backsplash-joint-${j}`}
                          aria-pressed={(fin.backsplash.jointMm ?? 3) === j}
                          onClick={() => store.apply(setFinishes({ backsplash: { ...fin.backsplash, jointMm: j } }))}>{j} {lang === 'ar' ? 'مم' : 'mm'}</button>
                      ))}
                    </div>
                  )}
                  {fin.backsplash.kind === 'tile' && (
                    <>
                      {/* The strip over the top edge: 8, 10 or 12 mm, and the two finishes an install offers. */}
                      <div className="grid2" style={{ marginTop: 6 }} data-testid="backsplash-trim-sizes">
                        {TRIM_SIZES.map((v) => (
                          <button key={v} className={'btn sm' + ((fin.backsplash.trimMm ?? 12) === v ? ' pri' : '')} data-testid={`backsplash-trim-${v}`}
                            aria-pressed={(fin.backsplash.trimMm ?? 12) === v}
                            onClick={() => store.apply(setFinishes({ backsplash: { ...fin.backsplash, trimMm: v } }))}>{v} {lang === 'ar' ? 'مم' : 'mm'}</button>
                        ))}
                      </div>
                      <div className="grid2" style={{ marginTop: 6 }} data-testid="backsplash-trim-colours">
                        {(['aluminium', 'white'] as const).map((c) => {
                          const colour = c === 'white' ? '#F1F1ED' : '#B9BEC2';
                          const on = (fin.backsplash.trimColour ?? 'aluminium') === c;
                          return (
                            <button key={c} className={'btn sm' + (on ? ' pri' : '')} data-testid={`backsplash-trim-${c}`}
                              aria-pressed={on} onClick={() => store.apply(setFinishes({ backsplash: { ...fin.backsplash, trimColour: c } }))}>
                              <span data-testid={`backsplash-trim-swatch-${c}`} aria-label={colour}
                                style={{ display: 'inline-block', verticalAlign: 'middle', width: 24, height: 24, borderRadius: 5, background: colour, border: '1px solid #9b9488', marginInlineEnd: 6 }} />
                              {c === 'white' ? (lang === 'ar' ? 'أبيض' : 'White') : (lang === 'ar' ? 'ألومنيوم' : 'Aluminium')}
                            </button>
                          );
                        })}
                      </div>
                    </>
                  )}
                </>
              )}
            </div>
          );
        })}

        <div style={{ marginTop: 12 }} data-testid="surface-appliance">
          <div className="muted">{t.surfAppliance}</div>
          <div className="grid2" style={{ marginTop: 4 }}>
            {([['steel_light', t.appSteelLight], ['steel_dark', t.appSteelDark], ['black', t.appBlack], ['white', t.appWhite]] as const).map(([fam, label]) => (
              <button key={fam} className={'btn sm' + (fin.appliance.family === fam ? ' pri' : '')} data-testid={`appliance-${fam}`}
                onClick={() => store.apply(setFinishes({ appliance: { family: fam } }))}>{label}</button>
            ))}
          </div>
        </div>

        <div style={{ marginTop: 12 }} data-testid="surface-gloss">
          <div className="muted">{t.surfGloss}</div>
          {(['fronts', 'worktop', 'floor', 'wall'] as const).map((k) => (
            <div key={k} style={{ display: 'flex', gap: 6, marginTop: 4, alignItems: 'center' }}>
              <span className="muted" style={{ width: 70 }}>{k === 'fronts' ? t.baseRun : k === 'worktop' ? t.surfWorktop : k === 'floor' ? t.surfFloor : t.walls}</span>
              {(['matt', 'satin', 'gloss'] as const).map((g) => (
                <button key={g} className={'btn sm' + (fin.gloss[k] === g ? ' pri' : '')} data-testid={`gloss-${k}-${g}`}
                  onClick={() => store.apply(setFinishes({ gloss: { ...fin.gloss, [k]: g } }))}>{g === 'matt' ? t.glossMatt : g === 'satin' ? t.glossSatin : t.glossGloss}</button>
              ))}
            </div>
          ))}
        </div>
      </section>
    </>
  );
}

/* ---------------- sheets ---------------- */
function Sheet({ onClose, children }: { onClose: () => void; children: React.ReactNode }) {
  return <div className="sheetbg" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}><div className="sheetbox">{children}</div></div>;
}
function ProjectsSheet({ store, t }: { store: Store; t: Strings }) {
  const cur = store.history.present.id;
  const [newName, setNewName] = useState('');
  const [armedKey, confirmTap] = useConfirm();
  return (
    <Sheet onClose={() => store.setUi({ sheet: null })}>
      <h3>{t.projects}</h3>
      {store.projects.map((m) => (
        <div key={m.id} className={'card' + (m.id === cur ? ' sel' : '')}>
          <div className="cardh"><span><BidiName text={m.id === cur ? store.history.present.name : m.name} /></span></div>
          <div className="grid3">
            <button className="btn sm pri" onClick={() => void store.openById(m.id)}>{t.open}</button>
            <button className="btn sm" disabled={m.id !== cur} onClick={() => { const n = prompt(t.rename, store.history.present.name); if (n) store.apply(renameProject(n)); }}>{t.rename}</button>
            <button className="btn sm" data-testid="client-btn" disabled={m.id !== cur} onClick={() => { const c = prompt(t.client, store.history.present.client ?? ''); if (c !== null) store.apply(setClient(c)); }}>{t.client}</button>
            <button className="btn sm red" onClick={() => { if (!confirmTap('del-prj-' + m.id)) return; void store.remove(m.id); }}>{armedKey === 'del-prj-' + m.id ? t.confirmDelete : t.delete}</button>
          </div>
        </div>
      ))}
      <div className="muted" style={{ marginTop: 10, textAlign: 'center' }} data-testid="build-stamp">{t.build} {typeof __BUILD__ === 'string' ? __BUILD__ : ''}</div>
      <label className="f">{t.newProject}
        <input className="txt" data-testid="new-project-name" value={newName} placeholder={t.newProjectPlaceholder}
          onChange={(e) => setNewName(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') (e.target as HTMLInputElement).blur(); }} />
      </label>
      <div className="grid2">
        <button className="btn pri" data-testid="new-project" onClick={() => {
          const n = newName.trim() || t.newProjectDefault;
          setNewName('');
          void store.newBlank(n).catch((e) => store.setUi({ message: String(e) }));
        }}>{t.newProject}</button>
        <button className="btn" onClick={() => void store.duplicate()}>{t.duplicate}</button>
        <button className="btn" data-testid="load-sample" onClick={() => { const s = sampleKitchen(); void store.openProject({ ...s, id: 'prj_' + Math.random().toString(36).slice(2, 10) }); }}>{t.sample}</button>
        <label className="btn" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{t.importFile}
          <input type="file" accept=".json,application/json" hidden data-testid="import-file" onChange={async (e) => {
            const f = e.target.files?.[0]; if (!f) return;
            try { await store.importText(await f.text()); } catch (err) { store.setUi({ message: err instanceof Error ? err.message : String(err) }); }
          }} />
        </label>
      </div>
    </Sheet>
  );
}
function IssuesSheet({ store, p, t }: { store: Store; p: Project; t: Strings }) {
  const issues = checkProject(p);
  return (
    <Sheet onClose={() => store.setUi({ sheet: null })}>
      <h3>{t.issues} ({issues.length})</h3>
      {issues.length === 0 && <div className="muted">{t.noIssues}</div>}
      {issues.map((i, k) => (
        <div key={k} className={'card bad'} data-testid="issue" onClick={() => store.setUi({ selUnit: i.unitIds[0] ?? null, selOpening: null, selWall: null, tab: 'units', sheet: null })}>
          <span style={{ color: i.severity === 'error' ? '#b42318' : '#b54708' }}>{i.severity === 'error' ? '⛔' : '⚠'} </span>
          {formatIssue(i, store.ui.lang)}
          {i.code === 'RUN_REMAINDER' && (
            // A filler is workshop practice, not a design decision, and it changes no unit's width. The button takes
            // the number the check already computed and closes the run with it.
            <button
              data-testid="add-filler"
              style={{ marginInlineStart: 8 }}
              onClick={(e) => {
                e.stopPropagation();
                const d = i.data as { wall: number; layer: 'floor' | 'wall'; free: number };
                store.apply(addRunFiller(d.wall, d.layer, `filler-${d.wall}-${Math.round(d.free)}`));
              }}
            >حشوة {Math.round((i.data as { free: number }).free)} مم</button>
          )}
        </div>
      ))}
    </Sheet>
  );
}

/**
 * The one-time notice on first launch. It says where the work lives and how it can be lost - clearing the app data
 * takes it - and points at the backup button. Dismissed once, then never again; the fact it carries stays true.
 */
function FirstRunNotice({ t }: { t: Strings }) {
  const KEY = 'kcad-notice-1';
  const [open, setOpen] = useState(() => {
    try { return !localStorage.getItem(KEY); } catch { return true; }
  });
  if (!open) return null;
  return (
    <div className="sheetbg" data-testid="first-run-notice">
      <div className="sheetbox">
        <h3>{t.noticeTitle}</h3>
        <p>{t.noticeBody}</p>
        <button className="btn pri" data-testid="notice-ok" onClick={() => { try { localStorage.setItem(KEY, '1'); } catch { /* private mode */ } setOpen(false); }}>{t.noticeOk}</button>
      </div>
    </div>
  );
}

/* ---------------- app ---------------- */
export function App({ store }: { store: Store }) {
  // «إصلاح» takes him to the field, not only to the tab: the control the rule names is scrolled into view and ringed for
  // a few seconds, so the thing to change is under his thumb instead of somewhere on the page.
  const focusField = store.ui.focusField;
  useEffect(() => {
    if (!focusField) return;
    const t = setTimeout(() => {
      const el = document.querySelector<HTMLElement>(`[data-testid="${focusField}"]`);
      if (!el) return;
      el.scrollIntoView({ block: 'center', behavior: 'smooth' });
      const prev = el.style.outline;
      el.style.outline = '3px solid #b91c1c';
      el.style.outlineOffset = '2px';
      setTimeout(() => { el.style.outline = prev; el.style.outlineOffset = ''; }, 3200);
    }, 120);
    return () => clearTimeout(t);
  }, [focusField]);

  // The camera controls fold away so the 3D drawing can take the whole screen.
  const [panelClosed, setPanelClosed] = useState(false);
  /**
   * The sheet under 900 px: closed, so the drawing gets the whole screen; a button brings it up, and dragging its grip
   * down puts it away. On a 720 px phone the panel was taking 56% of the screen and the plan was drawn into the rest.
   */
  const [sheetOpen, setSheetOpen] = useState(false);
  const sheetDrag = useRef<{ y: number; moved: boolean } | null>(null);
  // Drawing wants the drawing. The panel sheet covers the plan from the foot of the phone, and the wall keypad lands
  // in the same place: the moment he starts a room, the panel goes away so every tap he makes lands on paper.
  const drawingRoom = store.ui.drawRoom !== null;
  useEffect(() => { if (drawingRoom) setSheetOpen(false); }, [drawingRoom]);
  // The diagnostics sheet: what this phone actually costs to draw the kitchen. It is not a feature he reads numbers
  // off - it is a string he copies and sends, so every number here has to be measured on his own GPU or left out.
  const [diag, setDiag] = useState<string | null>(null);
  const [diagCopied, setDiagCopied] = useState(false);
  const diagHold = useRef<number | null>(null);
  // The elevations tab can take the plan's half of the screen for the drawing. Phone only: on a wide screen the
  // stage already shows all four walls.
  const [elevBig, setElevBig] = useState(false);
  useStore(store);
  const [fitSignal, setFit] = useState(0);
  // The ceiling starts off in «زاوية», which is the view the app opens in: switched on there it is a slab across
  // the top of the frame, and what he sees must not change without his word. The switch works in every preset; it
  // is only unavailable in «من فوق», where the button says so.
  const [view3d, setView3d] = useState<View3d>(// The tab opens on the view that shows the whole kitchen. It opened at eye level, and from inside a 3 m room a
  // 64 degree lens shows a third of the run: he opened the tab on a close crop and called the render bad.
  // The ceiling was off by default, so no ceiling spot was in any picture and the room was lit from a surface that
  // was not drawn. On, and it comes off by itself for a camera at or above the ceiling (`ceilingVisible`).
  // The tab opens on the ROOM, not from inside it. `corner` stands at eye height in a corner of the room, which on a
  // phone is a close crop of two walls: measured here, the camera opened at (1.92, 1.95, 3.25) in a 4.1 x 3.6 x 2.7
  // room - inside the room - and the first thing he saw was a blank white corner. `paper` stands outside the room's
  // own box and fits it, which is the axonometric overview he pointed at as the right one.
  // The ceiling: OFF by default in the technical view. «السقف مقفول افتراضي في العرض الهندسي» — the drawing is read
  // from above, and a slab over it is a lid on the picture. It comes back on with the lit view, which is where the
  // slab was turned on in the first place (a room lit from a surface nobody can see reads as an open box).
  DEFAULT_VIEW_3D);
  /** The picked unit's size as the 3D view draws it, so the panel and the picture agree. */
  const [selSize, setSelSize] = useState<{ w: number; d: number; h: number } | null>(null);
  /**
   * The plan's own width-over-height, as the drawing measures it. On a phone the stage filled the column, so a 4.1x3.6 m
   * kitchen that is wider than tall was drawn across the top of a 1459 px strip and left ~800 px of white under it. The
   * stage takes the drawing's shape instead: the strip ends where the drawing ends, and the space below is the sheet's.
   */
  const [planAspect, setPlanAspect] = useState<number | null>(null);
  const wide = useWide();
  const p = store.project;
  const sel = p.units.find((u) => u.id === store.ui.selUnit) ?? null;
  /** The picked unit's card starts open and stays as he left it: it is the numbers he just tapped the cabinet for. */
  const [cardOpen, setCardOpen] = useState(false);
  /** The plan's zoom, driven from the band: the buttons are outside the drawing's box. */
  const zoomApi = useRef<{ zoom: (f: number) => void } | null>(null);
  const lang = store.ui.lang;
  const t = strings(lang);
  const issues = checkProject(p);
  /**
   * The band under the drawing: which wall, which cabinet, and the two things he does most. The labels follow the
   * app's language, and the numbers come from the unit itself - a corner has legs, not one width.
   */
  const bandL =
    lang === 'ar'
      ? { w: 'عرض', d: 'عمق', h: 'ارتفاع', e: 'عن الأرض', legA: 'ضلع أ', legB: 'ضلع ب', dA: 'عمق أ', dB: 'عمق ب', along: 'من أول الحيطة', add: '+ وحدة', elev: 'الواجهة' }
      : { w: 'Width', d: 'Depth', h: 'Height', e: 'Above floor', legA: 'Leg A', legB: 'Leg B', dA: 'Depth A', dB: 'Depth B', along: 'From wall start', add: '+ Unit', elev: 'Elevation' };
  /** The three numbers the band's summary line carries: a corner is legs, everything else is width and depth. */
  const selTriple: number[] = !sel ? [] : sel.shape === 'corner' ? [sel.legA, sel.legB, sel.height] : [sel.width, sel.depth, sel.height];
  const selDims: Array<[string, number]> = !sel
    ? []
    : sel.shape === 'corner'
      ? [[bandL.legA, sel.legA], [bandL.legB, sel.legB], [bandL.dA, sel.depthA], [bandL.dB, sel.depthB], [bandL.h, sel.height]]
      : sel.shape === 'straight'
        ? [[bandL.w, sel.width], [bandL.d, sel.depth], [bandL.h, sel.height], [bandL.along, sel.along], [bandL.e, sel.elevation]]
        : [[bandL.w, sel.width], [bandL.d, sel.depth], [bandL.h, sel.height], [bandL.e, sel.elevation]];
  /**
   * Quick add: one base cabinet on the wall the band has picked, through the same door the catalogue uses - so a full
   * wall refuses with the same sentence, and the unit that is in the way is the one the message names.
   */
  const quickAdd = () => {
    const wall = store.ui.selWall ?? store.ui.wall;
    const item = CATALOGUE.find((c) => c.key === 'base')!;
    const made = newUnitOr(p, 'base', wall, lang === 'ar' ? item.ar : item.en);
    if (!made.unit) {
      const { message } = refusalOf(made.refusal, t);
      store.setUi({ message, tab: 'units', wall });
      return;
    }
    store.apply(addUnit(made.unit));
    store.setUi({ selUnit: made.unit.id, selOpening: null, selWall: null, message: '', tab: 'room' });
  };
  /**
   * The engineering frame for the sheet, drawn by the app's own 3D view in technical mode for this export.
   *
   * A detached render of the same component came back white — with the canvas outside the page the camera never
   * lands on the room — so the export shows the 3D tab for a couple of seconds and takes the frame the view itself
   * captured. Two seconds slower, and the page carries the drawing the app can actually make.
   */
  // The 360 picture is a picture for the client, so it is taken from the lit render and not from the drawing: the
  // drawing is a working view, and a client who is sent a flat line drawing has been sent a sketch. The view is put
  // into the coloured, lit, whole-room preset for the length of the shot and put back afterwards, exactly as the
  // sheet's own page does - that page is the only other place this app renders for someone else.
  const equirectNow = async (width = 2048): Promise<{ dataUrl: string; width: number; height: number } | null> => {
    const prevTab = store.ui.tab;
    const prevView = view3d;
    store.setUi({ tab: '3d' });
    // `paper` is the preset that cuts the near wall away - a working view, so the plan can be read from outside. A 360
    // is taken from inside a closed room, so the shot asks for a preset that cuts nothing and the coloured render.
    setView3d((v) => ({ ...v, technical: false, flat: false, preset: 'corner' }));
    // Two frames and a settle: the view rebuilds its materials when the mode changes, and a cube taken before that
    // build is the drawing's white boxes in a lit frame.
    await new Promise<void>((resolve) => {
      let n = 0;
      const tick = (): void => { n += 1; if (n >= 3) resolve(); else requestAnimationFrame(tick); };
      requestAnimationFrame(tick);
    });
    await new Promise((r) => setTimeout(r, 900));
    const api = (window as unknown as { __three?: { equirect?: (w: number) => { dataUrl: string; width: number; height: number } | null } }).__three;
    const out = api?.equirect?.(width) ?? null;
    store.setUi({ tab: prevTab });
    setView3d(prevView);
    return out;
  };

  const paperShotNow = async (): Promise<{ dataUrl: string; width: number; height: number } | null> => {
    const before = lastPaperShot();
    const prevTab = store.ui.tab;
    const prevView = view3d;
    store.setUi({ tab: '3d' });
    // The page is of the ROOM, not of whatever the phone happened to be looking at: the `paper` preset stands back
    // from the room's own box and fits it, which is the only way the whole kitchen lands inside a 4:3 page. The
    // default view is framed for a tall phone screen, and captured at 4:3 it put the kitchen in the bottom corner
    // with the floor cut off - measured, seen, and the reason this line exists.
    //
    // And it is the COLOURED perspective, not the technical line drawing: `technical: true` here printed a wireframe
    // of white lines on white - no wood, no floor, no light - on the client's page. The engineering page is a picture
    // of the kitchen he designed, which is what «الـ3D يبقى صورة مش سكتش» asks for in the first place.
    // The page is the COLOURED render, and it is the one place the lit path still runs: the tab itself has only the
    // drawing and the flat colouring, so the export asks for this mode explicitly instead of inheriting whatever the
    // tab happened to be in. `flat: false` is what makes the page the same picture whether he exported from the
    // drawing or from the colouring.
    setView3d((v) => ({ ...v, technical: false, flat: false, preset: 'paper' }));
    // The live view captures a paper frame only while this is on: the readback is a 3200x2400 image, not a thing to
    // do on every frame of a kitchen he is turning.
    setPaperCapture(true);
    const framesAt = paperFrameCount();
    const shot = await new Promise<{ dataUrl: string; width: number; height: number } | null>((resolve) => {
      const t0 = Date.now();
      const tick = (): void => {
        const now = lastPaperShot();
        // Two things are waited for, and neither is a stopwatch: the view has to have DRAWN since this capture began
        // (a freshly mounted 3D view spends seconds building its scene, and its first frame is an empty room), and the
        // frame has to be a different one from the one already held. The old 11-second cap was shorter than that
        // scene build on software WebGL, so a good frame arrived after the answer had already been «no frame».
        const drew = paperFrameCount() - framesAt >= 2;
        if (drew && now && now !== before) { resolve(now); return; }
        if (Date.now() - t0 > 60000) { resolve(null); return; }
        setTimeout(tick, 150);
      };
      setTimeout(tick, 400);
    });
    setPaperCapture(false);
    setView3d(prevView);
    store.setUi({ tab: prevTab });
    return shot;
  };
  // A file that fails to save or share shows up on the app's error line. Swallowing it left him with a backup he
  // believed he had and a file that was never written.
  useEffect(() => {
    onFileError((message) => store.setUi({ message }));
    return () => onFileError((m) => { console.warn(m); });
  }, [store]);
  // Dev-only handle: a browser session renders the sheet's engineering frame from the project on screen, which is
  // how the export path is measured without ever opening the 3D tab.
  useEffect(() => {
    // The hook measures the path the export actually takes: the live canvas. It used to call the detached mount,
    // which is the path that took the tab down on the second capture - measuring a path nobody ships is how that
    // went unnoticed.
    if (import.meta.env?.DEV) (window as unknown as { __paperShotNow?: () => Promise<unknown> }).__paperShotNow = () => paperShotNow();
    // Dev-only: the same decision the export makes, so «does the second export pay for a render again» is a
    // measurement and not an opinion.
    if (import.meta.env?.DEV) {
      (window as unknown as { __exportFrame?: () => Promise<unknown> }).__exportFrame = () =>
        paperFrameFor(p, () => paperShotNow(), lastPaperShot, lastPaperShotSig);
      // Dev-only: the meshes that were in the picture, taken in the same render tick as the readback.
      (window as unknown as { __sceneList?: () => unknown }).__sceneList = () => lastSceneListing();
    }
    // Dev-only: what the header line costs. The same sheet is built twice, once with the line and once without, and
    // the page frames are compared. A scale that moves is a drawing the workshop would measure wrong.
    if (import.meta.env?.DEV) {
      // Dev-only: the wall page as the sheet builds it, so a layout question can be read in the SVG instead of guessed
      // at from a picture.
      (window as unknown as { __wallPage?: (w: number) => Promise<unknown> }).__wallPage = async (w) => {
        const { elevationSvg } = await import('../render2d/elevationSvg');
        const { fitPage } = await import('../export/sheet');
        const { wallLabel } = await import('../core/wallLabel');
        const keyOut: Array<[string, string]> = [];
        const svg = elevationSvg(p, w, { fontScale: 2, keyBand: 'none', keyOut });
        // `raw` is the elevation before the page crops it: the crop has to be read off the drawing's own geometry, and
        // a measurement of the cropped page can never see what the crop removed.
        return { key: keyOut, raw: svg, page: await fitPage(svg, wallLabel(p, w), 8, keyOut) };
      };
      (window as unknown as { __headerCost?: (h: string | null) => Promise<unknown> }).__headerCost = async (h) => {
        lastPageFrames.length = 0;
        // The same overrides the export button passes. A hook that measures the sheet with different arguments is
        // measuring a sheet nobody ships: this one exported with no `overriddenRules`, so every page came back without
        // the «صُدِّر بقاعدة متجاوزة» mark the button prints - and the run read that as the mark being broken (build
        // desk, 1 Jan). A harness is only evidence when it calls what the button calls.
        // No overrides here on purpose: a hook that passes them is a hook that decides for the owner. It measures the
        // sheet the button produces, and the button asks first; a project with a blocking rule and no recorded
        // override refuses to export, and this hook has to see that refusal like any other caller.
        const bytes = await sheetPdf(p, null, h, {});
        let bin = '';
        for (let i = 0; i < bytes.length; i += 8192) bin += String.fromCharCode(...bytes.subarray(i, i + 8192));
        return { frames: lastPageFrames.map((f) => ({ scale: f.scale, barMm: f.barMm, xMm: f.xMm, yMm: f.yMm, inkWmm: f.inkWmm })), pdf: btoa(bin) };
      };
    }
  }, [p]);
  const tabs: Array<[Tab, string]> = [['room', t.room], ['units', t.units], ['elev', t.elev], ['materials', t.materials], ['3d', t.threeD], ['export', t.export]];
  const mA = store.ui.measure.a, mB = store.ui.measure.b;
  const tape = mA && mB ? measure(mA, mB) : null;
  const save = store.saveState === 'saved' ? t.saved : store.saveState === 'saving' ? t.saving : store.saveState === 'error' ? t.saveErr : '';
  return (
    <div className={"app" + (panelClosed ? ' panel-closed' : '') + (sheetOpen && !wide ? ' sheet-open' : '') + (elevBig && store.ui.tab === 'elev' ? ' elev-big' : '')} dir={lang === 'ar' ? 'rtl' : 'ltr'} lang={lang}>
      <div className="brandbar" data-testid="brandbar">
        <img src="./logo-64.png" alt="" width={20} height={20} />
        <b>{APP_NAME}</b>
        <span
          className="brandv"
          data-testid="brand-version"
          onPointerDown={() => {
            if (diagHold.current !== null) window.clearTimeout(diagHold.current);
            diagHold.current = window.setTimeout(() => { diagHold.current = null; setDiag(diagReport()); setDiagCopied(false); }, 800);
          }}
          onPointerUp={() => { if (diagHold.current !== null) { window.clearTimeout(diagHold.current); diagHold.current = null; } }}
          onPointerLeave={() => { if (diagHold.current !== null) { window.clearTimeout(diagHold.current); diagHold.current = null; } }}
        >{typeof __BUILD__ === 'string' ? __BUILD__ : ''}</span>
      </div>
      {diag !== null && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,.55)', zIndex: 9999, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16 }} data-testid="diag">
          <div style={{ background: '#fff', color: '#111', borderRadius: 12, padding: 14, maxWidth: 520, width: '100%', maxHeight: '80vh', overflow: 'auto', direction: 'ltr', textAlign: 'left' }}>
            <pre style={{ margin: 0, fontSize: 12, whiteSpace: 'pre-wrap', wordBreak: 'break-word' }} data-testid="diag-text">{diag}</pre>
            <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
              <button
                className="btn"
                data-testid="diag-copy"
                onClick={() => {
                  const done = () => setDiagCopied(true);
                  const fail = () => setDiagCopied(false);
                  try { void navigator.clipboard.writeText(diag).then(done).catch(fail); } catch { fail(); }
                }}
              >{diagCopied ? 'اتنسخ ✓' : 'انسخ'}</button>
              <button className="btn" data-testid="diag-close" onClick={() => setDiag(null)}>إغلاق</button>
            </div>
          </div>
        </div>
      )}
      <header>
        <button className="hbtn name" data-testid="projects-btn" onClick={() => store.setUi({ sheet: 'projects' })}><BidiName text={p.name} /> ▾</button>
        <span className="save">{save}</span>
        <button className="hbtn" data-testid="undo" disabled={!store.history.canUndo} onClick={() => store.undo()} aria-label={t.undo}>↩</button>
        <button className="hbtn" data-testid="redo" disabled={!store.history.canRedo} onClick={() => store.redo()} aria-label={t.redo}>↪</button>
        <button className="hbtn" onClick={() => void store.setLang(lang === 'ar' ? 'en' : 'ar')}>{t.lang}</button>
      </header>
      <section
        className={'stage' + (wide && store.ui.tab === 'elev' ? ' elev-mode' : '') + (store.ui.tab === '3d' ? ' three-mode' : '') + (store.ui.tab === 'room' ? ' has-band' : '')}
      >
        {store.ui.tab === '3d'
          ? <ThreeView project={p} selected={store.ui.selUnit} onSelect={(id) => store.setUi({ selUnit: id, selOpening: null })} showCeiling={view3d.ceiling} showWalls={view3d.walls} technical={view3d.technical} flat={view3d.flat} swing={view3d.swing} transparent={view3d.transparent} preset={view3d.preset} presetSignal={view3d.signal} measure={tape} onSize={setSelSize} />
          : wide && store.ui.tab === 'elev'
            ? <ElevationsStage p={p} t={t} />
            : <PlanView store={store} project={p} fitSignal={fitSignal} onAspect={setPlanAspect} zoomApi={(a) => { zoomApi.current = a; }} />}
        {!(wide && store.ui.tab === 'elev') && (
          <button
            className="fitbtn"
            // «ملاءمة» reframed the plan and did nothing in the 3D tab, where the camera is the thing that needs
            // fitting. It now reframes whichever view is on screen.
            onClick={() => (store.ui.tab === '3d' ? setView3d({ ...view3d, signal: view3d.signal + 1 }) : setFit((n) => n + 1))}
          >{t.fit}</button>
        )}
        {wide && store.ui.tab === '3d' && (
          <button
            className="fitbtn"
            style={{ left: 'auto', right: 8, insetInlineStart: 'auto', insetInlineEnd: 'auto' }}
            data-testid="panel-column-toggle"
            onClick={() => setPanelClosed((v: boolean) => !v)}
          >{panelClosed ? '☰' : '⌄'}</button>
        )}
        {!wide && !sheetOpen && (
          // The phone's way in. It is NOT drawn while the sheet is open: it is `position: fixed` at the foot of the
          // stage, so an open sheet scrolls its own controls underneath it - measured at 360x800, «إغلاق» covered
          // 48x36 px of «أخضر زيتي» and 48x38 px of «خشب فاتح», and a touch on the middle of a colour closed the
          // panel instead of picking it. An open sheet closes from its own header («إغلاق» at the top edge) and from
          // the grip; a floating button over content is a button that eats the content's taps.
          <button
            className="sheetbtn"
            data-testid="panel-toggle"
            aria-expanded={sheetOpen}
            onClick={() => setSheetOpen((v: boolean) => !v)}
          >{t.openPanel}</button>
        )}
        {/* The band under the drawing is the drawing's own shape, not a fault: a 4100x3600 room on a 720x1461 stage
            fits at 662x612 and the rest is paper. It holds what he asks next - which wall, which cabinet, and the three
            things he does most - instead of grey space. */}
        <button className={'issuebtn' + (issues.length ? ' has' : '')} data-testid="issues-btn" onClick={() => store.setUi({ sheet: 'issues' })}>
          {issues.length ? `⚠ ${arCount(issues.length, { one: t.issueOne, two: t.issueTwo, few: t.issues })}` : `✓ ${t.issuesOk}`}
        </button>
      </section>
        {store.ui.tab === 'room' && (
          <div className="plan-info" data-testid="plan-info">
            {wallFrames(p.room).map((f) => (
              <button
                key={f.index}
                className={'pi-chip' + (store.ui.selWall === f.index ? ' on' : '')}
                data-testid={`wall-chip-${f.index}`}
                onClick={() => store.setUi({ selWall: store.ui.selWall === f.index ? null : f.index, selUnit: null, selOpening: null })}
              >
                <b>{wallLabel(p, f.index)}</b>
                <span>{fmtMm(f.length)}</span>
              </button>
            ))}
            {/* One line for the picked cabinet, in the band where his thumb already is: the numbers he is editing
                stay on screen while the panel that holds the fields is closed. The details are one tap away. */}
            {sel && (
              <button className="pi-chip pi-sel" data-testid="unit-summary" onClick={() => setSheetOpen(true)}>
                <b>{sel.name}</b>
                <span>{selTriple.map((v) => fmtMm(v)).join('×')}</span>
              </button>
            )}
            <button className="pi-btn pri" data-testid="quick-fit" onClick={() => setFit((n) => n + 1)}>{t.fit}</button>
            {/* The zoom and the tape live in the band with the rest: inside the drawing's box they covered a line he reads. */}
            <button
              className={'pi-btn' + (store.ui.measure.on ? ' pri' : '')}
              data-testid="measure-toggle"
              aria-label="measure"
              onClick={() => store.setUi({ measure: { on: !store.ui.measure.on, a: null, b: null } })}
            >متر</button>
            <button className="pi-btn" aria-label="zoom in" onClick={() => zoomApi.current?.zoom(0.7)}>＋</button>
            <button className="pi-btn" aria-label="zoom out" onClick={() => zoomApi.current?.zoom(1.4)}>－</button>
            <button className="pi-btn" data-testid="quick-add" onClick={quickAdd}>{bandL.add}</button>
            <button className="pi-btn" data-testid="quick-elev" onClick={() => store.setUi({ tab: 'elev' })}>{bandL.elev}</button>
          </div>
        )}
      <main className={'panel' + (sel ? ' has-card' : '')}>
        {!wide && sheetOpen && (
          <button className="sheetclose" data-testid="sheet-close" onClick={() => setSheetOpen(false)}>{t.closePanel}</button>
        )}
        {!wide && (
          <div
            className="sheet-grip"
            data-testid="sheet-grip"
            aria-hidden="true"
            onPointerDown={(e) => { sheetDrag.current = { y: e.clientY, moved: false }; }}
            onPointerMove={(e) => {
              const g = sheetDrag.current;
              if (!g) return;
              if (e.clientY - g.y > 70) { sheetDrag.current = null; setSheetOpen(false); }
            }}
            onPointerUp={() => { sheetDrag.current = null; }}
          />
        )}
        {store.ui.message && <div className="err" data-testid="message">{store.ui.message}</div>}
        {store.ui.tab === 'room' && <RoomTab store={store} p={p} t={t} lang={lang} />}
        {store.ui.tab === 'units' && <UnitsTab store={store} p={p} t={t} lang={lang} />}
        {store.ui.tab === 'elev' && <ElevationsTab p={p} t={t} lang={lang} big={elevBig} setBig={setElevBig} />}
        {store.ui.tab === 'materials' && <MaterialsTab store={store} p={p} t={t} lang={lang} />}
        {store.ui.tab === '3d' && <ThreeDTab p={p} t={t} view={view3d} setView={setView3d} selUnit={store.ui.selUnit} onSelect={(id) => store.setUi({ selUnit: id })} tapeText={tape ? tape.text : ''} selSize={selSize} />}
        {store.ui.tab === 'export' && <ExportTab store={store} p={p} t={t} onShot={() => paperShotNow()} onEquirect={() => equirectNow()} />}
        {/* The picked cabinet opens above the tabs, in the panel - never over the drawing. Collapsed by default, so
            the stage keeps every pixel until he asks for the numbers. */}
        {sel && (
          <div className="unit-card-bar" data-testid="unit-card">
            <button className="ucb-head" data-testid="unit-card-toggle" onClick={() => setCardOpen((v) => !v)}>
              <b>{sel.name}</b>
              <span className="pi-chev">{cardOpen ? '▾' : '▸'}</span>
            </button>
            {cardOpen && (
              <div className="pi-dims">
                {selDims.map(([k, v]) => (
                  <span key={k}>
                    {k} <b>{fmtMm(v)}</b>
                  </span>
                ))}
              </div>
            )}
          </div>
        )}
      </main>
      <nav className="tabs">
        {tabs.map(([k, l]) => <button key={k} data-testid={`tab-${k}`} className={store.ui.tab === k ? 'on' : ''} onClick={() => store.setUi({ tab: k })}>{l}</button>)}
      </nav>
      {store.ui.drawRoom !== null && <WallEntrySheet store={store} />}
      <FirstRunNotice t={t} />
      {store.ui.sheet === 'projects' && <ProjectsSheet store={store} t={t} />}
      {store.ui.sheet === 'projects' && <WhatsIncluded />}
      {store.ui.sheet === 'issues' && <IssuesSheet store={store} p={p} t={t} />}
    </div>
  );
}
