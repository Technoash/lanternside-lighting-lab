# What a person can be changed by: public/town/shapes.bin, for src/town/folk/. The library's own shape sets (CC0, as the body
# is), mixed into one pair for each control, less and more, and kept as how far each moves the coarse mesh the bodies were
# smoothed from. python3 shapes.py, from a folder that holds makehuman/data. The bodies themselves are not made again here:
# bake.py's own first half is run, so that a point of the coarse mesh is the very one the body files came from.
import numpy as np,json,sys,os,struct,gzip,types
HERE=os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0,HERE); pil=types.ModuleType('PIL'); pil.Image=None; sys.modules.setdefault('PIL',pil)
BAKE=open(HERE+'/bake.py').read().split('# ---- clothes, fitted')[0]
def body(sex): g={}; sys.argv=['bake.py',sex,'tank' if sex=='f' else 'tee']; exec(compile(BAKE,'bake.py','exec'),g); return g
B={s:body(s) for s in 'fm'}; T_=B['f']['T_']; n=B['f']['n']; WORD=dict(f='female',m='male')
lr=lambda a,w=1.: [(f'{a.split("/")[0]}/{s}-{a.split("/")[1]}',w) for s in 'lr']
# Two halves of one mesh: 'l' is the wearer's left.
one=lambda a,w=1.: [(a,w)]
def both(l,r,w): return [(l,w),(r,w)]
CONTROLS=dict(
 headlong=(one('head/head-scale-vert-decr'),one('head/head-scale-vert-incr')), headwide=(one('head/head-scale-horiz-decr'),one('head/head-scale-horiz-incr')), headdeep=(one('head/head-scale-depth-decr'),one('head/head-scale-depth-incr')),
 taper=(one('head/head-triangular',.8),one('head/head-invertedtriangular',.8)), square=(one('head/head-oval',.8),one('head/head-square',.8)),
 forehigh=(one('forehead/forehead-scale-vert-decr'),one('forehead/forehead-scale-vert-incr')), foreround=(one('forehead/forehead-trans-backward'),one('forehead/forehead-nubian-incr')), temples=(one('forehead/forehead-temple-decr'),one('forehead/forehead-temple-incr')),
 ridge=(one('eyebrows/eyebrows-trans-backward'),one('eyebrows/eyebrows-trans-forward')), browhigh=(one('eyebrows/eyebrows-trans-down'),one('eyebrows/eyebrows-trans-up')), browangle=(one('eyebrows/eyebrows-angle-down'),one('eyebrows/eyebrows-angle-up')),
 cheekbone=(lr('cheek/cheek-bones-decr'),lr('cheek/cheek-bones-incr')), cheekfull=(lr('cheek/cheek-volume-decr',.8)+lr('cheek/cheek-inner-decr',.5),lr('cheek/cheek-volume-incr',.8)+lr('cheek/cheek-inner-incr',.5)), cheekhigh=(lr('cheek/cheek-trans-down'),lr('cheek/cheek-trans-up')),
 jawwide=(one('chin/chin-bones-decr'),one('chin/chin-bones-incr')), jawdrop=(one('chin/chin-jaw-drop-decr'),one('chin/chin-jaw-drop-incr')), chinwide=(one('chin/chin-width-decr'),one('chin/chin-width-incr')), chinlong=(one('chin/chin-height-decr'),one('chin/chin-height-incr')), chinout=(one('chin/chin-prominent-decr'),one('chin/chin-prominent-incr')), cleft=(None,one('chin/chin-cleft-incr')),
 eyesize=(lr('eyes/eye-scale-decr'),lr('eyes/eye-scale-incr')), eyegap=(lr('eyes/eye-trans-in'),lr('eyes/eye-trans-out')), eyehigh=(lr('eyes/eye-trans-down'),lr('eyes/eye-trans-up')), eyedeep=(lr('eyes/eye-push1-out',.6)+lr('eyes/eye-push2-out',.6),lr('eyes/eye-push1-in',.6)+lr('eyes/eye-push2-in',.6)),
 eyetilt=(lr('eyes/eye-corner1-up',.5)+lr('eyes/eye-corner2-down',.8),lr('eyes/eye-corner1-down',.5)+lr('eyes/eye-corner2-up',.8)), eyeopen=(lr('eyes/eye-height1-decr',.8)+lr('eyes/eye-height2-decr',.8)+lr('eyes/eye-height3-decr',.8),lr('eyes/eye-height1-incr',.7)+lr('eyes/eye-height2-incr',.7)+lr('eyes/eye-height3-incr',.7)),
 lidfold=(lr('eyes/eye-eyefold-up'),lr('eyes/eye-eyefold-down')), innerfold=(None,lr('eyes/eye-epicanthus-in')), bags=(lr('eyes/eye-bag-decr'),lr('eyes/eye-bag-incr',.8)+lr('eyes/eye-bag-out',.5)),
 noselong=(one('nose/nose-scale-vert-decr'),one('nose/nose-scale-vert-incr')), noseout=(one('nose/nose-scale-depth-decr'),one('nose/nose-scale-depth-incr')), bridgehigh=(one('nose/nose-greek-decr'),one('nose/nose-greek-incr')), bridgewide=(one('nose/nose-width1-decr')+one('nose/nose-width2-decr',.7),one('nose/nose-width1-incr')+one('nose/nose-width2-incr',.7)), hump=(one('nose/nose-curve-concave',.8),one('nose/nose-hump-incr')),
 tipup=(one('nose/nose-point-down'),one('nose/nose-point-up')), tipwide=(one('nose/nose-point-width-decr')+one('nose/nose-volume-decr',.4),one('nose/nose-point-width-incr')+one('nose/nose-volume-incr',.4)), nostrils=(one('nose/nose-width3-decr',.8)+one('nose/nose-nostrils-width-decr',.5),one('nose/nose-width3-incr',.8)+one('nose/nose-nostrils-width-incr',.5)),
 mouthwide=(one('mouth/mouth-scale-horiz-decr'),one('mouth/mouth-scale-horiz-incr')), lipup=(one('mouth/mouth-upperlip-volume-decr')+one('mouth/mouth-upperlip-height-decr',.5),one('mouth/mouth-upperlip-volume-incr')+one('mouth/mouth-upperlip-height-incr',.5)), liplow=(one('mouth/mouth-lowerlip-volume-decr')+one('mouth/mouth-lowerlip-height-decr',.5),one('mouth/mouth-lowerlip-volume-incr')+one('mouth/mouth-lowerlip-height-incr',.5)),
 corners=(one('mouth/mouth-angles-down'),one('mouth/mouth-angles-up')), bow=(one('mouth/mouth-cupidsbow-decr'),one('mouth/mouth-cupidsbow-incr')), mouthhigh=(one('mouth/mouth-trans-down'),one('mouth/mouth-trans-up')), mouthout=(one('mouth/mouth-trans-backward'),one('mouth/mouth-trans-forward')),
 earsize=(lr('ears/ear-scale-decr'),lr('ears/ear-scale-incr')), earout=(lr('ears/ear-wing-decr'),lr('ears/ear-wing-incr')), earlobe=(lr('ears/ear-lobe-decr'),lr('ears/ear-lobe-incr')),
 oneeye=(both('eyes/l-eye-trans-up','eyes/r-eye-trans-down',.3),both('eyes/l-eye-trans-down','eyes/r-eye-trans-up',.3)), oneopen=(both('eyes/l-eye-height2-incr','eyes/r-eye-height2-decr',.5),both('eyes/l-eye-height2-decr','eyes/r-eye-height2-incr',.5)), onebrow=(both('asym/asym-brown-1-l','asym/asym-brown-2-l',.5),both('asym/asym-brown-1-r','asym/asym-brown-2-r',.5)),
 onenose=(both('asym/asym-nose-1-l','asym/asym-nose-2-l',.5),both('asym/asym-nose-1-r','asym/asym-nose-2-r',.5)), onemouth=(both('asym/asym-mouth-1-l','asym/asym-mouth-2-l',.5),both('asym/asym-mouth-1-r','asym/asym-mouth-2-r',.5)), onejaw=(both('asym/asym-jaw-1-l','asym/asym-jaw-2-l',.5),both('asym/asym-jaw-1-r','asym/asym-jaw-2-r',.5)))
MIX=dict(f=(.5,.3,.2),m=(.55,.2,.25)); KIN=('caucasian','asian','african'); mac=lambda w,age,e:T_(f'macrodetails/{e}-{w}-{age}'); uni=lambda w,age,k:T_(f'macrodetails/universal-{w}-{age}-{k}'); mixed=lambda s,w,age:sum(mac(w,age,e)*k for e,k in zip(KIN,MIX[s]))
groups={}
for f,g in zip(B['f']['F'],B['f']['G']): groups.setdefault(g,set()).update(f)
joints=np.array(sorted(set().union(*[v for k,v in groups.items() if k.startswith('joint')]))); EYES=[np.array(sorted(groups[k])) for k in('helper-l-eye','helper-r-eye')]
def broad(s): # the whole-head ones differ for the two
    w=WORD[s]; o=WORD['m' if s=='f' else 'f']; MF=mixed(s,'male','young')+uni('male','young','averagemuscle-averageweight')-mixed(s,'female','young')-uni('female','young','averagemuscle-averageweight'); avg=uni(w,'young','averagemuscle-averageweight')
    d=dict(age=(None,(mixed(s,w,'old')-mixed(s,w,'young'))+.6*(uni(w,'old','averagemuscle-averageweight')-avg)+.25*T_('head/head-age-incr')), full=(.8*(uni(w,'young','averagemuscle-minweight')-avg)+.7*T_('head/head-fat-decr'),.8*(uni(w,'young','averagemuscle-maxweight')-avg)+.6*T_('head/head-fat-incr')+.5*T_('neck/neck-double-incr')), strong=((-.4*MF,.8*MF) if s=='f' else (-.7*MF,.5*MF)))
    for k,e in zip(('long','wide','lips'),KIN): d['kin'+k]=(None,mac(w,'young',e)-mixed(s,w,'young'))
    return d
smooth=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1))
used=B['f']['used']; keep=np.concatenate([used,*EYES]); nc=len(keep); back=-np.ones(n,int); back[keep]=np.arange(nc); Q=back[B['f']['quads']]
sets=[]; blobs=[]; at=0
def put(a):
    global at; b=a.tobytes(); b+=b'\0'*(-len(b)%4); o=at; blobs.append(b); at+=len(b); return [o,int(a.size)]
# How far, in millimetres, the furthest point goes at the end of a control: the library's own ends are for monsters as well as for people.
MOST=dict(headlong=14,headwide=9,headdeep=9,forehigh=9,foreround=9,ridge=6,jawwide=8,chinwide=6,chinlong=8,chinout=7,noselong=5.5,noseout=6,tipup=5,taper=7,square=8,mouthhigh=4.5,mouthout=4,eyehigh=4,browhigh=6,earout=8,earsize=8,cheekfull=6)
g=B['f']; near=smooth(.05,.95,(g['share']('neck01')+g['share']('neck02')+g['share']('head'))/3); known={}
def add(name,t,whole):
    t=t.copy()
    if whole: t-=t[g['sk']['joints']['head____head']].mean(0) # the neck stays where it is, and the head on it
    if name=='chinlong': t-=t[EYES[0]].mean(0) # the chin goes down, not the rest of the head up
    t=t*near[:,None]; t[joints]=0; d=t[keep]*.1; far=np.linalg.norm(d,axis=1).max(); d*=min(1,MOST.get(name,99)*.001/far); i=np.where(np.abs(d).max(1)>1.5e-5)[0]; key=d.tobytes()
    if key in known: return known[key]
    k=np.abs(d).max()/32767; sets.append(dict(at=put(i.astype(np.uint16)),by=put(np.round(d[i]/k).astype(np.int16)),scale=float(k))); known[key]=len(sets)-1; print(name,round(np.linalg.norm(d,axis=1).max()*1000,1),'mm',len(i)); return known[key]
table={}
for s in 'fm':
    table[s]={}
    for name,pair in {**CONTROLS,**broad(s)}.items(): table[s][name]=[-1 if x is None else add(name,x if not isinstance(x,list) else sum(T_(a)*w for a,w in x),not isinstance(x,list)) for x in pair]
# What parts of the skin are, a byte each: lips; palms and soles; how far it goes with the head as that was turned a little for its pose; where a beard grows.
g=B['m']; rest=g['S0']; lips=B['m']['lips']; mouth=rest[lips>.6].mean(0); b=smooth(mouth[1]+.18,mouth[1]+.02,rest[:,1])*smooth(mouth[1]-1.0,mouth[1]-.7,rest[:,1])*smooth(.25,.6,rest[:,2])*(1-np.clip(lips*2,0,1))
b=np.maximum(b,smooth(.10,.30,rest[:,2])*smooth(.62,.42,rest[:,2])*(np.abs(rest[:,0])>.5)*smooth(mouth[1]+.38,mouth[1]+.2,rest[:,1])*smooth(mouth[1]-.65,mouth[1]-.4,rest[:,1]))*(g['share']('head')>.5)
S=g['S']; X=S[used]; NC=g['normals'](X,Q); palm=np.zeros(len(used))
for x in 'LR':
    J=lambda k:g['joint'](S,k+'.'+x+'____head'); mid=J('finger3-1')-J('wrist'); mid/=np.linalg.norm(mid); across=J('finger2-1')-J('finger5-1'); p=np.cross(mid,across); p/=np.linalg.norm(p); p=p if (J('finger1-3')-J('finger1-1'))@p>0 else -p
    w=g['share']('wrist.'+x)[used]; bend=g['share']('finger2-2.'+x)[used]+g['share']('finger3-2.'+x)[used]+g['share']('finger4-2.'+x)[used]+g['share']('finger5-2.'+x)[used]; q=np.where(bend[:,None]>.5,p*.8-mid*.6,p); palm=np.maximum(palm,smooth(.6,1,w)*smooth(.0,.6,(NC*q).sum(1))); palm=np.maximum(palm,smooth(.6,1,g['share']('foot.'+x)[used])*smooth(-.35,-.75,NC[:,1]))
mask=np.zeros((nc,4)); mask[:len(used),0]=lips[used]; mask[:len(used),1]=palm; mask[:len(used),2]=g['share']('neck02')[used]; mask[len(used):,2]=1; mask[:len(used),3]=b[used]
def turned(s): # the same turn bake.py gave the head, as a matrix a row at a time: the sets are kept from before it
    g=B[s]; hv=used[g['share']('neck02')[used]>.999]; A=g['S0'][hv]-g['S0'][hv].mean(0); C=g['S'][hv]-g['S'][hv].mean(0); return np.linalg.lstsq(A,C,rcond=None)[0].ravel().round(7).tolist()
def lift(s):
    b=open(HERE+'/../../public/town/body-'+('f-tank' if s=='f' else 'm-tee')+'.bin','rb').read(); k=struct.unpack('<I',b[:4])[0]; h=json.loads(b[4:4+k]); r=np.frombuffer(b,np.float32,h['rest'][1],4+k+h['rest'][0]).reshape(-1,3)[:h['meshes'][0]['count']].astype(float); from scipy.spatial import cKDTree; P=B[s]['P']*.1; d,i=cKDTree(P[:,[0,2]]).query(r[:300,[0,2]]); y=float(np.median((r[:300,1]-P[i,1])[d<1e-6])); worst=cKDTree(P).query(r-[0,y,0])[0].max(); assert worst<2e-6,worst; return y
# Where pack.py darkened the skin round the roots of hair, which left smudges on the forehead: how much, to take out, and the same evened over half a centimetre, to put back.
def rooted(s):
    from scipy.spatial import cKDTree; b=open(HERE+'/../../public/town/hair-'+('f-bun' if s=='f' else 'm-buzz')+'.bin','rb').read(); k=struct.unpack('<I',b[:4])[0]; S=json.loads(b[4:4+k])['strands']; r=np.frombuffer(b,np.float32,S['root'][1],4+k+S['root'][0]).reshape(-1,3)[:S['count']-S['fixed']]; P=B[s]['P']*.1+[0,lift(s),0]; m=np.clip(1-(cKDTree(r).query(P)[0]*10-.03)/.05,0,1); i=np.where(cKDTree(r).query(P)[0]<.014)[0]; t=cKDTree(P); soft=np.array([m[x].mean() for x in t.query_ball_point(P[i],.006)]); return dict(at=put(i.astype(np.uint16)),by=put(np.round(np.stack([m[i],soft],1)*255).astype(np.uint8)))
head=dict(version=1,roots={s:rooted(s) for s in 'fm'},turn={s:turned(s) for s in 'fm'},lift={s:lift(s) for s in 'fm'},coarse=nc,skin=len(used),quads=put(Q.astype(np.uint16)),eyes=[[int(back[e[0]]),len(e)] for e in EYES],mask=put(np.round(mask*255).astype(np.uint8)),rest={s:put((B[s]['S'][keep]*.1).astype(np.float32)) for s in 'fm'},sets=sets,controls=table)
j=json.dumps(head,separators=(',',':')).encode(); j+=b' '*(-len(j)%4); raw=struct.pack('<I',len(j))+j+b''.join(blobs); out=gzip.compress(raw,9,mtime=0); open(HERE+'/../../public/town/shapes.bin','wb').write(out); print('MB',round(len(raw)/1e6,2),'packed',round(len(out)/1e6,2),'sets',len(sets))
