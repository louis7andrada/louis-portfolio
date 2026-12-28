# "Whoever Keeps It": the pile on Cairn's page, at night, in fog. Cairn, 2026-12-27.
# Seven broken slabs, one light behind them. The one who keeps the pile is a picture of its own, laid over by the page.
# Usage: python3 scripts/cairn-pile.py   (needs numpy and Pillow, under a minute) writes static/cairn/pile.webp, keeper.webp and
# themes/portfolio-theme/assets/cairn/stones.json (each slab's outline, for the links).
# To add something: a slab at the end of WORKS and SLABS (width, height, depth), run it, and its <section> first in
# themes/portfolio-theme/layouts/cairn/list.html with the same id.
import sys, json, numpy as np
from multiprocessing import Pool
from PIL import Image, ImageFilter
S=float(sys.argv[1]) if len(sys.argv)>1 else 1.3; W,H=int(1600*S),int(1000*S)
r=np.random.default_rng(4); T=r.random((256,256)).astype(np.float32)
def n2(x,z):
    xi=np.floor(x).astype(int); zi=np.floor(z).astype(int); u=x-xi; v=z-zi; u=u*u*(3-2*u); v=v*v*(3-2*v)
    a=T[zi&255,xi&255]; b=T[zi&255,(xi+1)&255]; c=T[(zi+1)&255,xi&255]; d=T[(zi+1)&255,(xi+1)&255]
    return (a+(b-a)*u)*(1-v)+(c+(d-c)*u)*v-.5
def fbm(x,z,n):
    s=0;a=1.
    for i in range(n): s=s+a*n2(x+31.7*i,z-11.3*i); a*=.55; x=x*2.07; z=z*2.07
    return s
WORKS=["who-left-these","late-window","a-place-from-its-paths","two-hands","from-memory","kettle","coming-back-in"]
SLABS=[(1.32,.34,.62),(1.02,.30,.56),(1.10,.21,.50),(.74,.33,.46),(.80,.19,.42),(.47,.27,.33),(.24,.40,.20)]
ST=[]; y=.10
def block(c,size,tilt,planes,k):
    n=r.normal(size=(planes,3)); n/=np.linalg.norm(n,axis=1)[:,None]
    b=1.25 if k>=0 else 1.1; n=np.r_[n,[[0,1,0],[0,-1,0],[1,0,0],[-1,0,0],[0,0,1],[0,0,-1]]]; D=np.r_[r.uniform(.84,1.,planes),.80,.80,b,b,b,b]
    a=r.uniform(-.5,.5); Ry=np.array([[np.cos(a),0,np.sin(a)],[0,1,0],[-np.sin(a),0,np.cos(a)]]); Rz=np.array([[np.cos(tilt),-np.sin(tilt),0],[np.sin(tilt),np.cos(tilt),0],[0,0,1]])
    q=(n/np.array(size))@(Rz@Ry).T; l=np.linalg.norm(q,axis=1); ST.append((k,np.array(c),q/l[:,None],D/l,r.uniform(0,50)))
for k,(a,b,c) in enumerate(SLABS):
    block((r.uniform(-.09,.09),y+b*.80,r.uniform(-.05,.05)),(a,b,c),r.uniform(-.055,.055),17,k); y+=b*1.60-.035
for i in range(26):      # what fell off, over the years
    x=r.uniform(-2.5,2.5); s=r.uniform(.05,.17); block((x,s*.3,r.uniform(-.8,.7)),(s*1.5,s*.8,s),r.uniform(-.4,.4),12,-1)
eye=np.array([0,.95,-6.4]); F=1.62*H; hy=.66*H
yy,xx=np.mgrid[0:H,0:W].astype(np.float32); d=np.stack([(xx-W/2)/F,(hy-yy)/F,np.ones_like(xx)],-1)
Z=np.full((H,W),1e9); N=np.zeros((H,W,3)); ID=np.full((H,W),-2); P=np.zeros((H,W,3))
g=d[...,1]<-1e-4; t=np.where(g,-eye[1]/np.where(g,d[...,1],-1),1e9); P[g]=eye+d[g]*t[g][:,None]; Z[g]=t[g]; ID[g]=-1
e=.02; q=P[g]; h=lambda a,b:.10*fbm(a*1.7,b*1.7,6); N[g]=np.stack([-(h(q[:,0]+e,q[:,2])-h(q[:,0],q[:,2]))/e,np.ones(len(q)),-(h(q[:,0],q[:,2]+e)-h(q[:,0],q[:,2]))/e],-1)
def hit(o,dd,s):
    nd=dd@s[2].T; no=(o-s[1])@s[2].T; nd=np.where(np.abs(nd)<1e-9,1e-9,nd); t=(s[3]-no)/nd; en=np.where(nd<0,t,-1e9); f=en.argmax(1)
    return en[np.arange(len(f)),f],np.where(nd>0,t,1e9).min(1),f
# The rock. Each slab starts as straight cuts, then the damage goes into its shape, not onto its skin: edges worn and chipped,
# ledges where its layers split, cracks that follow them.
V=np.random.default_rng(9).random(1<<16).astype(np.float32)
def n3(p):
    i=np.floor(p).astype(np.int64); f=(p-i).astype(np.float32); f=f*f*(3-2*f); o=0
    for a in (0,1):
        for b in (0,1):
            for c in (0,1):
                h=((i[:,0]+a)*7919+(i[:,1]+b)*104729+(i[:,2]+c)*1299709)&65535
                o=o+V[h]*(f[:,0] if a else 1-f[:,0])*(f[:,1] if b else 1-f[:,1])*(f[:,2] if c else 1-f[:,2])
    return o-.5
def f3(p,n,g=.5):
    s=0;a=1.
    for i in range(n): s=s+a*n3(p+i*19.7); a*=g; p=p*2.03
    return s
def rock(p,st,fine):
    k,c,Nf,D,o=st; q=p-c; e=(q@Nf.T)-D; big=D.min(); w=.030 if k>=0 else .012
    m=e.max(1); d=m+w*np.log(np.exp((e-m[:,None])/w).sum(1))-w*.7        # the cuts, their corners worn round
    u=p+o; lay=u[:,1]+.10*u[:,0]*np.sin(o)+.05*f3(u*2.2,2); amp=1. if k>=0 else .4
    d=d+amp*.110*f3(u*np.array([2.6,4.2,2.6]),3 if not fine else 4)       # pieces gone
    t=lay*(7.5+2*np.sin(o)); t=t-np.floor(t); d=d+amp*.030*(np.minimum(t*1.35,1)-np.clip((t-.86)/.14,0,1))*(.6+1.3*np.abs(n3(u*1.7)))
    r1=np.abs(n3(np.stack([u[:,0]*2.1,lay*6.5,u[:,2]*2.1],-1))); d=d+amp*.035*np.clip(1-r1/.035,0,1)
    if fine: d=d+.013*f3(u*np.array([15,24,15.]),5,.58)*amp**.5
    return d
def carve(j):
    s=ST[j]; big=s[0]>=0; c=s[1]-eye; R=2. if big else .8; u=c[0]/c[2]*F+W/2; v=hy-c[1]/c[2]*F
    m=(np.abs(xx-u)<R/c[2]*F)&(np.abs(yy-v)<R/c[2]*F*(.45 if big else .7)); dd=d[m]; pad=.09 if big else .035
    a,b,_=hit(np.repeat(eye[None],len(dd),0),dd,(s[0],s[1],s[2],s[3]+pad)); w=np.where(a<b)[0]; dd=dd[w]; t=a[w].copy(); end=b[w]; ln=np.linalg.norm(dd,axis=1)
    live=np.arange(len(w)); done=np.zeros(len(w),bool)
    for _ in range(60):
        if not len(live): break
        f=rock(eye+dd[live]*t[live][:,None],s,False); near=f<.0025; done[live[near]]=True; go=live[~near]; t[go]+=f[~near]*.62/ln[go]; live=go[t[go]<end[go]]
    ok=np.where(done)[0]; p=eye+dd[ok]*t[ok][:,None]; e=.0032; f0=rock(p,s,True)
    n=np.stack([rock(p+e*np.eye(3)[i],s,True)-f0 for i in range(3)],-1)/e
    return j,tuple(k[w[ok]] for k in np.where(m)),t[ok],p,n
if __name__!="__main__": sys.exit()
with Pool(4) as pool:
    for j,(iy,ix),t,p,n in pool.imap_unordered(carve,range(len(ST))):
        w=t<Z[iy,ix]; iy,ix=iy[w],ix[w]; Z[iy,ix]=t[w]; P[iy,ix]=p[w]; N[iy,ix]=n[w]; ID[iy,ix]=ST[j][0] if ST[j][0]>=0 else -3
N/=np.maximum(1e-6,np.linalg.norm(N,axis=2))[...,None]; solid=ID>-2; solid|=ID==-3
def shade(L,power,near=None):
    m=solid&(Z<40); p=P[m]+N[m]*.012; to=np.repeat((L/np.linalg.norm(L))[None],len(p),0); lam=np.clip((N[m]*to).sum(1),0,1); vis=np.ones(len(p)); act=lam>0
    for s in ST:
        if s[0]<0: continue
        a,b,_=hit(p[act],to[act],(s[0],s[1],s[2],s[3]-.035)); k=(a<b)&(b>.05)&(a>-.05); v=vis[act]; v[k]=0; vis[act]=v
    o=np.zeros((H,W)); o[m]=lam*vis*power; return o
# where things nearly touch, no light gets in
ao=np.ones((H,W)); m=solid&(Z<14); p=P[m]+N[m]*.10; o=np.ones(len(p))
for st in ST:
    if st[0]<0 and st[1][2]>.5: continue
    o*=.35+.65*np.clip((((p-st[1])@st[2].T-st[3]).max(1)+.015)/.13,0,1)
ao[m]=o*np.clip(.35+P[m][:,1]*2.2,.35,1)
grain=ao*(.92+.35*np.where(solid,fbm(P[...,0]*26,P[...,1]*31+P[...,2]*22,4),0))
c=(shade(np.array([1.5,1.25,.62]),.66)+shade(np.array([-1.7,.75,.35]),.24)+shade(np.array([-.3,.6,-1.]),.030))*grain
gm=ID==-1; c[gm]*=.42*np.exp(-np.abs(P[gm][:,0])/2.1-np.clip(P[gm][:,2],0,None)/2.6)
# fog: it lies low, thicker behind the pile, and the light is somewhere in it
fx=(xx/W-.5)*1.6; fy=yy/H; w=fbm(fx*2.2+4,fy*3.6,6); w2=fbm(fx*3.4-9+w,fy*7+w*1.5,6)
back=np.exp(-((fx-.10)/.46)**2-((fy-.47)/.27)**2)*.082*np.clip(.9+1.3*w,0,2)
back+=np.exp(-((fx+.46)/.21)**2-((fy-.50)/.25)**2)*.052*np.clip(.9+1.2*w2,0,2)
behind=np.where(solid,np.clip((Z-7.2)/7,0,1),1.); c=c+back*behind
low=np.exp(-((fy-.735)/.075)**2)*np.clip(.35+1.5*w2,0,2)*.085*np.exp(-(fx/.62)**2); c=c+low
c=np.clip(1-np.exp(-c*1.5),0,1)**(1/1.45); c=np.clip(c+(r.random((H,W))-.5)*.012+.012,0,1)
Image.fromarray((c*255).astype('uint8')).resize((1600,1000),Image.LANCZOS).save('static/cairn/pile.webp',quality=80,method=6)
# the keeper: only where the fog isn't
def keeper():
    k=np.zeros((900,420)); Y,X=np.mgrid[0:900,0:420].astype(float); x=(X-210)/900; y=Y/900
    head=((x-.006)/.040)**2+((y-.105)/.060)**2<1
    prof=np.interp(y,[.07,.12,.16,.20,.30,.55,.80,.97,1],[.030,.044,.040,.088,.100,.094,.112,.142,.15])
    lean=.010*np.sin(y*3); body=(np.abs(x-lean+.012*fbm(y*9,x*2,4)*(y>.3))<prof*(1+.10*fbm(y*14+(x>0)*9,x*0+3,4)))&(y>.085)
    k[(head|body)]=1; im=Image.fromarray((k*255).astype('uint8')).filter(ImageFilter.GaussianBlur(5)); a=np.asarray(im)/255.
    a*=np.clip((1.0-y)/.34,0,1)**1.1; return a
a=keeper(); Image.fromarray(np.dstack([np.full(a.shape+(3,),4,'uint8'),(a*245).astype('uint8')])).resize((280,600),Image.LANCZOS).save('static/cairn/keeper.webp',quality=70,method=6)
out=[]
for k,n in enumerate(WORKS):
    m=ID==k; ys=np.where(m.any(1))[0]; L=[];Rr=[]
    for v in np.linspace(ys[0],ys[-1],9).astype(int):
        q=np.where(m[v])[0]
        if len(q): L.append((q[0],v)); Rr.append((q[-1],v))
    out.append({"id":n,"points":[[round(float(a)/W*1600,1),round(float(b)/H*1000,1)] for a,b in L+Rr[::-1]]})
json.dump(out[::-1],open('themes/portfolio-theme/assets/cairn/stones.json','w'))
