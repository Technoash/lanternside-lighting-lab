import numpy as np, json, re
D='makehuman/data/'
def load():
    V=[];T=[];F=[];FT=[];G=[];g=''
    for l in open(D+'3dobjs/base.obj'):
        p=l.split()
        if not p: continue
        if p[0]=='v': V.append([float(x) for x in p[1:4]])
        elif p[0]=='vt': T.append([float(x) for x in p[1:3]])
        elif p[0]=='g': g=p[1]
        elif p[0]=='f':
            c=[q.split('/') for q in p[1:]]; F.append([int(x[0])-1 for x in c]); FT.append([int(x[1])-1 for x in c]); G.append(g)
    return np.array(V),np.array(T),F,FT,np.array(G)
def target(name,n):
    d=np.zeros((n,3))
    for l in open(D+'targets/'+name+'.target'):
        if l[0]=='#' or not l.strip(): continue
        a=l.split(); d[int(a[0])]=[float(x) for x in a[1:4]]
    return d
