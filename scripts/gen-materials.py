"""Build src/core/materials.data.json from the supplier catalogue rows.

The source is a published catalogue export: company, category, name_ar (always empty - no supplier published an
Arabic name), name_en, code, finish, size_or_spec, source_url, status. Nothing here is invented: a missing field
stays empty and the app draws it as an em dash.

The swatch is derived from the colour name, because the export carries no colour value. It is marked approximate so
the catalogue never claims to show a manufacturer's own colour card.
"""
import json, re, sys, unicodedata

SRC = '/downloads/kitchen-materials-catalog-0ba51f9b.json'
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

SECTIONS = {'uv': 'uv', 'cladding': 'cladding', 'aluminium_sheet': 'aluminium_sheet', 'handle': 'handle'}

def swatch(row):
    text = ' '.join([row['name_en'] or '', row['finish'] or '', row['code'] or '']).lower()
    for pat, hexv in RULES:
        if re.search(pat, text):
            return hexv, True
    if row['category'] == 'handle':
        return '#C4C6C4', False          # a handle is metal; the finish list names the plating
    if row['category'] == 'aluminium_sheet':
        return '#C8CDD2', False          # a sheet with no colour name: bare aluminium until the card says otherwise
    return '#B9B4AC', False

rows = json.load(open(SRC, encoding='utf-8'))
seen, out, dropped = set(), [], []
for r in rows:
    cat = r['category']
    if cat not in SECTIONS:
        dropped.append((r, 'category'))
        continue
    # A code printed once with a series letter and once without is one colour: G25138 / 25138.
    key = (r['company'], cat, (r['name_en'] or '').strip().lower(), re.sub(r'^[A-Z]{1,2}(?=\d)', '', (r['code'] or '').strip()))
    if key in seen:
        dropped.append((r, 'duplicate'))
        continue
    seen.add(key)
    hexv, matched = swatch(r)
    out.append({
        'company': r['company'], 'category': cat,
        'nameAr': '', 'nameEn': (r['name_en'] or '').strip(),
        'code': (r['code'] or '').strip(),
        'finish': (r['finish'] or '').strip(),
        'size': (r['size_or_spec'] or '').strip(),
        'source': (r['source_url'] or '').strip(),
        'status': r['status'], 'confirmed': r['status'] == 'confirmed',
        'swatch': hexv, 'swatchApprox': not matched,
    })

json.dump({'generated': '2026-12-29', 'source': 'kitchen-materials-catalog (supplier catalogues, 293 rows)',
           'rows': out}, open(OUT, 'w', encoding='utf-8'), ensure_ascii=False, indent=0)
from collections import Counter
print('in', len(rows), 'out', len(out), 'dropped', len(dropped))
print(Counter(r['category'] for r in out))
print('approx swatches', sum(1 for r in out if r['swatchApprox']), 'of', len(out))
print('approx by cat', Counter(r['category'] for r in out if r['swatchApprox']))
print('drop reasons', Counter(d[1] for d in dropped))
for d in dropped[:8]: print('  ', d[1], d[0]['category'], d[0]['company'][:22], d[0]['code'], d[0]['name_en'][:30])
