# Whole bodies in motion, drawn plainly: python3 moving.py out.png "f stand" "m walk" ... (after scripts/poses.ts). From behind, then the front, then the side.
import json,pickle,sys,numpy as np; from view import draw; from PIL import Image
d=json.load(open('/tmp/g/poses.json')); rows=[]
for n in sys.argv[2:]:
    s=n[0]; b=pickle.load(open(f"/tmp/ppl-{'f-tank' if s=='f' else 'm-tee'}.pkl",'rb'))['parts']; foot=min(p['P'][:,1].min() for p in b); R=np.array(d[n]['rows']).reshape(len(d[n]['rows']),19,4,4).transpose(0,1,3,2); A=np.array(d[n]['at'])
    for side in(2,0,1):
        ims=[]
        for i in (140+np.arange(9)*10 if 'turn' in n else np.linspace(len(R)*.25,len(R)-1,9).astype(int) if 'run' not in n and 'walk' not in n else len(R)-45+np.arange(9)*(5 if 'run' in n else 5)):
            q=[]
            for p in b:
                M=np.einsum('vb,bij->vij',p['w'],R[i]); P=p['P']-[0,foot,0]; q.append(dict(p,P=(M[:,:3,:3]@P[:,:,None])[:,:,0]+M[:,:3,3]-[A[i,0],0,A[i,2]],N=(M[:,:3,:3]@p['N'][:,:,None])[:,:,0]))
            y=A[i,3]+(0,1.57,3.14)[side]; ims.append(draw(q,(np.sin(y)*4,1.1,np.cos(y)*4),(0,.88,0),27,200,330))
        w=Image.new('RGB',(1800,330)); [w.paste(m,(200*k,0)) for k,m in enumerate(ims)]; rows.append(w)
im=Image.new('RGB',(1800,330*len(rows))); [im.paste(r,(0,330*i)) for i,r in enumerate(rows)]; im.save(sys.argv[1])
