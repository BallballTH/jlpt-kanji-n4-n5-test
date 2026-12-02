"""Add the kanji beyond the N4 list (src/data/kanji_extra.json) to etymology_raw.json and fetch their
KanjiVG stroke files. Run inside scripts/ (needs network):  python3 build_raw_extra.py

Sources: Make Me a Hanzi dictionary.txt (LGPL), Kanji alive ka_data.csv (CC BY 4.0), KanjiVG (CC BY-SA 3.0).
"""
import csv, json, os, urllib.request
import xml.etree.ElementTree as ET

SVG = '{http://www.w3.org/2000/svg}'
KVG = '{http://kanjivg.tagaini.net}'
MMAH = 'https://raw.githubusercontent.com/skishore/makemeahanzi/master/dictionary.txt'
KA = 'https://raw.githubusercontent.com/kanjialive/kanji-data-media/master/language-data/ka_data.csv'
KVG_URL = 'https://raw.githubusercontent.com/KanjiVG/kanjivg/master/kanji/{:05x}.svg'


def fetch(url, path):
    if not os.path.exists(path):
        urllib.request.urlretrieve(url, path)
    return path


extra = json.load(open('../src/data/kanji_extra.json', encoding='utf8'))
raw = json.load(open('etymology_raw.json', encoding='utf8'))
have = {x['c'] for x in raw}

mmah = {}
for line in open(fetch(MMAH, '/tmp/mmah_dictionary.txt'), encoding='utf8'):
    d = json.loads(line)
    mmah[d['character']] = d
ka = {r['kanji']: r for r in csv.DictReader(open(fetch(KA, '/tmp/ka_data.csv'), encoding='utf8'))}

os.makedirs('kanjivg', exist_ok=True)
added = 0
for k in extra:
    c = k['char']
    if c in have:
        continue
    svg = f'kanjivg/{ord(c):05x}.svg'
    try:
        fetch(KVG_URL.format(ord(c)), svg)
    except Exception as e:  # a few rare kanji have no KanjiVG file
        print('no kanjivg', c, e)
    parts = []
    if os.path.exists(svg):
        root = ET.parse(svg).getroot()
        top = None
        for g in root.iter(SVG + 'g'):
            if g.get('id', '').startswith('kvg:StrokePaths'):
                top = next(iter(g.findall(SVG + 'g')), None)
                break
        for g in (top.findall(SVG + 'g') if top is not None else []):
            parts.append({'el': g.get(KVG + 'element'), 'orig': g.get(KVG + 'original'),
                          'pos': g.get(KVG + 'position'), 'rad': g.get(KVG + 'radical'),
                          'phon': g.get(KVG + 'phon'), 'n': sum(1 for _ in g.iter(SVG + 'path'))})
    m = mmah.get(c, {})
    a = ka.get(c, {})
    raw.append({'c': c, 'trad': None, 'dec': m.get('decomposition'), 'ety': m.get('etymology'),
                'mrad': m.get('radical'), 'kvg': parts, 'rad': a.get('radical'), 'rad_name': a.get('rad_name_ja'),
                'rad_meaning': a.get('rad_meaning'), 'rad_pos': a.get('rad_position_ja'), 'en': k['en']})
    added += 1

json.dump(raw, open('etymology_raw.json', 'w', encoding='utf8'), ensure_ascii=False, indent=0)
print('added', added, 'total', len(raw))
