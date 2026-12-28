# The body file: everything in one skin of nineteen bones, faces that blend, and clothes hung on a thin net of points that
# the card simulates. python3 pack.py f tank. Metres, feet at 0.
import numpy as np,pickle,sys,json,struct,heapq
from scipy.spatial import cKDTree
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import dijkstra
SEX,FIT=sys.argv[1:3]; d=pickle.load(open(f'/tmp/ppl-{SEX}-{FIT}.pkl','rb')); parts=d['parts']; foot=next(p['P'][:,1].min() for p in parts if p['name']=='shoes'); lift=np.array([0,-foot,0]); blobs=[];at=0; rng=np.random.default_rng(5)
def put(a):
    global at; b=a.tobytes(); b+=b'\0'*(-len(b)%4); o=at; blobs.append(b); at+=len(b); return [o,int(a.size)]
i8=lambda v:np.concatenate([np.clip(np.round(v*127),-127,127).astype(np.int8),np.zeros((len(v),1),np.int8)],1)
def bind(w): # the four that matter most, in 255ths that add up
    k=np.argsort(-w,1)[:,:4]; x=np.take_along_axis(w,k,1); x/=np.maximum(x.sum(1,keepdims=True),1e-9); q=np.floor(x*255+.5).astype(int); q[:,0]+=255-q.sum(1); return k.astype(np.uint8),q.astype(np.uint8)
def unseen(p,I): # a stiff copy of the lips would shut an open mouth's light out; the teeth and the wet lids are never in it
    if p['mat']=='person.wet': return np.ones(len(I),bool)
    if p['name']!='face': return np.zeros(len(I),bool)
    lip=np.linalg.norm(p['morph'][9],axis=1); mid=p['P'][lip>lip.max()*.5].mean(0); q=p['P']-mid; q=q/np.stack([np.full(len(q),.040),np.where(q[:,1]>0,.024,.058),np.ones(len(q))],1); return (np.hypot(q[:,0],q[:,1])<1)[I].any(1)&(p['P'][I][:,:,2].mean(1)>mid[2]-.05)
MESH=[];R=[];Nn=[];K=[];Wt=[];LINK=[];FACE=[];ST=[];RING=[];CP=[];CN=[];CK=[];CW=[];CF=[];NB=[];base=0; NBR=16; SHAPES=16; ROOTS=cKDTree(np.load(f'/tmp/roots-{SEX}.npy'))
for p in parts:
    P=p['P']+lift; n=len(P); tint=np.concatenate([np.clip(np.round(np.sqrt(np.clip(p['c'],0,1))*255),0,255).astype(np.uint8),np.full((n,1),255,np.uint8) if p['rim'] is None else np.clip(np.round(p['rim']/.064*255),0,255).astype(np.uint8)[:,None]],1); k,w=bind(p['w']); link=np.zeros(n,np.uint32); I=p['I']; box=np.stack([P.min(0),P.max(0)])
    if p['mat']=='person.skin': m=np.clip(1-(ROOTS.query(p['P']*10)[0]-.03)/.05,0,1)[:,None]; tint[:,:3]=(tint[:,:3]*np.sqrt(1-(.62 if SEX=='f' else .82)*m)).round().astype(np.uint8)
    if p['morph'] is not None: # 1 + where its rows of four numbers start; the top bit says cloth, the next that it is an eye (one row: where it is from the ball's middle)
        eye=p['mat']=='person.eye'; k_=1 if eye else SHAPES//2; link=(1+sum(len(f) for f in FACE)+k_*np.arange(n)).astype(np.uint32)|(1<<30 if eye else 0)
        if eye: FACE.append(np.concatenate([p['morph'][0].astype(np.float32),np.zeros((n,1),np.float32)],1).view(np.uint32))
        else: # two shapes a row: a move of 13 bits a side over 8 cm, and how the surface turns, 8 bits a side
            m=np.stack(p['morph'],1); t=np.stack(p['turns'],1); assert np.abs(m).max()<.0399; a=np.clip(np.round(m/.04*4095),-4095,4095).astype(np.int64)&0x1fff; b=np.clip(np.round(t/2*127),-127,127).astype(np.int64)&0xff
            w0=a[...,0]|(a[...,1]<<13)|((a[...,2]&63)<<26); w1=(a[...,2]>>6)|(b[...,0]<<7)|(b[...,1]<<15)|(b[...,2]<<23); FACE.append(np.stack([w0,w1],2).astype(np.uint32).reshape(-1,4))
    if p['cloth'] is not None:
        # The seams and turned edges share a place: weld them for the net.
        _,first,weld=np.unique(np.round(P*4000).astype(int),axis=0,return_index=True,return_inverse=True); weld=weld.ravel(); Pw=P[first]; e=np.concatenate([I[:,[0,1]],I[:,[1,2]],I[:,[2,0]]]); e=weld[e]; e=np.unique(np.sort(e[e[:,0]!=e[:,1]],1),axis=0); L=np.linalg.norm(Pw[e[:,0]]-Pw[e[:,1]],axis=1); g=coo_matrix((np.r_[L,L],(np.r_[e[:,0],e[:,1]],np.r_[e[:,1],e[:,0]])),(len(Pw),len(Pw))).tocsr()
        want={'top':1100 if FIT!='tank' else 700,'jeans':700,'skirt':1500}[p['name']]; pick=[int(Pw[:,1].argmin())]; dist=np.linalg.norm(Pw-Pw[pick[0]],axis=1)
        for _ in range(want-1): i=int(dist.argmax()); pick.append(i); dist=np.minimum(dist,np.linalg.norm(Pw-Pw[i],axis=1))
        pick=np.array(pick); D_,_,own=dijkstra(g,indices=pick,min_only=True,return_predecessors=True); cell=np.searchsorted(np.sort(pick),own); cell=np.argsort(pick)[np.clip(cell,0,len(pick)-1)]; cell[~np.isfinite(D_)]=cKDTree(Pw[pick]).query(Pw[~np.isfinite(D_)])[1] if (~np.isfinite(D_)).any() else 0
        ce=np.unique(np.sort(cell[e][cell[e][:,0]!=cell[e][:,1]],1),axis=0); near=[set() for _ in pick]; [(near[a].add(b),near[b].add(a)) for a,b in ce]; c0=len(CP) and sum(len(c) for c in CP); C=Pw[pick]
        nb=np.zeros((len(pick),NBR,2),np.float32); nb[:,:,0]=-1
        for i,s in enumerate(near):
            one=sorted(s,key=lambda j:np.linalg.norm(C[j]-C[i]))[:9]; two=[]; far=sorted({k_ for j in one for k_ in near[j]}-set(one)-{i},key=lambda j:-np.linalg.norm(C[j]-C[i])); two=far[:NBR-len(one)]
            for q,j in enumerate(one+two): nb[i,q]=[c0+j,np.linalg.norm(C[j]-C[i])*(1 if q<len(one) else -1)]
        back=first[pick]; kk,ww=bind(p['w'][back]); CP.append(C); CN.append(p['N'][back]); CK.append(kk); CW.append(ww); CF.append(np.stack([p['cloth'][x][back]*(.1 if x!='legs' else 1) for x in('far','gap','legs')],1)); NB.append(nb)
        cand=[np.array([i,*s]) for i,s in enumerate(near)]; idx=np.zeros((n,4),np.uint16); wt=np.zeros((n,4))
        for v in range(n):
            c=cand[cell[weld[v]]]; dd=np.linalg.norm(C[c]-P[v],axis=1); o=np.argsort(dd)[:5]; m=dd[o[-1]]*1.02 if len(o)==5 else dd[o[-1]]*1.4+1e-6; o=o[:4]; x=(1-dd[o]/m).clip(0)**2+1e-6; x/=x.sum(); idx[v,:len(o)]=c0+c[o]; wt[v,:len(o)]=x
        q=np.floor(wt*255+.5).astype(int); q[:,0]+=255-q.sum(1); link=((1<<31)|(sum(len(s) for s in ST)+np.arange(n))).astype(np.uint32); ST.append(np.concatenate([idx.astype(np.uint16).view(np.uint32).reshape(-1,2),q.astype(np.uint8).view(np.uint32).reshape(-1,1)],1))
        # Each point's neighbours in turn round it, for a normal that follows the folds.
        nxt=[{} for _ in range(len(Pw))]
        for t in weld[I]:
            for a in range(3): nxt[t[a]][t[(a+1)%3]]=t[(a+2)%3]
        ring=np.full((len(Pw),8),0xffffffff,np.uint32)
        for v,m in enumerate(nxt):
            if not m: continue
            starts=set(m)-set(m.values()); s=next(iter(starts)) if starts else next(iter(m)); o=[s]
            while o[-1] in m and len(o)<len(m)+1:
                o.append(m[o[-1]])
                if o[-1]==s: break
            if len(o)>8: o=[o[int(i)] for i in np.linspace(0,len(o)-1,8)]
            ring[v,:len(o)]=[base+first[i] for i in o]
        rr=ring[weld]; same=(np.einsum('ij,ij->i',p['N'],p['N'][first[weld]])>0); RING.append(rr); link|=np.where(same,0,1<<29).astype(np.uint32)
    MESH.append(dict(name=p['name'],mat=p['mat'],first=base,count=n,tint=put(tint),index=put(I.astype(np.uint32)),box=box.round(4).tolist(),bone=put(np.where(unseen(p,I),255,p['w'][I[:,0]].argmax(1)).astype(np.uint8)))); base+=n; R.append(P); Nn.append(p['N']); K.append(k); Wt.append(w); LINK.append(link)
c=lambda l,t:np.concatenate(l).astype(t)
piv=d['piv']*.1+lift; eyes=[[*(e[0]*.1+lift).tolist(),float(e[1]*.0985)] for e in d['eyes']]; sole=[]
sh=next(p for p in parts if p['name']=='shoes')['P']+lift
for s in (1,-1): f=sh[sh[:,0]*s>0]; low=f[f[:,1]<.012]; sole.append([[float(low[:,0].mean()),0.,float(np.quantile(low[:,2],.03))],[float(low[:,0].mean()),0.,float(np.quantile(low[:,2],.80))]])
# How thick the body is, level by level, clothes and all, so that arms stay out of it; and each hand's thumb and knuckles.
body=np.concatenate([p['P']+lift for p in parts if p['name'] in('skin','face','top','jeans','skirt')]); bw=np.concatenate([p['w'] for p in parts if p['name'] in('skin','face','top','jeans','skirt')]); body=body[bw[:,5:13].sum(1)<.25]; torso=[]
for y in np.arange(piv[13][1]-.06,piv[6][1]-.02,.05): q=body[np.abs(body[:,1]-y)<.02]; torso.append([float(y),float(np.abs(q[:,0]).max()),float(np.ptp(q[:,2])/2),float((q[:,2].max()+q[:,2].min())/2)])
head=dict(torso=torso,hands=[[(v*.1+lift).tolist() for v in h] for h in d['hands']],meshes=MESH,verts=base,rest=put(c(R,np.float32)),normal=put(i8(np.concatenate(Nn))),bones=put(c(K,np.uint8)),weights=put(c(Wt,np.uint8)),link=put(np.concatenate(LINK)),shapes=SHAPES,face=put(c(FACE,np.uint32)),stencil=put(np.concatenate(ST)),ring=put(np.concatenate(RING)),skeleton=[dict(name=b,parent=q,at=piv[i].tolist()) for i,(b,q) in enumerate(d['bones'])],legs=[[*l[:3],*[r*.1 for r in l[3:]]] for l in d['legs']],eyes=eyes,sole=sole,
 net=dict(count=sum(map(len,CP)),at=put(c(CP,np.float32)),out=put(c(CN,np.float32)),bones=put(c(CK,np.uint8)),weights=put(c(CW,np.uint8)),slack=put(c(CF,np.float32)),links=put(c(NB,np.float32)),each=NBR))
j=json.dumps(head,separators=(',',':')).encode(); j+=b' '*(-len(j)%4); open(f'../../public/town/body-{SEX}-{FIT}.bin','wb').write(struct.pack('<I',len(j))+j+b''.join(blobs)); print(SEX,FIT,'verts',base,'net',head['net']['count'],'MB',round(at/1e6,2),'legs',head['legs'],'sole',sole)
