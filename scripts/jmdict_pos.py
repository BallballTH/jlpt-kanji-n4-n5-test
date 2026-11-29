"""Part of speech + ordered English glosses from JMdict (jmdict-simplified, github.com/scriptin/jmdict-simplified).

usage: python jmdict_pos.py jmdict-eng-<ver>.json src/data/words.json scripts/jmdict_pos.json
"""
import json, sys

jm = json.load(open(sys.argv[1]))
words = json.load(open(sys.argv[2]))


def hira(s):
    return ''.join(chr(ord(c) - 0x60) if 'ァ' <= c <= 'ヶ' else c for c in s)


by_k, by_r = {}, {}
for e in jm['words']:
    for k in e['kanji']:
        by_k.setdefault(k['text'], []).append(e)
    for r in e['kana']:
        by_r.setdefault(r['text'], []).append(e)

out, miss = {}, []
for x in words:
    w, r = x['w'], x['r']
    rs = [r] + x.get('ra', [])
    has_k = any('一' <= c <= '鿿' for c in w)
    if has_k:
        cands = [e for e in by_k.get(w, []) if any(hira(k['text']) in map(hira, rs) for k in e['kana'])] or by_k.get(w, [])
    else:
        cands = by_r.get(w, [])
    if not cands:
        miss.append(w)
        continue

    def score(e):
        s = 0
        if any(k['text'] == w and k['common'] for k in e['kanji']):
            s += 2
        if any(k['text'] in (w, r) and k['common'] for k in e['kana']):
            s += 2
        if not has_k and not e['kanji']:
            s += 1
        if not has_k and any('uk' in sn.get('misc', []) for sn in e['sense']):
            s += 1
        return s

    e = max(cands, key=score)
    senses = [s for s in e['sense']
              if (s['appliesToKanji'] == ['*'] or w in s['appliesToKanji'] or not has_k)
              and (s['appliesToKana'] == ['*'] or any(t in s['appliesToKana'] for t in rs + [w]))] or e['sense']
    p = list(senses[0]['partOfSpeech'])
    for s in senses[1:]:
        for t in s['partOfSpeech']:
            if t in ('vt', 'vi') and t not in p and any(q.startswith('v') for q in p):
                p.append(t)
    g = ' / '.join(', '.join(gl['text'] for gl in s['gloss'][:2]) for s in senses[:3])
    out[f'{w}|{r}'] = {'p': p, 'g': g}

json.dump(out, open(sys.argv[3], 'w'), ensure_ascii=False, separators=(',', ':'))
print('ok', len(out), 'miss', len(miss), miss[:40])
