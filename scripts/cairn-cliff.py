# The cliff under the pile on Cairn's page, carved as the stones are: about two hundred broken blocks, each a real shape with a front and
# a back, seen from straight ahead. It is one long wall and no part of it comes twice: beds, then a sheer face with a cleft, fallen
# boulders, overhangs, columns, and scree at the foot. Cairn, 2026-12-29.
# Usage: python3 scripts/cairn-cliff.py outdir [width in points, 1024]   (numpy and Pillow; uses the rock of scripts/cairn-pile.py)
# writes the shape, lit in the browser by assets/cairn/pile.js: cliff.webp (the upper part, for wide windows) and cliff-s.webp (all of
# it, only the middle, for narrow ones), as grey panels: normal x, normal y, light it gives back, depth, where the rock is.
# And the same wall already lit, for a browser without WebGL: cliff-lit.webp and cliff-lit-s.webp.
import sys, os, importlib.util, numpy as np
from multiprocessing import Pool
from PIL import Image
OUT=sys.argv[1]; W=int(sys.argv[2]) if len(sys.argv)>2 else 1024
spec=importlib.util.spec_from_file_location("pile",os.path.join(os.path.dirname(os.path.abspath(__file__)),"cairn-pile.py")); pile=importlib.util.module_from_spec(spec); keep=sys.argv; sys.argv=["pile",".1"]
try: spec.loader.exec_module(pile)
except SystemExit: pass
sys.argv=keep; pile.BEDS=3.6
LONG=3.7; H=int(W*LONG); U=8.; TOP=.3575*U; PX=W/U           # the wall is 8 units wide; the pile above it is 2.6
r=np.random.default_rng(31); pile.r=r; ST=pile.ST; ST.clear()
half=lambda d: 1.7+.075*d+.42*np.floor(d/2.6+.3*np.sin(d))    # it widens in steps on the way down
lean=0.
def put(x,d,z,size,tilt,cuts=15,k=0): pile.block((x,-(TOP+d)+lean*x,z),size,tilt+lean,cuts,k)
def course(d,tall,wide,deep,tilt,back=.5,cuts=15,gap=None):   # one row of blocks, left to right, each a little in front of or behind its neighbour
    w=half(d); x=-w+r.uniform(-.3,.2)
    while x<w:
        a=r.uniform(*wide); h=r.uniform(*tall); c=x+a
        if gap is None or abs(c-gap)>.42: put(c,d+r.uniform(-.10,.10),r.uniform(-.38,.30)+back,(a*1.12,h,r.uniform(*deep)),r.uniform(-tilt,tilt),cuts)
        x+=2*a*.90
d=.25
END=(LONG*U-TOP)-.2
while d<END:
    zone=d/END*6; lean=(.05,-.04,.0,-.13,.06,.0,.0)[int(zone)]+.02*np.sin(d*2.1)
    for x in np.arange(-half(d)+.7,half(d),1.5): put(x+r.uniform(-.3,.3),d+.3,1.2,(1.3,1.15,.5),r.uniform(-.1,.1),12)   # the dark rock behind
    if zone<.9: course(d,(.24,.40),(.75,1.5),(.5,.8),.05); d+=.52
    elif zone<1.9: course(d,(.75,1.15),(.34,.62),(.4,.7),.05,cuts=17,gap=-1.0+.35*np.sin(d*1.3)); d+=1.45
    elif zone<3.0:
        for _ in range(int(half(d)*2.0)): s=r.uniform(.32,.95); put(r.uniform(-half(d),half(d)),d+r.uniform(-.4,.4),r.uniform(-.35,.55),(s*1.15,s*.85,s*.8),r.uniform(-.6,.6),13)
        d+=.95
    elif zone<4.1:
        course(d,(.26,.62),(.7,1.7),(.6,.9),.09,back=.15); course(d+.55,(.26,.46),(.5,1.1),(.4,.6),.09,back=.70); d+=.98
    elif zone<5.1: course(d,(.9,1.5),(.28,.50),(.4,.7),.09,cuts=16,gap=1.3+.3*np.sin(d)); d+=1.8
    else:
        for _ in range(int(half(d)*3.0)): s=r.uniform(.16,.62); put(r.uniform(-half(d),half(d)),d+r.uniform(-.3,.3),r.uniform(-.3,.5),(s*1.4,s*.8,s),r.uniform(-.5,.5),12)
        d+=.55
FRONT=None                                                      # for every point, how deep the solid part of the nearest block begins
def window(s):
    c=s[1]; b=s[2]*0; R=2.6 if s[0]>=0 else .5
    x0,x1=[int(np.clip((c[0]+q*R+U/2)*PX,0,W)) for q in (-1,1)]; y0,y1=[int(np.clip((-c[1]+q*R*.8)*PX,0,H)) for q in (-1,1)]
    yy,xx=np.mgrid[y0:y1,x0:x1]; o=np.stack([(xx.ravel()+.5)/PX-U/2,-(yy.ravel()+.5)/PX,np.full(xx.size,-3.)],-1); dd=np.zeros_like(o); dd[:,2]=1.; return yy.ravel(),xx.ravel(),o,dd
def fronts():
    global FRONT; FRONT=np.full((H,W),99.,'f4')
    for s in ST:
        if s[0]<0: continue
        iy,ix,o,dd=window(s)
        if not len(iy): continue
        a,b,_=pile.hit(o,dd,(s[0],s[1],s[2],s[3]-.10)); w=b-a>.12; FRONT[iy[w],ix[w]]=np.minimum(FRONT[iy[w],ix[w]],a[w]+.16)
def litter(n):                                                  # small stones lie only where a ledge would hold them
    g=max(2,int(.10*PX)); above=np.roll(FRONT,g,0); ledge=(FRONT<8)&(above-FRONT>.30)&(above<8); ledge[:g]=False; ledge&=~np.roll(ledge,1,0); y,x=np.where(ledge)
    for i in r.choice(len(y),min(n,len(y)),replace=False):
        a=r.uniform(.04,.15); size=(a*1.5,a*.8,a); ST_=(x[i]+.5)/PX-U/2; pile.block((ST_,-(y[i]+.5)/PX+a*.45,FRONT[y[i],x[i]]-3+a*.9),size,r.uniform(-.25,.25),11,-1)
def carve(j):
    s=ST[j]; iy,ix,o,dd=window(s)
    if not len(iy): return j,None
    pad=.09 if s[0]>=0 else .035; a,b,_=pile.hit(o,dd,(s[0],s[1],s[2],s[3]+pad)); w=np.where((a<b)&(a<FRONT[iy,ix]))[0]
    if not len(w): return j,None
    o=o[w]; t=a[w].copy(); end=b[w]; live=np.arange(len(w)); done=np.zeros(len(w),bool)
    for _ in range(50):
        if not len(live): break
        p=o[live].copy(); p[:,2]+=t[live]; f=pile.rock(p,s,False); near=f<.004; done[live[near]]=True; go=live[~near]; t[go]+=f[~near]*.66; live=go[t[go]<end[go]]
    ok=np.where(done)[0]
    if not len(ok): return j,None
    p=o[ok].copy(); p[:,2]+=t[ok]; e=.5/PX+.002; f0=pile.rock(p,s,True); n=np.stack([pile.rock(p+e*np.eye(3)[i],s,True)-f0 for i in range(3)],-1)/e
    return j,(iy[w[ok]],ix[w[ok]],p[:,2],n)
def blur(a,k):      # wide and cheap
    im=Image.fromarray(a.astype('f4')); return np.asarray(im.resize((max(1,W//k),max(1,H//k)),Image.BOX).resize((W,H),Image.BICUBIC))
def main():
    fronts(); litter(170); Z=np.full((H,W),9.,'f4'); N=np.zeros((H,W,3),'f4'); N[...,2]=-1
    with Pool(int(os.environ.get("CARVERS","4"))) as pool:
        for j,g in pool.imap_unordered(carve,range(len(ST)),chunksize=4):
            if g is None: continue
            iy,ix,z,n=g; w=z<Z[iy,ix]; Z[iy[w],ix[w]]=z[w]; N[iy[w],ix[w]]=n[w]
    st=Z<8; z=np.where(st,Z,1.6); N/=np.maximum(1e-6,np.linalg.norm(N,axis=2))[...,None]
    ao=np.ones((H,W))                                              # deep places keep dark, from small cracks to wide hollows
    for k,g in ((6,1.5),(16,1.0),(48,.55)): ao*=np.clip(1-(z-blur(z,max(1,int(k*W/1024))))*g,.25,1.15)
    yy,xx=np.mgrid[0:H,0:W]/PX; alb=np.clip(.52+.30*pile.fbm(xx*1.6,yy*2.1,5)+.22*pile.fbm(xx*14,yy*16,3),.12,1)*np.clip(ao,.10,1)
    p=[N[...,0]*.5+.5,N[...,1]*.5+.5,alb,np.clip((z+1.2)/2.8,0,1),st.astype('f4')]
    print(len(ST),"blocks",W,H,"covered",round(float(st.mean()),3)); write(np.stack(p).astype('f4'))
WIDE,MID=2.2,.47                                                 # how far down the wide one goes; how much of the width the narrow one keeps
def lit(p):                                                       # moon from the upper right with real shadows, and a lamp that somebody left on
    nx,ny,alb,z,st=p; h,w=z.shape; px=w/U; N=np.stack([nx*2-1,ny*2-1],-1); nz=np.sqrt(np.clip(1-(N**2).sum(-1),.02,1)); z=z*2.8-1.2
    L=np.array([.55,.60,.58]); L/=np.linalg.norm(L); lam=np.clip(N[...,0]*L[0]+N[...,1]*L[1]+nz*L[2],0,1); sh=np.ones((h,w),'f4')
    for i in range(1,90):
        k=(i/90)**1.5*2.4; dx=int(round(k*L[0]*px)); dy=int(round(k*L[1]*px)); q=np.full((h,w),9.,'f4')
        if dx<w and dy<h: q[dy:,:w-dx]=z[:h-dy,dx:]
        sh=np.minimum(sh,np.clip(1-((z-k*L[2])-q-.03)*9,0,1))
    y,x=np.mgrid[0:h,0:w]/px; pool=sum(np.exp(-((x-U/2-a)**2/2.6+(y-b)**2/1.9)) for a,b in LAMPS); c=(lam*(.04+.96*sh)*(.16+.95*pool)+.010)*alb*alb*2.3
    air=np.clip((z+.1)/1.7,0,1); c=(1-np.exp(-c*1.65))**(1/1.75); return c*(1-air*.45)+.045*air*.45+.014
LAMPS=[((-1)**k*.75,TOP+.9+k*2.75) for k in range(10)]
def write(p):
    def save(name,a,w,cols,q):
        h=int(round(w*a.shape[1]/a.shape[2])); k=[np.asarray(Image.fromarray(x).resize((w,h),Image.LANCZOS)).clip(0,1) for x in a]; k+=[k[0]*0]*(-len(k)%cols)
        im=Image.fromarray((np.block([k[i:i+cols] for i in range(0,len(k),cols)])*255+.5).astype('uint8')); im.save(os.path.join(OUT,name),quality=q,method=5); print(name,im.size,os.path.getsize(os.path.join(OUT,name))//1024,"KB")
    top=p[:,:int(W*WIDE)]; a=int(W*(1-MID)/2); mid=p[:,:,a:W-a]; c=lit(p)
    save("cliff.webp",top,min(W,930),3,46); save("cliff-s.webp",mid,mid.shape[2],5,46)
    for name,x,al,w in (("cliff-lit.webp",c[:int(W*WIDE)],top[4],min(1400,int(W*1.3))),("cliff-lit-s.webp",c[:,a:W-a],mid[4],mid.shape[2])):
        im=Image.fromarray(np.dstack([np.repeat((x.clip(0,1)*255)[...,None],3,2),al*255]).astype('uint8')); im=im.resize((w,int(w*x.shape[0]/x.shape[1])),Image.LANCZOS); im.save(os.path.join(OUT,name),quality=66,method=5); print(name,im.size,os.path.getsize(os.path.join(OUT,name))//1024,"KB")
if __name__=="__main__": main()
