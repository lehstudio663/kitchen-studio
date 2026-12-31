// The face the sheet is measured in, carried inside the page as bytes.
//
// Every page is rasterised as an isolated SVG image (`new Image()` on a data URL), and an SVG image cannot read the
// document's stylesheets: it drew the Arabic in whatever the machine had installed, so the paper printed a font the
// page was never laid out in - measured on one hinge label at 40 px, 384 px wide in the isolated image against 427 from
// the measureText the fit was decided with. Copying the document's `@font-face` rules into the page fixed that on a
// machine whose stylesheet already held the bytes, but the app's own rule points at `./noto-sans-arabic-….woff2`: a
// relative URL, and an isolated SVG has no base URL to resolve it against. On the phone that would have fallen back to
// a system face again, silently.
//
// So the face is imported as data. `?inline` makes the bundler hand back the file as a data URL, which needs no base
// and no network. This module is only ever loaded by the export path, never by a test.
import w400 from '../ui/fonts/noto-sans-arabic-arabic-400-normal.woff2?inline';
import w700 from '../ui/fonts/noto-sans-arabic-arabic-700-normal.woff2?inline';

export const PAPER_FONT_CSS = `@font-face{font-family:'Noto Sans Arabic';font-style:normal;font-weight:400;src:url(${w400}) format('woff2')}`
  + `@font-face{font-family:'Noto Sans Arabic';font-style:normal;font-weight:700;src:url(${w700}) format('woff2')}`;
