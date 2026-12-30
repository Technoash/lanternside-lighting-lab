# What a body can be changed by: public/town/builds.bin, for src/town/folk/build.ts. The library's own adult shape sets (CC0),
# mixed into one pair for each control, less and more. python3 builds.py, from a folder that holds makehuman/data.
# bake.py turns the arms, hands and neck a little for the pose at rest. Those turns are the same for everybody, so what a set
# does after them is still a sum: each set is kept as it is after the pose, for her and for him, with what it does to the joints.
# The head is not changed here (shapes.py does that): it goes along whole. The soles stay on the ground.
import numpy as np,json,sys,os,struct,gzip,types
HERE=os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0,HERE); pil=types.ModuleType('PIL'); pil.Image=None; sys.modules.setdefault('PIL',pil)
BAKE=open(HERE+'/bake.py').read().split('# ---- clothes, fitted')[0]
def body(sex): g={}; sys.argv=['bake.py',sex,'tank' if sex=='f' else 'tee']; exec(compile(BAKE,'bake.py','exec'),g); return g
B={s:body(s) for s in 'fm'}; T_=B['f']['T_']; WORD=dict(f='female',m='male')
def turns(g): # every turn bake.py makes for the pose, in order
    out=[]
    def turn(X,bone,axis,deg):
        w=g['share'](bone)[:,None]; c=g['joint'](X,bone+'____head'); a=np.radians(deg); k=np.array(axis,float); k/=np.linalg.norm(k); K=np.array([[0,-k[2],k[1]],[k[2],0,-k[0]],[-k[1],k[0],0]]); R=np.eye(3)+np.sin(a)*K+(1-np.cos(a))*K@K; out.append((bone,R)); return X*(1-w)+((X-c)@R.T+c)*w
    old=g['turn']; g['turn']=turn; S=g['pose'](g['S0']); g['turn']=old; assert np.abs(S-g['S']).max()<1e-9; return out
for g in B.values(): g['turns']=turns(g)
def posed(g,X):
    for b,R in g['turns']: w=g['share'](b)[:,None]; c=g['joint'](X,b+'____head'); X=X*(1-w)+((X-c)@R.T+c)*w
    return X
uni=lambda s,mu,we: T_(f'macrodetails/universal-{WORD[s]}-young-{mu}muscle-{we}weight'); tall=lambda s,d: T_(f'macrodetails/height/{WORD[s]}-young-averagemuscle-averageweight-{d}height')
def table(s):
    m=s=='m'; avg=uni(s,'average','average'); U=lambda a,b:uni(s,a,b)-avg; two=lambda n,k:(k*T_(n+'-decr'),k*T_(n+'-incr')); L=lambda n,k:tuple(k*sum(T_(f'armslegs/{x}-{n}-{d}') for x in 'lr') for d in('decr','incr')); add=lambda *p:(sum(x[0] for x in p),sum(x[1] for x in p))
    return dict(tall=(.34*tall(s,'min'),(.29 if m else .33)*tall(s,'max')),weight=(.8*U('average','min'),.62*U('min','max')+.45*U('average','max')),muscle=(.6*U('min','average'),(.62 if m else .40)*(U('max','max')-U('average','max'))),
     shoulders=two('measure/measure-shoulder-dist',.5),chest=two('measure/measure-bust-circ',.55),waist=two('measure/measure-waist-circ',.6),hips=two('measure/measure-hips-circ',.6),belly=(.7*T_('stomach/stomach-tone-incr'),.9*T_('stomach/stomach-tone-decr')),seat=(.7*T_('buttocks/buttocks-volume-decr'),.7*T_('buttocks/buttocks-volume-incr')),
     armlong=add(two('measure/measure-upperarm-length',.28),two('measure/measure-lowerarm-length',.28)),leglong=add(two('measure/measure-upperleg-height',.30),two('measure/measure-lowerleg-height',.30)),necklong=two('measure/measure-neck-height',.35),neckthick=two('measure/measure-neck-circ',.45),hands=L('hand-scale',.22),feet=L('foot-scale',.25))
smooth=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1)); blobs=[]; at=0; sets=[]
def put(a):
    global at; b=a.tobytes(); b+=b'\0'*(-len(b)%4); o=at; blobs.append(b); at+=len(b); return [o,int(a.size)]
out={}; used=B['f']['used']; groups=[[0,1,2,3,4],[5,6,7],[8],[9,10,11],[12],[13,14],[15],[16,17],[18]] # trunk and head; arm and hand, left, right; leg and foot, left, right
for s,g in B.items():
    S=g['S']; near=smooth(.05,.95,(g['share']('neck01')+g['share']('neck02')+g['share']('head'))/3)[:,None]; sole=used[S[used][:,1]<S[used][:,1].min()+.08]; W=np.stack([g['WB'][used][:,k].sum(1) for k in groups],1); assert abs(W.sum(1)-1).max()<1e-6; out[s]=dict(share=put(np.round(W*255).astype(np.uint8)),controls={})
    joints=lambda X:np.array([g['joint'](X,b[1]+'____head') for b in g['BONES']]); hand=lambda X:np.array([g['joint'](X,f'{f}.{x}____head') for x in 'LR' for f in('finger1-2','finger3-1')]); J0=joints(S); H0=hand(S)
    for name,pair in table(s).items():
        row=[]
        for t in pair:
            X=posed(g,g['S0']+t); d=X-S; dj=joints(X)-J0; dh=hand(X)-H0; d=d*(1-near)+dj[4]*near; down=np.array([0,d[sole][:,1].mean(),0]); d=(d-down)[used]*.1; dj=(dj-down)*.1; dh=(dh-down)*.1; i=np.where(np.abs(d).max(1)>2e-5)[0]; k=np.abs(d).max()/32767
            sets.append(dict(at=put(i.astype(np.uint16)),by=put(np.round(d[i]/k).astype(np.int16)),scale=float(k),joints=dj.round(6).ravel().tolist(),hands=dh.round(6).ravel().tolist())); row.append(len(sets)-1); print(s,name,len(i),'most',round(np.linalg.norm(d,axis=1).max()*1000),'mm, head up',round(dj[4][1]*1000))
        out[s]['controls'][name]=row
j=json.dumps(dict(version=1,points=len(used),groups=len(groups),sets=sets,**out),separators=(',',':')).encode(); j+=b' '*(-len(j)%4); raw=struct.pack('<I',len(j))+j+b''.join(blobs); z=gzip.compress(raw,9,mtime=0); open(HERE+'/../../public/town/builds.bin','wb').write(z); print('MB',round(len(raw)/1e6,2),'packed',round(len(z)/1e6,2),'sets',len(sets))
