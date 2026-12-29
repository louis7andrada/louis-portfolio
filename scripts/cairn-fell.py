# "The Fell": the hill under the pile on Cairn's page, in layers.
# Each layer is a cliff seen from the front: a height for every point, ledges where the rock splits, light from the upper right.
# Usage: python3 the-fell.py outdir [scale, 2: drawn twice as large, then made smaller]   writes fell.webp and fell-s.webp (the shape), fell-far.webp, fell-mid.webp, fell-near.webp (with alpha) and fog.webp
import sys, numpy as np
from multiprocessing import Pool
from PIL import Image, ImageFilter
O=sys.argv[1]; S=float(sys.argv[2]) if len(sys.argv)>2 else 2.; W,H=int(1600*S),int(2600*S)
T=np.random.default_rng(12).random((512,512)).astype(np.float32)
def n2(x,y):
    xi=np.floor(x).astype(int); yi=np.floor(y).astype(int); u=x-xi; v=y-yi; u=u*u*u*(u*(u*6-15)+10); v=v*v*v*(v*(v*6-15)+10)
    a=T[yi&511,xi&511]; b=T[yi&511,(xi+1)&511]; c=T[(yi+1)&511,xi&511]; d=T[(yi+1)&511,(xi+1)&511]
    return (a+(b-a)*u)*(1-v)+(c+(d-c)*u)*v-.5
def fbm(x,y,n,ridged=False):
    s=0; a=1.
    for i in range(n):
        k=n2(x+19.1*i,y-7.7*i); s=s+a*((.25-np.abs(k))*2 if ridged else k); a*=.52; x=x*2.05; y=y*2.05
    return s
# name, seed offset, top of the slope, half width at the top and its growth, ledge size, light, haze
LAYERS={"far":(40,.02,.10,.42,3.2,.16,.055),"mid":(7,.22,.27,.62,4.6,.62,.0),"near":(90,.60,-.55,.0,3.0,.34,.0)}
# how dark each lies on the page: in the picture, because a CSS filter on a layer this big makes scrolling heavy
DARK={"far":.42,"mid":.62,"near":.55}
# the cliff you go down beside is a shape, not a picture (as the pile is): assets/cairn/pile.js lights it with the lamp you carry.
# Six grey panels, three across and two down: normal x, normal y, light it gives back / height, where the rock is, empty.
def cell(x,y):       # broken blocks: each its own height, straight edges between them
    xi=np.floor(x).astype(int); yi=np.floor(y).astype(int); u=x-xi; v=y-yi; d1=np.full(x.shape,9.,'f4'); o=np.zeros(x.shape,'f4')
    for a in (-1,0,1):
        for b in (-1,0,1):
            X=xi+a; Y=yi+b; d=(a+T[Y&511,X&511]-u)**2+(b+T[(Y+37)&511,(X+91)&511]-v)**2; m=d<d1; d1=np.where(m,d,d1); o=np.where(m,T[(Y+201)&511,(X+17)&511],o)
    return o-.5
def shape(name="mid"):
    o,top,w0,grow,led,_,_=LAYERS[name]; yy,xx=np.mgrid[0:H,0:W].astype(np.float32); x=(xx-W/2)/W; y=yy/W
    # stepped rock, as in the far cliff: every break is an edge, none runs on for long; upright joints cut the beds into blocks
    warp=fbm(x*2+o,y*2,4); tilt=y+.12*x*np.sin(o)+.06*warp; big=fbm(x*2.6+o,y*2.1,6,True); t=tilt*led; bed=np.floor(t); fr=t-bed; out=n2(bed*7.3+o,x*2.2+bed*3.1)
    def blocks(k,wide,seed):          # beds k to the unit, each cut at its own places; every block at its own depth
        b=tilt*k+.35*n2(x*3+seed,y*3); r=np.floor(b); u=x*k*wide+T[(r.astype(int)*31+seed)&511,7]*9+.25*n2(x*k*2,b*2+seed); c=np.floor(u); e=np.minimum(np.minimum(b-r,1-(b-r))/1.,np.minimum(u-c,1-(u-c))/wide)
        return T[(r.astype(int)*17+seed)&511,(c.astype(int)*29+r.astype(int)*13)&511]-.5, np.clip(1-e/.045,0,1)
    b1,e1=blocks(9,.55,3); b2,e2=blocks(27,.6,41); b3,e3=blocks(80,.55,87); worn=np.clip(.5+2.2*fbm(x*4+o,y*4,3),0,1)
    z=.17*big+.13*out*(1-np.clip((fr-.92)/.08,0,1))+.060*b1+.026*b2*(.4+worn)+.008*b3*worn-.006*e1-.004*e2*worn+.012*fbm(x*30+o,y*42,5)
    gy,gx=np.gradient(z,1./W); n=np.stack([-gx,gy,np.ones_like(z)],-1); n/=np.linalg.norm(n,axis=2)[...,None]
    d=np.clip(y-top,0,None); step=np.floor(d*5.5+.5*n2(d*3+o,x*0+np.sign(x)*4)); q=d*5.5-step; edge=w0+grow*(np.where(x>0,1.25,.95))*(step+np.clip(q*2.6-1.3,0,1))/5.5+.13*fbm(y*4.1+o,x*0+np.sign(x)*3+5,7)+.09*out+.05*cell(x*0+np.sign(x)*3,y*17)
    cover=np.where(y>top,np.clip((edge-np.abs(x))*W/2.2/S,0,1),0)*np.clip((y-top)/.05,0,1)
    hol=np.asarray(Image.fromarray(z.astype('f4')).resize((W//32,H//32),Image.BOX).resize((W,H),Image.BICUBIC)); ao=np.clip(.72+(z-hol)*9,.18,1)
    alb=np.clip(.52+.40*fbm(x*5+o,y*6,5)+.10*fbm(x*40,y*46+o,3),.08,1)*ao
    p=[n[...,0]*.5+.5,n[...,1]*.5+.5,alb,np.clip(z*1.6+.5,0,1),cover,cover*0]
    for f,w in (("fell.webp",1024),("fell-s.webp",640)):
        k=[np.asarray(Image.fromarray(a.astype('f4')).resize((w,w*13//8),Image.LANCZOS)).clip(0,1) for a in p]
        Image.fromarray((np.block([k[:3],k[3:]])*255+.5).astype('uint8')).save(f'{O}/{f}',quality=42,method=5)
    return "shape"
def layer(name):
    if name=="shape": return shape()
    o,top,w0,grow,led,power,haze=LAYERS[name]
    yy,xx=np.mgrid[0:H,0:W].astype(np.float32); x=(xx-W/2)/W; y=yy/W; h=H/W
    warp=fbm(x*2+o,y*2,4); tilt=y+.16*x*np.sin(o)+.10*warp                          # the beds of the rock lean a little
    big=fbm(x*2.6+o,y*2.1,6,True); t=tilt*led; bed=np.floor(t); f=t-bed
    out=n2(bed*7.3+o,x*2.2+bed*3.1)                                                 # how far each bed stands out
    t2=tilt*led*4.3+.5*out; b2=np.floor(t2); f2=t2-b2; out2=n2(b2*5.1+o,x*6+b2*1.7)
    cx=x+.09*fbm(x*3+o,y*5,4); col=np.abs(n2(cx*6+bed*4.7+o,y*2.6+bed)); crack=np.clip(1-col/.018,0,1)*np.clip(n2(x*3+o,y*4+bed)*7,0,1)               # upright cracks, bed by bed
    z=.17*big+.16*out*(1-np.clip((f-.88)/.12,0,1))+.045*out2*(1-np.clip((f2-.8)/.2,0,1))-.022*crack+.020*fbm(x*30+o,y*42,5)
    gy,gx=np.gradient(z,1./W); n=np.stack([-gx,gy,np.full_like(z,1.)],-1); n/=np.linalg.norm(n,axis=2)[...,None]
    L=np.array([.72,.60,.35]); L/=np.linalg.norm(L); c=np.clip((n*L).sum(2),0,1)*power+np.clip(-n[...,0]*.8+.1,0,1)*power*.10
    k=max(2,int(.006*W)); sh=np.ones_like(z)                                         # what stands out keeps the light off what is under it
    for i in range(1,15):
        d=i*k; q=np.full_like(z,-9); q[d:,:-d]=z[:-d,d:]; sh=np.minimum(sh,np.clip(1-(q-z-d/W*.62)*42,0,1))
    c=c*(.10+.90*sh)*(.85+.5*fbm(x*50,y*60+o,3))*np.clip(.55+1.5*fbm(x*1.7+o+3,y*1.5,3),.10,1.1)
    d=np.clip(y-top,0,None); step=np.floor(d*5.5+.5*n2(d*3+o,x*0+np.sign(x)*4)); fr=d*5.5-step; edge=w0+grow*(np.where(x>0,1.25,.95))*(step+np.clip(fr*2.6-1.3,0,1))/5.5+.13*fbm(y*4.1+o,x*0+np.sign(x)*3+5,7)+.09*out
    if name=="near":                                                                 # boulders and a shoulder of rock, close by, to one side then the other
        side=np.sin(y*4.4+1.2); inside=np.where(np.sign(side)==np.sign(x),np.abs(x)-(.56-.22*np.abs(side)+.12*fbm(y*4+o,x*2,5)),-1)
    else: inside=np.where(y>top,edge-np.abs(x),-1)
    a=np.clip(inside*W/2.2/S,0,1)
    if name!="near": a*=np.clip((y-top)/.05,0,1)
    c=c*np.clip(.35+inside*7,.35,1)*np.exp(-np.clip(np.abs(x)-.20,0,None)*(1.7 if name=="mid" else .6))+haze
    c=np.clip(1-np.exp(-c*1.6),0,1)**(1/1.35)
    im=Image.fromarray(np.dstack([np.repeat((c*255*DARK[name])[...,None],3,2),a*255]).astype('uint8'))
    im=im.resize((1600,2600),Image.LANCZOS)                                          # drawn larger, so the edges of the beds are smooth
    if name=="far": im=im.filter(ImageFilter.GaussianBlur(1.2))
    im.save(f'{O}/fell-{name}.webp',quality=78,method=4); return name
def fog():
    h,w=900,1600; yy,xx=np.mgrid[0:h,0:w].astype(np.float32); x=xx/w*5; y=yy/h*3; q=fbm(x,y,5); r=fbm(x+2*q,y*1.6+q,6)
    a=np.clip(.32+1.1*r,0,1)*np.exp(-((yy/h-.5)/.20)**2)*np.clip(np.minimum(xx,w-xx)/260,0,1)
    Image.fromarray(np.dstack([np.full((h,w,3),96,'uint8'),(a*150).astype('uint8')])).save(f'{O}/fog.webp',quality=60,method=4)
if __name__=="__main__":
    fog()
    with Pool(2) as p: print(p.map(layer,["shape",*LAYERS]))
