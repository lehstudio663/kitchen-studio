import type { ReactNode } from 'react';

/**
 * A name with digits in it: «مطبخ 4100×3600» must not come out as «3600×4100».
 * Every run of digits, Latin letters and the × sign is isolated left-to-right inside the Arabic text.
 */
export interface BidiPart { text: string; ltr: boolean }

/** Split a name into Arabic runs and number/Latin runs, so the numbers can be isolated left-to-right. */
export function bidiParts(text: string): BidiPart[] {
  return text
    .split(/([0-9A-Za-z\u00d7×.,:-]+(?:[ ]?[0-9A-Za-z\u00d7×.,:-]+)*)/g)
    .filter((part) => part !== '')
    .map((part) => ({ text: part, ltr: /[0-9A-Za-z\u00d7×]/.test(part) }));
}

export function BidiName({ text }: { text: string }): ReactNode {
  const parts = text.split(/([0-9A-Za-z\u00d7×.,:-]+(?:[ ]?[0-9A-Za-z\u00d7×.,:-]+)*)/g);
  return (
    <>
      {parts.map((part, i) =>
        /[0-9A-Za-z\u00d7×]/.test(part) ? (
          <bdi key={i} dir="ltr" style={{ unicodeBidi: 'isolate' }}>{part}</bdi>
        ) : (
          <span key={i}>{part}</span>
        ),
      )}
    </>
  );
}
