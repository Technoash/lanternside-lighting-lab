# Carnegie Mellon's recordings (mocap.cs.cmu.edu, free for any use; BVH by B. Hahne) as nineteen bones at 30 a second.
# Every bone's turn away from a T-pose, in the walker's own heading; the page fits them to each body.
import numpy as np,glob,os,json,struct,sys
from scipy.spatial.transform import Rotation as Ro
SRC=os.environ.get('BVH','/tmp/mo/bvh'); UNIT=2.54/.45/100; BONES=['root','spine','chest','neck','head','clavL','armL','foreL','handL','clavR','armR','foreR','handR','thighL','shinL','footL','thighR','shinR','footR']
MAP=['Hips','Spine','Spine1','Neck1','Head','LeftShoulder','LeftArm','LeftForeArm','LeftHand','RightShoulder','RightArm','RightForeArm','RightHand','LeftUpLeg','LeftLeg','LeftFoot','RightUpLeg','RightLeg','RightFoot']
def bvh(p):
    names=[];par=[];off=[];ch=[];st=[];L=open(p).read().split('\n');i=0;cur=-1;end=False
    while True:
        a=L[i].split();i+=1
        if not a: continue
        if a[0] in('ROOT','JOINT'): names.append(a[1]);par.append(cur);off.append(None);ch.append([]);st.append(cur);cur=len(names)-1
        elif a[0]=='End': end=True;st.append(cur)
        elif a[0]=='OFFSET' and not end: off[cur]=[float(x) for x in a[1:]]
        elif a[0]=='CHANNELS': ch[cur]=a[2:]
        elif a[0]=='}': cur=st.pop() if not end else (st.pop());end=False
        elif a[0]=='Frame' : break
    X=np.array([[float(v) for v in l.split()] for l in L[i:] if l.strip()]); k=0;G=[];P=[]
    for j in range(len(names)):
        c=ch[j];n=len(c);v=X[:,k:k+n];k+=n;r=[q for q,x in enumerate(c) if 'rotation' in x]; R=Ro.from_euler(''.join(c[q][0] for q in r),v[:,r],degrees=True); t=np.array(off[j])
        pos=v[:,[q for q,x in enumerate(c) if 'position' in x]] if n==6 else None
        if par[j]<0: G.append(R);P.append(pos)
        else: G.append(G[par[j]]*R);P.append(P[par[j]]+G[par[j]].apply(t))
    return names,G,P
def clip(name):
    n,G,P=bvh(glob.glob(f'{SRC}/**/{name}.bvh',recursive=True)[0]); ix={x:i for i,x in enumerate(n)}; D=[]; 
    for m in MAP: g=G[ix[m]]; D.append(g*g[0].inv())
    pos={m:P[ix[m]]*UNIT for m in MAP+['LeftToeBase','RightToeBase']}; s=slice(1,None,4)
    D=np.stack([d.as_quat()[s] for d in D],1); mend(D); pos={k:v[s] for k,v in pos.items()}; T={k:P[ix[k]][0]*UNIT for k in pos}; return D,pos,T
def mend(D): # an ankle that turns over for a frame or two was never turned: carry it across from the frames either side
    from scipy.spatial.transform import Slerp
    for shin,foot in((14,15),(17,18)):
        L=Ro.from_quat(D[:,shin]).inv()*Ro.from_quat(D[:,foot]); mid=L.mean(); far=np.degrees((mid.inv()*L).magnitude()); bad=far>62; bad=np.convolve(bad,[1,1,1],'same')>0; ok=np.where(~bad)[0]
        if bad.any() and len(ok)>2: k=np.clip(np.arange(len(D)),ok[0],ok[-1]); D[:,foot]=(Ro.from_quat(D[:,shin])*Slerp(ok,L[ok])(k)).as_quat()
def dirs(T): # which way each long bone points in the T-pose
    pairs=[(6,'LeftArm','LeftForeArm'),(7,'LeftForeArm','LeftHand'),(10,'RightArm','RightForeArm'),(11,'RightForeArm','RightHand'),(13,'LeftUpLeg','LeftLeg'),(14,'LeftLeg','LeftFoot'),(16,'RightUpLeg','RightLeg'),(17,'RightLeg','RightFoot')]; return {i:(T[b]-T[a])/np.linalg.norm(T[b]-T[a]) for i,a,b in pairs}
from scipy.ndimage import gaussian_filter1d
def heading(D,pos): # across the hips and shoulders, smoothed
    a=(pos['LeftUpLeg']-pos['RightUpLeg'])+(pos['LeftArm']-pos['RightArm']); a[:,1]=0; f=np.cross(a,[0,1,0]); y=np.unwrap(np.arctan2(f[:,0],f[:,2])); return gaussian_filter1d(y,5,mode='nearest')
def cook(name,a=0,b=None):
    D,pos,T=clip(name); b=b or len(D); D=D[a:b]; pos={k:v[a:b] for k,v in pos.items()}; y=heading(D,pos); inv=Ro.from_rotvec(np.outer(-y,[0,1,0])); hip=pos['Hips'].copy(); leg=np.linalg.norm(T['LeftUpLeg']-T['LeftLeg'])+np.linalg.norm(T['LeftLeg']-T['LeftFoot']); floor=min(np.percentile(pos['LeftToeBase'][:,1],3),np.percentile(pos['RightToeBase'][:,1],3))
    for k in range(19): D[:,k]=(inv*Ro.from_quat(D[:,k])).as_quat()
    con=[]
    for s in('Left','Right'):
        t=pos[s+'ToeBase']; f=pos[s+'Foot']; m=(t+f)/2; v=np.linalg.norm(np.gradient(m,axis=0)*30,axis=1); vt=np.linalg.norm(np.gradient(t,axis=0)*30,axis=1); con.append((vt<.36+.13*np.linalg.norm(np.gradient(pos['Hips'][:,[0,2]],axis=0)*30,axis=1))&(t[:,1]-floor<.065))
    return dict(name=name,D=D,root=np.stack([hip[:,0],hip[:,1]-floor,hip[:,2],y],1)/np.array([leg,leg,leg,1]),con=np.stack(con,1),dirs=dirs(T),leg=leg,hipT=(T['Hips'][1]-min(T['LeftToeBase'][1],T['RightToeBase'][1]))/leg)
if __name__=='__main__':
    for n in ['16_15','16_33','16_08','16_01','16_03','16_05','16_09','140_06','140_07','137_28','82_08','40_10','18_08','19_08','127_04','127_05','16_17','16_41']:
        c=cook(n); r=c['root']; v=np.linalg.norm(np.gradient(r[:,[0,2]]*c['leg'],axis=0)*30,axis=1); print(n,len(r),'leg',round(c['leg'],2),'hip',r[:,1].min().round(2),r[:,1].max().round(2),'T',round(c['hipT'],2),'speed',np.round(gaussian_filter1d(v,3)[::max(1,len(v)//12)],1),'turn',round(np.degrees(r[-1,3]-r[0,3])),'contact',c['con'].mean(0).round(2))
    print('--- air')
    for n in ['16_01','16_02','16_03','16_05','16_06','16_07','16_09','16_10','127_21','127_22','127_25','127_26','127_27','127_28']:
        c=cook(n); y=gaussian_filter1d(c['root'][:,1],1); v=np.linalg.norm(np.gradient(c['root'][:,[0,2]]*c['leg'],axis=0)*30,axis=1); air=(~c['con'].any(1)); runs=[];i=0
        while i<len(air):
            if air[i]:
                j=i
                while j<len(air) and air[j]: j+=1
                if j-i>=5: runs.append((i,j,round(float(y[i:j].max()),2),round(float(v[i:j].mean()),1)))
                i=j
            i+=1
        print(n,len(y),'low',y.argmin(),round(y.min(),2),'runs',runs)
    for n in ['91_29','91_31','91_34','91_22','91_17','07_01']:
        try: c=cook(n)
        except Exception as e: print(n,e); continue
        r=c['root'];v=np.linalg.norm(np.gradient(r[:,[0,2]]*c['leg'],axis=0)*30,axis=1);print(n,len(r),np.round(gaussian_filter1d(v,3)[::max(1,len(v)//14)],1),'turn',np.degrees(r[::max(1,len(r)//14),3]-r[0,3]).round())
