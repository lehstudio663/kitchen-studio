import type { Project } from '../core/types';
import { sceneSig } from './sceneSig';

/** One page image: a JPEG data URL and the pixel size the sheet prints it at. */
export interface PaperShot { dataUrl: string; width: number; height: number }

/**
 * The engineering frame the sheet is printed with.
 *
 * It is rendered from the project as it is at the moment of export, always. The stored frame — the one the paper
 * view happened to draw on screen last — is a fallback for a device with no WebGL context, never the default:
 * exporting from a phone that never opened the 3D tab in technical mode used to print an old picture of a kitchen
 * the client had already changed.
 */
export async function paperFrameFor(
  p: Project,
  render: (project: Project) => Promise<PaperShot | null>,
  stored: () => PaperShot | null,
  /** The signature of the model the stored frame was drawn from, when the view knows it. */
  storedSig?: () => string | null,
): Promise<{ shot: PaperShot | null; source: 'rendered' | 'stored' | 'none'; stale: boolean }> {
  const fresh = await render(p).catch(() => null);
  if (fresh) return { shot: fresh, source: 'rendered', stale: false };
  const old = stored();
  if (!old) return { shot: null, source: 'none', stale: false };
  // The fallback is a frame of a kitchen as it was, and the sheet is of the kitchen as it is. When the two disagree
  // the page must not print: a picture of the old kitchen is the one fault the client cannot catch.
  const was = storedSig?.() ?? null;
  const stale = was !== null && was !== sceneSig(p);
  return { shot: stale ? null : old, source: stale ? 'none' : 'stored', stale };
}
