#!/usr/bin/env python3
"""Rebuild the Christmas 2026 model from the frozen, attributed GeoNames selection.

Default: reproduce route/search data using committed data/santa-geography.json.
--select-from DIR: reselect 2,000 real places from GeoNames bulk files in DIR.
Bulk inputs: cities500.zip, countryInfo.txt, admin1CodesASCII.txt, AQ.zip.
No GeoNames web-service account or credits are used to build the catalogue.
"""
import argparse
import bisect
import collections
import datetime as dt
import hashlib
import json
import math
from pathlib import Path
import re
import unicodedata
from zoneinfo import ZoneInfo
import zipfile

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / 'destination-board/data'
START = dt.datetime(2026, 12, 24, 9, tzinfo=dt.timezone.utc)
WORLD_POPULATION = 8_300_000_000
COUNT = 2000

def norm(value):
    return re.sub(r'[^a-z0-9]', '', unicodedata.normalize('NFKD', value).encode('ascii', 'ignore').decode().lower())

def dist(a, b):
    p1, p2 = math.radians(a['lat']), math.radians(b['lat'])
    dl = math.radians(a['lon'] - b['lon'])
    x = math.sin((p2-p1)/2)**2 + math.cos(p1)*math.cos(p2)*math.sin(dl/2)**2
    return 12742 * math.asin(math.sqrt(min(1, max(0, x))))

def offset(place):
    if 'utcOffsetMinutes' in place:return place['utcOffsetMinutes']/60
    return START.astimezone(ZoneInfo(place['tz'])).utcoffset().total_seconds()/3600

def select(source):
    import numpy as np
    import tzdata
    import zoneinfo
    from timezonefinder import TimezoneFinder
    # Pin 2026f, including 2026 Canadian, Moroccan and Cuban changes. Host/browser
    # operating-system timezone data may be older than the date of this journey.
    assert tzdata.IANA_VERSION=='2026f', 'Install tzdata==2026.6 for the frozen 2026 build'
    zoneinfo.reset_tzpath([]);ZoneInfo.clear_cache()
    countries = {}
    for row in (source/'countryInfo.txt').read_text().splitlines():
        if not row or row.startswith('#'): continue
        c = row.split('\t')
        if c[0] in ('CS', 'AN'): continue
        countries[c[0]] = dict(name=c[4].strip(), capital=c[5].strip(), area=float(c[6]), population=int(c[7]), continent=c[8])
    regions = {}
    for row in (source/'admin1CodesASCII.txt').read_text().splitlines():
        c = row.split('\t'); regions[c[0]] = c[1]
    seeds = json.loads((DATA/'santa-seed-places.json').read_text())
    seed_names = {norm(s['name'].split(' (')[0]) for s in seeds}
    country_name_codes = {norm(c['name']): cc for cc,c in countries.items()}
    country_name_codes.update({norm(k):v for k,v in {'England':'GB','Wales':'GB','Scotland':'GB','Northern Ireland':'GB','Canary Islands':'ES','Azores':'PT','DR Congo':'CD','Republic of the Congo':'CG','Türkiye':'TR','Côte d’Ivoire':'CI','Vatican City':'VA','Réunion':'RE','Timor-Leste':'TL','Macao':'MO','Palestine':'PS','Netherlands':'NL'}.items()})
    places, groups, names = {}, collections.defaultdict(list), collections.defaultdict(list)
    rows = zipfile.ZipFile(source/'cities500.zip').read('cities500.txt').decode().splitlines()
    for row in rows:
        c=row.split('\t')
        if c[6]!='P' or c[7] in ('PPLX','PPLQ','PPLH','PPLW') or not c[17] or c[8] not in countries: continue
        # Sarupathar's source longitude puts it in Myanmar; Hoang Sa is an
        # administrative island claim, not an appropriate populated-town record.
        if c[0] in ('7302858','11496092'):continue
        try: ZoneInfo(c[17])
        except Exception: continue
        aliases = list(dict.fromkeys([c[2]]+c[3].split(',')))
        # English/Latin names are useful search aliases; never guess a coordinate.
        useful = [a for a in aliases if a and a != c[1] and len(a)<65 and a.isascii()][:12]
        p = dict(id='geonames:'+c[0], geonameId=int(c[0]),name=c[1],country=countries[c[8]]['name'],countryCode=c[8],region=regions.get(c[8]+'.'+c[10],''),regionCode=c[10],tz=c[17],lat=float(c[4]),lon=float(c[5]),population=int(c[14]),aliases=useful,featureCode=c[7],elevation=int(c[16]) if c[16].lstrip('-').isdigit() else 0)
        places[p['id']]=p; groups[p['countryCode']].append(p)
        for key in {norm(c[1]),norm(c[2])}|{norm(a) for a in aliases if norm(a) in seed_names}:
            names[(p['countryCode'],key)].append(p)
    selected, matched, missing = {}, [], []
    def add(p): selected[p['id']]=p
    for ident in ('geonames:4030939','geonames:7521903'):
        # Kiritimati's London and Banana villages make the initial island leg
        # clearer and avoid treating the entire island as one city coordinate.
        add(places[ident])
    for cc,group in groups.items():
        capitals=[p for p in group if p['featureCode']=='PPLC']
        for p in capitals or [max(group,key=lambda p:p['population'])]:add(p)
    for s in seeds:
        cc=country_name_codes.get(norm(s['country']))
        query={'Tabwakea':'Tabwakea Village','Kiritimati':'Tabwakea Village'}.get(s['name'],s['name'].split(' (')[0])
        candidates=names.get((cc,norm(query)),[])
        if not candidates:
            missing.append(s);continue
        same_zone=[p for p in candidates if p['tz']==s['tz']]
        p=max(same_zone or candidates,key=lambda p:p['population'])
        # Keep familiar English display names where the old board deliberately used one.
        if s['name'] not in p['aliases'] and s['name']!=p['name']:p['aliases'].append(s['name'])
        if p['name'] in ('New York City','Washington, D.C.','Port-Vila') or p['countryCode']=='GB':
            p['name']=s['name']
        add(p); matched.append(s['name'])
    # All first-level regions in large countries, and every US/Australian/Canadian capital.
    broad={'US','CA','AU','RU','CN','IN','BR','AR','MX','ID','ZA','GB','FR','DE','ES','IT','JP','NZ','NO','SE','FI'}
    for cc in broad:
        by_region=collections.defaultdict(list)
        for p in groups[cc]:
            if p['regionCode'] and p['regionCode']!='00':by_region[p['regionCode']].append(p)
        for region,group in by_region.items():
            capitals=[p for p in group if p['featureCode']=='PPLA']
            add(max(capitals or group,key=lambda p:p['population']))
    # Include each inhabited time-zone region, even in Russia, far north Canada and islands.
    for cc in broad|{'KI','PF','EC','CL','GL','PT','ES'}:
        by_tz=collections.defaultdict(list)
        for p in groups[cc]:by_tz[p['tz']].append(p)
        for group in by_tz.values():add(max(group,key=lambda p:p['population']))
    # Source Neumayer III from the Antarctic gazetteer, rather than a made-up map point.
    for row in zipfile.ZipFile(source/'AQ.zip').read('AQ.txt').decode().splitlines():
        c=row.split('\t')
        if c[0]=='13513206':
            station=dict(id='geonames:'+c[0],geonameId=int(c[0]),name='Neumayer III',country='Antarctica',countryCode='AQ',region='Atka Bay',regionCode='',tz='Etc/UTC',lat=float(c[4]),lon=float(c[5]),population=0,aliases=['Neumayer Station III','Atka Bay'],featureCode='STNB',elevation=40)
            add(station);break
    else:raise ValueError('Neumayer III record missing')
    targets=collections.Counter(p['countryCode'] for p in selected.values())
    # An allocation based on both population and area avoids a list of just the biggest cities.
    weights={cc:(max(countries[cc]['population'],1000)**.42)*(max(countries[cc]['area'],1)**.18) for cc in groups}
    floors={'US':135,'CA':90,'AU':85,'RU':100,'CN':115,'IN':115,'BR':90,'GB':65,'NZ':25}
    for cc,n in floors.items():targets[cc]=max(targets[cc],n)
    if sum(targets.values())>COUNT:raise ValueError('Mandatory selection exceeds target')
    while sum(targets.values())<COUNT:
        cc=max((cc for cc in groups if targets[cc]<len(groups[cc])),key=lambda cc:weights[cc]/(targets[cc]+1))
        targets[cc]+=1
    for cc,group in sorted(groups.items()):
        remaining=[p for p in group if p['id'] not in selected]
        n=targets[cc]-sum(p['countryCode']==cc for p in selected.values())
        if n<=0:continue
        # Farthest-point sampling over a sphere, gently favouring sizeable settlements.
        def vec(ps):
            la=np.radians([p['lat'] for p in ps]);lo=np.radians([p['lon'] for p in ps]);return np.stack((np.cos(la)*np.cos(lo),np.cos(la)*np.sin(lo),np.sin(la)),axis=1)
        arr=vec(remaining);existing=vec([p for p in selected.values() if p['countryCode']==cc])
        near=np.full(len(remaining),4.)
        for v in existing:near=np.minimum(near,((arr-v)**2).sum(axis=1))
        quality=np.array([1+.11*math.log1p(p['population']) for p in remaining])
        for i in range(n):
            j=int(np.argmax(near*quality));add(remaining[j]);near=np.minimum(near,((arr-arr[j])**2).sum(axis=1));near[j]=-1
    assert len(selected)==COUNT
    selected=list(selected.values())
    # Pin names important to this board. They were resolved using country and aliases above.
    pins={2641885:'Narberth',2636104:'Tenby',2643490:'Lowestoft',638936:'Rovaniemi'}
    for p in selected:
        if p['geonameId'] in pins:p['name']=pins[p['geonameId']]
    tf=TimezoneFinder(in_memory=True);timezone_audit=[]
    for p in selected:
        p['country']=p['country'].strip();p['region']=p['region'].strip()
        if p['countryCode']=='CN' and p['tz']!='Asia/Shanghai':
            timezone_audit.append(dict(id=p['id'],name=p['name'],sourceZone=p['tz'],selectedZone='Asia/Shanghai',reason='Use official Beijing time throughout China; Xinjiang local time is not used by this board.'))
            p['tz']='Asia/Shanghai'
        if p['countryCode']=='AQ':
            p['utcOffsetMinutes']=0;continue
        polygon_zone=tf.timezone_at(lng=p['lon'],lat=p['lat'])
        old_offset=START.astimezone(ZoneInfo(p['tz'])).utcoffset()
        new_offset=START.astimezone(ZoneInfo(polygon_zone)).utcoffset()
        if old_offset!=new_offset:
            original=p['tz']
            if p['countryCode']=='CN' and polygon_zone=='Asia/Urumqi':reason='Keep official Beijing time; polygon dataset also supports Xinjiang local UTC+6 time.'
            elif p['geonameId']==878242:reason='Keep Tanzania time for Liuli; the approximate gazetteer point is on the Lake Malawi boundary.'
            else:
                p['tz']=polygon_zone;reason='Correct gazetteer timezone using coordinate-based polygon validation.'
            timezone_audit.append(dict(id=p['id'],name=p['name'],sourceZone=original,polygonZone=polygon_zone,selectedZone=p['tz'],reason=reason))
        p['utcOffsetMinutes']=int(START.astimezone(ZoneInfo(p['tz'])).utcoffset().total_seconds()/60)
    timezone_offsets={z:int(START.astimezone(ZoneInfo(z)).utcoffset().total_seconds()/60) for z in sorted(zoneinfo.available_timezones())}
    hashes={f:hashlib.sha256((source/f).read_bytes()).hexdigest() for f in ['cities500.zip','countryInfo.txt','admin1CodesASCII.txt','AQ.zip']}
    snapshot=dict(version=1,sourceDate='2026-12-13',source='GeoNames bulk gazetteer (CC BY 4.0)',sourceHashes=hashes,countries=countries,places=sorted(selected,key=lambda p:p['id']),timezoneDatabase='IANA 2026f (tzdata 2026.6)',timezoneOffsets=timezone_offsets,timezoneAudit=timezone_audit,selection=dict(matchedOriginal=len(matched),unmatchedOriginal=missing))
    (DATA/'santa-geography.json').write_text(json.dumps(snapshot,ensure_ascii=False,separators=(',',':'))+'\n')
    return snapshot

def scene(p):
    cc=p['countryCode'];lat=p['lat'];lon=p['lon'];pop=p['population']
    if cc=='AQ':return 'antarctica'
    if cc=='GB' and p['regionCode']=='WLS':return 'valleys'
    if (cc in {'CH','AT','NP','BT'} or (cc=='FR' and 5<lon<8 and 43<lat<47) or (cc=='IT' and lat>45) or (cc in {'US','CA'} and -120<lon<-104 and lat>35)) and p['elevation']>400:return 'mountains'
    if abs(lat)>62:return 'aurora'
    if cc in {'KI','TV','TO','WS','FJ','CK','NU','PF','AS','GU','MP','FM','PW','MH','NR','TK','WF','MV','SC','MU','VU','SB','NC'}:return 'islands'
    if (cc in {'SA','AE','QA','OM','KW','BH','DZ','LY','EG','MR','NE'} or cc=='AU' and abs(lat)<32 and 115<lon<145) and pop<1000000:return 'desert'
    if cc in {'KE','TZ','NA','BW','ZM','ZW','UG','ZA'} and pop<250000:return 'savanna'
    if abs(lat)<12 and cc in {'BR','PE','CO','EC','ID','MY','PG','CG','CD','GA'} and pop<500000:return 'jungle'
    if pop>=450000:return 'city'
    if (cc in {'US','CA'} and -105<lon<-93 or cc=='AR' and lat>-40 or cc=='AU' and lat<-32) and pop<150000:return 'prairies'
    if cc in {'FI','SE','NO','CA','RU'} and pop<50000:return 'forest'
    if pop<20000:return 'village'
    if p['geonameId']%4==0:return 'farmland'
    return 'town'

def village_style(p):
    cc=p['countryCode']
    if cc in {'GB','IE','IM','JE','GG'}:return 'british'
    if cc in {'NO','SE','FI','IS','DK'}:return 'nordic'
    if cc in {'US','CA'}:return 'north-american'
    if cc in {'CN','JP','KR','TW','VN'}:return 'east-asian'
    if cc in {'IN','PK','BD','LK','NP'}:return 'south-asian'
    if cc in {'SA','AE','OM','YE','EG','MA','DZ','TN','LY','IQ','IR','JO','PS'}:return 'courtyard'
    if cc in {'AU','NZ','FJ','WS','TO','PG','SB','VU','NC','KI','TV'}:return 'pacific'
    if cc in {'BR','AR','CL','PE','CO','EC','BO','PY','UY','VE','MX'}:return 'latin-american'
    return 'european' if p['lat']>35 and -15<p['lon']<45 else 'local'

def nearest_path(points, before, finish=None):
    remaining=[p for p in points if p is not finish];out=[];current=before
    while remaining:
        best=min(range(len(remaining)),key=lambda i:dist(current,remaining[i]))
        current=remaining.pop(best);out.append(current)
    if finish is not None:out.append(finish)
    # Small deterministic 2-opt pass removes obviously crossed hops within a time-zone band.
    for repeat in range(2):
        changed=False
        for i in range(len(out)-2):
            a=before if i==0 else out[i-1]
            for j in range(i+2,len(out)-1):
                if dist(a,out[j])+dist(out[i],out[j+1])+1 < dist(a,out[i])+dist(out[j],out[j+1]):
                    out[i:j+1]=reversed(out[i:j+1]);changed=True
        if not changed:break
    return out

MESSAGES = [
    'Rudolph has checked the first address. The ribbon on the first present is straight.',
    'A little extra sparkle is helping the sleigh through a patch of cloud.',
    'The elves have found one last gift label tucked under a biscuit tin.',
    'Dasher and Dancer are comparing their best landing techniques.',
    'A friendly tailwind is giving the reindeer a helping hand.',
    'Santa has spotted a window decorated with a very enthusiastic paper snowflake.',
    'The present sack has made room for something surprisingly squeaky.',
    'Rudolph is keeping his nose on its quiet setting near sleeping houses.',
    'A ribbon has come loose. The elves have tied it with a little extra magic.',
    'The sleigh bells are on hush mode for the next few rooftops.',
    'A thank-you drawing has earned a special place beside Santa’s seat.',
    'Comet has spotted a cloud that looks exactly like a carrot.',
    'A gust of wind has rearranged Santa’s beard. Everything else is secure.',
    'The elves are checking that gifts for siblings stay together.',
    'Santa has remembered a present for someone working through the night.',
    'One very patient dog has been watching the sky.',
    'The sleigh is taking the scenic way round a tall rooftop antenna.',
    'Santa has found a note asking for a surprise. He has just the thing.',
    'The reindeer are sharing a well-earned carrot between deliveries.',
    'A particularly bright star is keeping the sleigh company.',
    'The elves have changed the landing instructions for a house with no chimney.',
    'The spare mittens have been found beneath the map.',
    'Santa has checked the garden gate is latched behind him.',
    'A small parcel is travelling in the safest corner of the sack.',
    'A quiet jingle means another family’s presents are ready.',
    'The sleigh runners are sparkling after a fresh dusting of magic.',
    'Santa is making room for a very carefully written letter.',
    'The reindeer have practised a silent turn above the rooftops.',
    'A stocking has slipped off its hook. Santa has put it back.',
    'A missing name tag has been reunited with the right present.',
    'The moon has emerged from the clouds to light the next leg.',
    'Someone has left a carrot with a tiny bow. Rudolph is impressed.',
    'The map elves have checked the next village twice.',
    'A sleepy cat has decided the sleigh would make a comfortable bed.',
    'Santa has carefully stepped around a particularly creaky floorboard.',
    'A trail of golden sparks is keeping the presents snug and dry.',
    'The elves are sending a cheerful wave to the night-shift workers below.',
    'The sleigh has room for a little kindness at every stop.',
    'A gift too big for a stocking has found a cosy spot beside it.',
    'Santa is checking a last-minute change to the visiting-family list.',
    'The reindeer have spotted twinkling lights reflected in the water.',
    'A tiny bell has been wrapped up so it will not wake anyone.',
    'Santa has brushed a few crumbs from the map. All addresses are readable.',
    'The next batch of parcels is lined up in delivery order.',
    'A favourite cuddly toy has been tucked in beside its owner.',
    'The elves have checked the spelling on a handmade gift tag.',
    'Rudolph’s nose is glowing warmly through the mist.',
    'Santa has paused his humming as he passes a very quiet bedroom.',
    'A paper star in a window has caught a little sleigh magic.',
    'The reindeer are following a clear gap between the clouds.',
    'A stray bow has become a festive decoration on the sleigh.',
    'The elves are making sure nobody on the Good List gets overlooked.',
    'A rooftop snowman has received a silent wave.',
    'Santa has found a safe landing beside a very tall tree.',
    'The little presents are packed just as carefully as the big ones.',
    'A warm drink is keeping Santa company on the next leg.',
    'The reindeer have counted themselves. All present, including Rudolph.',
    'A note written in glitter has left Santa’s gloves rather sparkly.',
    'The elves are checking presents for families staying away from home.',
    'The sleigh is following the river towards the next town.',
    'Santa has straightened a decoration knocked sideways by the wind.',
    'A particularly good carrot has been saved for the journey home.',
    'The gift sack is getting lighter, but the magic is still going strong.',
    'Santa has remembered the small room above the shop.',
    'The reindeer are flying gently over a peaceful row of houses.',
    'A curious owl has watched the sleigh go by.',
    'The elves have checked that the wheels on a new toy turn properly.',
    'One final piece of ribbon has made a very smart bow.',
    'Santa has left the gate exactly as he found it.',
    'The sleigh is taking a wide, gentle turn towards the next village.',
    'A little magic is keeping the wrapping paper crisp through the clouds.',
    'Rudolph has spotted the next lights on the horizon.',
    'The elves are checking gifts for people spending Christmas in hospital.',
    'A handwritten thank-you has made the whole sleigh smile.',
    'The reindeer have settled into a comfortable flying rhythm.',
    'Santa is double-checking an address with two houses of the same name.',
    'A sparkling trail is fading quietly behind the sleigh.',
    'The final parcels in this part of the world are nearly ready.',
    'The elves are gathering the empty gift baskets for the journey home.',
    'The last few rooftops are coming into view.',
    'A final check of the Good List. There is always room for kindness.',
    'The North Pole has put the kettle on for Santa and the reindeer.',
]

def restore_stories(route, fixed_holds, return_minute):
    """Preserve the original stories and map the same route through real effects.

    The pre-restoration 2,000-place timetable is the planned reference. A
    continuous nominal route clock speeds up or pauses; it never jumps. Normal
    cruise is allocated between the six fixed visits so their UTC times remain
    unchanged. The builder supplies this mapping to every live/test consumer.
    """
    originals=json.loads((DATA/'santa-original-events.json').read_text())
    assert len(originals)==55
    for p in route:
        p['nominalMinute']=p['scheduledMinute']
        p['scheduledMinute']=p['minute']
    home_nominal=return_minute-sum(h['durationMinutes'] for h in fixed_holds)
    nation_codes={'England':'GB','Wales':'GB','Scotland':'GB','Northern Ireland':'GB','Palestine':'PS'}
    def resolve(story):
        candidates=[p for p in route if p['country']==story['country'] or p['countryCode']==nation_codes.get(story['country'])]
        exact=[p for p in candidates if norm(p['name'])==norm(story['name'])]
        aliases=[p for p in candidates if norm(story['name']) in {norm(a) for a in p['aliases']}]
        matches=exact or aliases
        assert matches,('Missing original story location',story)
        return max(matches,key=lambda p:p['population'])
    legacy=[];boosts=[];legacy_holds=[]
    for i,story in enumerate(originals):
        p=resolve(story);d=story['delay'];ident=f'legacy-{i+1:03d}'
        e={**story,'id':ident,'origin':'original','placeId':p['id'],'targetNominalMinute':p['nominalMinute'],
           'effect':'hold' if d>0 else 'boost' if d<0 else 'observation',
           'type':'delay' if d>0 else 'early' if d<0 else 'observation',
           'title':'A short delay' if d>0 else 'A little extra magic' if d<0 else 'North Pole update',
           'affectsRoute':d!=0,'durationMinutes':d if d>0 else 0}
        if d>0:
            e['nominalMinute']=p['nominalMinute'];legacy_holds.append(e)
        elif d<0:
            # The story begins on the approach to its named place. Its finite
            # boost interval can be interrupted by a hold and then resume.
            e['nominalMinute']=max(0,p['nominalMinute']+d)
            e['boostEndNominalMinute']=min(home_nominal,p['nominalMinute']-d)
            e['speedMultiplier']=2;boosts.append(e)
        else:e['nominalMinute']=p['nominalMinute']
        legacy.append(e)
    boosts.sort(key=lambda e:e['nominalMinute'])
    assert all(a['boostEndNominalMinute']<=b['nominalMinute'] for a,b in zip(boosts,boosts[1:])), 'Overlapping boost windows require an explicit rule'
    fixed=[];elapsed_holds=0
    for i,h in enumerate(fixed_holds):
        e={**h,'id':f'addition-{i+1:03d}','origin':'addition','effect':'hold','delay':h['durationMinutes'],
           'nominalMinute':h['minute']-elapsed_holds}
        elapsed_holds+=h['durationMinutes'];fixed.append(e)
    segments=[]
    def add_segment(start,end,low,high,kind,event=None,cruise_rate=None):
        if end-start<1e-10:return
        s=dict(start=start,end=end,**{'from':low,'to':high},rate=(high-low)/(end-start),kind=kind)
        if event is not None:s['eventId']=event['id']
        if cruise_rate is not None:s['cruiseRate']=cruise_rate
        segments.append(s)
    time_lo=0;nominal_lo=0
    for anchor in [*fixed,dict(minute=return_minute,nominalMinute=home_nominal,durationMinutes=0)]:
        time_hi=anchor['minute'];nominal_hi=anchor['nominalMinute']
        effects=[e for e in legacy_holds if nominal_lo<=e['nominalMinute']<nominal_hi]
        cuts={nominal_lo,nominal_hi,*[e['nominalMinute'] for e in effects]}
        for e in boosts:
            for point in (e['nominalMinute'],e['boostEndNominalMinute']):
                if nominal_lo<point<nominal_hi:cuts.add(point)
        cuts=sorted(cuts);intervals=[]
        for low,high in zip(cuts,cuts[1:]):
            mid=(low+high)/2
            boost=next((e for e in boosts if e['nominalMinute']<=mid<e['boostEndNominalMinute']),None)
            intervals.append((low,high,boost))
        travel_budget=time_hi-time_lo-sum(e['durationMinutes'] for e in effects)
        assert travel_budget>0,('No time to fly between fixed visits',anchor)
        cruise_rate=sum((high-low)/(2 if boost else 1) for low,high,boost in intervals)/travel_budget
        assert 0<cruise_rate<2,('Implausible ordinary cruise allocation',cruise_rate,anchor)
        actual=time_lo
        for j,(low,high,boost) in enumerate(intervals):
            for e in effects:
                if e['nominalMinute']==low:
                    e['minute']=actual
                    add_segment(actual,actual+e['durationMinutes'],low,low,'hold',e)
                    actual+=e['durationMinutes']
            rate=cruise_rate*(2 if boost else 1)
            end=actual+(high-low)/rate
            # Avoid accumulating floating-point seams at the fixed UTC anchors.
            if j==len(intervals)-1:
                assert abs(end-time_hi)<1e-7,(end,time_hi)
                end=time_hi
            add_segment(actual,end,low,high,'boost' if boost else 'cruise',boost,cruise_rate)
            actual=end
        assert abs(actual-time_hi)<1e-7
        if anchor['durationMinutes']:
            add_segment(time_hi,time_hi+anchor['durationMinutes'],nominal_hi,nominal_hi,'hold',anchor)
        time_lo=time_hi+anchor['durationMinutes'];nominal_lo=nominal_hi
    def arrival(nominal):
        # First attainment of a coordinate is its arrival. A hold starts after
        # that arrival, so no stop is invented halfway through a pause.
        for s in segments:
            if s['rate'] and s['from']-1e-9<=nominal<=s['to']+1e-9:
                if abs(nominal-s['from'])<1e-9:return s['start']
                if abs(nominal-s['to'])<1e-9:return s['end']
                return s['start']+(nominal-s['from'])/s['rate']
        raise ValueError(('Nominal coordinate outside timeline',nominal))
    for p in route:p['minute']=arrival(p['nominalMinute'])
    for e in legacy:
        if e['effect']=='boost':
            parts=[s for s in segments if s.get('eventId')==e['id']]
            assert parts and all(s['kind']=='boost' for s in parts)
            e['minute']=parts[0]['start'];e['endMinute']=parts[-1]['end']
            e['durationMinutes']=e['endMinute']-e['minute']
            e['activeBoostMinutes']=sum(s['end']-s['start'] for s in parts)
        elif e['effect']=='observation':e['minute']=arrival(e['nominalMinute'])
        assert 'minute' in e
    # Keep the six added messages/names intact, including the two fixed specials.
    events=[*legacy,*fixed]
    filler_times=[]
    for i in range(35):
        occupied=sorted([*events,*[dict(minute=t,durationMinutes=1.5) for t in filler_times]],key=lambda e:e['minute'])
        gaps=[];low=5
        for e in occupied:
            if e['minute']-low>3:gaps.append((low,e['minute']-1.5))
            low=max(low,e['minute']+max(1.5,e['durationMinutes']))
        if route[-1]['minute']-low>3:gaps.append((low,route[-1]['minute']))
        assert gaps,'No room for additional observations'
        a,b=max(gaps,key=lambda pair:pair[1]-pair[0]);filler_times.append((a+b)/2)
    moments=[p['minute'] for p in route]
    selected_messages=[MESSAGES[round(i*(len(MESSAGES)-1)/34)] for i in range(35)]
    for i,(minute,message) in enumerate(zip(sorted(filler_times),selected_messages)):
        p=route[min(len(route)-1,bisect.bisect_left(moments,minute))]
        events.append(dict(id=f'observation-{i+1:03d}',origin='additional',minute=minute,name=p['name'],country=p['country'],placeId=p['id'],
                           type='observation',effect='observation',title='North Pole update',message=message,durationMinutes=0,delay=0,affectsRoute=False))
    events.sort(key=lambda e:(e['minute'],e['id']))
    assert len(events)==96 and len(legacy)==55
    assert segments[0]['start']==0 and segments[-1]['end']==return_minute
    assert all(abs(a['end']-b['start'])<1e-8 and abs(a['to']-b['from'])<1e-8 for a,b in zip(segments,segments[1:]))
    assert all(not(s['start']+1e-8<p['minute']<s['end']-1e-8) for p in route for s in segments if s['kind']=='hold')
    assert any(p['minute']<p['scheduledMinute']-.5 for p in route), 'No genuine early phase'
    assert any(p['minute']>p['scheduledMinute']+.5 for p in route), 'No genuine delayed phase'
    return events,segments,home_nominal

def build(snapshot, update_catalogue=False):
    places=snapshot['places'];countries=snapshot['countries']
    # Pauses have real effects. Their times are fixed in the actual UTC timeline.
    holds=[
        dict(minute=210,durationMinutes=1.5,type='diversion',title='Last-minute holiday',message='A last-minute holiday address has arrived. Santa is taking a short diversion so the presents find the family.',affectsRoute=True),
        dict(minute=430,durationMinutes=1,type='diversion',title='Sleepover change',message='A sleepover has changed tonight’s address. The elves have sent Santa to the right house.',affectsRoute=True),
        dict(minute=630,durationMinutes=2,type='special',title='A little more magic',name='International Space Station',country='Space',scene='space',message='A special delivery to the International Space Station. Extra sparks from the sleigh are providing the magic for this two-minute visit.',affectsRoute=True),
        dict(minute=739.5,durationMinutes=2,type='special',title='Penguin welcome',name='Neumayer III · Atka Bay',country='Antarctica',scene='antarctica',message='A quick stop by Neumayer III, with a wave to the penguins at nearby Atka Bay. Bright Antarctic summer skies overhead.',affectsRoute=True),
        dict(minute=875,durationMinutes=1.5,type='diversion',title='Reuniting a lost toy',message='A much-loved toy has been found. Santa is making a small diversion to reunite it with its owner.',affectsRoute=True),
        dict(minute=1130,durationMinutes=1,type='diversion',title='Helping the Tooth Fairy',message='The Tooth Fairy needs a hand with tonight’s rounds. Santa is making a tiny detour, very quietly.',affectsRoute=True),
    ]
    def actual(base):
        value=base
        for h in holds:
            if value>=h['minute']:value+=h['durationMinutes']
        return value
    groups=collections.defaultdict(list)
    antarctic=next(p for p in places if p['countryCode']=='AQ')
    for p in places:
        if p['countryCode']!='AQ':groups[offset(p)].append(p.copy())
    offsets=sorted(groups,reverse=True);centres={o:885-o*60 for o in offsets}
    route=[];previous={'lat':90,'lon':0}
    for i,o in enumerate(offsets):
        centre=centres[o]
        lo=(centres[offsets[i-1]]+centre)/2 if i else 30
        hi=(centre+centres[offsets[i+1]])/2 if i+1<len(offsets) else centre+20
        # Finish East Africa in southern Madagascar, make the single Antarctic
        # detour, then enter the UTC+2 band through southern Africa. Without
        # these endpoint constraints a generic nearest-neighbour path can put
        # the polar visit between two northern towns after an unrelated edit.
        finish=next((p for p in groups[o] if p['name']=='Toliara'),None) if o==3 else None
        if o==2:previous=antarctic
        ordered=nearest_path(groups[o],previous,finish)
        for j,p in enumerate(ordered):
            p['scheduledMinute']=round(lo+(hi-lo)*(j+.5)/len(ordered),5)
            p['minute']=round(actual(p['scheduledMinute']),5)
            route.append(p)
        previous=ordered[-1]
    # One coastal detour only. It is not an extra visit to every Antarctic research base.
    antarctic_time=next(h['minute'] for h in holds if h.get('scene')=='antarctica')
    p=antarctic.copy();p['scheduledMinute']=antarctic_time-sum(h['durationMinutes'] for h in holds if h['minute']<antarctic_time);p['minute']=antarctic_time;route.append(p)
    route.sort(key=lambda p:p['minute'])
    # Each country gets its population share. Within it, representative settlements share it
    # using a softened population weight; this models regional delivery, not exact households.
    population_total=sum(countries[cc]['population'] for cc in {p['countryCode'] for p in route if p['countryCode']!='AQ'})
    by_country=collections.defaultdict(list)
    for p in route:by_country[p['countryCode']].append(p)
    quotas={cc:WORLD_POPULATION*countries[cc]['population']/population_total for cc in by_country if cc!='AQ'}
    rounded={cc:int(x) for cc,x in quotas.items()}
    for cc in sorted(quotas,key=lambda cc:quotas[cc]-rounded[cc],reverse=True)[:WORLD_POPULATION-sum(rounded.values())]:rounded[cc]+=1
    for cc,ps in by_country.items():
        if cc=='AQ':
            for p in ps:p['presentWeight']=0
            continue
        ws=[math.sqrt(max(500,p['population'])) for p in ps];total=sum(ws)
        shares=[rounded[cc]*w/total for w in ws];ints=[int(w) for w in shares]
        for i in sorted(range(len(ps)),key=lambda i:shares[i]-ints[i],reverse=True)[:rounded[cc]-sum(ints)]:ints[i]+=1
        for p,w in zip(ps,ints):p['presentWeight']=w
    for p in route:
        p['scene']=scene(p);p['villageStyle']=village_style(p)
        p['capital']=p['featureCode']=='PPLC'
        p['regionalCapital']=p['featureCode']=='PPLA'
        p.pop('elevation',None);p.pop('featureCode',None)
    moments=[p['minute'] for p in route]
    def near(t):return route[min(len(route)-1,bisect.bisect_left(moments,t))]
    fixed_events=[]
    for h in holds:
        e=h.copy();p=near(e['minute']);e.setdefault('name',p['name']);e.setdefault('country',p['country']);e['placeId']=p['id'];fixed_events.append(e)
    return_minute=round(route[-1]['minute']+20,5)
    events,timing_segments,return_nominal=restore_stories(route,fixed_events,return_minute)
    result=dict(version=3,departureUTC=START.isoformat().replace('+00:00','Z'),worldPopulation=WORLD_POPULATION,worldPopulationLabel='About 8.3 billion people — rounded 2026 estimate',returnMinute=return_minute,returnNominalMinute=return_nominal,route=route,events=events,timingSegments=timing_segments,scheduleReference='Published 2,000-place timetable before restoring the 55 original stories',origin=dict(name='North Pole',country='North Pole',lat=90,lon=0,tz='Etc/UTC'),timezoneDatabase=snapshot['timezoneDatabase'],timezoneOffsets=snapshot['timezoneOffsets'],timezoneOffsetsValidAt='2026-12-24T09:00:00Z',notes='A fictional festive journey through real places. Population-weighted presents model: country shares from the GeoNames snapshot scaled to a rounded 8.3 billion, distributed among representative places. Town times are approximate; no household or live sleigh tracking. Distance is the great-circle route estimate; the fictional ISS detour has no invented orbital position. The original 55 stories are retained verbatim. Timing segments provide continuous real holds and boosts; early/delayed status compares actual arrival with the planned reference, not historical story labels.',sources=[dict(name='GeoNames gazetteer',url='https://www.geonames.org/',license='CC BY 4.0',snapshotDate=snapshot['sourceDate']),dict(name='GeoNames bulk download documentation',url='https://download.geonames.org/export/dump/readme.txt'),dict(name='Timezone polygon validation — timezonefinder 9.2.0 / timezone-boundary-builder',url='https://github.com/evansiroky/timezone-boundary-builder',license='ODbL 1.0 / OpenStreetMap contributors'),dict(name='IANA timezone rules 2026f',url='https://www.iana.org/time-zones/releases/2026f'),dict(name='Neumayer III and nearby penguin observatory — AWI',url='https://www.awi.de/NM_WebCam/'),dict(name='Neumayer III UTC station time — Antarctic Treaty inspection',url='https://documents.ats.aq/ATCM41/att/ATCM41_att023_e.pdf')])
    assert len(route)==2000 and len(events)==96
    assert len({p['id'] for p in route})==2000
    assert all(a['minute']<b['minute'] for a,b in zip(route,route[1:]))
    assert sum(p['presentWeight'] for p in route)==WORLD_POPULATION
    assert all(not(h['minute']<p['minute']<h['minute']+h['durationMinutes']) for p in route for h in holds)
    assert {'Narberth','Tenby','Lowestoft','Rovaniemi'} <= {p['name'] for p in route}
    assert len({p['regionCode'] for p in route if p['countryCode']=='US' and p['regionCode'] not in ('','DC')})==50
    assert len({p['regionCode'] for p in route if p['countryCode']=='AU'})>=8
    assert len({p['regionCode'] for p in route if p['countryCode']=='CA'})==13
    (ROOT/'destination-board/santa-journey.json').write_text(json.dumps(result,ensure_ascii=False,separators=(',',':'))+'\n')
    search=[{k:v for k,v in p.items() if k not in {'minute','scheduledMinute','nominalMinute','presentWeight','scene','villageStyle','capital','regionalCapital'}} for p in route]
    search_text=json.dumps(search,ensure_ascii=False,separators=(',',':'))+'\n';search_path=ROOT/'destination-board/santa-places.json'
    if search_path.exists() and not update_catalogue:
        assert search_path.read_text()==search_text, 'A story rebuild must not change the shared search catalogue'
    else:search_path.write_text(search_text)
    audit=dict(destinations=len(route),events=len(events),originalStories=55,originalDelayStories=25,originalEarlyStories=11,originalObservations=19,addedDiversionsAndVisits=6,additionalObservations=35,uniqueCountriesAndTerritories=len(by_country),countries=collections.Counter(p['countryCode'] for p in route),nationalCapitals=sum(p['capital'] for p in route),USStates=sorted({p['regionCode'] for p in route if p['countryCode']=='US'}),AustralianRegions=sorted({p['region'] for p in route if p['countryCode']=='AU'}),CanadianRegions=sorted({p['region'] for p in route if p['countryCode']=='CA'}),timeZones=sorted({p['tz'] for p in route}),scenes=collections.Counter(p['scene'] for p in route),firstStop=route[0]['name'],firstMinute=route[0]['minute'],lastStop=route[-1]['name'],lastMinute=route[-1]['minute'],returnMinute=result['returnMinute'],returnNominalMinute=return_nominal,totalPresentWeight=sum(p['presentWeight'] for p in route),pauseMinutes=sum(s['end']-s['start'] for s in timing_segments if s['kind']=='hold'),boostMinutes=sum(s['end']-s['start'] for s in timing_segments if s['kind']=='boost'),timingSegments=len(timing_segments),earlyStops=sum(p['minute']<p['scheduledMinute']-.5 for p in route),delayedStops=sum(p['minute']>p['scheduledMinute']+.5 for p in route),largestEarlyMinutes=max(p['scheduledMinute']-p['minute'] for p in route),largestDelayMinutes=max(p['minute']-p['scheduledMinute'] for p in route),largestGapMinutes=max(b['minute']-a['minute'] for a,b in zip(route,route[1:])),originalSelection=snapshot.get('selection'))
    (DATA/'santa-audit.json').write_text(json.dumps(audit,ensure_ascii=False,indent=2)+'\n')
    print(json.dumps({k:v for k,v in audit.items() if k not in {'countries','timeZones','originalSelection','USStates'}},ensure_ascii=False,indent=2))

if __name__=='__main__':
    ap=argparse.ArgumentParser();ap.add_argument('--select-from',type=Path);args=ap.parse_args()
    snapshot=select(args.select_from) if args.select_from else json.loads((DATA/'santa-geography.json').read_text())
    build(snapshot,update_catalogue=bool(args.select_from))
