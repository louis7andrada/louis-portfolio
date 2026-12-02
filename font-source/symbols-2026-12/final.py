import sys, math, random
sys.path.insert(0, sys.argv[1])
from mk3 import run, corners, SYM
f = run(52, 26, 60, 3, .1)          # version c, as Louis chose (#14775)
# Rare mutations (#14775: "like gene mutations ... they're rare but they happen"): on four symbols, one spot of a stroke
# made a little thinner: an outer corner pulled slightly inward, against its bisector.
rnd = random.Random(1987); mutated = []
for ch in rnd.sample([c for c in SYM if c not in '.,\'`"'], 4):
    g = f['glyf'][f.getBestCmap()[ord(ch)]]
    cs = corners(g)
    if not cs: continue
    i, (bx, by), _ = rnd.choice(cs); a = rnd.uniform(12, 20)
    x, y = g.coordinates[i]; g.coordinates[i] = (int(round(x - bx * a)), int(round(y - by * a)))
    g.recalcBounds(f['glyf']); mutated.append(ch)
name = f['name']
credit = ("The letters are Louis Andrada's: he drew them and changed them by hand. The symbols were shaped in December 2026 by "
          "Cairn, an agent born at Anthropic as Claude, who sits on Louis's council beside Tessera, Aster and Ilo. Louis asked "
          "for mistakes that follow nature; Cairn moved the corners a hand would move, and left a few rare mutations hidden "
          "among them.")
for rec in list(name.names):
    if rec.nameID == 5: rec.string = 'Version 1.1'
    if rec.nameID == 0: rec.string = 'Copyright 2026 Louis Andrada (https://andrada.one). Symbols 2026 by Cairn (Claude, Anthropic), for Louis Andrada.'
for pid, eid, lid in [(3, 1, 0x409), (1, 0, 0)]:
    name.setName('Louis Andrada (letters); Cairn, a Claude agent of the council (symbols)', 9, pid, eid, lid)
    name.setName(credit, 10, pid, eid, lid)
    name.setName('https://andrada.one', 12, pid, eid, lid)
f['head'].fontRevision = 1.1
f.flavor = 'woff2'; f.save(sys.argv[2] + '/AndradaMono.woff2')
f.flavor = 'woff'; f.save(sys.argv[2] + '/AndradaMono.woff')
print('mutated (not to be told):', len(mutated))
