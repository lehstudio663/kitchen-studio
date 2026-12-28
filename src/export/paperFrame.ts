import type { Project } from '../core/types';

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
): Promise<{ shot: PaperShot | null; source: 'rendered' | 'stored' | 'none' }> {
  const fresh = await render(p).catch(() => null);
  if (fresh) return { shot: fresh, source: 'rendered' };
  const old = stored();
  return { shot: old, source: old ? 'stored' : 'none' };
}
