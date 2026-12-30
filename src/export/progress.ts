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
