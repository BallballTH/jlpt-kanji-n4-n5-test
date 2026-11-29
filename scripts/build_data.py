"""Build kanji.json + words.json for the app from tanos (JLPT lists) + kanjiapi dump."""
import csv, json, re, sys
from collections import defaultdict

BASE = 'JLPT_Vocabulary/data/'
OUT = sys.argv[1]
api = json.load(open('jlpt_kanji_json_msgpack/kanjiapi_full.json'))
AK, AW = api['kanjis'], api['words']

def is_kanji(c):
    return '一' <= c <= '鿿'
KANA = re.compile(r'^[぀-ヿー]+$')

# --- kanji list ---
levels = {}
order = []
for lv in (5, 4):
    for r in list(csv.reader(open(BASE + f'kanji/parsedData/n{lv}_kanji.csv')))[1:]:
        c = r[0].strip()
        if c and c not in levels:
            levels[c] = lv
            order.append(c)
K = set(levels)

meanings = {}
for line in open('meanings.tsv', encoding='utf8'):
    if line.strip():
        c, th, en = line.rstrip('\n').split('\t')
        meanings[c] = (th, en)
missing = [c for c in order if c not in meanings]
assert not missing, missing

kanji_out = []
for i, c in enumerate(order):
    a = AK[c]
    th, en = meanings[c]
    kanji_out.append({
        'char': c, 'level': levels[c], 'order': i,
        'strokes': a['stroke_count'], 'grade': a.get('grade'),
        'on': a['on_readings'], 'kun': a['kun_readings'],
        'meaningsEn': a['meanings'], 'en': en, 'th': th,
    })

# --- gloss index from JMdict (via kanjiapi words) ---
# NOTE: sense order in this dump is not reliable, so keep up to 3 senses.
def fmt_gloss(entry):
    return ' / '.join(', '.join(m['glosses'][:2]) for m in entry['meanings'][:3])

gloss = {}
for c in K:
    for entry in AW.get(c, []):
        g = fmt_gloss(entry)
        for v in entry['variants']:
            key = (v['written'], v['pronounced'])
            if key not in gloss or (v['priorities'] and not gloss[key][1]):
                gloss[key] = (g, bool(v['priorities']))
gloss = {k: v[0] for k, v in gloss.items()}

def prio_score(p):
    s = 0
    for t in p:
        if t in ('ichi1',): s += 4
        elif t in ('news1', 'spec1'): s += 3
        elif t in ('ichi2', 'news2', 'spec2'): s += 1
        elif t.startswith('nf'):
            s += max(0, 3 - int(t[2:]) // 10)
    return s

def to_hira(s):
    return ''.join(chr(ord(ch) - 0x60) if 'ァ' <= ch <= 'ヶ' else ch for ch in s)

# --- JLPT words (tanos) ---
words = []
seen = set()
for lv in (5, 4):
    for r in list(csv.reader(open(BASE + f'vocab/parsedData/n{lv}_vocab_cleaned.csv')))[1:]:
        w, rd = r[0].strip(), r[1].strip()
        ks = [ch for ch in w if is_kanji(ch)]
        if not ks or not all(ch in K for ch in ks):
            continue
        rd = re.split(r'[ 、,/]', rd)[0]
        rd = rd.replace('(', '').replace(')', '')
        if not KANA.match(rd) or not re.match(r'^[぀-ヿ一-鿿ー々]+$', w):
            continue
        if (w, rd) in seen:
            continue
        seen.add((w, rd))
        words.append({'w': w, 'r': to_hira(rd), 'lv': lv, 'k': sorted(set(ks), key=ks.index),
                      'g': gloss.get((w, rd), '')})

# --- supplement with common JMdict words so every kanji has >= 3 words ---
count = defaultdict(int)
for x in words:
    for ch in x['k']:
        count[ch] += 1
TARGET = 3
BLACKLIST = set('売春 右中間 上田 小山 古 牛歩 住 先住 中京 計 南海 東海 母体 帰京 白書 左前 万事 作 堂 歩'.split())
written_seen = {x['w'] for x in words}
for c in order:
    need = TARGET - count[c]
    if need <= 0:
        continue
    cands = []
    for entry in AW.get(c, []):
        g = fmt_gloss(entry)
        readings_by_w = defaultdict(set)
        for v in entry['variants']:
            readings_by_w[v['written']].add(v['pronounced'])
        for v in entry['variants']:
            w, rd = v['written'], v['pronounced']
            if len(readings_by_w[w]) > 1 or w in written_seen or w in BLACKLIST:
                continue  # ambiguous reading -> bad quiz item
            ks = [ch for ch in w if is_kanji(ch)]
            if not ks or not all(ch in K for ch in ks):
                continue
            if not re.match(r'^[\u3040-\u309f\u4e00-\u9fffー]+$', w) or len(w) > 4:
                continue
            if not KANA.match(rd):
                continue
            sc = prio_score(v['priorities'])
            if sc < 4:
                continue
            cands.append((sc, -len(w), w, rd, ks, g))
    cands.sort(reverse=True)
    used_w = set()
    for sc, _, w, rd, ks, g in cands:
        if need <= 0:
            break
        if w in used_w:
            continue
        used_w.add(w)
        written_seen.add(w)
        seen.add((w, rd))
        words.append({'w': w, 'r': to_hira(rd), 'lv': 0, 'k': sorted(set(ks), key=ks.index), 'g': g})
        for ch in set(ks):
            count[ch] += 1
        need -= 1

MANUAL = [('東京','とうきょう','Tokyo'),('牛肉','ぎゅうにく','beef'),('金魚','きんぎょ','goldfish'),
          ('魚屋','さかなや','fish shop'),('子犬','こいぬ','puppy'),('姉妹','しまい','sisters'),('人魚','にんぎょ','mermaid')]
for w, rd, g in MANUAL:
    if w not in written_seen:
        ks = [ch for ch in w if is_kanji(ch)]
        words.append({'w': w, 'r': rd, 'lv': 0, 'k': ks, 'g': g})
        written_seen.add(w)

for i, x in enumerate(words):
    x['id'] = i

json.dump(kanji_out, open(f'{OUT}/kanji.json', 'w', encoding='utf8'), ensure_ascii=False, separators=(',', ':'))
json.dump(words, open(f'{OUT}/words.json', 'w', encoding='utf8'), ensure_ascii=False, separators=(',', ':'))

low = [c for c in order if count[c] < 2]
print('kanji', len(kanji_out), 'words', len(words), 'jlpt', sum(1 for x in words if x['lv']), 'common', sum(1 for x in words if not x['lv']))
print('kanji with <2 words:', ''.join(low))
print('no gloss:', sum(1 for x in words if not x['g']))
