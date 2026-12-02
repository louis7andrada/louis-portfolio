import sys, math, random
from fontTools.ttLib import TTFont
SRC='/home/user/louis-portfolio/static/fonts/AndradaMono.woff2'
SYM='!"#$%&\'()*+,-./:;<=>?@[\\]^_`{|}~'
def corners(g):
    """sharp on-curve corners: (index, outward bisector unit vector, sharpness)"""
    c=g.coordinates; fl=g.flags; out=[]; start=0
    for end in g.endPtsOfContours:
        idx=list(range(start,end+1)); n=len(idx)
        for k,i in enumerate(idx):
            if not fl[i]&1: continue
            p=c[i]; a=c[idx[k-1]]; b=c[idx[(k+1)%n]]
            v1=(a[0]-p[0],a[1]-p[1]); v2=(b[0]-p[0],b[1]-p[1])
            l1=math.hypot(*v1); l2=math.hypot(*v2)
            if l1<1 or l2<1: continue
            u1=(v1[0]/l1,v1[1]/l1); u2=(v2[0]/l2,v2[1]/l2)
            cos=u1[0]*u2[0]+u1[1]*u2[1]
            if cos>-0.35:  # angle < ~110 degrees: a corner, not a smooth curve
                bx,by=-(u1[0]+u2[0]),-(u1[1]+u2[1]); L=math.hypot(bx,by) or 1
                out.append((i,(bx/L,by/L),cos))
        start=end+1
    return out
def run(seed, lo, hi, pmax, skip):
    f=TTFont(SRC); rnd=random.Random(seed)
    for ch in SYM:
        name=f.getBestCmap()[ord(ch)]; g=f['glyf'][name]
        if g.isComposite() or not g.numberOfContours: continue
        cs=corners(g)
        if not cs or rnd.random()<skip: continue
        # like a hand: favour the extremities (the corners furthest from the centre), few of them
        c=g.coordinates; xs=[p[0] for p in c]; ys=[p[1] for p in c]; cx=(min(xs)+max(xs))/2; cy=(min(ys)+max(ys))/2
        cs.sort(key=lambda t: -math.hypot(c[t[0]][0]-cx,c[t[0]][1]-cy))
        pool=cs[:max(2,len(cs)//2)]
        for (i,(bx,by),cos) in rnd.sample(pool, min(len(pool), rnd.randint(1,pmax))):
            a=rnd.uniform(lo,hi); side=rnd.uniform(-.45,.45)   # a little off the bisector, as a hand would
            dx=bx*a - by*a*side; dy=by*a + bx*a*side
            x,y=c[i]; c[i]=(int(round(x+dx)),int(round(y+dy)))
        g.recalcBounds(f['glyf'])
    f.flavor='woff2'; return f
out=sys.argv[1]
for k,args in {'a':(21,14,32,2,.25),'b':(37,20,45,2,.15),'c':(52,26,60,3,.1)}.items():
    run(*args).save(f'{out}/AndradaMono-s{k}.woff2')
print('ok')
