"""Build src/data/etymology.json — kanji components, origin and mnemonic, plus KanjiVG strokes.

Inputs (all in scripts/):
  etymology_raw.json  — merged Make Me a Hanzi (LGPL) + Kanji alive radicals (CC BY 4.0) per kanji
  ety_th.tsv          — Thai: char, parts (comp=meaning=S|P|F;...), type, origin, mnemonic
  ety_th_extra.tsv    — the same for the kanji beyond the N4 list (src/data/kanji_extra.json)
  kanjivg/<hex>.svg   — KanjiVG (CC BY-SA 3.0) stroke data, https://kanjivg.tagaini.net

usage: python build_etymology.py   (run inside scripts/)
"""
import json
import os
import xml.etree.ElementTree as ET

SVG = '{http://www.w3.org/2000/svg}'
KVG = '{http://kanjivg.tagaini.net}'

raw = {x['c']: x for x in json.load(open('etymology_raw.json', encoding='utf8'))}
kanji = json.load(open('../src/data/kanji.json', encoding='utf8')) + json.load(open('../src/data/kanji_extra.json', encoding='utf8'))
th_mean = {k['char']: k['th'] for k in kanji}

rows = {}
for line in [*open('ety_th.tsv', encoding='utf8'), *open('ety_th_extra.tsv', encoding='utf8')]:
    line = line.rstrip('\n')
    if not line:
        continue
    c, parts, typ, origin, mnemo = line.split('\t')
    ps = []
    for p in filter(None, parts.split(';')):
        comp, meaning, role = p.split('=')
        ps.append({'c': comp, 'th': meaning, 'role': role})
    rows[c] = {'parts': ps, 'type': typ, 'origin': origin, 'mnemo': mnemo}


def kvg(c):
    """strokes [[d, groupIndex]], top-level group elements, and every element inside (for component search)"""
    path = f'kanjivg/{ord(c):05x}.svg'
    if not os.path.exists(path):
        return [], [], []
    root = ET.parse(path).getroot()
    top = None
    for g in root.iter(SVG + 'g'):
        if g.get('id', '').startswith('kvg:StrokePaths'):
            top = next(iter(g.findall(SVG + 'g')), None)
            break
    if top is None:
        return [], [], []
    groups = top.findall(SVG + 'g')
    strokes = []
    elems = []
    if groups:
        stroke_group = {}
        for gi, g in enumerate(groups):
            elems.append(g.get(KVG + 'original') or g.get(KVG + 'element') or '')
            for p in g.iter(SVG + 'path'):
                stroke_group[p.get('id')] = gi
        for p in top.iter(SVG + 'path'):
            strokes.append([p.get('d'), stroke_group.get(p.get('id'), -1)])
    else:
        strokes = [[p.get('d'), -1] for p in top.iter(SVG + 'path')]
    inside = set()
    for g in top.iter(SVG + 'g'):
        for attr in ('element', 'original'):
            v = g.get(KVG + attr)
            if v and v != c:
                inside.add(v)
    return strokes, elems, sorted(inside)


LAYOUT = {'⿰': 'ซ้าย-ขวา', '⿱': 'บน-ล่าง', '⿲': 'ซ้าย-กลาง-ขวา', '⿳': 'บน-กลาง-ล่าง', '⿴': 'ล้อมรอบ',
          '⿵': 'ครอบจากบน', '⿶': 'รองรับจากล่าง', '⿷': 'ครอบจากซ้าย', '⿸': 'คลุมซ้ายบน', '⿹': 'คลุมขวาบน',
          '⿺': 'รองซ้ายล่าง', '⿻': 'ซ้อนทับ'}

def radical_char(r):
    """Kanji alive writes side-forms with private-use code points (its own font); use Make Me a Hanzi's then"""
    c = r.get('rad')
    if c and '\ue000' <= c[0] <= '\uf8ff':
        return r.get('mrad') or c
    return c


out = {}
for k in kanji:
    c = k['char']
    r = raw.get(c, {})
    t = rows[c]
    strokes, groups, inside = kvg(c)
    comps = sorted(set(inside) | {p['c'] for p in t['parts'] if len(p['c']) == 1})
    out[c] = {
        **t,
        'layout': LAYOUT.get((r.get('dec') or ' ')[0], ''),
        'trad': r.get('trad'),
        'radical': {'c': radical_char(r), 'name': r.get('rad_name'), 'en': r.get('rad_meaning'), 'pos': r.get('rad_pos')},
        'groups': groups,
        'strokes': strokes,
        'comps': comps,
    }

json.dump(out, open('../src/data/etymology.json', 'w', encoding='utf8'), ensure_ascii=False, separators=(',', ':'))
print('kanji', len(out), 'with strokes', sum(1 for v in out.values() if v['strokes']),
      'size', os.path.getsize('../src/data/etymology.json'))
