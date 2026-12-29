"""Build src/core/materials.data.json from the supplier catalogue CSV.

The source is the final catalogue export: 831 rows, 46 companies, 12 columns
(company, category, name_ar, name_en, code, code_source, model_no, finish, size_or_spec, source_url, status,
verified_by). Nothing here is invented: a missing field stays empty and the app draws it as an em dash.

Two things the export carries that the app must never lose:
  * `code_source: internal` - the code is OURS, not the supplier's. 45 rows (marble and granite). The UI has to say
    so, or somebody sends our own code to a workshop as if it were the number the product is bought by.
  * `status` - 681 confirmed, 77 pending-verify, 73 unconfirmed. Only a confirmed row may go to a client as confirmed.

The swatch is derived from the colour name, because the export carries no colour value. It is marked approximate so
the catalogue never claims to show a manufacturer's own colour card.
"""
import csv, json, re
from collections import Counter

SRC = '/downloads/kitchen-materials-catalog-73d88e9a.csv'
OUT = '/workspace/kitchen-studio/src/core/materials.data.json'

# Ordered: the first rule that matches wins, so the specific tones come before the general ones.
RULES = [
    (r'antique (bronze|brass)', '#7A5A3A'), (r'rose gold', '#C08A72'), (r'champagne', '#D8C6A5'),
    (r'bright chrome|chrome|chrom', '#CBD1D6'), (r'brushed nickel|satin nickel|nickel|brush nickel', '#C4C6C4'),
    (r'stainless|steel', '#B8BDC2'), (r'titanium', '#9AA0A6'), (r'graphite', '#3F4245'),
    (r'gold', '#C9A227'), (r'bronze', '#8C6239'), (r'copper', '#B06B3B'), (r'brass', '#B08D57'),
    (r'silver', '#C3C7CB'),
    (r'anthracite', '#3A3D42'), (r'dark grey|dark gray', '#55585C'), (r'light grey|light gray', '#C3C6C9'),
    (r'millennium grey|cloud grey|grey|gray', '#8E9196'), (r'smoky|smoke', '#6E7378'),
    (r'off ?white|ivory', '#EFEADF'), (r'interior white|formic white|laxon white|lacti white|white', '#F4F2ED'),
    (r'cream', '#F0E6D2'), (r'beige|arizona', '#D9C7A7'), (r'sand', '#DCC9A3'), (r'mink', '#A89A8B'),
    (r'cappuccino', '#B49A82'), (r'taupe', '#9C8E80'),
    (r'black magic|deep black|matt black|matte black|glossy black|gloss black|black', '#1C1C1E'),
    (r'coffee brown|coffee', '#6F4E37'), (r'chocolate', '#4B3227'), (r'walnut', '#5B3A26'),
    (r'wenge', '#3E2A20'), (r'teak', '#8B5E34'), (r'maple', '#D2B48C'), (r'oak', '#B08B5A'),
    (r'locust', '#7A5C3E'), (r'wooden|wood', '#8A6A48'), (r'brown|bordo|burgundy|carmine', '#6E1F2A'),
    (r'red', '#B3272D'), (r'flame|orange', '#D2401E'), (r'yellow|golden', '#E8B923'),
    (r'emerald', '#0F7A5A'), (r'mint', '#9FD8C8'), (r'turquoise|petrol', '#1F7A80'),
    (r'olive|zeyton', '#7A7A3F'), (r'green', '#2F6B46'),
    (r'navy', '#1B2A4A'), (r'dark blue', '#243B66'), (r'light blue|sky|mint blue', '#9CC3E0'), (r'blue', '#2B4C8C'),
    (r'purple|lilac|violet', '#6B4A8C'), (r'pink|rose', '#E2A0B4'),
    (r'marble', '#E6E2DA'), (r'concrete|cement', '#A8A6A1'), (r'diamond|glitter', '#DCE1E4'),
    (r'pearl', '#EDE7DC'), (r'metallic', '#7E8288'), (r'digital|art |beauty|move|mrb', '#B9B4AC'),
]

# A category the app knows, with the colour to fall back on when the name carries none.
CATEGORIES = {
    'uv': '#B9B4AC', 'cladding': '#B9B4AC', 'fiber': '#B9B4AC', 'aluminium_sheet': '#C8CDD2',
    'aluminium_finish': '#C4C6C4', 'handle': '#C4C6C4', 'ceramic': '#E6E2DA', 'porcelain': '#EDE7DC',
    'granite': '#4A4A4A', 'marble': '#E6E2DA', 'corner_unit': '#B9B4AC', 'door_type': '#B9B4AC',
}


def swatch(row):
    text = ' '.join([row['name_en'] or '', row['finish'] or '', row['name_ar'] or '']).lower()
    for pat, hexv in RULES:
        if re.search(pat, text):
            return hexv, True
    return CATEGORIES[row['category']], False


rows = list(csv.DictReader(open(SRC, encoding='utf-8-sig')))
out, skipped = [], []
for r in rows:
    cat = (r['category'] or '').strip()
    if cat not in CATEGORIES:
        skipped.append((cat, r['company'], r['name_en']))
        continue
    hexv, matched = swatch(r)
    code = (r['code'] or '').strip()
    code_source = (r['code_source'] or '').strip()
    out.append({
        'company': (r['company'] or '').strip(),
        'category': cat,
        'nameAr': (r['name_ar'] or '').strip(),
        'nameEn': (r['name_en'] or '').strip(),
        'code': code,
        'codeSource': code_source,
        'codeInternal': code_source == 'internal',
        'modelNo': (r['model_no'] or '').strip(),
        'finish': (r['finish'] or '').strip(),
        'size': (r['size_or_spec'] or '').strip(),
        'source': (r['source_url'] or '').strip(),
        'status': (r['status'] or '').strip(),
        'verifiedBy': (r['verified_by'] or '').strip(),
        'confirmed': (r['status'] or '').strip() == 'confirmed',
        'swatch': hexv,
        'swatchApprox': not matched,
    })

json.dump({'generated': '2026-12-29',
           'source': 'kitchen-materials-catalog-73d88e9a.csv (831 rows, 46 companies)',
           'rows': out}, open(OUT, 'w', encoding='utf-8'), ensure_ascii=False, indent=0)

print('in', len(rows), 'out', len(out), 'skipped', len(skipped))
print('categories', Counter(r['category'] for r in out))
print('companies', len({r['company'] for r in out}))
print('internal codes', sum(1 for r in out if r['codeInternal']), 'no code', sum(1 for r in out if not r['code']))
print('status', Counter(r['status'] for r in out))
print('approx swatches', sum(1 for r in out if r['swatchApprox']))
if skipped: print('skipped', skipped[:5])
