import type { Project } from './types';

/**
 * «حيطة ١ (الشباك)» — the number a person counts from one, and the thing that wall is.
 *
 * The sheet printed the model's own index, so a client's paper said «حيطة 0». A bare number is also the wrong label on
 * its own: two people counting round a room from different corners disagree, and the workshop is holding the paper.
 * The number is the sheet's own (1..n); the model keeps its index untouched.
 */
export function wallIdentity(p: Project, index: number): string {
  const mine = p.openings.filter((o) => o.wall === index);
  if (mine.some((o) => o.kind === 'window')) return 'الشباك';
  if (mine.some((o) => o.kind === 'door')) return 'الباب';
  return '';
}

export function wallLabel(p: Project, index: number): string {
  const id = wallIdentity(p, index);
  return id ? `حيطة ${index + 1} (${id})` : `حيطة ${index + 1}`;
}
