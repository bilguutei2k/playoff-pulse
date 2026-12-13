# Descriptive: how well does each expected-minutes form predict a player's minutes in his NEXT game (live 2026-27 only)?
# Minutes only. No forecast, rating or result is scored. Earlier seasons are warm-up inputs.
import json, collections, statistics, sys
R='/Users/bilguutei/dev/548-v5-shadow/data/season'
games=[]; box={}; names={}
for s in range(2021,2027):
    games+=json.load(open(f'{R}/games/{s}.json'))
    d=json.load(open(f'{R}/boxscores/{s}.json')); box.update(d['games']); names.update(d['names'])
games+=json.load(open('live-games.json')); d=json.load(open('live-box.json')); box.update(d['games']); names.update(d['names'])
games=[g for g in games if g['status']=='final' and g.get('homeScore') is not None and g['season']>=2021]
games.sort(key=lambda g:(g['etDate'],g['tipUtc'],g['id']))
games=[g for g in games if g['id'] in box and g['homeId'] in box[g['id']] and g['awayId'] in box[g['id']]]

def wB(m,FULL,FLOOR_AT,FLOOR):
    if m<=FULL: return 1.0
    if m>=FLOOR_AT: return FLOOR
    return 1.0-(1.0-FLOOR)*(m-FULL)/(FLOOR_AT-FULL)

class Est:
    def __init__(s, form='mean', H=3.0, blow=False, exits=False, guard=True, FULL=15, FLOOR_AT=25, FLOOR=0.2, SHORT=0.70, MMIN=20.0, WMIN=3.0, N=7.0):
        s.__dict__.update(locals()); s.T={}
    def value(s,pid):
        t=s.T.get(pid)
        if not t: return None
        if s.form=='mean': return t['m']/t['w'] if t['w']>0 else None
        buf=t['buf']
        if not buf: return None
        if s.form=='median':   # most recent entries up to cumulative weight N
            acc=0; items=[]
            for mins,w in reversed(buf):
                take=min(w,s.N-acc)
                if take<=0: break
                items.append((mins,take)); acc+=take
        else:                  # 'emedian': exponential weights by counted age, half-life H
            acc=0; items=[]
            for mins,w in reversed(buf):
                items.append((mins,w*0.5**(acc/s.H))); acc+=w
        items.sort(); tot=sum(w for _,w in items); c=0
        # weighted median with interpolation at the half-weight point
        prev=None
        for mins,w in items:
            if c+w>=tot/2:
                if prev is not None and c==tot/2: return (prev+mins)/2
                return mins
            c+=w; prev=mins
    def _apply(s,t,mins,w):
        d=0.5**(w/s.H); t['m']=t['m']*d+w*mins; t['w']=t['w']*d+w
        t['buf'].append((mins,w)); 
        if len(t['buf'])>40: t['buf'].pop(0)
    def game(s,g):
        w=wB(abs(g['homeScore']-g['awayScore']),s.FULL,s.FLOOR_AT,s.FLOOR) if s.blow else 1.0
        for team in (g['homeId'],g['awayId']):
            lines=box[g['id']][team]; here={l[0] for l in lines}
            if s.exits:
                for pid,t in s.T.items():
                    if t['pend'] and t['pend'][0]==team and pid not in here: t['pend']=None; t['dropped']=True
            for pid,mins,gs in lines:
                t=s.T.setdefault(pid,{'m':0.0,'w':0.0,'pend':None,'dropped':False,'buf':[]})
                if t['pend']: s._apply(t,t['pend'][1],t['pend'][2]); t['pend']=None; t['dropped']=False
                m0=s.value(pid)
                cw=t['w'] if s.form=='mean' else sum(w for _,w in t['buf'])
                short= s.exits and m0 is not None and cw>=s.WMIN and m0>=s.MMIN and mins<s.SHORT*m0 and not (s.guard and t['dropped'])
                if short: t['pend']=(team,mins,w)
                else: s._apply(t,mins,w); t['dropped']=False

forms={
 'v2: mean H3':dict(H=3),
 'mean H5':dict(H=5),
 'mean H10':dict(H=10),
 'mean H3 +blow+exit':dict(H=3,blow=True,exits=True),
 'mean H5 +blow+exit':dict(H=5,blow=True,exits=True),
 'mean H5 +blow':dict(H=5,blow=True),
 'mean H5 +exit':dict(H=5,exits=True),
 'mean H10 +blow+exit':dict(H=10,blow=True,exits=True),
 'median N5':dict(form='median',N=5),
 'median N7':dict(form='median',N=7),
 'median N9':dict(form='median',N=9),
 'median N7 +blow':dict(form='median',N=7,blow=True),
 'median N7 +blow+exit':dict(form='median',N=7,blow=True,exits=True),
 'median N9 +blow+exit':dict(form='median',N=9,blow=True,exits=True),
 'emedian H5 +blow':dict(form='emedian',H=5,blow=True),
 'emedian H5 +blow+exit':dict(form='emedian',H=5,blow=True,exits=True),
 'emedian H3 +blow+exit':dict(form='emedian',H=3,blow=True,exits=True),
}
E={k:Est(**v) for k,v in forms.items()}
# team's next game lookup for the "not an exit" target flag
teamgames=collections.defaultdict(list)
for g in games:
    for t in (g['homeId'],g['awayId']): teamgames[t].append(g['id'])
def played_next(team,gid,pid):
    L=teamgames[team]; i=L.index(gid)
    if i+1>=len(L): return None
    return any(l[0]==pid for l in box[L[i+1]][team])
err={k:collections.defaultdict(list) for k in forms}
base=E['v2: mean H3']
for g in games:
    if g['season']==2027:
        margin=abs(g['homeScore']-g['awayScore'])
        for team in (g['homeId'],g['awayId']):
            for pid,mins,gs in box[g['id']][team]:
                b=base.value(pid); t=base.T.get(pid)
                if b is None or t['w']<3: continue
                pn=played_next(team,g['id'],pid)
                clean = margin<15 and pn is True
                for pop,ok in (('all12',b>=12),('reg24',b>=24),('star30',b>=30)):
                    if not ok: continue
                    for k in forms:
                        v=E[k].value(pid)
                        if v is None: continue
                        err[k][pop+'/any'].append(v-mins)
                        if clean: err[k][pop+'/clean'].append(v-mins)
    for k in forms: E[k].game(g)
cols=['all12/any','all12/clean','reg24/any','reg24/clean','star30/clean']
print('%-24s'%'form'+''.join('%22s'%c for c in cols)); 
print('%-24s'%''+''.join('%22s'%('MAE  bias  n') for c in cols))
for k in forms:
    out='%-24s'%k
    for c in cols:
        e=err[k][c]; out+='%22s'%('%.2f %+.2f %d'%(statistics.mean(abs(x) for x in e),statistics.mean(e),len(e)))
    print(out)
byname={v:k for k,v in names.items()}
print()
ppl=['Stephen Curry','Tyrese Haliburton','Isaiah Joe','Cody Williams','Anthony Gill','Naji Marshall','Kevin Porter Jr.','Anthony Davis','Victor Wembanyama']
print('%-24s'%'form'+''.join('%10s'%n.split()[-1][:9] for n in ppl))
for k in forms: print('%-24s'%k+''.join('%10.1f'%E[k].value(byname[n]) for n in ppl))
import pickle; pickle.dump({k:{p:E[k].value(p) for p in E[k].T} for k in forms},open('vals.pkl','wb'))
