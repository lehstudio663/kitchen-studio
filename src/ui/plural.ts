/* Arabic counts do not take a number and a noun and leave it at that: one thing, two things, three to ten things and
 * eleven things are four different words. «1 مشاكل» is what a number pasted in front of a plural looks like, and it is
 * the kind of line a client reads as a machine talking. The interface is Arabic; the counts have to be Arabic too.
 */
export interface ArForms {
  /** One: «مشكلة واحدة». */
  one: string;
  /** Two: «مشكلتان». */
  two: string;
  /** Three to ten: «مشاكل», with the number in front of it. */
  few: string;
  /** Eleven and up: «مشكلة», with the number in front of it. */
  many?: string;
}

/** The count said the way Arabic says it. */
export function arCount(n: number, f: ArForms): string {
  if (n === 1) return f.one;
  if (n === 2) return f.two;
  const rest = n % 100;
  if (n >= 3 && n <= 10) return `${n} ${f.few}`;
  if (rest >= 3 && rest <= 10) return `${n} ${f.few}`;
  return `${n} ${f.many ?? f.few}`;
}
