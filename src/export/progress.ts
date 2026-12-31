/* The sheet is a hundred seconds of work with nothing on screen, and a phone that shows nothing for a hundred seconds
 * reads as a phone that has crashed. This is the little piece of state that lets the export say where it is and lets
 * him stop it, kept out of `sheet.ts` so it can be tested without a canvas: the page count is a number, and a cancel
 * is a question asked between pages.
 */
export interface SheetProgress {
  /** Called once per finished page, with how many are done and what that page is. */
  onPage?: (done: number, label: string) => void;
  /** Polled between pages. Returning true stops the sheet where it stands. */
  cancelled?: () => boolean;
  /**
   * Ask the view for another engineering frame, when the one handed in came back blank.
   *
   * The frame is captured from a live WebGL canvas, and on software WebGL the readback sometimes lands before the
   * frame is finished: the same environment gave one pass and three blanks at the same size. A blank frame is not a
   * page, and a second capture is the only thing that can turn one into a page.
   */
  recapture?: () => Promise<{ dataUrl: string; width: number; height: number } | null>;
  /**
   * The engineering page is part of the set the workshop is promised.
   *
   * The app sets this: a sheet that silently loses the perspective page is a sheet the client pays for and does not
   * receive, and nobody tells him. With it, a frame that cannot be made is a FAILED export that names the page.
   * Without it - a test, a tool, a caller that never wanted a picture - the page is dropped and recorded as before.
   */
  requireShot?: boolean;
  /**
   * The numbers of the «يمنع التصدير» rules he chose to override.
   *
   * He can still export past a red rule - that is his call - but the SET has to say so on every page a workshop can
   * work from. A warning on page two is a note nobody reads: the fitter building «واجهة حيطة 4» on page 9 never turns
   * back, and a kitchen built to a sheet with a breach on it is his name in the trade, not the app's.
   */
  overriddenRules?: number[];
}

/** Thrown out of the sheet when he cancels. Distinct from a real failure, so the app can say «اتلغى» and not «وقع». */
export class SheetCancelled extends Error {
  constructor() {
    super('the sheet was cancelled');
    this.name = 'SheetCancelled';
  }
}

/** Counts the pages as they land, and answers whether he has asked to stop. */
export class SheetRun {
  done = 0;
  private readonly progress: SheetProgress | undefined;

  constructor(progress?: SheetProgress) {
    this.progress = progress;
  }

  /** A page is finished: say so, then check whether the next one should start at all. */
  page(label: string): void {
    this.done += 1;
    this.progress?.onPage?.(this.done, label);
    this.check();
  }

  /** Between pages, and before any long step: has he asked to stop? */
  check(): void {
    if (this.progress?.cancelled?.()) throw new SheetCancelled();
  }
}
