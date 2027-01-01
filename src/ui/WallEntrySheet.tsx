import { applyKey, cornerDeg, entryProblem, formatLength, parseLengthMm, wallEnd } from '../core/wallEntry';
import { fmtMm } from '../core/format';
import { cancelDraw, canCommit, closeRoom, commitWall, undoCorner } from './drawActions';
import type { Store } from './store';

/**
 * The keypad he asked for: «أكتب مقاس… يطلع لي لوحة أرقام… وأنا برسم اللوحة».
 *
 * It is a fixed sheet at the foot of the phone, so the drawing above it stays on screen while he types, and it holds
 * everything one wall needs: which way it goes, how long it is, and the corner angle it will make — before he commits
 * it, not after. The numbers on it are the model's own numbers: a typed «1.2 م» is 1200 mm and the corner it makes is
 * 90.000°, and he can see both here.
 */

const KEYS = ['7', '8', '9', '4', '5', '6', '1', '2', '3', '.', '0', 'back'] as const;

/** The four directions, as a 2 x 2 pad: the arrow and the word, so nothing has to be read off a shape. */
const DIRS: Array<[number, string, string]> = [
  [0, '→', 'يمين'],
  [270, '↑', 'فوق'],
  [180, '←', 'شمال'],
  [90, '↓', 'تحت'],
];

export function WallEntrySheet({ store }: { store: Store }) {
  const corners = store.ui.drawRoom;
  const wall = store.ui.drawWall;
  if (!corners || !wall) return null;
  const from = corners[corners.length - 1] ?? null;
  const mm = parseLengthMm(wall.text, wall.unit);
  const problem = entryProblem(wall.text, wall.unit);
  const previewLen = mm !== null && mm >= 100 ? mm : 1200;
  const preview = from ? wallEnd(from, wall.dirDeg, previewLen) : null;
  const before = corners.length > 1 ? corners[corners.length - 2]! : null;
  const angle = from && preview && before ? cornerDeg(before, from, preview) : null;
  const n = corners.length === 0 ? 0 : corners.length; // walls placed so far
  const heading = corners.length === 0 ? 'أول راس' : `الحيطة ${n}`;
  const set = (patch: Partial<typeof wall>): void => store.setUi({ drawWall: { ...wall, ...patch } });
  const key = (k: string): void => set({ text: applyKey(wall.text, k) });

  return (
    <div className="wsheet" data-testid="wall-entry" dir="rtl">
      <div className="wsheet-head">
        <b data-testid="we-heading">{heading}</b>
        <span className="wsheet-hint">{corners.length === 0 ? 'دوس على المسقط تحط أول راس' : `${corners.length} راس`}</span>
        <button className="wsheet-x" data-testid="we-cancel" onClick={() => cancelDraw(store)}>إلغاء</button>
      </div>

      <div className="wsheet-readout">
        <span className="wsheet-len" data-testid="we-length">
          {wall.text === '' ? '—' : `${wall.text} ${wall.unit === 'm' ? 'م' : 'سم'}`}
        </span>
        <span className="wsheet-mm" data-testid="we-mm">{mm !== null ? `${fmtMm(mm)} مم` : problem ?? ''}</span>
        <span className="wsheet-angle" data-testid="we-corner-angle">
          {angle === null ? '' : `الركنة ${angle.toFixed(3)}°`}
        </span>
        <span className="wsheet-units">
          <button className={'wsheet-u' + (wall.unit === 'm' ? ' on' : '')} data-testid="we-unit-m" onClick={() => set({ unit: 'm', text: mm !== null ? formatLength(mm, 'm') : wall.text })}>م</button>
          <button className={'wsheet-u' + (wall.unit === 'cm' ? ' on' : '')} data-testid="we-unit-cm" onClick={() => set({ unit: 'cm', text: mm !== null ? formatLength(mm, 'cm') : wall.text })}>سم</button>
        </span>
      </div>

      <div className="wsheet-dirs">
        {DIRS.map(([deg, arrow, word]) => (
          <button
            key={deg}
            className={'wsheet-dir' + (wall.dirDeg === deg ? ' on' : '')}
            data-testid={`we-dir-${deg}`}
            onClick={() => set({ dirDeg: deg })}
          ><span className="ar">{arrow}</span><span className="wd">{word}</span></button>
        ))}
        <label className="wsheet-custom">
          <span>زاوية</span>
          <input
            data-testid="we-angle"
            inputMode="numeric"
            value={String(Math.round(wall.dirDeg * 1000) / 1000)}
            onChange={(e) => {
              const v = Number(e.target.value.replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))));
              if (Number.isFinite(v)) set({ dirDeg: ((v % 360) + 360) % 360 });
            }}
          />
          <span>°</span>
        </label>
      </div>

      <div className="wsheet-keys">
        {KEYS.map((k) => (
          <button
            key={k}
            className={'wsheet-key' + (k === 'back' ? ' back' : '')}
            data-testid={`we-key-${k === '.' ? 'dot' : k === 'back' ? 'back' : k}`}
            onClick={() => key(k)}
          >{k === 'back' ? '⌫' : k === '.' ? '٫' : k}</button>
        ))}
        <button
          className="wsheet-commit"
          data-testid="we-commit"
          disabled={!canCommit(store)}
          onClick={() => commitWall(store)}
        >ثبّت</button>
      </div>

      <div className="wsheet-foot">
        <button className="wsheet-btn" data-testid="we-undo" disabled={corners.length === 0} onClick={() => undoCorner(store)}>شيل آخر راس</button>
        <button
          className="wsheet-btn pri"
          data-testid="we-close"
          disabled={corners.length < 3}
          onClick={() => closeRoom(store)}
        >اقفل الأوضة</button>
      </div>
    </div>
  );
}
