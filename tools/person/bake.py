# Two adults from MakeHuman's CC0 base mesh and its CC0 clothes and skins (tools/person/): shaped, posed, dressed, with
# their expressions as shapes to blend. python3 bake.py f tank|dress, m tee|shirt. Decimetres in, metres out.
import numpy as np,json,pickle,sys
from scipy.spatial import cKDTree
from PIL import Image
from load import *
SEX=sys.argv[1]; FIT=sys.argv[2]; F_=SEX=='f'; DRESS=FIT=='dress'; LIB='/tmp/mha/package/public/data/'; rng=np.random.default_rng(7)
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
suit='female_casualsuit01' if F_ else 'male_casualsuit06' if FIT=='tee' else 'male_casualsuit03'
X,q,uq,uv,ar,X0,wb=fitted(suit); cid=comps(q,len(X)); size=np.bincount(cid); print('suit parts',[(c,size[c],X[cid==c][:,1].min().round(2),X[cid==c][:,1].max().round(2)) for c in np.unique(cid)])
top=np.array([(X[cid==c][:,1].mean()>(1.2 if F_ else 2.2)) for c in range(cid.max()+1)])[cid]
def half(mask,levels):
    f=mask[q].all(1); Xs,qs,(a,x0,ww)=tidy(X,q[f],ar,X0,wb); us=uq[f]; uvs=uv
    for _ in range(levels): Xs,qs,o=smoothcc(Xs,qs,{'a':a,'x0':x0,'w':ww}); a,x0,ww=o['a'],o['x0'],o['w']; us,uvs=split(us,uvs)
    return Xs,qs,us,uvs,a,x0,ww
LV=2 if F_ else 1; tX,tQ,tU,tV,ta,t0,tw=half(top,LV); jX,jQ,jU,jV,ja,j0,jw=half(~top,2)
print('top',tX.min(0),tX.max(0),'neck',joint(S0,'neck01____head'),'shoulder',joint(S0,'upperarm01.L____head'))
WAIST=joint(S0,'spine04____head')[1]+.35
if F_:
    # A tank top out of the T-shirt: sleeves off, a scooped neck.
    x=np.abs(t0[:,0]); yy=t0[:,1]; z=t0[:,2]; sh=joint(S0,'upperarm01.L____head'); hole=np.interp(yy,[sh[1]-1.6,sh[1]-1.15,sh[1]-.6,sh[1]+.1,sh[1]+.6],[1.75,1.42,1.20,1.10,1.06]); nz=joint(S0,'neck01____head')[1]; front=z>.0; drop=np.where(front,1.35,.62); scoop=np.hypot(x/.82,np.minimum(yy-(nz+.25),0)/drop)-1; field=np.minimum(hole-x,scoop*.7)
    if DRESS: field=np.minimum(field,yy-WAIST+.05)
    tX,tQ,(t0,ta,tw)=cut(tX,tQ,field,t0,ta,tw)
    r=-np.ones(len(tX),int); u=np.unique(tQ); r[u]=np.arange(len(u)); tX=tX[u]; t0=t0[u]; ta=ta[u]; tw=tw[u]; tQ=r[tQ]; tX=relaxrim(tX,tQ,30)
tX=relaxrim(clear(relaxrim(tX,tQ,10),tQ,.045),tQ,14)
if F_: # cloth spans hollows and points instead of following them: smooth it hard, then lift broad patches until it clears the body
    E,c=edges(tQ); rim=np.zeros(len(tX),bool); rim[E[c==1].ravel()]=True; tr=cKDTree(P)
    for i in range(9):
        for _ in range(34): tX=np.where(rim[:,None],tX,.4*tX+.6*ring(tX,E))
        d_,k_=tr.query(tX,k=3); nn=N[k_].mean(1); nn/=np.linalg.norm(nn,axis=1,keepdims=True); need=np.clip(.05-((tX-P[k_].mean(1))*nn).sum(1),0,.4)
        for _ in range(9): need=np.maximum(need,ring(need,E)*.985)
        for _ in range(12): need=.4*need+.6*ring(need,E); nn=ring(nn,E)
        nn/=np.maximum(np.linalg.norm(nn,axis=1,keepdims=True),1e-9); tX=tX+nn*(need*np.where(rim,.3,1))[:,None]
    tX=relaxrim(tX,tQ,10); jX=clear(jX,jQ,.045,only=A['arm']<.5)
sX,q,uq,uv,ar,X0,_w=fitted('shoes05'); cid=comps(q,len(sX)); f=(np.bincount(cid)[cid][q]>200).all(1)|(sX[q][:,:,1].max(1)<-7.15); q=q[f]; uq=uq[f]; shX,shQ,_=smoothcc(sX,q,{}); shU,shV=split(uq,uv); shoe=cornercolour(paint('proxies/clothes/shoes06/textures/shoes06_diffuse.png'),shU,shV,shQ,len(shX)); lum=(shoe@[.3,.59,.11]); print('shoes',[(c,np.bincount(cid)[c],sX[cid==c].min(0).round(2),sX[cid==c].max(0).round(2)) for c in range(cid.max()+1)]); shoe=np.clip(lum/np.quantile(lum,.6),.12,1.3)[:,None]*(np.array([.52,.51,.49]) if F_ else np.array([.10,.10,.11]))
jc=cornercolour(paint(f'proxies/clothes/{suit}/textures/{suit}_diffuse.png'),jU,jV,jQ,len(jX)); jc=jc*np.array([.62,.66,.74]) if F_ else jc*np.array([.42,.42,.46])
w=ring(np.ones(len(tX)),edges(tQ)[0]); tc=np.tile([.030,.032,.036] if F_ else [.47,.47,.45],(len(tX),1))*(1+.05*noise(tX,6,21))[:,None]
if FIT=='shirt': tc=cornercolour(paint(f'proxies/clothes/{suit}/textures/{suit}_diffuse.png'),tU,tV,tQ,len(tX)); g=(tc@[.3,.59,.11])[:,None]; tc=np.array([.115,.165,.235])*(.95+.10*np.clip(g/g.mean()-.5,0,1))*(1+.06*noise(tX,7,21))[:,None]
# ---- what the clothes hide is not drawn
hide=np.zeros(len(P),bool)
for X,q_,aa in([(tX,tQ,ta),(shX,shQ,0*shX[:,0])]+([] if DRESS else [(jX,jQ,ja)])):
    E,c=edges(q_); rim=np.zeros(len(X),bool); rim[E[c==1].ravel()]=True
    for _ in range(3): rim[E[rim[E].any(1)].ravel()]=True
    d,k=cKDTree(X).query(P); hide|=(d<.32)&~rim[k]&(np.abs(aa[k]-A['arm'])<.45)&(((X[k]-P)*N).sum(1)>-.06)
hide&=~(A['w'][:,3]+A['w'][:,4]>(.30 if FIT=='shirt' else .6)); skinQ=Q[~hide[Q].all(1)]
if DRESS: # a skirt: round the hips, then falling away from them, with folds that open toward the hem
    from scipy.spatial import ConvexHull; from scipy.ndimage import gaussian_filter,maximum_filter1d
    Bz=P[(y>WAIST-1)&(y<WAIST)&(A['arm']<.2)][:,2].mean(); R_=26; C_=150; hemY=WAIST-5.1; ys=np.linspace(WAIST+.02,hemY,R_); th=np.linspace(-np.pi,np.pi,C_+1)[:-1]; hull=np.zeros((R_,C_)); tb=P[(A['arm']<.2)]; hips=joint(S0,'upperleg01.L____head')[1]
    for a_,yy_ in enumerate(ys):
        q_=tb[np.abs(tb[:,1]-max(yy_,hips-.5))<.14][:,[0,2]]-[0,Bz]; h_=ConvexHull(q_).equations
        for b_,t_ in enumerate(th): dn=h_[:,:2]@np.array([np.cos(t_),np.sin(t_)]); hull[a_,b_]=(-h_[:,2]/np.where(dn>1e-6,dn,np.nan))[dn>1e-6].min()
    hull=np.maximum.accumulate(hull,0); hull=gaussian_filter(hull,(1,2),mode=('nearest','wrap')); dn=np.clip((ys[0]-ys)/(ys[0]-ys[-1]),0,1)[:,None]; fl=np.sin(th*11+.7*np.sin(th*3))*.6+.4*np.sin(th*17+1.3); rad=hull+.035+.05*np.clip(dn*8,0,1)+dn*.95*(.35+.65*dn)+fl[None,:]*.30*dn**1.3
    kX=np.stack([rad*np.cos(th),np.repeat(ys[:,None],C_,1)+.05*np.sin(th*5)*dn,Bz+rad*np.sin(th)],2).reshape(-1,3); kQ=np.array([[i*C_+j,i*C_+(j+1)%C_,(i+1)*C_+(j+1)%C_,(i+1)*C_+j] for i in range(R_-1) for j in range(C_)]); kQ=kQ if (normals(kX,kQ)*(kX-[0,0,Bz]))[:,[0,2]].sum()>0 else kQ[:,::-1]
    kw=np.zeros((len(kX),len(BONES))); kd=np.repeat(dn[:,0],C_); lf=1/(1+np.exp(-kX[:,0]*3)); leg=.45*np.clip(kd*1.6-.2,0,1); sp=np.clip(1-kd*8,0,1)*.5; kw[:,0]=1-leg-sp; kw[:,1]=sp; kw[:,anchor['upperleg01.L']]=leg*lf; kw[:,anchor['upperleg01.R']]=leg*(1-lf); kX2,kQ,m=hem(kX,kQ,.018); kX=kX2; kw=kw[m]; kd=kd[m]; kc=np.tile([.075,.105,.135],(len(kX),1))*(1+.05*noise(kX,6,21))[:,None]
    tc=np.tile([.075,.105,.135],(len(tX),1))*(1+.05*noise(tX,6,21))[:,None]
tX,tQ,m=hem(tX,tQ,.022); tc=tc[m]; tw=tw[m]; ta=ta[m]; jX,jQ,m=hem(jX,jQ,.03); jc=jc[m]; jw=jw[m]
# ---- skin: the library's own, a little deeper, scalp darkened under the hair later
col=cornercolour(paint('skins/young_caucasian_female/textures/young_lightskinned_female_diffuse2.png' if F_ else 'skins/young_caucasian_male/textures/young_lightskinned_male_diffuse2.png'),uvq,UV,Q,len(P)); col*=np.array([.62,.60,.60]) if F_ else np.array([.56,.54,.54]); col*=(1+.03*noise(P,9,11)+.03*noise(P,28,12))[:,None]
isface=(A['head']>.9); Lp=(np.clip(A['lips']*1.25-.15,0,1)*isface)[:,None]*(.45 if F_ else 0); col=col*(1-Lp)+np.array([.30,.09,.085])*Lp
mp=P[A['lips']>.6].mean(0); inm=(np.abs(P[:,0]-mp[0])<.27)&(np.abs(P[:,1]-mp[1])<.17)&(P[:,2]<mp[2]-.20)&isface; col[inm]*=np.clip(1-(mp[2]-.20-P[inm][:,2])/.35,.06,.6)[:,None]
ec=[S[np.unique([v for f,g in zip(F,G) if g==h for v in f])] for h in('helper-l-eye','helper-r-eye')]
if not F_: # a day's stubble
    r=A['rest']; mouthy=r[A['lips']>.6].mean(0); print('mouth',mouthy); b=np.clip((mouthy[1]+.16-r[:,1])/.12,0,1)*np.clip((r[:,1]-(mouthy[1]-.95))/.25,0,1)*np.clip((r[:,2]-.25)/.35,0,1)*isface*(1-np.clip(A['lips']*2,0,1)); b=np.maximum(b,np.clip((r[:,2]-.1)/.2,0,1)*np.clip((.62-r[:,2])/.2,0,1)*(np.abs(r[:,0])>.55)*(r[:,1]<mouthy[1]+.35)*(r[:,1]>mouthy[1]-.55)*isface); A['beard']=b; col*=1-.30*b[:,None]*np.array([1,.9,.8])
if DRESS: # plain dark shorts under it
    r=A['rest'][:,1]; hp=joint(S0,'upperleg01.L____head')[1]; k=np.clip((r-(hp-1.5))/.05,0,1)*(r<WAIST+.3)*(A['arm']<.3); col=col*(1-k[:,None])+np.array([.02,.022,.026])*k[:,None]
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
def part(name,mat,P,Q,c,N=None,morph=None,blinkn=None,w=None,cloth=None):
    u=np.unique(Q); r=-np.ones(len(P),int); r[u]=np.arange(len(u)); N=normals(P,Q) if N is None else N; w=np.zeros((len(P),len(BONES))) if w is None else w; parts.append(dict(w=w[u],cloth=None if cloth is None else {k:v[u] for k,v in cloth.items()},name=name,mat=mat,P=P[u]*.1,N=N[u],c=(c[u] if c.ndim>1 else np.tile(c,(len(u),1))),I=tris(r[Q]),morph=None if morph is None else [m[u]*.1 for m in morph],turns=None if blinkn is None else [b[u] for b in blinkn]))
mv=[A[f'm{i}'] for i in range(len(MOVES))]; moves=sum(np.linalg.norm(m,axis=1) for m in mv)>2e-4; fm=moves[skinQ].any(1); Nb=[normals(P+m,Q)-N for m in mv]
on=lambda b,k:np.eye(len(BONES))[np.full(k,anchor[b])]
sw=on('foot.L',len(shX)); sw[shX[:,0]<0]=on('foot.R',1)[0]; HD='head'
def slack(X,w,far,sleeve,kind): # decimetres a point may leave the body by: none at the shoulders and waist, most at the hem
    a=w[:,[anchor['upperarm01.L'],anchor['upperarm01.R'],anchor['lowerarm01.L'],anchor['lowerarm01.R']]].sum(1); hi,lo=X[a<.3][:,1].max(),X[a<.3][:,1].min(); h=np.clip((hi-1.0-X[:,1])/(hi-1.0-lo),0,1); t_=np.zeros(len(X))
    for b in 'LR': p0=PIV[anchor['upperarm01.'+b]]; p1=PIV[anchor['lowerarm01.'+b]]; d_=p1-p0; m=(X[:,0]>0)==(b=='L'); t_=np.where(m,np.clip(((X-p0)@d_)/(d_@d_),0,1),t_)
    _,k=cKDTree(P).query(X); gap=np.clip(((X-P[k])*N[k]).sum(1),.02,2); return dict(far=.03+(far*h**1.25)*(1-np.clip(a*2,0,1))+sleeve*np.clip((t_-.15)/.6,0,1)*np.clip(a*2,0,1),gap=np.maximum(gap-.03-.13*np.clip((WAIST+.7-X[:,1])/.3,0,1),.004),legs=np.zeros(len(X)))
def shins(X,w,far): d_=np.clip((PIV[anchor['lowerleg01.L']][1]+.4-X[:,1])/3.2,0,1); B_=np.where(A['arm']<.5)[0]; k=B_[cKDTree(P[B_]).query(X)[1]]; return dict(far=.03+far*d_,gap=np.clip(((X-P[k])*N[k]).sum(1)-.03,.01,2),legs=np.zeros(len(X)))
part('face','person.skin',P,skinQ[fm],col,N,mv,Nb,A['w']); part('skin','person.skin',P,skinQ[~fm],col,N,w=A['w']); part('top','person.cloth',tX,tQ,tc,w=tw,cloth=slack(tX,tw,*((.10,0,0) if F_ else (.75,.35,0) if FIT=='tee' else (.55,.20,0))))
if DRESS: part('skirt','person.cloth',kX,kQ,kc,w=kw,cloth=dict(far=.02+3.6*kd**1.15,gap=np.where(kd<.5,np.maximum(.8*cKDTree(P[A['arm']<.2]).query(kX)[0]-.06,.004),9.),legs=np.ones(len(kX))))
else: part('jeans','person.cloth',jX,jQ,jc,w=jw,cloth=shins(jX,jw,.05 if F_ else .28))
part('shoes','person.leather',shX,shQ,shoe,w=sw)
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
