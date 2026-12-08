import json,pickle,statistics
R='/Users/bilguutei/dev/548-v5-shadow/data/season'
games=[]; box={}; names={}
for s in range(2021,2027):
    games+=json.load(open(f'{R}/games/{s}.json'))
    d=json.load(open(f'{R}/boxscores/{s}.json')); box.update(d['games']); names.update(d['names'])
games+=json.load(open('live-games.json')); d=json.load(open('live-box.json')); box.update(d['games']); names.update(d['names'])
games=[g for g in games if g['status']=='final' and g.get('homeScore') is not None and g['season']>=2021 and g['id'] in box]
games.sort(key=lambda g:(g['etDate'],g['tipUtc'],g['id']))
P={}; last={}
for g in games:
    for team in (g['homeId'],g['awayId']):
        for pid,mins,gs in box[g['id']].get(team,[]):
            t=P.setdefault(pid,[0.0,0.0]); d=0.5**(mins/1000); t[0]=t[0]*d+mins; t[1]=t[1]*d+gs
            if g['season']==2027: last[pid]=team
V=pickle.load(open('vals2.pkl','rb')); A=V['v2: mean H3']; B=V['H5 +blow+exit(report)']
rows=[]
for pid in last:
    pm=(P[pid][1]+200)/(P[pid][0]+1000); rows.append((names.get(pid,pid),max(0,0.4*(pm-0.2)*A[pid]),A[pid],max(0,0.4*(pm-0.2)*B[pid]),B[pid]))
ra={r[0]:i+1 for i,r in enumerate(sorted(rows,key=lambda r:-r[1]))}
rb={r[0]:i+1 for i,r in enumerate(sorted(rows,key=lambda r:-r[3]))}
print('name | candidate impact (rank) | v2 impact (rank) | expected minutes v2 -> candidate')
for r in sorted(rows,key=lambda r:-r[3])[:25]:
    print('%-26s %.2f (%d)   %.2f (%d)   %.1f -> %.1f'%(r[0],r[3],rb[r[0]],r[1],ra[r[0]],r[2],r[4]))
reg=[r for r in rows if r[2]>=20 or r[4]>=20]
print(len(rows),len(reg),'mean abs minute change (20+):',round(statistics.mean(abs(r[4]-r[2]) for r in reg),2),'mean signed:',round(statistics.mean(r[4]-r[2] for r in reg),2))
print('mean abs impact change (20+):',round(statistics.mean(abs(r[3]-r[1]) for r in reg),3),'sum of impact v2',round(sum(r[1] for r in rows),1),'candidate',round(sum(r[3] for r in rows),1))
print('biggest minute movers (20+):')
for r in sorted(reg,key=lambda r:-abs(r[4]-r[2]))[:12]: print('  %-24s %.1f -> %.1f  impact %.2f -> %.2f'%(r[0],r[2],r[4],r[1],r[3]))
