# Two adults from MakeHuman's CC0 base mesh and its CC0 clothes and skins (tools/person/): shaped, posed, dressed, with
# their expressions as shapes to blend. python3 bake.py f tank|dress, m tee|shirt. Decimetres in, metres out.
import numpy as np,json,pickle,sys
from scipy.spatial import cKDTree
from PIL import Image
from load import *
SEX=sys.argv[1]; FIT=sys.argv[2]; F_=SEX=='f'; LIB='/tmp/mha/package/public/data/'; rng=np.random.default_rng(7)
V,T,F,FT,G=load(); n=len(V); S0=V.copy(); word='female' if F_ else 'male'
T_=lambda name:target(name,n)
for e,w in zip(['caucasian','asian','african'],[.5,.3,.2] if F_ else [.55,.2,.25]): S0+=T_(f'macrodetails/{e}-{word}-young')*w
for k,w in ({'averagemuscle-averageweight':.6,'averagemuscle-minweight':.4} if F_ else {'averagemuscle-averageweight':.55,'maxmuscle-averageweight':.45}).items(): S0+=T_(f'macrodetails/universal-{word}-young-{k}')*w
both=lambda a,w:[(f'{s}-{a}',w) for s in 'lr']
face=[*[(f'eyes/{x}',w) for x,w in both('eye-scale-incr',.25)],*[(f'cheek/{x}',w) for x,w in both('cheek-bones-incr',.25)],('nose/nose-scale-horiz-decr',.3),('nose/nose-point-up',.15),('mouth/mouth-upperlip-volume-incr',.25),('mouth/mouth-lowerlip-volume-incr',.2),('head/head-oval',.35),('forehead/forehead-scale-vert-decr',.35)] if F_ else [*[(f'cheek/{x}',w) for x,w in both('cheek-bones-incr',.3)],('head/head-rectangular',.25),('mouth/mouth-scale-vert-decr',.2),('mouth/mouth-lowerlip-volume-decr',.25),('chin/chin-width-incr',.25),('chin/chin-prominent-incr',.2),('forehead/forehead-scale-vert-decr',.2)]
for t,w in face: S0+=T_(t)*w
U='expression/units/caucasian/'; rest=T_(U+'mouth-corner-puller')*(.16 if F_ else .10)+T_(U+'mouth-compression')*.1; S0+=rest
# What the face can do, each a shape added by how much of it is wanted. The order is town/face.ts's: SHAPES.
t_=lambda *a:sum(T_(U+x)*w for x,w in a); lr=lambda x,w:[(x.replace('*','left'),w),(x.replace('*','right'),w)]
MOVES=[t_(*lr('eye-*-closure',1)), t_(('mouth-corner-puller',.55),*lr('eye-*-slit',.25))+(T_('cheek/l-cheek-trans-up')+T_('cheek/r-cheek-trans-up'))*.35, t_(*lr('eyebrows-*-up',1),*lr('eyebrows-*-extern-up',.5)), t_(*lr('eye-*-slit',.8),*lr('eyebrows-*-down',.35)),
 t_(('mouth-open',.62)), t_(('mouth-retraction',.8),('mouth-corner-puller',.12)), t_(('mouth-pursing',.62),('mouth-eversion',.25)), t_(('mouth-compression',.8)),
 t_(('mouth-elevation',.9),('mouth-parling',.6)), t_(('mouth-depression',.9)), t_(('mouth-depression-retraction',.6)), t_(('mouth-eversion',.9),('mouth-pursing',.2)),
 t_(*lr('eyebrows-*-inner-up',1)), t_(*lr('nose-*-elevation',.8),*lr('eyebrows-*-down',.5)), t_(*lr('eyebrows-*-down',1)), t_(*lr('eye-*-opened-up',1))]
lips=np.linalg.norm(T_(U+'mouth-eversion'),axis=1); lips=np.clip(lips/np.quantile(lips[lips>1e-4],.93),0,1)
sk=json.load(open(D+'rigs/default.mhskel')); W=json.load(open(D+'rigs/default_weights.mhw'))['weights']; joint=lambda S,j:S[sk['joints'][j]].mean(0); kids={}
for b,v in sk['bones'].items(): kids.setdefault(v['parent'],[]).append(b)
def under(b): return [b]+[x for c in kids.get(b,[]) for x in under(c)]
def wsum(bs):
    w=np.zeros(n)
    for b in bs:
        for i,x in W.get(b,[]): w[i]+=x
    return w
total=wsum(sk['bones']); bodyv=np.unique(np.array([f for f,g in zip(F,G) if g=='body'])); loose=total<1e-3; near=np.arange(n); near[loose]=bodyv[cKDTree(S0[bodyv]).query(S0[loose])[1]]
fw={}
def share(b):
    if b not in fw: fw[b]=(wsum(under(b))/np.maximum(total,1e-6))[near]
    return fw[b]
def turn(X,bone,axis,deg):
    w=share(bone)[:,None]; c=joint(X,bone+'____head'); a=np.radians(deg); k=np.array(axis,float); k/=np.linalg.norm(k); K=np.array([[0,-k[2],k[1]],[k[2],0,-k[0]],[-k[1],k[0],0]]); R=np.eye(3)+np.sin(a)*K+(1-np.cos(a))*K@K; return X*(1-w)+((X-c)@R.T+c)*w
def pose(X):
    for s,x in (('L',1),('R',-1)):
        k=1 if x>0 else .9; X=turn(X,'shoulder01.'+s,[0,0,1],(-7 if F_ else -5)*x); X=turn(X,'upperarm01.'+s,[0,0,1],(-28 if F_ else -25)*x*k); X=turn(X,'upperarm01.'+s,[1,0,0],4*x); X=turn(X,'lowerarm01.'+s,[1,0,0],20*k); X=turn(X,'lowerarm01.'+s,[0,1,0],-14*x)
    for s in 'LR': # hands at ease: fingers together and gently curled, more toward the little one; the thumb alongside
        J=lambda b:joint(X,b+'____head'); mid=J('finger3-2.'+s)-J('finger3-1.'+s); mid/=np.linalg.norm(mid); across=J('finger2-1.'+s)-J('finger5-1.'+s); palm=np.cross(mid,across); palm/=np.linalg.norm(palm); palm=palm if (J('finger1-3.'+s)-J('finger1-1.'+s))@palm>0 else -palm; hinge=np.cross(mid,palm)
        for f in range(2,6):
            d=J(f'finger{f}-2.{s}')-J(f'finger{f}-1.{s}'); d-=palm*(d@palm); d/=np.linalg.norm(d); X=turn(X,f'finger{f}-1.{s}',palm,.8*np.degrees(np.arctan2(np.cross(d,mid)@palm,d@mid)))
            for i,a_ in zip((1,2,3),(17,27,16)): X=turn(X,f'finger{f}-{i}.{s}',hinge,a_+3*(f-2))
        X=turn(X,'finger1-1.'+s,palm,(1 if np.cross(J('finger1-2.'+s)-J('finger1-1.'+s),mid)@palm>0 else -1)*16); X=turn(X,'finger1-2.'+s,hinge,10); X=turn(X,'finger1-3.'+s,hinge,14)
    X=turn(X,'neck02',[0,0,1],3 if F_ else -2); return turn(X,'neck02',[1,0,0],1.5)
BONES=[('root','root',-1),('spine','spine04',0),('chest','spine02',1),('neck','neck01',2),('head','head',3)]
for x in 'LR': b=len(BONES); BONES+=[('clav'+x,'clavicle.'+x,2),('arm'+x,'upperarm01.'+x,b),('fore'+x,'lowerarm01.'+x,b+1),('hand'+x,'wrist.'+x,b+2)]
for x in 'LR': b=len(BONES); BONES+=[('thigh'+x,'upperleg01.'+x,0),('shin'+x,'lowerleg01.'+x,b),('foot'+x,'foot.'+x,b+1)]
anchor={b[1]:i for i,b in enumerate(BONES)}
def ours(b):
    while b and b not in anchor: b=sk['bones'][b]['parent']
    return anchor.get(b,0)
WB=np.zeros((n,len(BONES)))
for b,l in W.items():
    k=ours(b)
    for i,x in l: WB[i,k]+=x
WB=WB[near]; WB/=np.maximum(WB.sum(1,keepdims=True),1e-6)
S=pose(S0); PIV=np.array([joint(S,b[1]+'____head') for b in BONES]); M=[pose(S0+m)-S for m in MOVES]; arm=(share('upperarm01.L')+share('upperarm01.R')); headw=share('neck02')
def smoothcc(P,Q,attrs):
    e=np.sort(np.stack([Q,np.roll(Q,-1,1)],2).reshape(-1,2),1); E,inv,cnt=np.unique(e,axis=0,return_inverse=True,return_counts=True); inv=inv.reshape(-1,4); nv,nf,ne=len(P),len(Q),len(E)
    def go(X):
        fc=X[Q].mean(1); es=np.zeros((ne,)+X.shape[1:]); np.add.at(es,inv.ravel(),np.repeat(fc,4,0)); mid=X[E].mean(1); ins=(cnt==2); r=lambda v:v.reshape((-1,)+(1,)*(X.ndim-1)); ep=np.where(r(ins),(X[E].sum(1)+es)/4,mid)
        vf=np.zeros_like(X); np.add.at(vf,Q.ravel(),np.repeat(fc,4,0)); k=np.bincount(Q.ravel(),minlength=nv); ve=np.zeros_like(X); np.add.at(ve,E.ravel(),np.repeat(mid,2,0)); ke=np.bincount(E.ravel(),minlength=nv); k1=np.maximum(k,1); vp=(vf/r(k1)+2*ve/r(np.maximum(ke,1))+(r(k1)-3)*X)/r(k1)
        b=np.zeros(nv,bool); b[E[~ins].ravel()]=True; be=np.zeros_like(X); np.add.at(be,E[~ins].ravel(),np.repeat(mid[~ins],2,0)); return np.concatenate([np.where(r(b),(be+2*X)/4,vp),ep,fc])
    i=np.arange(nf); fv=nv+ne+i; ev=nv+inv; nq=np.stack([np.stack([Q[:,c],ev[:,c],fv,ev[:,(c+3)%4]],1) for c in range(4)],1).reshape(-1,4); return go(P),nq,{k:go(v) for k,v in attrs.items()}
tris=lambda Q:np.concatenate([Q[:,[0,1,2]],Q[:,[0,2,3]]])
def normals(P,Q):
    a=np.cross(P[Q[:,2]]-P[Q[:,0]],P[Q[:,3]]-P[Q[:,1]]); N=np.zeros_like(P); [np.add.at(N,Q[:,c],a) for c in range(4)]; return N/np.maximum(np.linalg.norm(N,axis=1,keepdims=True),1e-9)
def paint(path): return (np.asarray(Image.open(LIB+path).convert('RGB'),np.float32)/255)**2.2
def look(img,uv): # bilinear, v up
    h,w,_=img.shape; x=np.clip(uv[:,0]*w-.5,0,w-1.001); y=np.clip((1-uv[:,1])*h-.5,0,h-1.001); i=x.astype(int); j=y.astype(int); a=(x-i)[:,None]; b=(y-j)[:,None]; return (img[j,i]*(1-a)+img[j,i+1]*a)*(1-b)+(img[j+1,i]*(1-a)+img[j+1,i+1]*a)*b
def cornercolour(img,uvQ,UV,Q,nv): # each vertex takes the mean of its corners' colours: seams meet in the middle
    c=look(img,UV[uvQ.ravel()]); o=np.zeros((nv,3)); np.add.at(o,Q.ravel(),c); return o/np.maximum(np.bincount(Q.ravel(),minlength=nv),1)[:,None]
def split(uvQ,UV): # the picture's own coordinates, halved with the faces, straight not smoothed
    e=np.sort(np.stack([uvQ,np.roll(uvQ,-1,1)],2).reshape(-1,2),1); E,inv=np.unique(e,axis=0,return_inverse=True); inv=inv.reshape(-1,4)+len(UV); f=len(UV)+len(E)+np.arange(len(uvQ)); nq=np.stack([np.stack([uvQ[:,c],inv[:,c],f,inv[:,(c+3)%4]],1) for c in range(4)],1).reshape(-1,4); return nq,np.concatenate([UV,UV[E].mean(1),UV[uvQ].mean(1)])
isbody=[i for i,g in enumerate(G) if g=='body']; quads=np.array([F[i] for i in isbody]); uvq=np.array([FT[i] for i in isbody]); used=np.unique(quads); re=-np.ones(n,int); re[used]=np.arange(len(used)); Q=re[quads]; A={'lips':lips[used],'arm':arm[used],'head':headw[used],'rest':S0[used],'w':WB[used],**{f'm{i}':m[used] for i,m in enumerate(M)}}; P,Q,A=smoothcc(S[used],Q,A); uvq,UV=split(uvq,T); N=normals(P,Q); y=P[:,1]
def noise(p,f,seed):
    r=np.random.default_rng(seed); o=0
    for _ in range(7): d=r.normal(size=3); d/=np.linalg.norm(d); o=o+np.sin(p@d*f*r.uniform(.6,1.5)+r.uniform(0,6.3))
    return o/7*1.6
# ---- clothes, fitted to this body as the library fits them: each point hangs from three of the body's
def piece(name):
    j=json.load(open(LIB+f'proxies/clothes/{name}/{name}.json')); r=np.array(j['ref_vIdxs']); w=np.array(j['weights']); off=np.array(j['offsets']); f=np.array(j['faces']).reshape(-1,10); q=f[:,1:5]; return r,w,off,q,f[:,6:10],np.array(j['uvs'][0]).reshape(-1,2)
def fitted(name,X=None):
    r,w,off,q,uq,uv=piece(name); X=S if X is None else X; return (X[r]*w[...,None]).sum(1)+off,q,uq,uv,(arm[r]*w).sum(1),(S0[r]*w[...,None]).sum(1)+off,(WB[r]*w[...,None]).sum(1)
def comps(q,nv):
    from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components as cc
    e=np.concatenate([np.stack([q[:,c],q[:,(c+1)%4]],1) for c in range(4)]); return cc(coo_matrix((np.ones(len(e)),(e[:,0],e[:,1])),(nv,nv)),False)[1]
def edges(Q): e=np.sort(np.concatenate([np.stack([Q[:,c],Q[:,(c+1)%4]],1) for c in range(4)]),1); e=e[e[:,0]!=e[:,1]]; return np.unique(e,axis=0,return_counts=True)
def ring(X,E): o=np.zeros_like(X); k=np.zeros(len(X)); np.add.at(o,E[:,0],X[E[:,1]]); np.add.at(o,E[:,1],X[E[:,0]]); np.add.at(k,E[:,0],1); np.add.at(k,E[:,1],1); return o/np.maximum(k,1).reshape((-1,)+(1,)*(X.ndim-1))
def cut(X,Q,field,*more): # cut cloth exactly along field = 0; what is left is triangles, written as quads with a doubled corner
    T_=tris(Q); v=field; inn=v>0; E=np.sort(np.concatenate([T_[:,[0,1]],T_[:,[1,2]],T_[:,[2,0]]]),1); E=np.unique(E[inn[E[:,0]]!=inn[E[:,1]]],axis=0); t=v[E[:,0]]/(v[E[:,0]]-v[E[:,1]]); at={(a,b):len(X)+i for i,(a,b) in enumerate(map(tuple,E))}; mid=lambda V_:V_[E[:,0]]+(V_[E[:,1]]-V_[E[:,0]])*(t if V_.ndim==1 else t[:,None]); X=np.concatenate([X,mid(X)]); more=[np.concatenate([m,mid(m)]) for m in more]; out=[]
    for a,b,c in T_:
        k=inn[[a,b,c]].sum()
        if k==3: out.append((a,b,c,c)); continue
        if k==0: continue
        while not (inn[a] and (k==1 or inn[b])): a,b,c=b,c,a
        p=lambda i,j:at[(min(i,j),max(i,j))]
        out.append((a,p(a,b),p(a,c),p(a,c)) if k==1 else (a,b,p(b,c),p(a,c)))
    return X,np.array(out),more
def tidy(X,Q,*a): u=np.unique(Q); r=-np.ones(len(X),int); r[u]=np.arange(len(u)); return X[u],r[Q],[b[u] for b in a]
def clear(X,Q,gap,rounds=4,only=None): # `only`: which of the body matters (trousers do not make room for a hand that rests on them)
    B_=np.arange(len(P)) if only is None else np.where(only)[0]; t=cKDTree(P[B_]); E,c=edges(Q)
    for i in range(rounds):
        d,k=t.query(X,k=3); k=B_[k]; nn=N[k].mean(1); nn/=np.linalg.norm(nn,axis=1,keepdims=True); h=((X-P[k].mean(1))*nn).sum(1); need=np.clip(gap-h,0,.3)*(d[:,0]<.6)
        if i<rounds-1: need=np.maximum(need,ring(need,E)*.9); 
        X=X+nn*need[:,None]
        if i<rounds-1: Y=ring(X,E); rim=np.zeros(len(X),bool); rim[E[c==1].ravel()]=True; X=np.where(rim[:,None],X,.6*X+.4*Y)
    return X
def relaxrim(X,Q,k):
    E,c=edges(Q); B=E[c==1]; m=np.zeros(len(X),bool); m[B.ravel()]=True
    for _ in range(k): X=np.where(m[:,None],.5*X+.5*ring(X,B),X)
    return X
def hem(X,Q,thick): # a turned edge: the rim folded back toward the body, so cloth has a thickness
    E,c=edges(Q); NN=normals(X,Q); fe={}; e=np.concatenate([np.stack([Q[:,c_],Q[:,(c_+1)%4]],1) for c_ in range(4)]); key=np.sort(e,1); rim={tuple(x) for x in E[c==1]}; pick=np.array([tuple(x) in rim for x in key]); b=e[pick]; u=np.unique(b); r=-np.ones(len(X),int); r[u]=len(X)+np.arange(len(u)); full=ring(X,E)-X; B=E[c==1]
    for _ in range(12): full=.4*full+.6*ring(full,B)
    for _ in range(12): NN=np.where(np.isin(np.arange(len(X)),u)[:,None],.4*NN+.6*ring(NN,B),NN)
    k_=cKDTree(P).query(X,k=6)[1]; NN=N[k_].mean(1) if X[:,1].max()>3 or not DRESS else NN; NN/=np.maximum(np.linalg.norm(NN,axis=1,keepdims=True),1e-9); inward=full[u]; inward/=np.maximum(np.linalg.norm(inward,axis=1,keepdims=True),1e-9); X2=np.concatenate([X,X[u]-NN[u]*thick,X[u]-NN[u]*thick+inward*.10]); r2=np.where(r>=0,r+len(u),-1); q=np.concatenate([np.stack([b[:,1],b[:,0],r[b[:,0]],r[b[:,1]]],1),np.stack([r[b[:,1]],r[b[:,0]],r2[b[:,0]],r2[b[:,1]]],1)]); return X2,np.concatenate([Q,q]),np.concatenate([np.arange(len(X)),u,u])
# What each outfit is: the top's pattern, how it is cut, its colour; the bottoms', how far down the thigh, how loose, their colour (None: the picture's own).
JF,JM='female_casualsuit01','male_casualsuit06'; RED=(.30,.016,.022); WHITE=(.52,.51,.49)
# ... and each cloth's weave (src/engine/gpu/fabric.wgsl.ts), how much looser than the pattern it hangs, and a skirt: length, flare, folds, tiers.
CFG={('f','tank'):dict(cut='vneck',top=(.020,.020,.023),tw='rib',low=(.045,.075,.135),lw='denim',straight=.30),
 ('f','gym'):dict(cut='crop',top=WHITE,tw='jersey',suit='female_sportsuit01',leg=.40,low=(.016,.016,.020),lw='stretch'),
 ('f','run'):dict(cut='racer',top=(.52,.21,.33),tw='sleek',leg=.34,flare=.42,low=(.50,.50,.51),lw='nylon'),
 ('f','shorts'):dict(cut='crop',top=(.055,.075,.125),tw='jersey',suit='female_casualsuit02',flare=.05,low=(.20,.30,.45),lw='denim'),
 ('f','dress'):dict(cut='high',top=RED,tw='knit',skirt=(7.2,.10,.02,0),sc=RED,sw='knit'),
 ('f','skirt'):dict(cut='cami',top=(.62,.60,.26),tw='linen',skirt=(5.7,.42,.12,0),sc=WHITE,sw='linen'),
 ('f','maxi'):dict(cut='high',top=(.085,.080,.085),tw='jersey',skirt=(8.9,1.15,.24,3),sc=WHITE,sw='linen'),
 ('m','tee'):dict(cut='tee',top=(.016,.016,.018),tw='jersey',loose=.10,low=(.30,.41,.54),lw='denim',straight=.18),
 ('m','shorts'):dict(cut='tee',top=(.125,.118,.122),tw='washed',loose=.20,leg=.84,flare=.26,low=(.018,.018,.020),lw='nylon'),
 ('m','gym'):dict(cut='singlet',top=(.10,.13,.17),tw='sleek',loose=.05,leg=.58,flare=.34,low=(.020,.021,.024),lw='nylon'),
 ('m','linen'):dict(suitT='male_casualsuit03',cut='sleeves',top=(.56,.54,.47),tw='linen',loose=.06,leg=.80,flare=.24,low=(.40,.32,.22),lw='drill'),
 ('m','shirt'):dict(suitT='male_casualsuit03',cut='shirt',top=(.115,.165,.235),tw='linen',low=(.045,.065,.11),lw='denim',straight=.10)}[(SEX,FIT)]
suit=CFG.get('suitT',JF if F_ else JM); suitB=CFG.get('suit',JF if F_ else JM); CUT=CFG['cut']; TOPC=CFG['top']; LEG=CFG.get('leg'); FLARE=CFG.get('flare',0); LOWC=CFG.get('low'); SKIRT=CFG.get('skirt'); DRESS=SKIRT is not None; LOOSE=CFG.get('loose',0); STRAIGHT=CFG.get('straight',0)
def halves(suit,upper):
    X,q,uq,uv,ar,X0,wb=fitted(suit); cid=comps(q,len(X)); size=np.bincount(cid); mean=np.array([X[cid==c][:,1].mean() for c in range(cid.max()+1)]); lim=1.2 if F_ else 2.2; return X,q,uq,uv,ar,X0,wb,(((mean>lim)==upper)&(size>(0 if upper and not F_ else 300)))[cid]
def half(got,levels):
    X,q,uq,uv,ar,X0,wb,mask=got; f=mask[q].all(1); Xs,qs,(a,x0,ww)=tidy(X,q[f],ar,X0,wb); us=uq[f]; uvs=uv
    for _ in range(levels): Xs,qs,o=smoothcc(Xs,qs,{'a':a,'x0':x0,'w':ww}); a,x0,ww=o['a'],o['x0'],o['w']; us,uvs=split(us,uvs)
    return Xs,qs,us,uvs,a,x0,ww
LV=2 if F_ else 1; tX,tQ,tU,tV,ta,t0,tw=half(halves(suit,True),LV); jX,jQ,jU,jV,ja,j0,jw=half(halves(suitB,False),2)
print('top',tX.min(0),tX.max(0),'neck',joint(S0,'neck01____head'),'shoulder',joint(S0,'upperarm01.L____head'))
WAIST=joint(S0,'spine04____head')[1]+.35
if CUT in('tank','bra','singlet','vneck','racer','high','cami'):
    # A tank top out of the T-shirt: sleeves off, a scooped neck.
    x=np.abs(t0[:,0]); yy=t0[:,1]; z=t0[:,2]; sh=joint(S0,'upperarm01.L____head'); hole=np.interp(yy,[sh[1]-1.6,sh[1]-1.15,sh[1]-.6,sh[1]+.1,sh[1]+.6],[a_*(1 if F_ else 1.17) for a_ in((1.75,1.42,1.20,1.10,1.06) if CUT!='bra' else (1.62,1.30,1.08,.98,.94))]); nz=joint(S0,'neck01____head')[1]; front=z>.0; drop=np.where(front,1.35 if F_ else 1.05,.62 if CUT!='bra' else 1.05); scoop=np.hypot(x/(.82 if F_ else .98),np.minimum(yy-(nz+.25),0)/drop)-1; field=np.minimum(hole-x,scoop*.7)
    if CUT=='vneck': field=np.minimum(hole-x,.7*(np.where(front,np.hypot(x/.70,np.minimum(yy-(nz+.25),0)/1.75),scoop+1)-1)); field=np.minimum(field,yy-(sh[1]-3.05))
    if CUT=='racer': field=np.minimum(np.where(front,hole-.10,np.interp(yy,[sh[1]-2.2,sh[1]-1.3,sh[1]-.5,sh[1]+.6],[1.6,1.05,.62,.62]))-x,.7*(np.hypot(x/.66,np.minimum(yy-(nz+.25),0)/np.where(front,1.45,.8))-1))
    if CUT=='high': field=np.minimum(hole-x,.7*(np.hypot(x/.60,np.minimum(yy-(nz+.25),0)/np.where(front,.42,.3))-1)); field=np.minimum(field,yy-(WAIST+(.10 if CFG['sw']=='linen' else -.05)))
    if CUT=='cami': edge=sh[1]-.62-np.where(front,.16*np.clip(1-np.abs(x-0)/.62,0,1),.55); field=np.maximum(np.minimum(np.minimum(hole+.10-x,edge-yy),9),.055-np.abs(x-.78)); field=np.minimum(field,yy-(WAIST+.28))
    if F_: field=np.minimum(field,np.where(yy<sh[1]-.7,.40-ta,9)) # nothing of the sleeve's underside
    tX,tQ,(t0,ta,tw)=cut(tX,tQ,field,t0,ta,tw); cc_=comps(tQ,len(tX)); big_=np.bincount(cc_[tQ[:,0]]).argmax(); tQ=tQ[cc_[tQ[:,0]]==big_] if CUT!='cami' else tQ
    r=-np.ones(len(tX),int); u=np.unique(tQ); r[u]=np.arange(len(u)); tX=tX[u]; t0=t0[u]; ta=ta[u]; tw=tw[u]; tQ=r[tQ]; tX=relaxrim(tX,tQ,60)
if CUT in('crop','sleeves'):
    if CUT=='crop': field=t0[:,1]-(WAIST+.62)
    else:
        field=np.full(len(tX),9.)
        for b in 'LR': p0=joint(S0,'upperarm01.'+b+'____head'); p1=joint(S0,'lowerarm01.'+b+'____head'); m=((t0[:,0]>0)==(b=='L'))&(ta>.45); field=np.where(m,.80-((t0-p0)@(p1-p0))/((p1-p0)@(p1-p0)),field)
    if CUT=='sleeves': UVv=np.zeros((len(tX),2)); UVv[tQ.ravel()]=tV[tU.ravel()]
    tX,tQ,(t0,ta,tw)=cut(tX,tQ,field,t0,ta,tw); tX,tQ,(t0,ta,tw)=tidy(tX,tQ,t0,ta,tw); tX=relaxrim(tX,tQ,20)
if LOOSE: # cut generously: off the chest, longer in the sleeve's fall
    dn_=np.clip((joint(S0,'upperarm01.L____head')[1]-.6-t0[:,1])/2.5,0,1); NN=normals(tX,tQ); E,_c=edges(tQ)
    for _ in range(20): NN=.4*NN+.6*ring(NN,E)
    NN/=np.maximum(np.linalg.norm(NN,axis=1,keepdims=True),1e-9); tX=tX+NN*(LOOSE*np.maximum(.35+.65*dn_,ta*1.1)*np.clip(((joint(S0,'neck01____head')[1]-.1)-t0[:,1])/1.2,0,1))[:,None]
KNEE=joint(S0,'lowerleg01.L____head')[1]; HIP=joint(S0,'upperleg01.L____head')[1]; jc=None
if LEG: # shorts: trousers cut on the thigh, and let out toward the hem
    jX,jQ,(j0,ja,jw)=cut(jX,jQ,j0[:,1]-(HIP+(KNEE-HIP)*LEG),j0,ja,jw); jX,jQ,(j0,ja,jw)=tidy(jX,jQ,j0,ja,jw); jX=relaxrim(jX,jQ,20)
if CFG.get('keep'): jc=cornercolour(paint(f'proxies/clothes/{suitB}/textures/{suitB}_diffuse.png'),jU,jV,jQ,len(jX))
if FLARE:
    low=j0[:,1].min(); d_=np.clip((HIP+.1-j0[:,1])/(HIP+.1-low),0,1)**1.3
    for b in 'LR': a0=PIV[anchor['upperleg01.'+b]]; a1=PIV[anchor['lowerleg01.'+b]]; m=((j0[:,0]>0)==(b=='L')); c_=a0+(a1-a0)*np.clip((a0[1]-jX[:,1])/(a0[1]-a1[1]),0,1.2)[:,None]; o=(jX-c_)*[1,0,1]; th_=np.arctan2(o[:,2],o[:,0]); o/=np.maximum(np.linalg.norm(o,axis=1,keepdims=True),1e-6); jX=jX+np.where(m,FLARE*d_*(1+.28*np.sin(5*th_+(0 if b=='L' else 2))),0)[:,None]*o
if STRAIGHT: # a leg that falls straight from the knee instead of following the calf
    d_=np.clip((HIP-.6-j0[:,1])/(HIP-.6-j0[:,1].min()),0,1)
    for b in 'LR':
        a0=PIV[anchor['upperleg01.'+b]]; a1=PIV[anchor['lowerleg01.'+b]]; a2=PIV[anchor['foot.'+b]]; m=((j0[:,0]>0)==(b=='L')); up_=np.clip((a0[1]-jX[:,1])/(a0[1]-a1[1]),0,1)[:,None]; dn2=np.clip((a1[1]-jX[:,1])/(a1[1]-a2[1]),0,1.3)[:,None]; c_=np.where(jX[:,1:2]>a1[1],a0+(a1-a0)*up_,a1+(a2-a1)*dn2); o=(jX-c_)*[1,0,1]; l_=np.maximum(np.linalg.norm(o,axis=1),1e-6); aim=np.interp(d_,[0,.12,.28,.45,.75,1],[0,.55,.72,.68,.67,.69])*(1 if F_ else 1.10); push=np.where(m,np.clip(aim-l_,0,.6)+STRAIGHT*.22*np.clip(d_*2,0,1),0); jX=jX+(o/l_[:,None])*push[:,None]
tX=relaxrim(clear(relaxrim(tX,tQ,10 if F_ else 40),tQ,.045),tQ,14 if F_ else 60)
if F_: # cloth spans hollows and points instead of following them: smooth it hard, then lift broad patches until it clears the body
    E,c=edges(tQ); rim=np.zeros(len(tX),bool); rim[E[c==1].ravel()]=True; tr=cKDTree(P)
    for i in range(9):
        for _ in range(34): tX=np.where(rim[:,None],tX,.4*tX+.6*ring(tX,E))
        d_,k_=tr.query(tX,k=3); nn=N[k_].mean(1); nn/=np.linalg.norm(nn,axis=1,keepdims=True); need=np.clip(.05-((tX-P[k_].mean(1))*nn).sum(1),0,.4)
        for _ in range(9): need=np.maximum(need,ring(need,E)*.985)
        for _ in range(12): need=.4*need+.6*ring(need,E); nn=ring(nn,E)
        nn/=np.maximum(np.linalg.norm(nn,axis=1,keepdims=True),1e-9); tX=tX+nn*(need*np.where(rim,.3,1))[:,None]
    tX=relaxrim(tX,tQ,10); tX=clear(tX,tQ,.028) if CUT in('cami','racer') else tX; jX=clear(jX,jQ,.03 if FIT=='gym' else .045,only=A['arm']<.5)
elif LEG: jX=clear(jX,jQ,.05,only=A['arm']<.5)
sX,q,uq,uv,ar,X0,_w=fitted('shoes05'); cid=comps(q,len(sX)); f=(np.bincount(cid)[cid][q]>200).all(1)|(sX[q][:,:,1].max(1)<-7.15); q=q[f]; uq=uq[f]; shX,shQ,_=smoothcc(sX,q,{}); shU,shV=split(uq,uv); shoe=cornercolour(paint('proxies/clothes/shoes06/textures/shoes06_diffuse.png'),shU,shV,shQ,len(shX)); lum=(shoe@[.3,.59,.11]); print('shoes',[(c,np.bincount(cid)[c],sX[cid==c].min(0).round(2),sX[cid==c].max(0).round(2)) for c in range(cid.max()+1)]); fl_=shX[:,1].min(); up_=shX[:,1]-fl_; toe_=shX[:,2]; shoe=np.array([.52,.51,.50] if F_ else [.115,.12,.13])*np.clip(.86+.14*lum/np.quantile(lum,.6),.7,1.05)[:,None]; sole_=np.clip((.30+.05*np.sin(toe_*2.2)-up_)/.03,0,1)[:,None]; shoe=shoe*(1-sole_)+np.array([.60,.59,.57])*sole_; tread_=np.clip((.07-up_)/.02,0,1)[:,None]; shoe=shoe*(1-tread_)+np.array([.06,.06,.065])*tread_ # a plain knit upper on a pale foam sole with a dark tread
jc=(np.array(LOWC)*np.clip((jc@[.3,.59,.11])/np.median(jc@[.3,.59,.11]),.5,1.6)[:,None] if CFG.get('keep') else np.tile(LOWC or (.1,.1,.1),(len(jX),1))*(1+.03*noise(jX,6,33))[:,None])
def torim(X,Q): # how far, over the cloth, to its nearest edge
    E,c=edges(Q); return cKDTree(X[np.unique(E[c==1])]).query(X)[0]*.1
w=ring(np.ones(len(tX)),edges(tQ)[0]); tc=np.tile(TOPC,(len(tX),1))*(1+.03*noise(tX,6,21))[:,None]
# ---- two more pairs, built round this body's own feet
FLOOR=shX[:,1].min(); more=[]
# Socks: the ankle itself, a little thicker, up to a clean edge above the shoe.
aq=Q[(P[Q][:,:,1]<FLOOR+2.2).all(1)&(P[Q][:,:,1]>FLOOR+.35).all(1)]; kX_,kQ_,_=cut(P+N*(.03*np.clip((P[:,1]-FLOOR-.75)/.25,-1.5,1))[:,None],aq,FLOOR+(1.45 if F_ else 1.60)-P[:,1],P[:,1]); kX_,kQ_,_=tidy(kX_,kQ_,_[0]); kX_,kQ_,_m=hem(kX_,kQ_,.02)
def footof(sx):
    m=(A['w'][:,anchor['foot.L' if sx>0 else 'foot.R']]>.5)&(P[:,1]<FLOOR+1.6); X=P[m]; c=X[:,[0,2]].mean(0); _,_,v=np.linalg.svd(X[X[:,1]<FLOOR+.55][:,[0,2]]-X[X[:,1]<FLOOR+.55][:,[0,2]].mean(0)); u=v[0]*np.sign(v[0][1]); side=np.array([u[1],-u[0]])*1.; l=(X[:,[0,2]]-c)@u; w_=(X[:,[0,2]]-c)@side; return X,c,u,side,l,w_
def outline(l,w_,n,grow): # the sole's edge, heel to toe: how far each side reaches at each place along it
    L=np.linspace(l.min(),l.max(),n); lo=np.array([w_[np.abs(l-x)<.16].min() for x in L]); hi=np.array([w_[np.abs(l-x)<.16].max() for x in L])
    for _ in range(6): lo[1:-1]=.5*lo[1:-1]+.25*(lo[2:]+lo[:-2]); hi[1:-1]=.5*hi[1:-1]+.25*(hi[2:]+hi[:-2])
    t=np.linspace(-1,1,n); end=np.sqrt(np.clip(1-np.abs(t)**7,0,1)); mid=(lo+hi)/2; h=(hi-lo)/2+grow; return L*(1+grow/np.abs(L).max()*1.1),mid,h*end+.02
def slab(L,mid,h,top,bot,M=28): # a sole: an outline with a rounded edge
    n=len(L); a=np.linspace(0,2*np.pi,2*n,endpoint=False); pts=np.concatenate([np.stack([L,mid+h],1),np.stack([L[::-1],(mid-h)[::-1]],1)]); c=pts.mean(0); rows=[]
    for y,k in [(top,0.),(top,.55),(top,.93),(top-.03,.99),((top+bot)/2,1.),(bot+.03,.985),(bot,.93),(bot,.5),(bot,0.)]: rows.append(np.concatenate([c+(pts-c)*k,np.full((len(pts),1),y)],1))
    X=np.concatenate(rows); m=len(pts); q=np.array([[i*m+j,(i+1)*m+j,(i+1)*m+(j+1)%m,i*m+(j+1)%m] for i in range(len(rows)-1) for j in range(m)]); return X,q
def world(X,c,u,side): return np.stack([c[0]+X[:,0]*u[0]+X[:,1]*side[0],X[:,2],c[1]+X[:,0]*u[1]+X[:,1]*side[1]],1)
def faced(X,q,c_): k=normals(X,q); return q if ((X-c_)*k).sum()>0 else q[:,::-1]
def ribbon(path,up,wide,thick): # a strap along a path, its flat side facing `up`
    t=np.gradient(path,axis=0); t/=np.linalg.norm(t,axis=1,keepdims=True); up=up-t*(up*t).sum(1,keepdims=True); up/=np.linalg.norm(up,axis=1,keepdims=True); s_=np.cross(t,up); a=np.linspace(0,2*np.pi,11)[:-1]; X=(path[:,None]+s_[:,None]*(np.cos(a)[None,:,None]*wide[:,None,None])+up[:,None]*(np.sin(a)[None,:,None]*thick)).reshape(-1,3); m=len(a); q=np.array([[i*m+j,(i+1)*m+j,(i+1)*m+(j+1)%m,i*m+(j+1)%m] for i in range(len(path)-1) for j in range(m)]); nn=normals(X,q); return X,(q if ((X-np.repeat(path,m,0))*nn).sum()>0 else q[:,::-1])
thongs=[];clogs=[];sandals=[]; tone=dict(f=((.030,.032,.035),(.42,.28,.40)),m=((.025,.035,.055),(.075,.085,.055)))[SEX]
for sx in (1,-1):
    X,c,u,side,l,w_=footof(sx); under=np.quantile(X[:,1],.02); big=-sx*np.sign(side[0])*1. # which way across the foot the big toe is
    # thongs: a flat sole, and a Y from between the first two toes to either side of the arch
    n=44; L,mid,h=outline(l,w_,n,.05); Y,q=slab(L,mid,h,under+.015,FLOOR); Y=world(Y,c,u,side); thongs.append((Y,faced(Y,q,Y.mean(0)),np.array(tone[0])))
    tr=cKDTree(X); Nf=N[(A['w'][:,anchor['foot.L' if sx>0 else 'foot.R']]>.5)&(P[:,1]<FLOOR+1.6)]; ln=l.max()-l.min(); lt=l.max()-.165*ln; k_=np.argmin(np.abs(L-lt)); post=np.array([lt,mid[k_]+big*h[k_]*.34])
    for e in (1,-1):
        la=l.min()+.47*ln; ka=np.argmin(np.abs(L-la)); a1=np.array([la,mid[ka]+e*(h[ka]-.03)]); tt=np.linspace(0,1,26); pl=post+(a1-post)*tt[:,None]; pl[:,1]+=np.sin(np.pi*tt)*.0; Pw=[]; Un=[]
        for t_,p_ in zip(tt,pl):
            xz=c+p_[0]*u+p_[1]*side; near=np.hypot(*(X[:,[0,2]]-xz).T)<.13; topy=X[near][:,1].max() if near.any() else under+.1; d_,i_=tr.query([xz[0],topy,xz[1]],k=6); Pw.append([xz[0],topy,xz[1]]); Un.append(Nf[i_].mean(0)*[1,0,1]+[0,.8,0])
        Pw=np.array(Pw); Un=np.array(Un); Pw[:,1]=np.where(tt>.9,Pw[:,1]*(1-(tt-.9)*10)+(under+.02)*(tt-.9)*10,Pw[:,1]); 
        for _ in range(5): Pw[1:-1]=.5*Pw[1:-1]+.25*(Pw[2:]+Pw[:-2]); Un[1:-1]=.5*Un[1:-1]+.25*(Un[2:]+Un[:-2])
        Un/=np.linalg.norm(Un,axis=1,keepdims=True); Pw=Pw+Un*.035; Pw[-1,1]=under-.02; Y,q=ribbon(Pw,Un,.035+.055*np.sin(np.pi*np.clip(tt*.75+.05,0,1)),.018); thongs.append((Y,q,np.array(tone[0])*1.3))
    xz=c+post[0]*u+post[1]*side; near=np.hypot(*(X[:,[0,2]]-xz).T)<.13; yy_=np.linspace(under,(X[near][:,1].max() if near.any() else under+.2)+.03,6); Y,q=ribbon(np.stack([np.full(6,xz[0]),yy_,np.full(6,xz[1])],1),np.tile([u[0],0,u[1]],(6,1)),np.full(6,.028),.028); thongs.append((Y,q,np.array(tone[0])*1.3))
    # sandals: a cork footbed on a thin dark sole, two broad straps over the foot
    L,mid,h=outline(l,w_,n,.075); cork=np.array([.30,.17,.085]); hide_=np.array([.085,.040,.020]) if F_ else np.array([.030,.024,.020])
    Y,q=slab(L,mid,h,under+.03,FLOOR+.10); Y=world(Y,c,u,side); sandals.append((Y,faced(Y,q,Y.mean(0)),cork)); Y,q=slab(L,mid,h*1.01,FLOOR+.10,FLOOR); Y=world(Y,c,u,side); sandals.append((Y,faced(Y,q,Y.mean(0)),np.array([.035,.028,.024])))
    from scipy.spatial import ConvexHull as CH_; from scipy.ndimage import gaussian_filter as gf_
    for at_s,wide_s in((.715,.19),(.49,.21)): # each strap is laid over the foot's own outline, slice by slice, so it hugs whatever is under it
        J_=40; an=np.linspace(0,np.pi,J_); R_n=9; Ls=l.min()+at_s*ln+np.linspace(-1,1,R_n)*wide_s; rad_s=np.zeros((R_n,J_)); mids=np.zeros(R_n)
        for a_,L0 in enumerate(Ls):
            m_=np.abs(l-L0)<.11; pw=np.stack([w_[m_],X[m_][:,1]-under],1); mids[a_]=(pw[:,0].min()+pw[:,0].max())/2; pw=np.concatenate([pw,[[pw[:,0].min(),-.03],[pw[:,0].max(),-.03]]])-[mids[a_],0]; e_=CH_(pw).equations
            for b_,t_ in enumerate(an): dn_=e_[:,:2]@np.array([np.cos(t_),np.sin(t_)]); rad_s[a_,b_]=(-e_[:,2]/np.where(dn_>1e-6,dn_,np.nan))[dn_>1e-6].min()
        rad_s=gf_(rad_s,(1.2,1.0),mode='nearest'); mids=gf_(mids,1.5,mode='nearest'); rowsS=[]
        for off,order in((.050,range(R_n)),(.012,range(R_n-1,-1,-1))):
            for a_ in order: edge_=.012*np.clip(1-abs(a_-(R_n-1)/2)/((R_n-1)/2)*1.0,0,.35)/.35; r_=rad_s[a_]+off-(.012-edge_ if off>.03 else 0); rowsS.append(np.stack([np.full(J_,Ls[a_])+.10*big*np.cos(an),mids[a_]+r_*np.cos(an),under-.03+np.maximum(r_*np.sin(an),0)+.012],1))
        GS_=np.concatenate(rowsS); K_=len(rowsS); q=np.array([[a_*J_+b_,((a_+1)%K_)*J_+b_,((a_+1)%K_)*J_+b_+1,a_*J_+b_+1] for a_ in range(K_) for b_ in range(J_-1)]); GS_=world(GS_,c,u,side); nn_=normals(GS_,q); q=q if (nn_[:R_n*J_]*(GS_[:R_n*J_]-np.array([c[0],under,c[1]]))).sum()>0 else q[:,::-1]; sandals.append((GS_,q,hide_))
    # clogs: a thick foam sole, a domed toe with holes in it, low sides, a strap behind the heel
    n=76; L,mid,h=outline(l,w_,n,.115); Y,q=slab(L,mid,h,under+.05,FLOOR); Y=world(Y,c,u,side); cc=np.tile(tone[1],(len(Y),1)); clogs.append((Y,faced(Y,q,Y.mean(0)),cc))
    hs=np.array([X[np.abs(l-x)<.16][:,1].max() if (np.abs(l-x)<.16).any() else under+.3 for x in L]); t=(L-L[0])/(L[-1]-L[0]); hs=np.minimum(hs-under+.10,1.02)
    for _ in range(5): hs[1:-1]=.5*hs[1:-1]+.25*(hs[2:]+hs[:-2])
    hs=np.maximum(hs,.42*np.clip((1-t)/.10,0,1)**.5+.0); hs[-1]=.10; J=64; f_=np.linspace(0,np.pi,J); open_=np.clip((.56-t)/.10,0,1); sideh=.40+.12*np.clip((.2-t)/.2,0,1); rows=[]; col_=[]
    for i in range(n):
        top_=hs[i]; y_=under+.02+top_*np.sin(f_)**.62; x_=mid[i]+h[i]*np.sign(np.cos(f_))*np.abs(np.cos(f_))**.72; rows.append(np.stack([np.full(J,L[i]),x_,y_],1))
    U_=np.concatenate(rows); q=np.array([[i*J+j,(i+1)*J+j,(i+1)*J+j+1,i*J+j+1] for i in range(n-1) for j in range(J-1)]); lim=np.repeat(under+.02+np.where(open_>0,sideh+(9-sideh)*(1-open_)**3,9),J); fld=lim-U_[:,2]; tt=np.repeat(t,J); ff=np.tile(f_,n); U_,q,(tt,ff)=cut(U_,q,fld,tt,ff); Uw=world(U_,c,u,side); Uw,q,(tt,ff)=tidy(Uw,q,tt,ff); Uw=relaxrim(Uw,q,6); q=faced(Uw,q,np.array([c[0],under,c[1]]))
    a_=(tt-.66)/.055; b_=(ff-np.pi/2)/.30; hole=(np.hypot((a_-np.round(a_/1.6)*1.6),((b_+np.mod(np.round(a_/1.6),2)*.8)-np.round((b_+np.mod(np.round(a_/1.6),2)*.8)/1.6)*1.6))<.50)&(tt>.60)&(tt<.90)&(np.abs(ff-np.pi/2)<.95); cc=np.tile(tone[1],(len(Uw),1))*np.where(hole,.10,1)[:,None]; Uw,q,m=hem(Uw,q,.05); clogs.append((Uw,q,cc[m]))
    th=np.linspace(-1,1,30); k0=np.argmin(np.abs(t-.40)); back=L[0]+.13; pl=np.stack([np.where(np.abs(th)>.45,back+(L[k0]-back)*((np.abs(th)-.45)/.55)**1.0,back-.02+.0*th),np.sign(th)*np.minimum(1,np.abs(th)/.45)**.5*(h[k0//2]*.90)+mid[k0//2]],1); pl[:,0]=np.where(np.abs(th)<=.45,back+.22*(np.abs(th)/.45)**2.2-.02,pl[:,0]+.20*(1-(np.abs(th)-.45)/.55))
    for _ in range(6): pl[1:-1]=.5*pl[1:-1]+.25*(pl[2:]+pl[:-2])
    Pw=world(np.concatenate([pl,(under+.50+.32*np.sqrt(np.clip(1-th**2,0,1)))[:,None]],1),c,u,side); Un=Pw-np.array([c[0],0,c[1]]); Un[:,1]=0; Y,q=ribbon(Pw,Un,np.full(30,.085),.022); clogs.append((Y,q,np.tile(tone[1],(len(Y),1))*.9))
# ---- what the clothes hide is not drawn
hide=np.zeros(len(P),bool); under=np.zeros(len(P),bool)
for X,q_,aa in([(tX,tQ,ta),(shX,shQ,0*shX[:,0])]+([] if DRESS else [(jX,jQ,ja)])):
    E,c=edges(q_); rim=np.zeros(len(X),bool); rim[E[c==1].ravel()]=True
    for _ in range(3): rim[E[rim[E].any(1)].ravel()]=True
    d,k=cKDTree(X).query(P); (under if X is shX else hide).__ior__((d<.32)&~rim[k]&(np.abs(aa[k]-A['arm'])<.45)&(((X[k]-P)*N).sum(1)>-.06))
hide&=~(A['w'][:,3]+A['w'][:,4]>(.30 if CUT in('shirt','sleeves') else .6)); hide|=(P[:,1]<WAIST-.3)&(P[:,1]>(WAIST-SKIRT[0]+1.0 if SKIRT[1]<.2 else HIP-2.7))&(A['arm']<.3) if DRESS else False # legs well up a skirt are seldom seen, and must not show through it; for a vault, under.mjs puts them back with shorts over them
skinQ=Q[~(hide|under)[Q].all(1)]; feetQ=Q[~hide[Q].all(1)&(hide|under)[Q].all(1)]
if DRESS: # a skirt: round the hips, then falling away from them, with folds that open toward the hem
    from scipy.spatial import ConvexHull; from scipy.ndimage import gaussian_filter,maximum_filter1d
    Bz=P[(y>WAIST-1)&(y<WAIST)&(A['arm']<.2)][:,2].mean(); R_=26 if not SKIRT[3] else 46; C_=150 if not SKIRT[3] else 256; LEN,FL,FOLD,TIERS=SKIRT; hemY=WAIST-LEN; ys=np.linspace(WAIST+.02,hemY,R_); th=np.linspace(-np.pi,np.pi,C_+1)[:-1]; hull=np.zeros((R_,C_)); tb=P[(A['arm']<.2)]; hips=joint(S0,'upperleg01.L____head')[1]
    for a_,yy_ in enumerate(ys):
        q_=tb[np.abs(tb[:,1]-(yy_ if FL<.2 else max(yy_,hips-.5)))<.14][:,[0,2]]-[0,Bz]; h_=ConvexHull(q_).equations
        for b_,t_ in enumerate(th): dn=h_[:,:2]@np.array([np.cos(t_),np.sin(t_)]); hull[a_,b_]=(-h_[:,2]/np.where(dn>1e-6,dn,np.nan))[dn>1e-6].min()
    if FL<.2: hull=gaussian_filter(hull,(1.5,0),mode='nearest') # a fitted one follows the legs down, spanning the gap between them
    else: hull=np.maximum.accumulate(hull,0)
    hull=gaussian_filter(hull,(1,2),mode=('nearest','wrap')); dn=np.clip((ys[0]-ys)/(ys[0]-ys[-1]),0,1)[:,None]; fl=np.sin(th*11+.7*np.sin(th*3))*.6+.4*np.sin(th*17+1.3); rad=hull+(.035 if FL>=.2 else .045+.055*np.clip(dn*6,0,1))+.05*np.clip(dn*8,0,1)*(.4 if FL<.2 else 1)+dn*FL*(.35+.65*dn)+fl[None,:]*FOLD*dn**1.3
    if TIERS: # gathered tiers: each starts at the seam of the one above, a little fuller, its gathers dying away as it falls
        tt=dn[:,0]*TIERS; ti=np.minimum(tt.astype(int),TIERS-1); fr=(tt-ti)[:,None]; g_=(np.sin(th*41+1.7*np.sin(th*6))*.6+.4*np.sin(th*67+2))[None,:]; on_=(ti>0)[:,None]; rad=rad+on_*(.10*np.exp(-((fr-.07)/.09)**2)+g_*.045*np.exp(-fr*2.2))+g_*.03*np.exp(-dn*9)
    kX=np.stack([rad*np.cos(th),np.repeat(ys[:,None],C_,1)+.05*np.sin(th*5)*dn,Bz+rad*np.sin(th)],2).reshape(-1,3); kQ=np.array([[i*C_+j,i*C_+(j+1)%C_,(i+1)*C_+(j+1)%C_,(i+1)*C_+j] for i in range(R_-1) for j in range(C_)]); kQ=kQ if (normals(kX,kQ)*(kX-[0,0,Bz]))[:,[0,2]].sum()>0 else kQ[:,::-1]
    kw=np.zeros((len(kX),len(BONES))); kd=np.repeat(dn[:,0],C_); lf=1/(1+np.exp(-kX[:,0]*3)); leg=(.45 if FL>=.2 else .92)*np.clip(kd*1.6-.2,0,1); sp=np.clip(1-kd*8,0,1)*.5; kw[:,0]=1-leg-sp; kw[:,1]=sp; kw[:,anchor['upperleg01.L']]=leg*lf; kw[:,anchor['upperleg01.R']]=leg*(1-lf); kr=torim(kX,kQ); kX2,kQ,m=hem(kX,kQ,.018); kX=kX2; kr=kr[m]; kw=kw[m]; kd=kd[m]; kc=np.tile(CFG['sc'],(len(kX),1))*(1+.03*noise(kX,6,21))[:,None]
tr_,jr_=torim(tX,tQ),torim(jX,jQ); tX,tQ,m=hem(tX,tQ,.022); tr_=tr_[m]; tc=tc[m]; tw=tw[m]; ta=ta[m]; jX,jQ,m=hem(jX,jQ,.03); jr_=jr_[m]; jc=jc[m]; jw=jw[m]
# ---- skin: the library's own, a little deeper, scalp darkened under the hair later
col=cornercolour(paint('skins/young_caucasian_female/textures/young_lightskinned_female_diffuse2.png' if F_ else 'skins/young_caucasian_male/textures/young_lightskinned_male_diffuse2.png'),uvq,UV,Q,len(P)); col*=np.array([.62,.60,.60]) if F_ else np.array([.56,.54,.54]); col*=(1+.03*noise(P,9,11)+.03*noise(P,28,12))[:,None]
isface=(A['head']>.9); Lp=(np.clip(A['lips']*1.25-.15,0,1)*isface)[:,None]*(.45 if F_ else 0); col=col*(1-Lp)+np.array([.30,.09,.085])*Lp
mp=P[A['lips']>.6].mean(0); inm=(np.abs(P[:,0]-mp[0])<.27)&(np.abs(P[:,1]-mp[1])<.17)&(P[:,2]<mp[2]-.20)&isface; col[inm]*=np.clip(1-(mp[2]-.20-P[inm][:,2])/.35,.06,.6)[:,None]
ec=[S[np.unique([v for f,g in zip(F,G) if g==h for v in f])] for h in('helper-l-eye','helper-r-eye')]
if not F_: # a day's stubble
    r=A['rest']; mouthy=r[A['lips']>.6].mean(0); print('mouth',mouthy); b=np.clip((mouthy[1]+.16-r[:,1])/.12,0,1)*np.clip((r[:,1]-(mouthy[1]-.95))/.25,0,1)*np.clip((r[:,2]-.25)/.35,0,1)*isface*(1-np.clip(A['lips']*2,0,1)); b=np.maximum(b,np.clip((r[:,2]-.1)/.2,0,1)*np.clip((.62-r[:,2])/.2,0,1)*(np.abs(r[:,0])>.55)*(r[:,1]<mouthy[1]+.35)*(r[:,1]>mouthy[1]-.55)*isface); A['beard']=b; col*=1-.30*b[:,None]*np.array([1,.9,.8])
if DRESS: # plain dark shorts under it
    r=A['rest'][:,1]; hp=joint(S0,'upperleg01.L____head')[1]; k=np.clip((r-(hp-1.5))/.05,0,1)*(r<WAIST-.2)*(A['arm']<.3); col=col*(1-k[:,None])+np.array([.02,.022,.026])*k[:,None]
eyes=[]
def eyeball(X,sx):
    hi=X.max(0); lo=X.min(0); r=(hi[0]-lo[0])/2; c=np.array([(hi[0]+lo[0])/2,(hi[1]+lo[1])/2,hi[2]-r]); eyes.append((c,r)); a=np.concatenate([np.linspace(0,.55,34),np.linspace(.6,np.pi,20)]); b=np.linspace(0,2*np.pi,49)[:-1]; g=np.array([.05*sx,-.01,1]);g/=np.linalg.norm(g); Xa=np.cross([0,1,0],g);Xa/=np.linalg.norm(Xa);Y=np.cross(g,Xa); Dv=np.cos(a)[:,None,None]*g+np.sin(a)[:,None,None]*(np.cos(b)[None,:,None]*Xa+np.sin(b)[None,:,None]*Y); bulge=1+.03*np.exp(-(a/.33)**4); p=c+Dv*r*.985*bulge[:,None,None]
    streak=.5+.5*np.sin(b*23+3*np.sin(b*7)); k=np.zeros((len(a),len(b),3)); ir=.46; pu=.17; tone=np.array([.105,.050,.020]) if F_ else np.array([.075,.085,.065])
    for ai,x in enumerate(a):
        s=np.clip((x-pu)/(ir-pu),0,1); iris=tone*(.55+.9*streak[:,None])*(1.6-.8*s); w0=np.clip((x-pu)/.02,0,1); w1=np.clip((x-ir)/.045,0,1); white=np.array([.50,.45,.42])*(1-.35*np.clip((x-.6)/.5,0,1)); limb=1-.7*np.exp(-((x-ir)/.045)**2); k[ai]=((np.array([.003]*3)*(1-w0)+iris*w0)*(1-w1)+white*w1)*limb
    m=len(b); q=np.array([[i*m+j,(i+1)*m+j,(i+1)*m+(j+1)%m,i*m+(j+1)%m] for i in range(len(a)-1) for j in range(m)]); return p.reshape(-1,3),q,Dv.reshape(-1,3),k.reshape(-1,3)
balls=[eyeball(X,s) for X,s in zip(ec,(1,-1))]
# A closed lid must lie on the ball, not in it.
for c,r in eyes:
    m=(np.linalg.norm(P-c,axis=1)<r*1.8)&(np.linalg.norm(A['m0'],axis=1)>1e-4); X=P[m]+A['m0'][m]; d=X-c; l=np.linalg.norm(d,axis=1); need=np.maximum(r*1.035-l,0)*(d[:,2]>0)*np.clip(np.linalg.norm(A['m0'][m],axis=1)/.02,0,1); A['m0'][m]+=d/l[:,None]*need[:,None]; print('lid lifted',need.max().round(4),(need>0).sum())
parts=[]
def part(name,mat,P,Q,c,N=None,morph=None,blinkn=None,w=None,cloth=None,rim=None):
    u=np.unique(Q); r=-np.ones(len(P),int); r[u]=np.arange(len(u)); N=normals(P,Q) if N is None else N; w=np.zeros((len(P),len(BONES))) if w is None else w; parts.append(dict(rim=None if rim is None else rim[u],w=w[u],cloth=None if cloth is None else {k:v[u] for k,v in cloth.items()},name=name,mat=mat,P=P[u]*.1,N=N[u],c=(c[u] if c.ndim>1 else np.tile(c,(len(u),1))),I=tris(r[Q]),morph=None if morph is None else [m[u]*.1 for m in morph],turns=None if blinkn is None else [b[u] for b in blinkn]))
mv=[A[f'm{i}'] for i in range(len(MOVES))]; moves=sum(np.linalg.norm(m,axis=1) for m in mv)>2e-4; fm=moves[skinQ].any(1); Nb=[normals(P+m,Q)-N for m in mv]
on=lambda b,k:np.eye(len(BONES))[np.full(k,anchor[b])]
sw=on('foot.L',len(shX)); sw[shX[:,0]<0]=on('foot.R',1)[0]; HD='head'
def slack(X,w,far,sleeve,kind): # decimetres a point may leave the body by: none at the shoulders and waist, most at the hem
    a=w[:,[anchor['upperarm01.L'],anchor['upperarm01.R'],anchor['lowerarm01.L'],anchor['lowerarm01.R']]].sum(1); hi,lo=X[a<.3][:,1].max(),X[a<.3][:,1].min(); h=np.clip((hi-1.0-X[:,1])/(hi-1.0-lo),0,1); t_=np.zeros(len(X))
    for b in 'LR': p0=PIV[anchor['upperarm01.'+b]]; p1=PIV[anchor['lowerarm01.'+b]]; d_=p1-p0; m=(X[:,0]>0)==(b=='L'); t_=np.where(m,np.clip(((X-p0)@d_)/(d_@d_),0,1),t_)
    _,k=cKDTree(P).query(X); gap=np.clip(((X-P[k])*N[k]).sum(1),.02,2); return dict(far=.03+(far*h**1.25)*(1-np.clip(a*2,0,1))+sleeve*np.clip((t_-.15)/.6,0,1)*np.clip(a*2,0,1),gap=np.maximum(gap-.03-.13*np.clip((WAIST+.7-X[:,1])/.3,0,1),.004),legs=np.zeros(len(X)))
def shins(X,w,far): d_=np.clip((PIV[anchor['lowerleg01.L']][1]+.4-X[:,1])/3.2,0,1); B_=np.where(A['arm']<.5)[0]; k=B_[cKDTree(P[B_]).query(X)[1]]; return dict(far=.03+far*d_,gap=np.clip(((X-P[k])*N[k]).sum(1)-.03,.01,2),legs=np.zeros(len(X)))
def thighs(X,w,far): low=X[:,1].min(); d_=np.clip((PIV[anchor['upperleg01.L']][1]-X[:,1])/(PIV[anchor['upperleg01.L']][1]-low),0,1)**1.2; B_=np.where(A['arm']<.5)[0]; k=B_[cKDTree(P[B_]).query(X)[1]]; return dict(far=.03+far*d_,gap=np.clip(((X-P[k])*N[k]).sum(1)-.03,.01,2),legs=np.zeros(len(X)))
part('face','person.skin',P,skinQ[fm],col,N,mv,Nb,A['w']); part('skin','person.skin',P,skinQ[~fm],col,N,w=A['w']); part('top',f"person.cloth:{CFG['tw']}:{SEX}",tX,tQ,tc,w=tw,rim=tr_,cloth=slack(tX,tw,*({'tank':(.10,0,0),'bra':(.02,0,0),'vneck':(.04,0,0),'racer':(.12,0,0),'high':(.04,0,0),'cami':(.14,0,0),'crop':(.30,.18,0),'tee':(.75+LOOSE,.35+LOOSE,0),'singlet':(.70,0,0),'sleeves':(.80,.40,0)}.get(CUT,(.55,.20,0)))))
if DRESS: part('skirt',f"person.cloth:{CFG['sw']}:{SEX}",kX,kQ,kc,w=kw,rim=kr,cloth=dict(far=.02+(.35 if FL<.2 else 3.6)*kd**1.15,gap=np.where(kd<.5,np.maximum(.8*cKDTree(P[A['arm']<.2]).query(kX)[0]-.06,.004),9.),legs=np.ones(len(kX))))
else: part('jeans',f"person.cloth:{CFG['lw']}:{SEX}",jX,jQ,jc,w=jw,rim=jr_,cloth=shins(jX,jw,.02 if CFG['lw']=='denim' else .28) if not LEG and FIT!='shorts' else thighs(jX,jw,.02+FLARE*1.3))
part('shoes','person.leather',shX,shQ,shoe,w=sw)
if len(kQ_): kw_=on('foot.L',len(kX_)); kw_[kX_[:,0]<0]=on('foot.R',1)[0]; part('socks','person.cloth',kX_,kQ_,np.array([.60,.59,.57]),w=kw_)
part('feet','person.skin',P,feetQ,col,N,w=A['w'])
def gather(l): o=0; X=[];q=[];c=[]; [(X.append(a),q.append(b+sum(len(x) for x in X[:-1])),c.append(k if np.ndim(k)==2 else np.tile(k,(len(a),1)))) for a,b,k in l]; return np.concatenate(X),np.concatenate(q),np.concatenate(c)
for nm,l in(('thongs',thongs),('clogs',clogs),('sandals',sandals)): a_,b_,c_=gather(l); w_=on('foot.L',len(a_)); w_[a_[:,0]<0]=on('foot.R',1)[0]; part(nm,'person.rubber',a_,b_,c_,w=w_)
for (p,q_,nn,k),(c,r) in zip(balls,eyes): part('eye','person.eye',p,q_,k,nn,[p-c],[nn*0],on(HD,len(p)))
def proxy(kind,name):
    j=json.load(open(LIB+f'proxies/{kind}/{name}/{name}.json')); r=np.array(j['ref_vIdxs']); w=np.array(j['weights'])[...,None]; f=np.array(j['faces']).reshape(-1,10); return dict(P=(S[r]*w).sum(1)+np.array(j['offsets']),M=[(m[r]*w).sum(1) for m in M],Q=f[:,1:5],U=np.array(j['uvs'][0]).reshape(-1,2)[f[:,6:10]],uq=f[:,6:10],uv=np.array(j['uvs'][0]).reshape(-1,2))
# ---- inside the mouth: the library's own teeth and tongue, driven by the same shapes; the deeper, the darker, for no ray can see a mouth open
mx_=P[A['lips']>.6][:,0].mean()
def inside(name,pr,c,levels):
    X,q,a=pr['P'].copy(),pr['Q'],{f'm{i}':m for i,m in enumerate(pr['M'])}; uq,uv=pr['uq'],pr['uv']; X[:,2]-=.035 if F_ else .065; X[:,0]=(X[:,0]-mx_)*.94+mx_; a['c']=np.zeros((len(X),1))
    for _ in range(levels): X,q,a=smoothcc(X,q,a); uq,uv=split(uq,uv)
    front=X[:,2].max(); dark=np.clip(1.02-(front-X[:,2])/.62,.05,1)**1.5; k=(c if c.ndim==2 else cornercolour(c,uq,uv,q,len(X)))*dark[:,None]; nn=normals(X,q); part(name,'person.wet',X,q,k*np.ones((len(X),1)),nn,[a[f'm{i}'] for i in range(len(MOVES))],[normals(X+a[f'm{i}'],q)-nn for i in range(len(MOVES))],on(HD,len(X)))
inside('teeth',proxy('teeth','Teeth_Base'),paint('proxies/teeth/Teeth_Base/textures/teeth.png')*.78,0)
inside('tongue',proxy('tongue','tongue01'),np.array([[.21,.065,.060]]),1)
# ---- the wet edge of each lower lid: a thread from lid to eye, riding every shape the lid does
for c,rr in eyes:
    # The lid's own edge: the highest skin under the eye that still touches the ball, column by column, and a smooth curve through it.
    d=P-c; l=np.linalg.norm(d,axis=1); m=(l<rr*1.16)&(d[:,2]>rr*.15)&(d[:,1]<rr*.25); ax=np.arctan2(d[m][:,0],d[m][:,2]); ay=np.arctan2(d[m][:,1],np.hypot(d[m][:,0],d[m][:,2])); lo_,hi_=ax.min(),ax.max(); cx=np.linspace(lo_*.93,hi_*.93,26); top_=np.array([ay[np.abs(ax-x)<.07].max() if (np.abs(ax-x)<.07).any() else np.nan for x in cx]); ok=np.isfinite(top_); co=np.polyfit(cx[ok],top_[ok],4)
    for _ in range(3): res=top_-np.polyval(co,cx); k=ok&(np.abs(res)<.09); co=np.polyfit(cx[k],top_[k],4)
    n_=40; x=np.linspace(lo_*.88,hi_*.88,n_); y_=np.polyval(co,x); ends=np.sqrt(np.clip(np.minimum(np.arange(n_),n_-1-np.arange(n_))/7,0,1)); at_=lambda X,Y,R:c+R*np.stack([np.sin(X)*np.cos(Y),np.sin(Y),np.cos(X)*np.cos(Y)],1); tr=cKDTree(P)
    X=np.concatenate([at_(x,y_-.05,rr*1.045),at_(x,y_+.01*ends,rr*1.034),at_(x,y_+.035*ends,rr*1.012),at_(x,y_+.055*ends,rr*.985)]); dk,kk=tr.query(at_(x,y_-.04,rr*1.05),k=8); ww=1/(dk+.01); ww/=ww.sum(1,keepdims=True)
    def ride(m_): o=(m_[kk]*ww[...,None]).sum(1); [o.__setitem__(slice(1,-1),.5*o[1:-1]+.25*(o[2:]+o[:-2])) for _ in range(3)]; return np.tile(o,(4,1))
    q=np.array([[a_*n_+b,a_*n_+b+1,(a_+1)*n_+b+1,(a_+1)*n_+b] for a_ in range(3) for b in range(n_-1)]); nn=normals(X,q); q=q if (nn*(X-c)).sum()>0 else q[:,::-1]; nn=normals(X,q); part('tear','person.wet',X,q,np.repeat(np.array([[.36,.17,.14],[.40,.23,.20],[.42,.32,.29],[.42,.36,.33]]),n_,0),nn,[ride(m_) for m_ in mv],[nn*0]*len(mv),on(HD,len(X)))
rad_=lambda b0,b1,f:[float(np.median(np.linalg.norm(np.cross(P[m]-PIV[anchor[b0]],(PIV[anchor[b1]]-PIV[anchor[b0]])/np.linalg.norm(PIV[anchor[b1]]-PIV[anchor[b0]])),axis=1))) for m in [(A['w'][:,anchor[b0]]>.6)&(np.abs(((P-PIV[anchor[b0]])@(PIV[anchor[b1]]-PIV[anchor[b0]]))/((PIV[anchor[b1]]-PIV[anchor[b0]])@(PIV[anchor[b1]]-PIV[anchor[b0]]))-f)<.12)]][0]
pickle.dump(dict(hands=[[joint(S,'finger1-2.'+x+'____head'),joint(S,'finger3-1.'+x+'____head')] for x in 'LR'],bones=[(b[0],b[2]) for b in BONES],piv=PIV,legs=[(anchor['upperleg01.'+x],anchor['lowerleg01.'+x],anchor['foot.'+x],rad_('upperleg01.'+x,'lowerleg01.'+x,.3),rad_('upperleg01.'+x,'lowerleg01.'+x,.85),rad_('lowerleg01.'+x,'foot.'+x,.6)) for x in 'LR'],parts=parts,P=P,N=N,Q=Q,A=A,eyes=eyes,brow=proxy('eyebrows','eyebrow001' if F_ else 'eyebrow008'),lash=dict(P=S,M=M,F=[(g,f) for f,g in zip(F,G) if 'eyelashes' in g]),S0=S0,cloth=(tX,normals(tX,tQ))),open(f'/tmp/ppl-{SEX}-{FIT}.pkl','wb')); print('height',y.max()-y.min(),[(p['name'],len(p['P']),len(p['I'])) for p in parts])
