import { bidi } from '../core/format';
import type { Project } from '../core/types';
import { pointsOf } from '../core/points';

/**
 * The legend, on its own sheet.
 *
 * It was drawn inside the plan's canvas 780 mm below the room, which put it on top of the dimension band — «سقفي»
 * over «2000» — and stretched the plan's ink far enough below the drawing that the fit could only offer 1:50 for a
 * room that fits at 1:20. A key belongs beside the drawing it explains, not under its dimensions: here it is one page
 * that reads at full size, and the plan is left to the drawing.
 */
export function legendSvg(p: Project): string {
  const W = 1600;
  const H = 900;
  const fs = 52;
  const out: string[] = [];
  out.push(`<rect x="80" y="80" width="200" height="120" fill="#8C7A55" stroke="#1f2933" stroke-width="8"/>`);
  out.push(`<text x="330" y="165" font-size="${fs}" fill="#24303a">وحدة سفلية (على الأرض)</text>`);
  out.push(`<rect x="80" y="260" width="200" height="120" fill="#FFFDF6" stroke="#B4552A" stroke-width="8" stroke-dasharray="30 20"/>`);
  out.push(`<text x="330" y="345" font-size="${fs}" fill="#24303a">وحدة علوية (معلّقة على الحيطة)</text>`);
  out.push(`<rect x="80" y="440" width="200" height="120" fill="#cfc7b6" stroke="#5b6670" stroke-width="6"/>`);
  out.push(`<text x="330" y="525" font-size="${fs}" fill="#24303a">جهاز (بوتاجاز · تلاجة · غسالة)</text>`);
  if (pointsOf(p).length) {
    out.push(`<text x="80" y="700" font-size="${fs * 0.86}" fill="#24303a">${bidi('م ميه · غ غاز · ك كهربا — الرقمين: من أول الحيطة / من آخرها')}</text>`);
  }
  out.push(`<text x="80" y="800" font-size="${fs * 0.86}" fill="#3b4652">${bidi('الأبعاد بالملّيمتر · القيس بالمسطرة المرسومة على صفحات الرسم')}</text>`);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W / 10}mm" height="${H / 10}mm" data-no-scale="1" data-kind="legend" font-family="Cairo, 'Noto Naskh Arabic', 'DejaVu Sans', sans-serif">`
    + `<rect width="${W}" height="${H}" fill="#ffffff"/>`
    + out.join('')
    + `</svg>`;
}
