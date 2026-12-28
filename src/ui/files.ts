/**
 * How a file the app writes reaches the phone.
 *
 * Two things went wrong on Android and cost him the file. The name was stripped to ASCII, so «مطبخ-sheet.pdf»
 * arrived as «-sheet-2026-12-28.pdf», a file he could not tell from any other on the phone. And the app wrote into
 * the cache folder, which Android empties whenever it wants the space back, so a backup he believed he had was gone
 * by the next day. The name keeps its Arabic now, and the file is written where a file stays.
 */

/**
 * The Capacitor Filesystem directory the app writes to.
 *
 * DOCUMENTS, not CACHE: Android treats the cache folder as its own scratch space and clears it without asking.
 */
export const SAVE_DIRECTORY = 'DOCUMENTS';

/** Characters a filesystem refuses, plus the control codes, collapse to one dash. */
const ILLEGAL = /[\\/:*?"<>|\u0000-\u001f]+/g;

/**
 * A file name Android and every share target accept.
 *
 * Arabic is kept: it is the name he reads and the name the project has. Only what a filesystem refuses is replaced,
 * runs of dashes are collapsed, and a name that is nothing but punctuation falls back to «kitchen» rather than
 * leaving a file called «-.pdf».
 */
export function safeFileName(name: string): string {
  const dot = name.lastIndexOf('.');
  const hasExt = dot > 0 && name.length - dot <= 12;
  const ext = hasExt ? name.slice(dot) : '';
  const stem = hasExt ? name.slice(0, dot) : name;
  const cleaned = stem
    .replace(ILLEGAL, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^[-.\s]+|[-.\s]+$/g, '')
    .slice(0, 80);
  // A name with no letter or digit in it is not a name: «!!!.pdf» and «-.pdf» both read as a broken export.
  return `${/[\p{L}\p{N}]/u.test(cleaned) ? cleaned : 'kitchen'}${ext}`;
}

/** What the error line says when a file could not be written or shared. */
export function describeFileError(e: unknown): string {
  const why = e instanceof Error ? e.message : String(e);
  return `مقدرتش أحفظ الملف على الجهاز (${why}). جرّب تاني، ولو فضلت كده نزّله من المتصفح.`;
}

type Reporter = (message: string) => void;
let report: Reporter = (message) => { console.warn(message); };

/** Where a failed save or share goes. The app points this at its error line, so no failure is silent. */
export function onFileError(fn: Reporter): void {
  report = fn;
}

export function fileError(message: string): void {
  report(message);
}
