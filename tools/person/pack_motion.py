from motion import *
MOVE=[f'16_{i:02d}' for i in range(11,59)]+['91_29','91_31','91_34','91_22','91_17','07_01','07_02','07_12','82_08']+[f'09_{i:02d}' for i in (1,2,3,4,5,6,7,8)]+[f'35_{i}' for i in (17,18,19,20,22)]
# Whose they are: a man's own walks, turns, jogs and runs (subject 104), with the shared runs to fill the turns.
HIS=[f'104_{i}' for i in ('02','04','06','08','09','10','19','22','27','35','37','48','53','54','55','56','57')]; SHARED={f'16_{i}' for i in range(35,59)}|{'16_08'}|{f'09_{i:02d}' for i in range(1,9)}
OTHER=[('82_08','idle',75,251),('18_08','idle',70,181),('18_08','talk',4,304),('16_03','hop',30,90),('16_09','leap',60,112),('127_21','runjump',6,60),('127_26','vault',4,56)]
AIR={'16_03':(45,64),'16_09':(74,90),'127_21':(18,33),'127_26':(16,35)}
# How each walker's legs read when he simply stands (degrees forward of straight down): these skeletons bend at the knee at rest.
STAND={'104':(-7,-9),'16':(11,-19),'91':(8.6,-16.8),'82':(5,-22),'137':(0,-15),'40':(8,-16),'18':(4,-19),'19':(-2.5,-10)}
def rx(v,deg): a=np.radians(deg); return np.array([v[0],v[1]*np.cos(a)-v[2]*np.sin(a),v[1]*np.sin(a)+v[2]*np.cos(a)])
clips=[];Q=[];R=[];C=[];at=0
def add(n,kind,a=0,b=None):
    global at
    c=cook(n,a,b); k=len(c['D'])
    if kind in('idle','talk'): # nobody trembles
        q=c['D']; q=q*np.where(np.cumprod(np.concatenate([np.ones((1,19)),np.where((q[1:]*q[:-1]).sum(2)<0,-1,1)]),0)[...,None]>0,1,-1); q=gaussian_filter1d(q,3.5,axis=0,mode='nearest'); c['D']=q/np.linalg.norm(q,axis=2,keepdims=True); c['root']=gaussian_filter1d(c['root'],3.5,axis=0,mode='nearest')
    q=c['D']; q=q*np.sign(q[...,3:4]+1e-12); Q.append(np.round(q*32767).astype(np.int16)); r=c['root'].copy(); r[:,[0,2]]-=r[0,[0,2]]; R.append(r.astype(np.float32)); C.append((c['con'][:,0]*1+c['con'][:,1]*2).astype(np.uint8))
    th,sh=STAND.get(n.split('_')[0],(8,-17)); d=c['dirs']
    for i in(13,16): d[i]=rx(d[i],th-3)
    for i in(14,17): d[i]=rx(d[i],sh+6)
    foot=[]
    for kk,s in((15,0),(18,1)):
        m=c['con'][:,s]; m=m if m.sum()>4 else np.ones(len(m),bool); f=np.median(Ro.from_quat(c['D'][m][:,kk]).apply([0,0,1]),0); u=np.median(Ro.from_quat(c['D'][m][:,kk]).apply([1,0,0]),0); foot+=[float(np.clip(np.arctan2(f[1],np.hypot(f[0],f[2])),-.2,.2)),float(np.clip(np.arctan2(u[1],np.hypot(u[0],u[2])),-.2,.2))]
    clips.append(dict(who='m' if n in HIS else 'b' if n in SHARED or kind!='move' else 'f',foot=np.round(foot,4).tolist(),name=n,kind=kind,first=at,count=k,hip=round(float(c['hipT']),4),dirs={BONES[i]:np.round(v,4).tolist() for i,v in c['dirs'].items()},**({'air':[AIR[n][0]-a,AIR[n][1]-a]} if n in AIR else {}))); at+=k
for n in MOVE+HIS: add(n,'move')
for n,k,a,b in OTHER: add(n,k,a,b)
bl=[np.concatenate(Q).tobytes(),np.concatenate(R).tobytes(),np.concatenate(C).tobytes()]; bl=[b+b'\0'*(-len(b)%4) for b in bl]; off=[0,len(bl[0]),len(bl[0])+len(bl[1])]
head=json.dumps(dict(frames=at,rate=30,bones=BONES,turns=off[0],root=off[1],contact=off[2],clips=clips,credit='The data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217.'),separators=(',',':')).encode(); head+=b' '*(-len(head)%4)
open('../../public/town/motion.bin','wb').write(struct.pack('<I',len(head))+head+b''.join(bl)); print('frames',at,'MB',round((len(head)+sum(map(len,bl)))/1e6,2),'clips',len(clips))
