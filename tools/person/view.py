import numpy as np,ctypes; from PIL import Image
L=ctypes.CDLL('./ras.so'); f=lambda a:np.ascontiguousarray(a,np.float32).ctypes.data_as(ctypes.c_void_p)
def draw(parts,eye,at,fov,W,H,sun=(.5,.5,.7),hair=None,ss=2):
    W*=ss;H*=ss;eye=np.array(eye,float);at=np.array(at,float);d=at-eye;d/=np.linalg.norm(d);r=np.cross(d,[0,1,0]);r/=np.linalg.norm(r);u=np.cross(r,d);k=H/2/np.tan(np.radians(fov/2));Z=np.full((H,W),1e9,np.float32);C=np.full((H,W,3),.35,np.float32);s=np.array(sun,float);s/=np.linalg.norm(s)
    def pr(P): z=(P-eye)@d; zz=np.where(np.abs(z)<1e-6,1e-6,z); return [np.ascontiguousarray(a,np.float32) for a in (W/2+k*((P-eye)@r)/zz,H/2-k*((P-eye)@u)/zz,z)]
    for p in parts:
        x,y,z=pr(p['P']); c=np.ascontiguousarray(p['c']*(.28+.12*p['N'][:,1:2]+.9*np.clip(p['N']@s,0,1)[:,None]),np.float32); I=np.ascontiguousarray(p['I'],np.int32); L.tri(len(I),I.ctypes.data_as(ctypes.c_void_p),f(x),f(y),f(z),f(c),W,H,Z.ctypes.data_as(ctypes.c_void_p),C.ctypes.data_as(ctypes.c_void_p))
    if hair is not None:
        for h,col in hair:
            n,S,_=h.shape; x,y,z=pr(h.reshape(-1,3)); T=np.zeros_like(h); T[:,:-1]=h[:,1:]-h[:,:-1]; T[:,-1]=T[:,-2]; T/=np.maximum(np.linalg.norm(T,axis=2,keepdims=True),1e-9); kd=np.sqrt(np.clip(1-(T@s)**2,0,1)); c=(np.array(col)*(.25+.9*kd[...,None])*np.random.default_rng(0).uniform(.7,1.3,(n,1,1))).astype(np.float32).reshape(-1,3); L.line(n,f(x),f(y),f(z),f(c),S,W,H,Z.ctypes.data_as(ctypes.c_void_p),C.ctypes.data_as(ctypes.c_void_p))
    C=C.reshape(H//ss,ss,W//ss,ss,3).mean((1,3)); return Image.fromarray((np.clip(C,0,1)**.4545*255).astype(np.uint8))
