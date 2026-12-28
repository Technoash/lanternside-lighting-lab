# Guide hairs, brows and lashes for the two people of bake.py. python3 groom.py f|m. Hair is grown from the scalp a step at a
# time and kept outside the body; brows are grown inside the library's own brow shape, so they sit where this face's brows are.
import numpy as np,pickle,sys,json
from PIL import Image
from scipy.spatial import cKDTree
SEX=sys.argv[1]; F_=SEX=='f'; d=pickle.load(open(f'/tmp/ppl-{SEX}-'+('tank' if F_ else 'tee')+'.pkl','rb')); P,N,Q,A,parts=d['P'],d['N'],d['Q'],d['A'],d['parts']; R=A['rest']; rng=np.random.default_rng(3); SEG=20
solid=[p for p in parts if p['name'] in('face','skin','top')]; body=np.concatenate([p['P'] for p in solid])*10; bn=np.concatenate([p['N'] for p in solid]); tree=cKDTree(body)
eye=(d['eyes'][0][0]+d['eyes'][1][0])/2; top=P[A['head']>.9][:,1].max(); H=top-eye[1]; print('eye',eye,'top',top)
# The hairline, by height above the eyes against how far forward: low behind the ear, up past the temple, across the brow.
c0=P-eye; z=P[:,2]; back=P[A['head']>.9][:,2].min(); T=np.concatenate([Q[:,[0,1,2]],Q[:,[0,2,3]]]); c=P[T].mean(1); hd=A['head'][T].min(1)>.75
ears=P[(A['head']>.9)&(np.abs(P[:,0])>np.abs(P[A['head']>.9][:,0]).max()-.12)]; ex,ey,ez=np.abs(ears[:,0]).mean(),ears[:,1].mean(),ears[:,2].mean(); fz=eye[2]+.12; print('ear',ex,ey,ez,'front',fz)
kz=[ez-.95,ez-.35,ez-.12,ez+.30,ez+.42,ez+.58,ez+.80,fz]; ky=[eye[1]-.95,eye[1]-.75,eye[1]+.05,eye[1]+.05,eye[1]+.16,eye[1]+.38,eye[1]+.56,eye[1]+.62] if F_ else [eye[1]-.80,eye[1]-.62,eye[1]+.10,eye[1]-.12,eye[1]+.20,eye[1]+.50,eye[1]+.66,eye[1]+.66]
line=lambda z:np.interp(z,kz,ky); ear=(np.abs(c[:,0])>ex-.20)&(((c[:,1]-ey+.03)/.36)**2+((c[:,2]-ez)/.27)**2<1)
ok=hd&(c[:,1]>line(c[:,2])+.025*np.sin(c[:,0]*19)+.02*np.sin(c[:,0]*43+1))&~ear; T=T[ok]; area=np.linalg.norm(np.cross(P[T[:,1]]-P[T[:,0]],P[T[:,2]]-P[T[:,0]]),axis=1)
def roots(k):
    t=rng.choice(len(T),k,p=area/area.sum()); u=rng.random((k,2)); f=u.sum(1)>1; u[f]=1-u[f]; w=np.stack([1-u.sum(1),u[:,0],u[:,1]],1); p=(P[T[t]]*w[...,None]).sum(1); m=(N[T[t]]*w[...,None]).sum(1); return p,m/np.linalg.norm(m,axis=1,keepdims=True)
def spread(k):
    p,m=roots(k*14); take=[0]; dd=np.linalg.norm(p-p[0],axis=1)
    for _ in range(k-1): i=dd.argmax(); take.append(i); dd=np.minimum(dd,np.linalg.norm(p-p[i],axis=1))
    return p[take],m[take]
K=640; g0,gn=spread(K); PART=.20 if F_ else -.30; side=np.where(g0[:,0]>PART,1.,-1.); up=np.clip((g0[:,1]-eye[1]-.35)/(H-.35),0,1); front=np.clip((g0[:,2]-ez)/(fz-ez),0,1); X=np.zeros((K,SEG,3)); X[:,0]=g0; unit=lambda v:v/np.maximum(np.linalg.norm(v,axis=1,keepdims=True),1e-9); fall=np.array([0,-1.,0])
def off_body(p,need,reach=1.0):
    q,k=tree.query(p,k=4); nn=unit(bn[k].mean(1)); h=((p-body[k[:,0]])*nn).sum(1); return p+nn*(np.maximum(need-h,0)*(q[:,0]<reach))[:,None],nn
firm=np.ones(SEG); headtree=cKDTree(P[A['head']>.9]); hn=N[A['head']>.9]; hp=P[A['head']>.9]
def on_head(p,lift): q,k=headtree.query(p,k=4); nn=unit(hn[k].mean(1)); return hp[k].mean(1)+(p-hp[k].mean(1))-nn*(((p-hp[k].mean(1))*nn).sum(1)-lift)[:,None],nn
def along(X,s): # points at the shares s of each line's own length
    o=np.zeros((len(X),len(s),3)); d_=np.linalg.norm(np.diff(X,axis=1),axis=2); c_=np.concatenate([np.zeros((len(X),1)),np.cumsum(d_,1)],1)
    for i in range(len(X)): [o.__setitem__((i,slice(None),k),np.interp(s*c_[i,-1] if np.ndim(s)==1 else s[i],c_[i],X[i,:,k])) for k in range(3)]
    return o
def falling(length,n_,layer,turnin=0,wave=0,pull=.24):
    X=np.zeros((K,n_,3)); X[:,0]=g0; step=length/(n_-1); parted=np.clip((g0[:,2]-ez+.25)/.35,0,1)
    dirn=unit(gn*.75+np.stack([(side*parted+np.clip(g0[:,0]/.6,-1,1)*(1-parted))*(.30*parted+.12+.50*up*parted),.10*front*up-.15-.2*(1-up),-.45-.35*front],1))
    for i in range(1,n_):
        s=i/(n_-1)*length/3.; a=np.clip(.16+1.1*s,0,.6)*(1-.45*up*(s<.2)); q=X[:,i-1]; want=unit(dirn*(1-a)[:,None]+fall*a[:,None]-np.array([0,0,1])*(.16*front*(s<.45))[:,None]-np.stack([np.sign(q[:,0])*np.clip((np.abs(q[:,0])-.62)/.5,0,1)*pull*(s>.30),0*up,0*up],1)); p=q+want*step
        for _ in range(6):
            p,_n=off_body(p,layer*np.clip(s*5,.25,1)*(1 if s<.5 else .8)+.03); f=(p[:,2]>ez+.42)&(np.abs(p[:,0])<ex-.02)&(p[:,1]<eye[1]+.42); p[f,0]+=side[f]*.06; p[f,2]-=.05; p=q+unit(p-q)*step
        dirn=unit(.55*dirn+.45*unit(p-q)); X[:,i]=p
    return X
STYLE=sys.argv[2]; ONE=False; CNT=24000; STIFF=1.
if STYLE=='long':
    X=falling(3.2,30,.028+.055*up+.045*rng.random(K)); cut=1-np.clip(.10*rng.random(K)+.16*front*up,0,.3); X=along(X,np.linspace(0,1,40)); X=np.stack([along(X[i:i+1],np.linspace(0,cut[i],SEG))[0] for i in range(K)])
    s=np.linspace(0,1,SEG)[None,:]; ph=rng.random(K)[:,None]*1.2+g0[:,:1]*1.5; amp=.13*np.clip(s*2.0-.5,0,1); X[:,:,0]+=np.sin(s*10.5+ph)*amp*.6*side[:,None]; X[:,:,2]+=np.cos(s*10.0+ph)*amp*.7
elif STYLE=='bob': # to the jaw, one blunt line, ends turned under
    X=falling(2.3,40,.03+.06*up+.05*rng.random(K),pull=.10); line_=eye[1]-1.02-.10*np.clip((ez-g0[:,2])/.8,-1,1)
    for i in range(K):
        x=X[i]; k=np.where(x[:,1]<line_[i]+.02*rng.standard_normal())[0]; e=max(k[0],8) if len(k) else 39; X[i]=along(x[None,:e+1],np.linspace(0,1,40))[0]
    X=along(X,np.linspace(0,1,SEG)); s=np.linspace(0,1,SEG); c_=np.array([0,0,ez-.15]); inw=c_-X; inw[...,1]=0; inw/=np.maximum(np.linalg.norm(inw,axis=2,keepdims=True),1e-9); X+=inw*(np.clip(s-.72,0,1)**2*2.4)[None,:,None]; X-=inw*(.10*np.exp(-((s-.62)/.18)**2))[None,:,None]*(1-front*.5)[:,None,None]
elif STYLE in('ponytail','bun'): # combed back over the head to one place, tied, then let go or wound up
    B=np.array([0.,eye[1]+(.52 if STYLE=='ponytail' else .80),back-.02+(.0 if STYLE=='ponytail' else .16)]); B,bnn=on_head(B[None],.10); B=B[0]; bnn=bnn[0]; tie=8; jit=rng.normal(size=(K,3))*.045; jit-=bnn*(jit@bnn)[:,None]; X[:,0]=g0; fine=26; Y=np.zeros((K,fine,3)); Y[:,0]=g0; goal=B+jit
    lay=.028+.050*rng.random(K)+.03*up
    for i in range(1,fine): # a step toward the tie, kept on the head
        q=Y[:,i-1]; left=goal-q; p=q+left/(fine-i); p,_n=on_head(p,lay*np.clip(i/5,.35,1)+(.035*np.clip((i-fine*.7)/(fine*.3),0,1))); Y[:,i]=p if i<fine-1 else goal
    for _ in range(3): Y[:,1:-1]=.5*Y[:,1:-1]+.25*(Y[:,:-2]+Y[:,2:])
    X[:,:tie+1]=along(Y,np.linspace(0,1,tie+1)); r2=rng.random(K)**.5; an=rng.random(K)*2*np.pi; m_=SEG-1-tie; U=np.array([1.,0,0]); Vv=np.cross(bnn,U)
    if STYLE=='ponytail':
        L_=(2.7+.25*rng.standard_normal(K)); t_=np.linspace(0,1,m_+1)[1:]
        for i,t in enumerate(t_): out=.62*(1-np.exp(-3.2*t)); drop=np.maximum(0,t-.02)**1.25; fat=.20*np.sin(np.pi*min(1,t*.85+.15))**.7*(1-.35*t); X[:,tie+1+i]=B+np.stack([fat*r2*np.cos(an)+.07*np.sin(t*7+an*.3),.10*np.sin(np.pi*min(t*3,1))-drop*L_*.93+fat*.2*r2*np.sin(an),bnn[2]*out*1.0+fat*r2*np.sin(an)*.9-.10*np.sin(t*5)],1)
        for i in range(tie+1,SEG): X[:,i],_n=off_body(X[:,i],.06+.1*r2)
        firm[:tie+1]=30; firm[tie+1:]=np.linspace(3,.8,m_)
    else:
        c_=B+bnn*.26; 
        for i in range(m_): t=(i+1)/m_; a_=an+t*2*np.pi*1.05; tilt=(rng.normal(size=K)*.35)*0+np.sin(an*3)*.55; R_=.12+.26*r2; X[:,tie+1+i]=c_+U*(np.cos(a_)*R_)[:,None]+Vv*(np.sin(a_)*R_*np.cos(tilt))[:,None]+bnn*(np.sin(a_)*R_*np.sin(tilt)+.10*np.cos(an*2))[:,None]
        firm[:]=30
    # A few that got away, in front of the ears.
    lo=np.where((g0[:,2]>ez+.28)&(np.abs(g0[:,0])>.45)&(up<.75))[0]; lo=rng.choice(lo,min(len(lo),9),False); F0=falling(1.55 if STYLE=='ponytail' else 1.3,SEG,.05+0*up,pull=.05); F0[...,0]=np.sign(F0[...,0])*np.minimum(np.abs(F0[...,0]),np.maximum(np.abs(F0[:,:1,0]),ex-.10+.07*rng.random((K,1)))+.05*np.sin(np.linspace(0,4,SEG))[None]); F0=np.concatenate([F0[:,:1],F0[:,1:]],1)
    for i in range(1,SEG): F0[:,i],_n=off_body(F0[:,i],.03+0*up)
    X[lo]=F0[lo]; LOOSE=lo; FIRM=np.tile(firm,(K,1)); FIRM[lo]=2.
elif STYLE=='buzz':
    X=g0[:,None]+unit(gn*.8+np.array([0,-.5,.25])+.15*rng.normal(size=(K,3)))[:,None]*(np.linspace(0,1,SEG)[None,:,None]*(.045+.03*up)[:,None,None]); STIFF=60.; CNT=26000
else:
    crown=np.clip((up-.42)/.30,0,1); crown=crown*crown*(3-2*crown); messy=unit(rng.normal(size=(K,3)))
    if STYLE=='crop': length=(.10+.10*up)*(1-crown)+crown*(.52+.16*front)*(1+.10*rng.standard_normal(K)); flow=(1-crown)[:,None]*np.stack([0*up,-1+0*up,-.55+.3*front],1)+crown[:,None]*np.stack([.45+0*up,.10+.35*front,.95-.10*front],1); high=.085; mess=.24; rise=.45*front
    elif STYLE=='sidepart': length=(.14+.14*up)*(1-crown)+crown*np.where(g0[:,0]>PART,.62+.26*front,.34)*(1+.06*rng.standard_normal(K)); lr=np.where(g0[:,0]>PART,.62,-.35); flow=(1-crown)[:,None]*np.stack([0*up,-1+0*up,-.75+.2*front],1)+crown[:,None]*np.stack([lr,.30*front,-.95+.10*front],1); high=.05+.10*front; mess=.05; rise=.70*front-.25
    else: length=(.16+.20*up)*(1-crown)+crown*(.50+.10*front)*(1+.12*rng.standard_normal(K)); flow=unit(gn+.6*messy+np.array([0,-.1,.12])*(1-crown)[:,None]); high=.14*crown+.06; mess=.5; rise=.1+0*up
    step=length/(SEG-1); dirn=unit(gn*(.70+rise*crown+.15*crown)[:,None]+flow*.75+messy*mess*crown[:,None])
    for i in range(1,SEG):
        s=i/(SEG-1); q,k=tree.query(X[:,i-1],k=4); nn=unit(bn[k].mean(1)); f=flow-nn*(flow*nn).sum(1)[:,None]; bend=.30 if STYLE=='sidepart' else .18 if STYLE!='curls' else .10; want=unit(dirn*(1-bend)+unit(f)*bend*(1+s)+fall*.05*crown[:,None]); p=X[:,i-1]+want*step[:,None]
        for _ in range(3): p,_n=off_body(p,(.02+high*crown*np.clip(s*3,0,1)*(1-.35*s))); p=X[:,i-1]+unit(p-X[:,i-1])*step[:,None]
        dirn=unit(p-X[:,i-1])*.8+dirn*.2; X[:,i]=p
    STIFF=14. if STYLE!='curls' else 10.
    if STYLE=='curls': # each guide a loose spring; hairs keep to one guide, so the curls stay apart
        ONE=True; s=np.linspace(0,1,SEG); t_=unit((X[:,-1]-X[:,0])); a=unit(np.cross(t_,messy)); b=np.cross(t_,a); r=(.030+.030*crown)[:,None]*np.clip(s*5,0,1)[None,:]; w_=(s[None,:]*(1.2+1.9*crown)[:,None]*2*np.pi*np.where(rng.random(K)<.5,1,-1)[:,None]+rng.random(K)[:,None]*6.28); X=X*1.0+(a[:,None]*(np.cos(w_)*r)[...,None]+b[:,None]*(np.sin(w_)*r)[...,None])
        for i in range(1,SEG): X[:,i],_n=off_body(X[:,i],.03)
if STYLE not in('buzz','curls','ponytail','bun'):
    for _ in range(2): X[:,2:-1]=.5*X[:,2:-1]+.25*(X[:,1:-2]+X[:,3:])
if 'FIRM' not in globals(): FIRM=np.tile(firm*STIFF,(K,1))
if np.isnan(X).any(): raise SystemExit('nan in '+STYLE)
# ---- brows
fixed=[];fmove=[]; t=np.linspace(0,1,SEG)[:,None]
def add(p,dr,L,curl,mv): fixed.append(p+unit(dr[None])[0]*L*t+np.array(curl)*L*t*t); fmove.append(mv)
b=d['brow']; img=np.asarray(Image.open(f"/tmp/mha/package/public/data/proxies/eyebrows/{'eyebrow001' if F_ else 'eyebrow008'}/textures/{'eyebrow001' if F_ else 'eyebrow008'}.png"),np.float32)/255; bq=np.concatenate([b['Q'][:,[0,1,2]],b['Q'][:,[0,2,3]]]); bu=np.concatenate([b['U'][:,[0,1,2]],b['U'][:,[0,2,3]]]); ar=np.linalg.norm(np.cross(b['P'][bq[:,1]]-b['P'][bq[:,0]],b['P'][bq[:,2]]-b['P'][bq[:,0]]),axis=1); face=cKDTree(P)
want=430 if F_ else 520; got=0; rows=[]
while got<want:
    i=rng.choice(len(bq),4000,p=ar/ar.sum()); u=rng.random((4000,2)); f=u.sum(1)>1; u[f]=1-u[f]; w=np.stack([1-u.sum(1),u[:,0],u[:,1]],1)[...,None]; uv=(bu[i]*w).sum(1); a=img[np.clip(((1-uv[:,1])*512).astype(int),0,511),np.clip((uv[:,0]*512).astype(int),0,511),3]; k=np.where(rng.random(4000)<a*1.1)[0]; rows.append(((b['P'][bq[i]]*w).sum(1)[k],[(m[bq[i]]*w).sum(1)[k] for m in b['M']])); got+=len(k)
bp=np.concatenate([r[0] for r in rows])[:want]; bm=[np.concatenate([r[1][j] for r in rows])[:want] for j in range(len(d['lash']['M']))]; print('brow above the eye, dm',(bp[:,1].mean()-eye[1]).round(3))
for sx in (1,-1):
    m=np.where(bp[:,0]*sx>0)[0]; x=np.abs(bp[m,0]); lo,hi=np.quantile(x,.01),np.quantile(x,.99)
    for i in m:
        s=np.clip((abs(bp[i,0])-lo)/(hi-lo),0,1); _,k=face.query(bp[i],k=6); nn=N[k].mean(0); nn/=np.linalg.norm(nn); p=bp[i]+nn*(((P[k].mean(0)-bp[i])@nn)+.003); hi_=rng.normal()*.12; dr=np.array([sx*(.45+1.0*s),.80-1.15*s+hi_,0.]); dr-=nn*(dr@nn); add(p,unit(dr[None])[0]+nn*.10,(.060 if F_ else .068)*(1-.25*s)+.015*rng.random(),[0,-.10,0],[bm[j][i] for j in range(len(bm))])
nb=len(fixed)
# ---- lashes, from the edge of each lid; they ride the blink
L=d['lash']; lp=L['P']
for g in sorted({g for g,_ in L['F']}):
    f=np.array([f for h,f in L['F'] if h==g]); v=np.unique(f); upper=lp[v][:,1].mean()>lp[np.unique([v for h,f in L['F'] if h[:8]==g[:8] for v in f])][:,1].mean(); ec=d['eyes'][0 if '-l-' in g else 1][0]
    # The strip's inner edge lies on the lid: each quad's vertex nearer the eye is a root, the one across from it the tip.
    e=np.unique(np.sort(np.concatenate([np.stack([f[:,i],f[:,(i+1)%4]],1) for i in range(4)]),1),axis=0); dd=np.linalg.norm(lp-ec,axis=1); near=np.abs(dd[e[:,0]]-dd[e[:,1]]); e=e[near>np.quantile(near,.5)]; a=np.where(dd[e[:,0]]<dd[e[:,1]],e[:,0],e[:,1]); z_=np.where(dd[e[:,0]]<dd[e[:,1]],e[:,1],e[:,0]); o=np.argsort(lp[a][:,0]); a,z_=a[o],z_[o]; cnt=(70 if upper else 14) if F_ else (44 if upper else 0)
    for _ in range(cnt):
        q=rng.random()*(len(a)-1); i=int(q); fr=q-i; mix=lambda X:X[a[i]]*(1-fr)+X[a[i+1]]*fr; tip=lp[z_[i]]*(1-fr)+lp[z_[i+1]]*fr; r=mix(lp); dr=tip-r; dr=dr/np.linalg.norm(dr); add(r-dr*.004,dr,((.075 if upper else .022) if F_ else .045)*(.8+.35*rng.random()),[0,.55 if upper else -.15,0],[mix(m) for m in L['M']])
F=np.array(fixed); FM=np.array(fmove).transpose(1,0,2); print('fixed',len(F),'brows',nb)
# ---- every drawn hair and its three guides
r0,_=roots(CNT); np.save(f'/tmp/roots-{SEX}.npy',r0); s=np.where(r0[:,0]>PART,1.,-1.); ids=np.zeros((CNT,3),int); w=np.zeros((CNT,3)); whole=(r0[:,2]<ez-.15) if STYLE in('long','bob','sidepart') else np.ones(CNT,bool)
for sd in (1,-1,0):
    a=np.where(side==sd)[0] if sd else np.arange(K); bb=np.where((s==sd)&~whole)[0] if sd else np.where(whole)[0]
    if len(bb)==0: continue
    dd,k=cKDTree(g0[a]).query(r0[bb],k=3); ids[bb]=a[k]; ww=1/(dd+.02)**2; w[bb]=ww/ww.sum(1,keepdims=True)
if STYLE in('ponytail','bun'): m=np.isin(ids[:,0],LOOSE); w[m]=[1,0,0]; m=~m; w[m]=np.where(np.isin(ids[m],LOOSE),0,w[m]+1e-9); w[m]/=w[m].sum(1,keepdims=True)
if ONE: w[:]=[1.,0,0]
colour=[.155,.082,.040] if F_ else [.050,.030,.019]; i=rng.choice(CNT,9000,False); drawn=(X[ids[i]]*w[i][:,:,None,None]).sum(1); drawn=drawn+(r0[i]-drawn[:,0])[:,None]*np.linspace(1,.45,SEG)[None,:,None]
pickle.dump(dict(X=X,fixed=F,fmove=FM,drawn=drawn,colour=np.array(colour)),open(f'/tmp/hair-{SEX}-{STYLE}.pkl','wb'))
# ---- one file: a JSON head, then the numbers. Metres, feet at 0.
foot=min(p['P'][:,1].min() for p in parts); lift=np.array([0,-foot,0]); blobs=[];at=0;head={'meshes':[],'strands':{}}
def put(a):
    global at; b_=a.tobytes(); b_+=b'\0'*(-len(b_)%4); o=at; blobs.append(b_); at+=len(b_); return [o,int(a.size)]
A0=np.concatenate([X,F]); qd,qk=tree.query(A0.reshape(-1,3),k=4); on=unit(bn[qk].mean(1)); off=np.clip(((A0.reshape(-1,3)-body[qk[:,0]])*on).sum(1),0,3); al=A0*.1+lift; rr=np.concatenate([r0,F[:,0]])*.1+lift; ii=np.concatenate([ids,np.repeat((K+np.arange(len(F)))[:,None],3,1)]); ww=np.concatenate([w,np.tile([1.,0,0],(len(F),1))])
head['strands']={'segments':SEG,'guides':K,'fixed':len(F),'count':CNT+len(F),'firm':put(FIRM.astype(np.float32)),'short':not F_,'colour':colour,'points':put(al.astype(np.float32)),'out':put(np.concatenate([on,off[:,None]*.1],1).astype(np.float32)),'root':put(rr.astype(np.float32)),'ids':put(ii.astype(np.uint16)),'weights':put(ww[:,:2].astype(np.float32)),'moves':put((FM*.1).astype(np.float32))}
head['head']=((eye+np.array([0,.05,-.7]))*.1+lift).tolist(); j=json.dumps(head).encode(); j+=b' '*(-len(j)%4); out=f'../../public/town/hair-{SEX}-{STYLE}.bin'; import struct; open(out,'wb').write(struct.pack('<I',len(j))+j+b''.join(blobs)); print('bytes',at,'head',head['head'])
