import type { Project } from '../core/types';
import { sceneSig } from './sceneSig';

/** One page image: a JPEG data URL and the pixel size the sheet prints it at. */
export interface PaperShot { dataUrl: string; width: number; height: number }

/**
 * The engineering frame the sheet is printed with.
 *
 * A frame of THIS project is used if one is already held, and only a missing or stale one is rendered. The order is
 * the fix for a measured cost: building the 3D scene and its textures takes 20-25 seconds on software WebGL no matter
 * what size the page is, and it was being paid once per export - so a second export cost exactly what the first did,
 * and a third could take the tab down. A stored frame is only used when it is a picture of the model as it is now
 * (`sceneSig`), so this cannot print a kitchen the client has already changed; that was the reason a stored frame was
 * refused as the default in the first place.
 */
export async function paperFrameFor(
  p: Project,
  render: (project: Project) => Promise<PaperShot | null>,
  stored: () => PaperShot | null,
  /** The signature of the model the stored frame was drawn from, when the view knows it. */
  storedSig?: () => string | null,
): Promise<{ shot: PaperShot | null; source: 'rendered' | 'stored' | 'none'; stale: boolean }> {
  const old = stored();
  const was = storedSig?.() ?? null;
  const sig = sceneSig(p);
  // Held, and of this kitchen: nothing to render. This is the whole point - one capture per session, not per export.
  if (old && was !== null && was === sig) return { shot: old, source: 'stored', stale: false };
  const fresh = await render(p).catch(() => null);
  if (fresh) return { shot: fresh, source: 'rendered', stale: false };
  if (!old) return { shot: null, source: 'none', stale: false };
  // The fallback is a frame of a kitchen as it was, and the sheet is of the kitchen as it is. When the two disagree
  // the page must not print: a picture of the old kitchen is the one fault the client cannot catch.
  const stale = was !== null && was !== sig;
  return { shot: stale ? null : old, source: stale ? 'none' : 'stored', stale };
}
