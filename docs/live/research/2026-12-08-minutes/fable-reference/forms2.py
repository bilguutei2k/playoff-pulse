# Descriptive, live 2026-27 only (minutes): revised mechanics.
#  - decay per appearance is always 0.5^(1/H); the new game enters with weight w (blowout weight)
#  - a short game is held; at the team's next boxed game: plays -> applied; absent AND listed on that game's
#    last report at or before tip with a reason not containing "g league"/"coach" -> dropped; absent, not listed -> applied
import json, collections, statistics, glob, unicodedata, re, datetime
from zoneinfo import ZoneInfo
R='/Users/bilguutei/dev/548-v5-shadow/data/season'
games=[]; box={}; names={}
for s in range(2021,2027):
    games+=json.load(open(f'{R}/games/{s}.json'))
    d=json.load(open(f'{R}/boxscores/{s}.json')); box.update(d['games']); names.update(d['names'])
games+=json.load(open('live-games.json')); d=json.load(open('live-box.json')); box.update(d['games']); names.update(d['names'])
games=[g for g in games if g['status']=='final' and g.get('homeScore') is not None and g['season']>=2021]
games.sort(key=lambda g:(g['etDate'],g['tipUtc'],g['id']))
games=[g for g in games if g['id'] in box and g['homeId'] in box[g['id']] and g['awayId'] in box[g['id']]]
def norm(n):
    n=unicodedata.normalize('NFKD',n).encode('ascii','ignore').decode().lower().replace('-',' ')
    n=re.sub(r"[^a-z ]","",n); n=re.sub(r"\b(jr|sr|ii|iii|iv|v)\b","",n); return ' '.join(n.split())
def rep_name(n):
    if ',' in n: a,b=n.split(',',1); n=b.strip()+' '+a.strip()
    return norm(n)
repday={}
for f in glob.glob('reports/*.json'):
    d=json.load(open(f)); repday[d['etDate']]=d['reports']
def listed(g,team,pid):
    """None = no report; True/False = listed with a qualifying reason on the last report at or before tip."""
    day=repday.get(g['etDate'])
    if not day: return None
    tip=datetime.datetime.strptime(g['tipUtc'],'%Y-%m-%dT%H:%MZ').replace(tzinfo=datetime.timezone.utc).astimezone(ZoneInfo('America/New_York')).strftime('%Y-%m-%dT%H:%M')
    ks=[k for k in day if k<=tip]
    if not ks: return None
    r=day[max(ks)]
    if team in r['notSubmitted']: return None
    me=norm(names.get(pid,''))
    for t,n,st,reason in r['rows']:
        if t==team and rep_name(n)==me:
            low=reason.lower()
            return not ('g league' in low or 'coach' in low)
    return False
def wB(m,FULL,FLOOR_AT,FLOOR):
    if m<=FULL: return 1.0
    if m>=FLOOR_AT: return FLOOR
    return 1.0-(1.0-FLOOR)*(m-FULL)/(FLOOR_AT-FULL)
class Est:
    def __init__(s, H=3.0, blow=False, exits=None, fulldecay=True, FULL=15, FLOOR_AT=25, FLOOR=0.2, SHORT=0.70, MMIN=20.0, WMIN=3.0):
        s.__dict__.update(locals()); s.T={}; s.c=collections.Counter(); s.log=collections.defaultdict(list)
    def value(s,pid):
        t=s.T.get(pid); return (t['m']/t['w']) if t and t['w']>0 else None
    def _apply(s,t,mins,w):
        d=0.5**((1.0 if s.fulldecay else w)/s.H); t['m']=t['m']*d+w*mins; t['w']=t['w']*d+w; t['n']+=1
    def game(s,g):
        w=wB(abs(g['homeScore']-g['awayScore']),s.FULL,s.FLOOR_AT,s.FLOOR) if s.blow else 1.0
        live=g['season']==2027
        for team in (g['homeId'],g['awayId']):
            lines=box[g['id']][team]; here={l[0] for l in lines}
            if s.exits:
                for pid,t in s.T.items():
                    if t['pend'] and t['pend'][0]==team and pid not in here:
                        L=listed(g,team,pid) if s.exits=='report' else True
                        if L: 
                            if live: s.c['dropped']+=1; s.log[pid].append((g['etDate'],'DROPPED',t['pend'][1]))
                        else:
                            s._apply(t,t['pend'][1],t['pend'][2])
                            if live: s.c['applied-absent-unlisted' if L is False else 'applied-no-report']+=1
                        t['pend']=None
            for pid,mins,gs in lines:
                t=s.T.setdefault(pid,{'m':0.0,'w':0.0,'n':0,'pend':None})
                if t['pend']: s._apply(t,t['pend'][1],t['pend'][2]); t['pend']=None; s.c['applied-played']+= live
                m0=s.value(pid)
                short= bool(s.exits) and m0 is not None and t['n']>=s.WMIN and m0>=s.MMIN and mins<s.SHORT*m0
                if short: t['pend']=(team,mins,w); s.c['held']+=live
                else: s._apply(t,mins,w)
                if live: s.log[pid].append((g['etDate'],mins,round(w,2),'held' if short else ''))
forms={
 'v2: mean H3':dict(H=3),
 'mean H5':dict(H=5),
 'H3 +blow':dict(H=3,blow=True),
 'H5 +blow':dict(H=5,blow=True),
 'H3 +blow+exit(report)':dict(H=3,blow=True,exits='report'),
 'H4 +blow+exit(report)':dict(H=4,blow=True,exits='report'),
 'H5 +blow+exit(report)':dict(H=5,blow=True,exits='report'),
 'H5 +blow+exit(rep) .5':dict(H=5,blow=True,exits='report',SHORT=0.5),
 'H5 +blow 12/24 +exit':dict(H=5,blow=True,exits='report',FULL=12,FLOOR_AT=24),
 'H5 +blow 15/25/0 +exit':dict(H=5,blow=True,exits='report',FLOOR=0.0),
 'H5 +blow step20@.25 +exit':dict(H=5,blow=True,exits='report',FULL=19.999,FLOOR_AT=20,FLOOR=0.25),
 'H7 +blow+exit(report)':dict(H=7,blow=True,exits='report'),
 'H10 +blow+exit(report)':dict(H=10,blow=True,exits='report'),
 'H5 +blow+exit(boxonly)':dict(H=5,blow=True,exits='box'),
}
E={k:Est(**v) for k,v in forms.items()}
teamgames=collections.defaultdict(list)
for g in games:
    for t in (g['homeId'],g['awayId']): teamgames[t].append(g['id'])
idx={t:{gid:i for i,gid in enumerate(L)} for t,L in teamgames.items()}
def played_next(team,gid,pid):
    L=teamgames[team]; i=idx[team][gid]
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
                if b is None or t['n']<3: continue
                clean = margin<15 and played_next(team,g['id'],pid) is True
                for pop,ok in (('all12',b>=12),('reg24',b>=24),('star30',b>=30)):
                    if not ok: continue
                    for k in forms:
                        v=E[k].value(pid)
                        if v is None: continue
                        err[k][pop+'/any'].append(v-mins)
                        if clean: err[k][pop+'/clean'].append(v-mins)
    for k in forms: E[k].game(g)
cols=['all12/any','all12/clean','reg24/any','reg24/clean','star30/clean']
print('%-28s'%'form'+''.join('%20s'%c for c in cols))
for k in forms:
    out='%-28s'%k
    for c in cols:
        e=err[k][c]; out+='%20s'%('%.2f %+.2f %d'%(statistics.mean(abs(x) for x in e),statistics.mean(e),len(e)))
    print(out)
byname={v:k for k,v in names.items()}
ppl=['Stephen Curry','Tyrese Haliburton','Isaiah Joe','Cody Williams','Anthony Gill','Naji Marshall','Kevin Porter Jr.','Anthony Davis','Victor Wembanyama','Pat Spencer']
print('\n%-28s'%'form'+''.join('%10s'%n.split()[-1][:9] for n in ppl))
for k in forms: print('%-28s'%k+''.join('%10.1f'%E[k].value(byname[n]) for n in ppl))
for k in forms:
    if E[k].c: print(k, dict(E[k].c))
k='H5 +blow+exit(report)'
for n in ['Stephen Curry','Tyrese Haliburton']: print(n, E[k].log[byname[n]][-9:])
import pickle; pickle.dump({k:{p:E[k].value(p) for p in E[k].T} for k in forms},open('vals2.pkl','wb'))
