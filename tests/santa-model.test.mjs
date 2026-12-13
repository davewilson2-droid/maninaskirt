import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createJourney,flag,arrivalEstimate,searchPlaces,localFormatter} from '../destination-board/santa-model.mjs';
const data=JSON.parse(readFileSync(new URL('../destination-board/santa-journey.json',import.meta.url)));
const places=JSON.parse(readFileSync(new URL('../destination-board/santa-places.json',import.meta.url)));
const j=createJourney(data);
test('2,000 real unique places and 96 events use a complete monotonically timed journey',()=>{
 assert.equal(j.route.length,2000);assert.equal(j.events.length,96);assert.equal(new Set(j.route.map(p=>p.id)).size,2000);
 assert.equal(j.start,Date.UTC(2026,11,24,9));
 assert.equal(j.population,8300000000);
 assert.equal(j.route.reduce((sum,p)=>sum+p.presentWeight,0),j.population);
 for(const p of j.route){assert.ok(p.name&&p.countryCode&&p.tz);assert.ok(Number.isFinite(p.lat)&&Number.isFinite(p.lon));assert.ok(Number.isFinite(p.utcOffsetMinutes));}
});
test('take-off boundary and the whole outbound leg deliver no presents early',()=>{
 for(const m of [-20000,-1,-.000001,0,.000001,j.route[0].minute/2,j.route[0].minute-.000001]){
   const s=j.state(m);assert.equal(s.presents,0);
   if(m<0){assert.equal(s.km,0);assert.equal(s.progress,0);assert.equal(s.count,0);assert.equal(s.phase,'warmup');}
 }
 assert.equal(j.state(0).phase,'flight');assert.ok(j.state(j.route[0].minute/2).km>0);assert.ok(j.state(j.route[0].minute).presents>0);
});
test('complete journey presents, distance and progress never go backwards or overflow',()=>{
 let last=j.state(-1);
 const moments=[0,...j.route.flatMap(p=>[p.minute-.00001,p.minute,p.minute+.00001]),...j.holds.flatMap(h=>[h.start,h.start+.01,h.end-.01,h.end]),...j.timingSegments.flatMap(s=>[s.start-.00001,s.start,s.start+.00001,s.end-.00001,s.end,s.end+.00001]),j.end,j.end+10].sort((a,b)=>a-b);
 for(const minute of moments){const s=j.state(minute);assert.ok(s.presents>=last.presents,`presents at ${minute}`);assert.ok(s.km+1e-7>=last.km,`distance at ${minute}`);assert.ok(s.progress+1e-7>=last.progress,`progress at ${minute}`);assert.ok(s.count>=last.count,`destinations at ${minute}`);assert.ok(s.presents<=j.population);assert.ok(s.progress<=100);last=s;}
});
test('all 25 restored delays and six new diversions pause travel without hidden deliveries',()=>{
 assert.equal(j.holds.length,31);assert.equal(j.holds.filter(h=>!h.event.id.startsWith('legacy-')).length,6);
 for(const h of j.holds){const a=j.state(h.start+.0001),b=j.state(h.end-.0001);assert.equal(a.count,b.count);assert.equal(a.presents,b.presents);assert.ok(Math.abs(a.km-b.km)<1e-7);assert.equal(a.activeEvent.id,h.event.id);}
 const iss=j.events.find(e=>e.scene==='space');assert.equal(iss.minute,630);assert.equal(iss.durationMinutes,2);
 for(const text of ['holiday','sleepover','lost toy','tooth fairy'])assert.ok(j.events.some(e=>[e.title,e.message].join(' ').toLowerCase().includes(text)));
});
test('return-home distance continues but presents freeze; all totals freeze at home',()=>{
 const last=j.route.at(-1).minute;assert.equal(j.state(last).phase,'return');assert.equal(j.state(last+1).presents,j.population);
 assert.ok(j.state(last+1).km<j.state(j.end).km);assert.equal(j.state(j.end).progress,100);assert.equal(j.state(j.end).phase,'home');
 assert.equal(j.state(j.end+100).km,j.state(j.end).km);assert.equal(j.state(j.end+100).presents,j.population);
});
test('refresh reconstructs every destination and event, not a capped recent list',()=>{
 const full=j.state(j.end);assert.equal(full.historyCount,2098);assert.equal(j.history.filter(e=>e.kind==='destination').length,2000);
 assert.deepEqual(createJourney(data).state(900),j.state(900));
 assert.equal(j.history[0].id,'takeoff');assert.equal(j.history.at(-1).id,'home');
});
test('UK national header and Welsh/Scottish rows use different correct flags',()=>{
 const welsh=j.route.find(p=>p.name==='Narberth');assert.ok(welsh);assert.equal(flag(welsh,true),'🇬🇧');assert.notEqual(flag(welsh),flag(welsh,true));
 assert.equal(flag({countryCode:'GB',regionCode:'WLS'}),flag({countryCode:'GB',regionCode:'GB-WLS'}));
 assert.equal(flag({countryCode:'GB',regionCode:'NIR'}),'🇬🇧');
 assert.notEqual(flag({countryCode:'GB',regionCode:'SCT'}),'🇬🇧');
});
test('country coverage includes 50 US states plus DC, 8 Australian and 13 Canadian regions',()=>{
 assert.equal(new Set(j.route.filter(p=>p.countryCode==='US').map(p=>p.regionCode)).size,51);
 assert.equal(new Set(j.route.filter(p=>p.countryCode==='AU').map(p=>p.regionCode)).size,8);
 assert.equal(new Set(j.route.filter(p=>p.countryCode==='CA').map(p=>p.regionCode)).size,13);
 for(const name of ['London','Canberra','Washington','Ottawa','Narberth','Tenby','Lowestoft','Rovaniemi'])assert.ok(j.route.some(p=>p.name===name),name);
});
test('local search is accent insensitive and windows respect the actual date and civil time',()=>{
 const narberth=searchPlaces(places,'Narberth')[0];assert.equal(narberth.name,'Narberth');const eta=arrivalEstimate(j,narberth);assert.equal(eta.direct,true);assert.equal(eta.tz,'Europe/London');
 assert.ok(searchPlaces(places,'sao paulo').some(p=>p.name.includes('São Paulo')));
 const inuvik=j.route.find(p=>p.name==='Inuvik');assert.ok(inuvik);assert.equal(localFormatter(j,inuvik,{hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(Date.UTC(2026,11,24,12)),'06:00');
 const island={tz:'Pacific/Kiritimati'};assert.equal(localFormatter(j,island,{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(Date.UTC(2026,11,24,12)),'25 Dec, 02:00');
});
