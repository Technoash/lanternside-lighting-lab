import pickle,sys,numpy as np; from view import draw; from PIL import Image
out=[]
for sf in sys.argv[1:]:
    s=sf[0]
    d=pickle.load(open(f'/tmp/ppl-{sf.split("+")[0]}.pkl','rb')); p=d['parts']; h=max(x['P'][:,1].max() for x in p); c=(d['eyes'][0][0]+d['eyes'][1][0])/2*.1
    try: g=pickle.load(open(f'/tmp/hair-{s}-{sf.split("+")[1]}.pkl','rb')); H=[(g['drawn']*.1,g['colour']),(g['fixed']*.1,np.array(g['colour'])*.3)]
    except Exception: H=None
    row=[draw(p,(c[0]+.05,c[1]-.02,c[2]+1.1),(c[0],c[1]-.02,0),17,520,600,hair=H),draw(p,(1.2,c[1],c[2]+.55),(0,c[1]-.02,0),19,520,600,hair=H),draw(p,(.6,.3,3.6),(0,-.08,0),29,380,600,hair=H),draw(p,(-1.4,.5,-1.8),(0,.45,0),24,420,600,sun=(-.6,.6,-.5),hair=H)]
    q=[dict(x,P=x['P']+(x['morph'][0] if x['morph'] is not None and x['name']=='face' else 0),N=x['N']+(x['blinkn'] if x['blinkn'] is not None else 0)) for x in p]; row.append(draw(q,(c[0]+.05,c[1]-.02,c[2]+1.1),(c[0],c[1]-.02,0),17,520,600,hair=H if H is None else [H[0],((g['fixed']+g['fmove'][0][:,None])*.1,H[1][1])]))
    w=sum(r.width for r in row); im=Image.new('RGB',(w,600)); x=0
    for r in row: im.paste(r,(x,0)); x+=r.width
    out.append(im)
im=Image.new('RGB',(out[0].width,600*len(out))); [im.paste(o,(0,600*i)) for i,o in enumerate(out)]; im.save('/tmp/g/ppl.png')
