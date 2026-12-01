"""Build src/data/kanji_extra.json: kanji used in N5/N4 vocabulary that are NOT in the N5/N4 kanji list.

Run inside a folder that has the same inputs as build_data.py:
  JLPT_Vocabulary/ (tanos lists) and jlpt_kanji_json_msgpack/kanjiapi_full.json
  python3 build_extra.py <path to src/data>
Thai meanings come from extra_th.tsv (next to this script).
"""
import csv, json, os, sys

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(HERE, '..', 'src', 'data')
api = json.load(open('jlpt_kanji_json_msgpack/kanjiapi_full.json'))['kanjis']

# tanos level for N3..N1 (0 = not on any list)
level = {}
for n in (3, 2, 1):
    for r in list(csv.reader(open(f'JLPT_Vocabulary/data/kanji/parsedData/n{n}_kanji.csv')))[1:]:
        c = r[0].strip()
        if c and c not in level:
            level[c] = n

core = {k['char'] for k in json.load(open(os.path.join(OUT, 'kanji.json')))}
words = json.load(open(os.path.join(OUT, 'words.json')))
th = dict(l.rstrip('\n').split('\t') for l in open(os.path.join(HERE, 'extra_th.tsv'), encoding='utf8') if l.strip())

uses = {}
for w in words:
    if w.get('lv', 0) > 0:
        for c in w['w']:
            if '一' <= c <= '鿿' and c not in core:
                uses[c] = uses.get(c, 0) + 1

missing = [c for c in uses if c not in th]
assert not missing, f'add Thai meanings to extra_th.tsv: {"".join(missing)}'

# N3 first, then N2, N1, unlisted; most-used first inside a level
chars = sorted(uses, key=lambda c: (-(level.get(c, 0) or 0.5), -uses[c], c))
out = []
for i, c in enumerate(chars):
    a = api[c]
    en = a.get('heisig_en') or a['meanings'][0]
    out.append({
        'char': c, 'level': level.get(c, 0), 'order': 1000 + i,
        'strokes': a['stroke_count'], 'grade': a.get('grade'),
        'on': a['on_readings'], 'kun': a['kun_readings'],
        'meaningsEn': a['meanings'], 'en': en, 'th': th[c],
    })
json.dump(out, open(os.path.join(OUT, 'kanji_extra.json'), 'w', encoding='utf8'), ensure_ascii=False, separators=(',', ':'))
print('extra kanji', len(out), {lv: sum(1 for x in out if x['level'] == lv) for lv in (3, 2, 1, 0)})
