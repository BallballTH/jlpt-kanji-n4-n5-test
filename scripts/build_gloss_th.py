"""gloss_th.tsv (word -> Thai senses, " / " between senses) -> src/data/gloss_th.json
Only words whose JMdict gloss has several senses are listed; single-sense words use their Thai meaning.
usage: python3 build_gloss_th.py   (run inside scripts/)"""
import json
d = {}
for line in open('gloss_th.tsv', encoding='utf8'):
    if line.strip():
        w, th = line.rstrip('\n').split('\t')
        d[w] = th
json.dump(d, open('../src/data/gloss_th.json', 'w', encoding='utf8'), ensure_ascii=False, separators=(',', ':'))
print('words', len(d))
