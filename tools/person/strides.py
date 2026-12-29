# Steady walking and running at every pace, straight and round bends, one set for her and one for him, added to motion.bin.
# Legs: the usual gait-laboratory curves (thigh and knee through a stride, how a foot rolls), put down where a foot of this size
# would go and solved so that a foot that is down does not move at all. Back, arms and head: the mean stride of several recorded
# walkers, both sides made alike, brought to the ranges people are published in, his and hers apart.
#   BVH=<folder of recordings> python3 strides.py         run after pack_motion.py; running it again replaces what it made
import warnings; warnings.filterwarnings('ignore')
from motion import *
from scipy.signal import find_peaks
from scipy.interpolate import CubicSpline,PchipInterpolator
MIR=[0,1,2,3,4,9,10,11,12,5,6,7,8,16,17,18,13,14,15]; FILE='../../public/town/motion.bin'; X_,Y_,Z_=np.eye(3); FPS=30
def cycles(name,n=64):
    """The mean stride of a recording, left and right alike: turns in the frame of the way they go, from the left foot furthest forward."""
    c=cook(name); D=c['D'].copy(); root=c['root']*np.array([c['leg']]*3+[1]); v=np.gradient(gaussian_filter1d(root[:,[0,2]],8,axis=0),axis=0); go=np.unwrap(np.arctan2(v[:,0],v[:,1])); sp=np.hypot(*v.T)*30
    fix=Ro.from_rotvec(np.outer(root[:,3]-go,Y_)); D=np.stack([(fix*Ro.from_quat(D[:,k])).as_quat() for k in range(19)],1); _,pos,_=clip(name); f=np.stack([np.sin(go),np.cos(go)],1)
    s=gaussian_filter1d(((pos['LeftFoot']-pos['RightFoot'])[:,[0,2]]*f).sum(1),1.5); out=[]
    for P,mir in((find_peaks(s,distance=12,prominence=.3)[0],0),(find_peaks(-s,distance=12,prominence=.3)[0],1)):
        for p0,p1 in zip(P[:-1],P[1:]):
            if p1-p0>50 or np.ptp(np.degrees(go[p0:p1+1]))>25 or sp[p0:p1].min()<.6*np.median(sp): continue
            t=np.linspace(p0,p1,n,endpoint=False); q=[]
            for k in range(19):
                w=D[:,k]*np.where(np.cumprod(np.r_[1,np.where((D[1:,k]*D[:-1,k]).sum(1)<0,-1,1)])>0,1,-1)[:,None]; z=np.stack([np.interp(t,np.arange(len(w)),w[:,j]) for j in range(4)],1); q.append(z/np.linalg.norm(z,axis=1,keepdims=True))
            q=np.stack(q,1); q=q[:,MIR]*np.array([1,-1,-1,1]) if mir else q; out.append(q*np.where(q[...,3:]<0,-1,1))
    return np.mean(out,0) if out else None
def ring(q,h=5): # a closed curve with only its first few harmonics
    F=np.fft.rfft(q,axis=0); F[h+1:]=0; return np.fft.irfft(F,len(q),axis=0)
def mean_of(names):
    q=np.mean([cycles(n) for n in names],0); q=(q+np.roll(q[:,MIR]*np.array([1,-1,-1,1]),32,0))/2; q=ring(q); return q/np.linalg.norm(q,axis=2,keepdims=True)
def eul(R): x=R.apply(X_); z=R.apply(Z_); return np.stack([np.arctan2(-x[:,2],x[:,0]),np.arcsin(x[:,1]),-np.arcsin(z[:,1])],1) # turned to the left, left side up, bent forward
def uneul(e): return Ro.from_euler('YXZ',e[:,[0,2,1]])
def to(x,span,mid=None): m=x.mean(); return (x-m)*np.radians(span)/max(1e-6,np.ptp(x))+(m if mid is None else np.radians(mid))
def at(curve,p): # (percent, value) knots round a stride
    k=np.array(curve,float); return CubicSpline(np.r_[k[:,0],100+k[0,0]],np.r_[k[:,1],k[0,1]],bc_type='periodic')(np.mod(np.asarray(p)*100-k[0,0],100)+k[0,0])
WALK=dict(thigh=[(0,23),(10,19),(20,11),(30,2),(40,-7),(50,-13),(60,-5),(70,11),(80,22),(87,26),(95,25)],knee=[(0,6),(5,11),(13,18),(20,16),(30,10),(40,7),(47,10),(55,24),(62,44),(72,66),(80,55),(90,20),(96,6)],foot=[(0,20),(5,11),(10,2),(13,0),(20,0),(27,0),(34,-4),(42,-12),(52,-31),(62,-60),(67,-64),(74,-40),(82,-8),(89,10),(96,20)])
RUN=dict(thigh=[(0,30),(8,27),(18,12),(28,-10),(37,-23),(45,-20),(55,0),(65,24),(76,43),(88,42)],knee=[(0,15),(7,32),(14,42),(24,33),(34,19),(40,22),(50,56),(60,90),(67,98),(77,80),(88,38),(96,13)],foot=[(0,8),(5,0),(10,0),(17,0),(25,-18),(35,-54),(44,-84),(55,-78),(68,-36),(82,2),(92,12)])
def rolls(curve,p): k=np.array(curve,float); x=np.r_[k[-2:,0]-100,k[:,0],100+k[:2,0]]; return PchipInterpolator(x,np.r_[k[-2:,1],k[:,1],k[:2,1]])(np.mod(np.asarray(p)*100,100)) # the same, flat where it is flat
def mix(pairs,v): a=np.array(pairs,float); return np.interp(v,a[:,0],a[:,1])
def frame(d,hinge): y=-d/np.linalg.norm(d); x=hinge-y*(hinge@y); x/=np.linalg.norm(x); return np.stack([x,y,np.cross(x,y)],1) # a limb hanging along d, hinged about x
class Maker:
    def __init__(s,sex,upper_walk,upper_run):
        b=open(f"../../public/town/body-{sex}-{'tank' if sex=='f' else 'tee'}.bin",'rb').read(); n=struct.unpack('<I',b[:4])[0]; h=json.loads(b[4:4+n]); s.J=np.array([j['at'] for j in h['skeleton']]); s.sole=np.array(h['sole']); s.sex=sex; s.uw=upper_walk; s.ur=upper_run; J=s.J
        s.l1=np.linalg.norm(J[14]-J[13]); s.l2=np.linalg.norm(J[15]-J[14]); s.leg=s.l1+s.l2; s.ball=s.sole[0][1]-J[15]; s.ball[0]=0; s.heel=np.array([0,s.ball[1],min(s.sole[0][0][2]-J[15][2],-.045)]); s.hip=J[13]-J[0]; s.rest=J[0][1]
    def upper(s,v,run,p):
        """Turns of the nineteen bones but the legs, at phases p."""
        m=s.sex=='m'; q=s.ur if run else s.uw; o=(.92 if run else .99); k=np.mod(p+1-o,1)*64; i=np.floor(k).astype(int); u=(k-i)[:,None,None]; A=q[i%64]; B=q[(i+1)%64]; B=B*np.where((A*B).sum(2,keepdims=True)<0,-1,1); W=A*(1-u)+B*u; W/=np.linalg.norm(W,axis=2,keepdims=True); R=[Ro.from_quat(W[:,k]) for k in range(19)]; full=[Ro.from_quat(q[:,k]) for k in range(19)]
        def set_(b,yaw,roll,pitch,mid): e=eul(R[b]); f=eul(full[b]); g=lambda c,span,mean: (e[:,c]-f[:,c].mean())*np.radians(span)/max(1e-6,np.ptp(f[:,c]))+np.radians(mean); R[b]=uneul(np.stack([g(0,yaw,0),g(1,roll,0),g(2,pitch,mid)],1))
        if run: py,pr,cy,cr=(mix([(2.4,10),(3.6,14),(5.4,17)],v)*(.78 if m else 1),mix([(2.4,10),(5.4,13)],v)*(.68 if m else 1),mix([(2.4,17),(3.6,22),(5.4,26)],v),4.5); lean=mix([(2.4,5),(3.6,7),(5.4,10)],v)+(0 if m else 2.5)
        else: py,pr,cy,cr=(mix([(.6,7),(1.25,11),(1.9,14)],v)*(.8 if m else 1),mix([(.6,7),(1.25,9.5),(1.9,11)],v)*(.65 if m else 1),mix([(.6,5),(1.25,7.5),(1.9,10)],v),5.5 if m else 6); lean=mix([(.6,1),(1.25,2),(1.9,4)],v)+(0 if m else 2.5)
        set_(0,py,pr,3,lean*.7); set_(2,cy,cr,2.5 if not run else 5,lean)
        # Side to side the trunk gives between hips and shoulders: as one hip goes up the shoulder over it comes down, and what lies between is shared out along the back, so that no one place bends.
        r=[eul(R[b])[:,1] for b in(0,2)]; pel=eul(full[0])[:,1]; pel=pel-pel.mean(); fr=np.fft.rfft(pel*np.radians(pr)/max(1e-6,np.ptp(pel)))/len(pel); th=2*np.pi*(np.mod(p+1-o,1)); first_=2*(fr[1]*np.exp(1j*(th-.75))).real+.5*2*(fr[3]*np.exp(1j*3*(th-.25))).real; e=eul(R[2]); chest=-first_*np.radians(cr)/(np.ptp(2*(fr[1]*np.exp(1j*2*np.pi*np.arange(64)/64)).real))*.95+(e[:,1]-e[:,1].mean())*.2; e[:,1]=chest; R[2]=uneul(e)
        set_(1,cy*.35,cr*.3,2,lean*.85); e=eul(R[1]); e[:,1]=r[0]*.48+chest*.52; R[1]=uneul(e); set_(3,cy*.45,2,2,lean+3); set_(4,3 if not run else 5,2,2.5,0)
        # Arms: their swing about the way they hang, and the elbow's own bend, scaled apart.
        swing=mix([(2.4,40),(3.6,50),(5.4,64)],v)*(1.05 if m else 1) if run else mix([(.6,15),(1.25,34),(1.9,50)],v)*(.94 if m else 1); elbow=(mix([(2.4,86),(5.4,96)],v),26) if run else (mix([(.6,20),(1.25,25),(1.9,32)],v),mix([(.6,9),(1.25,20),(1.9,30)],v)); out=(13 if m else 12) if run else (8 if m else 6)
        for a,sd in((6,1),(10,-1)):
            def parts(Q,c): # swing forward, out to the side, bend of the elbow; and the turn of the forearm about the upper arm
                d=Q[a].apply([sd,0,0]); f=Q[a+1].apply([sd,0,0]); return np.arctan2(d[:,2],-d[:,1]),np.arcsin(np.clip(d[:,0]*sd,-1,1)),np.arccos(np.clip((d*f).sum(1),-1,1))
            now=parts(R,0); al=parts(full,0); one=1.07 if a==6 else .93; sw=(now[0]-al[0].mean())*np.radians(swing*one)/np.ptp(al[0])+np.radians(-25 if run else -3); si=np.radians(out)+(now[1]-al[1].mean())*.4; be=np.maximum(np.radians(6),(now[2]-al[2].mean())*np.radians(elbow[1])/np.ptp(al[2])+np.radians(elbow[0]))
            for j in range(len(p)):
                d=np.array([np.sin(si[j])*sd,-np.cos(si[j])*np.cos(sw[j]),np.cos(si[j])*np.sin(sw[j])]); inn=np.radians(26 if run else -9 if m else -14)*sd; h=np.cross(d,np.array([-np.sin(inn),0,np.cos(inn)])); h/=np.linalg.norm(h); f=Ro.from_rotvec(h*be[j]).apply(d) # running, the forearm comes in across; walking, it hangs a little out, as the elbow has it
                g=lambda x: Ro.from_matrix(np.stack([x*sd,np.cross(h*sd,x*sd),h*sd],1)); up=g(d); fo=g(f); base=Ro.from_matrix(np.stack([X_,Z_,-Y_],1)) # at rest: along x, hinged about the upright
                if j==0: U=[];F=[]
                U.append((up*base.inv()).as_quat()); F.append((fo*base.inv()).as_quat())
            R[a]=Ro.from_quat(U); R[a+1]=Ro.from_quat(F); R[a+2]=R[a+1]; R[a-1]=R[2]
        return R
    def make(s,v,run,turn=0.,secs=3.2):
        """turn: radians a second to the left."""
        m=s.sex=='m'; C=RUN if run else WALK; spm=mix([(2.4,170),(3.0,177),(3.6,181),(4.3,185),(4.9,190),(5.4,193)],v)-(9 if m else 0) if run else (117 if not m else 111)*(v/1.25)**.5; T=120/spm; duty=mix([(2.4,.385),(3,.35),(3.6,.32),(4.3,.29),(5.4,.255)],v) if run else mix([(.6,.655),(1.25,.61),(1.9,.585)],v); wide=(.035 if m else .025) if run else (.095 if m else .065); toe=np.radians((7 if m else 5)*(.6 if run else 1)); warp=lambda f: np.where(f<duty,f/duty*(.36 if run else .62),(.36 if run else .62)+(f-duty)/(1-duty)*(1-(.36 if run else .62)))
        N=240; ph=np.arange(N)/N; size=(v/1.25)**.45 if not run else 1; foot=lambda f: np.radians(rolls(C['foot'],warp(np.mod(f,1)))*(1 if run else (v/1.25)**.25)); knee=lambda f: np.radians(at(C['knee'],warp(np.mod(f,1)))+(0 if not run else np.where(np.mod(f,1)>duty,(v-3.4)*7,0)*np.sin(np.pi*np.clip((np.mod(f,1)-duty)/(1-duty),0,1)))); thigh=lambda f: np.radians(at(C['thigh'],warp(np.mod(f,1)))*(size if not run else mix([(2.4,.85),(3.4,1),(5.4,1.22)],v)))
        up=s.upper(v,run,ph); P=up[0]
        sway=(.007 if run else mix([(.6,.026),(1.25,.019),(1.9,.013)],v))*(1.1 if m else 1); Xc=sway*np.cos(2*np.pi*(ph-duty/2)); hipL=P.apply(s.hip); hipR=P.apply(s.hip*[-1,1,1])
        # A foot that is down rolls over its heel, lies flat, then rolls over its ball. Along the way they go, from where the hips are when it lands.
        def ankle(f,g,flat): # f: share of the stride since it landed; g: its pitch then
            c,sn=np.cos(g),np.sin(g); h=np.array([-(s.heel[1]*sn)+s.heel[2]*c,s.heel[1]*c+s.heel[2]*sn]); b=np.array([-(s.ball[1]*sn)+s.ball[2]*c,s.ball[1]*c+s.ball[2]*sn]); fl=flat
            return (fl+s.heel[2]-h[0],-h[1]) if g>0 else (fl+s.ball[2]-b[0],-b[1])
        # How high the hips ride: up over the leg that bears them and down between, or, in a run, down over it and up through the air;
        # and on the whole as high as they can without a knee ever coming straight.
        # How far on from the hips it lands: as far as has the knee as it should be then.
        A,top,least=(mix([(2.4,.066),(3.4,.070),(5.4,.062)],v)/2,duty*.47+.25,13) if run else (mix([(.6,.018),(1.25,.026),(1.9,.041)],v)/2*(1.08 if m else 1),.315,5.5); y=A*np.cos(4*np.pi*(ph-top)); on=ph<duty; lat=wide/2-Xc-hipL[:,0]; k=np.radians(least); l=np.sqrt(s.l1**2+s.l2**2+2*s.l1*s.l2*np.cos(k)); rise=y; best=9.; early=on&(warp(ph)<(.29 if not run else 1)); late=np.where((warp(ph)>=.29)&(warp(ph)<=.5))[0]; G0=foot(ph); G=G0
        for under in np.linspace(.28,.52,49)*duty:
            flat_=v*under*T+s.hip[2]; a_=np.array([ankle(f,g_,flat_) for f,g_ in zip(ph,G0)]); a_[:,0]-=v*T*ph; y_=rise+np.min((np.sqrt(np.maximum(.01,l*l-(a_[:,0]-hipL[:,2])**2-lat**2))+a_[:,1]-hipL[:,1]-rise)[early]);
            if not run: # The heel comes up as the leg behind needs it to: enough for the knee to stay nearly straight, no more.
                G_=G0.copy(); w0=warp(ph)
                for i in late:
                    c=np.radians(np.arange(0,-46,-1.)); t_=np.array([ankle(ph[i],x,flat_) for x in c]); z_=t_[:,0]-v*T*ph[i]-hipL[i,2]; q=np.sqrt(z_**2+(t_[:,1]-hipL[i,1]-y_[i])**2+lat[i]**2); b_=np.degrees(np.arccos(np.clip((q*q-s.l1**2-s.l2**2)/(2*s.l1*s.l2),-1,1))); b_[q>=s.l1+s.l2]=0; ok=np.where(b_>=5.5+(w0[i]-.29)*30)[0]; G_[i]=c[ok[0]] if len(ok) else c[-1]
                G_[late]=np.minimum.accumulate(gaussian_filter1d(G_[late],3,mode='nearest')); go=np.where((w0>.5)&(ph<duty))[0]; e0=G_[late[-1]]; sl=(G_[late[-1]]-G_[late[-6]])/(w0[late[-1]]-w0[late[-6]]); G_[go]=PchipInterpolator([.46,.5,.62,.67],[e0-sl*.04,e0,*np.radians([-60*(v/1.25)**.25,-64*(v/1.25)**.25])])(w0[go]); a_=np.array([ankle(f,g_,flat_) for f,g_ in zip(ph,G_)]); a_[:,0]-=v*T*ph
            else: G_=G0
            q=np.sqrt((a_[0,0]-hipL[0,2])**2+(a_[0,1]-hipL[0,1]-y_[0])**2+lat[0]**2); bend=np.degrees(np.arccos(np.clip((q*q-s.l1**2-s.l2**2)/(2*s.l1*s.l2),-1,1))); ahead=a_[0,0]-hipL[0,2]; behind=hipL[int(duty*N)-1,2]-a_[int(duty*N)-1,0]; off=abs(bend-(16 if run else 7)) if run else abs(bend-7)/8+abs(ahead/(ahead+behind)-.47)*9
            if off<best: best=off; G=G_; flat=flat_; ank=a_; y=y_
        foot=lambda f: np.interp(f,ph,G) if f<=ph[-1] else G[0]
        # The air: thigh and knee as the curves say, eased from the angles the leg left the ground at to those it lands with.
        hp=np.stack([hipL[:,2],hipL[:,1]+y],1); L=1-duty; hip_=lambda f: np.array([np.interp(f%1,ph,hp[:,i],period=1) for i in(0,1)])
        def bent(f): # thigh and knee of a leg whose foot is down
            q=np.array(ankle(f,float(foot(f)),flat))-[v*T*f,0]-hip_(f); l=min(np.hypot(*q),s.leg*.9985); k=np.arccos((l*l-s.l1**2-s.l2**2)/(2*s.l1*s.l2)); return np.array([np.arctan2(q[0],-q[1])+np.arctan2(s.l2*np.sin(k),s.l1+s.l2*np.cos(k)),k])
        e=2e-3; free=lambda f: np.array([float(thigh(f)),float(knee(f))]); a0=bent(duty)-free(duty+1e-6); v0=np.clip(((bent(duty)-bent(duty-e))-(free(duty+2*e)-free(duty+e)))/e,-1.5,1.5); a1=bent(0.)-free(1-1e-9)
        x=np.clip((ph-duty)/L,0,1)[:,None]; H=(2*x**3-3*x**2+1)*a0+(x**3-2*x**2+x)*L*v0+(-2*x**3+3*x**2)*a1; A_=np.stack([thigh(ph),knee(ph)],1)+H; A_[:,1]=np.maximum(A_[:,1],np.radians(4)); air=hp+np.stack([s.l1*np.sin(A_[:,0])+s.l2*np.sin(A_[:,0]-A_[:,1]),-s.l1*np.cos(A_[:,0])-s.l2*np.cos(A_[:,0]-A_[:,1])],1); ank=np.where(on[:,None],ank,air)
        g=G; c,sn=np.cos(g),np.sin(g); low=np.minimum(ank[:,1]+s.heel[1]*c+s.heel[2]*sn,ank[:,1]+s.ball[1]*c+(s.ball[2]+.0)*sn); ank[:,1]+=np.where(on,0,np.maximum(0,(.012 if not run else .02)*np.sin(np.pi*np.clip((ph-duty)/L,0,1))-low)) # never through the ground
        # Laid along the way they go, bends and all; every foot where it came down.
        n=int(secs*FPS); t=np.arange(n)/FPS; f=t/T; I=lambda A_,x_: np.stack([np.interp(np.mod(x_,1),ph,A_[:,i],period=1) for i in range(A_.shape[1])],1) if A_.ndim>1 else np.interp(np.mod(x_,1),ph,A_,period=1)
        U=s.upper(v,run,np.mod(f,1)); lean=np.arctan(v*turn/9.8)*.6 # into the bend
        if turn:
            for b in range(13): U[b]=(Ro.from_rotvec(np.tile([0,(turn*.10 if b in(3,4) else turn*.03),-lean*(.35 if b in(3,4) else 1)],(n,1)))*U[b])
        head=turn*t; pos=lambda q,o: (np.stack([(1-np.cos(turn*q))*v/turn if turn else 0*q, v*np.sin(turn*q)/turn if turn else v*q],1)+np.stack([o*np.cos(turn*q),-o*np.sin(turn*q)],1)) # o: to the left
        xs=I(Xc,f); lift=I(y,f); wayo=pos(t,xs); hipJ=[U[0].apply(s.hip),U[0].apply(s.hip*[-1,1,1])]; con=np.zeros((n,2),bool); Q=np.zeros((n,19,4)); Q[...,3]=1
        shift=-np.tan(lean)*(s.rest*.92) if turn else 0. # the feet run wide of the hips
        for b in range(13): Q[:,b]=U[b].as_quat()
        drop=s.rest*.92*(1/np.cos(lean)-1)*.5 if turn else 0.
        for side in(0,1):
            sg=1 if side==0 else -1; fs=f+(0 if side==0 else .5); k0=np.floor(fs); fr=fs-k0; land=(k0-(0 if side==0 else .5))*T; a=I(ank,fr); gg=np.interp(np.mod(fr,1),ph,g,period=1); con[:,side]=fr<duty
            for j in range(n):
                off=sg*wide/2+shift; mid=lambda L_: (pos(np.array([L_+flat/v]),np.array([off]))[0],turn*(L_+flat/v)) # where a foot lies flat, and which way
                def lay(L_,al): # al: along, from the hips' place at landing
                    m_,h_=mid(L_); h_+=sg*toe; return m_+(al-flat)*np.array([np.sin(h_),np.cos(h_)]),h_
                if fr[j]<duty: w_,hd=lay(land[j],a[j,0]+v*T*fr[j]); yy=a[j,1]
                else:
                    u=(fr[j]-duty)/(1-duty); e_=u*u*u*(u*(6*u-15)+10); p0,h0=lay(land[j],a[j,0]+v*T*fr[j]); p1,h1=lay(land[j]+T,a[j,0]+v*T*(fr[j]-1)); w_=p0*(1-e_)+p1*e_; hd=h0*(1-e_)+h1*e_; yy=a[j,1]
                cs,sn_=np.cos(head[j]),np.sin(head[j]); dx=w_-wayo[j]; loc=np.array([dx[0]*cs-dx[1]*sn_,yy-(lift[j]-drop),dx[0]*sn_+dx[1]*cs]); hd-=head[j]; v_=loc-hipJ[side][j]; l=np.linalg.norm(v_); l=min(l,s.leg*.9993); dr=v_/np.linalg.norm(v_); kd=np.array([np.sin(hd*.6),0,np.cos(hd*.6)]); kd-=dr*(kd@dr); kd/=np.linalg.norm(kd); cx=(s.l1**2+l*l-s.l2**2)/(2*l); hx=np.sqrt(max(0,s.l1**2-cx*cx)); kn=dr*cx+kd*hx; hinge=np.cross(-dr,kd) # the axis a knee bends about, to the left
                Q[j,13+3*side]=Ro.from_matrix(frame(kn,hinge)).as_quat(); Q[j,14+3*side]=Ro.from_matrix(frame(dr*l-kn,hinge)).as_quat(); Q[j,15+3*side]=(Ro.from_rotvec([0,hd,0])*Ro.from_rotvec([-gg[j],0,0])).as_quat()
        s.beat=T*FPS; root=np.stack([wayo[:,0]/s.leg,(lift-drop)/s.leg,wayo[:,1]/s.leg,head],1); return Q,root,con
def limbs(): return {'armL':[1,0,0],'foreL':[1,0,0],'armR':[-1,0,0],'foreR':[-1,0,0],'thighL':[0,-1,0],'shinL':[0,-1,0],'thighR':[0,-1,0],'shinR':[0,-1,0]}
if __name__=='__main__':
    raw=open(FILE,'rb').read(); n=struct.unpack('<I',raw[:4])[0]; H=json.loads(raw[4:4+n]); base=4+n; keep=[c for c in H['clips'] if not c.get('made')]; old=sum(c['count'] for c in keep); F=H['frames']; get=lambda o,ty,w,k: np.frombuffer(raw,ty,count=F*k,offset=base+o).reshape(F,k)[:w]
    Qs=[get(H['turns'],np.int16,old,76)]; Rs=[get(H['root'],np.float32,old,4)]; Cs=[get(H['contact'],np.uint8,old,1)]; first=old
    hers=mean_of(['07_01','07_02','07_06','16_15','08_03']); his=mean_of(['35_01','35_02','35_05','39_01','39_04','39_12','08_02','02_01']); run=mean_of(['35_17','35_20','35_22','09_01','09_06'])
    for sex,uw in(('f',hers),('m',his)):
        M=Maker(sex,uw,run); top=4.9 if sex=='f' else 5.4
        for v,r,w in [(.6,0,0),(.75,0,0),(.9,0,0),(1.07,0,0),(1.25,0,0),(1.42,0,0),(1.6,0,0),(1.75,0,0),(1.9,0,0),(2.1,0,0),(2.1,1,0),(2.4,1,0),(2.7,1,0),(3.0,1,0),(3.3,1,0),(3.6,1,0),(3.95,1,0),(4.3,1,0),(4.6 if top<5 else 4.8,1,0),(top,1,0),(1.25,0,.6),(1.25,0,1.3),(3.0,1,.8),(3.0,1,1.7),(top,1,.6),(top,1,1.3)]:
            Q,root,con=M.make(v,r,w); q=Q*np.where(Q[...,3:]<0,-1,1); Qs.append(np.round(q*32767).astype(np.int16).reshape(len(q),76)); Rs.append(root.astype(np.float32)); Cs.append((con[:,:1]*1+con[:,1:]*2).astype(np.uint8)); keep.append(dict(made=True,who=sex,foot=[0,0,0,0],name=f"{'run' if r else 'walk'}{v}{f'r{w}' if w else ''}",kind='move',beat=round(M.beat,4),pace=v,first=first,count=len(q),hip=float(M.rest/M.leg),dirs=limbs())); first+=len(q)
    bl=[np.concatenate(Qs).tobytes(),np.concatenate(Rs).tobytes(),np.concatenate(Cs).tobytes()]; bl=[b+b'\0'*(-len(b)%4) for b in bl]; H.update(frames=first,clips=keep,turns=0,root=len(bl[0]),contact=len(bl[0])+len(bl[1])); h=json.dumps(H,separators=(',',':')).encode(); h+=b' '*(-len(h)%4); open(FILE,'wb').write(struct.pack('<I',len(h))+h+b''.join(bl)); print('frames',first,'MB',round((len(h)+sum(map(len,bl)))/1e6,2),'made',first-old)
