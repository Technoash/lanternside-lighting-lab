# The arms of two strokes, out of Carnegie Mellon's swimmers (mocap.cs.cmu.edu, subject 126, who lay on a bench to be recorded):
# every cycle of a recording laid over the others and averaged, left on right, so that it closes on itself. Prints the
# tables in src/town/strokes.ts. python3 -I swim.py <folder of 126_03.bvh and 126_10.bvh>
import os,sys; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
import numpy as np; from motion import bvh; from scipy.signal import find_peaks; from scipy.ndimage import gaussian_filter1d
ROWS=24
def unit(v): return v/np.linalg.norm(v,axis=1,keepdims=True)
def table(name):
    n,G,P=bvh(os.path.join(sys.argv[1],name+'.bvh')); ix={x:i for i,x in enumerate(n)}; at=lambda j:P[ix[j]]; T=[p[0] for p in P]; long=lambda a,b:np.linalg.norm(T[ix[a]]-T[ix[b]])
    # The trunk's own directions: toward the head, toward the left, and out of the chest.
    hips=(at('LeftUpLeg')+at('RightUpLeg'))/2; up=unit(gaussian_filter1d((at('LeftArm')+at('RightArm'))/2-hips,12,axis=0)); left=at('LeftArm')-at('RightArm')+at('LeftUpLeg')-at('RightUpLeg'); left=unit(left-up*(left*up).sum(1,keepdims=True)); front=np.cross(left,up); arm=long('LeftArm','LeftForeArm')+long('LeftForeArm','LeftHand'); out=[]
    for side,k in(('Left',1),('Right',-1)):
        rel=lambda j:np.stack([((at(side+j)-at(side+'Arm'))*a).sum(1)*s for a,s in((up,1),(left,k),(front,1))],1)[1:]/arm; H,E=rel('Hand'),rel('ForeArm'); back,_=find_peaks(-gaussian_filter1d(H[:,0],8),distance=70,prominence=.5); d=np.diff(back)
        for i in range(len(d)):
            if abs(d[i]-np.median(d))<.25*np.median(d): out.append([[np.interp(back[i]+d[i]*j/ROWS,np.arange(len(Y)),Y[:,c]) for Y in(H,E) for c in range(3)] for j in range(ROWS)])
    m=np.mean(out,0); return gaussian_filter1d(m,.7,axis=0,mode='wrap')
for stroke,name in(('breast','126_03'),('crawl','126_10')):
    print(stroke,'['+', '.join('['+', '.join(f'{v:.2f}'.replace('-0.00','0.00') for v in r)+']' for r in table(name))+']')
