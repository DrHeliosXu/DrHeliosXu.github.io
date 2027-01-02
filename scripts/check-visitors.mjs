import test from 'node:test';
import assert from 'node:assert/strict';
import {client,record,encode,advance,actionFor,track} from '../js/analytics.mjs';
import {readVisitorCounts,readBiography,parseSheetResponse} from './sheet-parser.mjs';
import {counters} from '../js/interest.mjs';

test('城市兴趣按板块、语言和编号分桶，仅发送增量',()=>{
  const c=counters();
  for(const code of ['H','Sc','At','Ga','Co','Es'])c.add('cn',code,'',1,3);
  assert.equal(c.drain().length,6);
  c.add('cn','Co','E001',1,2);
  c.add('cn','Co','E001',1,3,1,1);
  c.add('cn','Es','E001',1,6);
  c.add('fr','Co','E001',0,1);
  c.add('cn','Co','=1',1);
  assert.deepEqual(c.drain(),[
    ['cn','Co','E001',2,5,1,1],['cn','Es','E001',1,6,0,0],['fr','Co','E001',0,1,0,0]
  ]);
  assert.deepEqual(c.drain(),[]);
});

test('站点快照按字段取值，保留零，拒绝错列和访客回退',()=>{
  assert.equal(readBiography({fields:['Biography_EN','ID'],rows:[['Bio','B001']]},'en'),'Bio');
  assert.throws(()=>readBiography({fields:['ID','ID'],rows:[['B001','B001']]},'en'));
  const metric={date:'2027-01-02',value:0};
  assert.deepEqual(parseSheetResponse({a:metric,b:metric},['a']).values,{a:0});
  const table={fields:['country','name','baseline','count'],rows:[['DE',null,null,12]]};
  assert.deepEqual(readVisitorCounts(table,{DE:12}),{DE:12});
  assert.throws(()=>readVisitorCounts(table,{DE:13}));
});

test('拒绝回退、缺失、重复的地区，不读取日报',()=>{
  const parse = rows=>readVisitorCounts('/*O_o*/google.visualization.Query.setResponse('+
    JSON.stringify({status:'ok',table:{rows:rows.map(([v,n])=>({c:[{v},null,null,{v:n}]}))}})+');',{CN:12});
  assert.deepEqual(parse([['CN',13],['DE',3]]),{CN:13,DE:3});
  for(const rows of [[['CN',11]],[['DE',15]],[['CN',12],['CN',13]]])assert.throws(()=>parse(rows));
});

test('连续动作合并，跨语言保持累计秒数',()=>{
  const s={parts:[],ms:32000};
  record(s,'cn','Co:A019');
  record(s,'cn','Co:A019');
  s.ms=45000;
  record(s,'cn','Co:P003:src');
  s.ms=52000;
  record(s,'fr','Es:E002');
  assert.equal(encode(s,'DE','T'),'DE-cn-T/45s/32:Co:A019×2/45:Co:P003:src | DE-fr-T/52s/52:Es:E002');
});
test('设备识别独立于窗口宽度',()=>{
  for(const [ua,t,d] of [['Macintosh',5,'T'],['Macintosh',0,'D'],['Android Mobile',2,'M'],['Android',2,'T'],['',0,'U']])
    assert.equal(client({userAgent:ua,maxTouchPoints:t}),d);
});
test('前台闲置、后台及半小时超时',()=>{
  const s={last:0,touch:0,ms:0};
  assert.equal(advance(s,110000,true),'I:20s');
  assert.equal(s.ms,90000);
  s.hidden=110000;
  assert.equal(advance(s,120000,true),'I:10s');
  assert.equal(s.ms,90000);
  assert.equal(advance(s,1920000,true),'new');
});
test('不限成果类型，关闭弹窗不算打开',()=>{
  for(const id of ['A019','P003','XYZ004']) {
    const target={closest:q=>q==='[data-record-id]'?{dataset:{recordId:id}}:q.startsWith('.work-row')?{}:null};
    assert.equal(actionFor(target),'Co:'+id);
  }
  assert.equal(actionFor({closest:q=>q==='[data-eid]'?{dataset:{eid:'E002'}}:null}),undefined);
  assert.equal(actionFor({closest:q=>q==='[data-record-id]'?{dataset:{recordId:'A019'}}:
    q==='#publications button'?{}:null}),undefined);
});

test('匿名会话：跨语言刷新续写，超时换键，国家计数不重复',async t=>{
  const sent=[],events={},session=new Map(),local=new Map();
  const bind=(name,fn)=>events[name]=fn;
  const root={dataset:{locale:'zh'}};
  const globals={sessionStorage:session,localStorage:local,
    document:{documentElement:root,querySelector:()=>null,querySelectorAll:()=>[],addEventListener:bind},
    addEventListener:bind,setInterval:()=>{},fetch:async (_,o)=>sent.push(JSON.parse(o.body))};
  for(const store of [local,session]){
    store.getItem=k=>store.get(k);
    store.setItem=(k,v)=>store.set(k,v);
  }
  for(const [k,value] of Object.entries(globals)){
    const old=Object.getOwnPropertyDescriptor(globalThis,k);
    Object.defineProperty(globalThis,k,{configurable:true,value});
    t.after(()=>old?Object.defineProperty(globalThis,k,old):Reflect.deleteProperty(globalThis,k));
  }
  let now=Date.now();
  t.mock.method(Date,'now',()=>now);
  const start=async()=>track(Promise.resolve({country:'DE',city:'Frankfurt',province:'Hessen'}));
  await start();
  assert.equal(sent[0].v,1);
  const first=sent[1];
  assert.equal(first.v,4);
  assert.deepEqual(Object.keys(first).sort(),['cc','device','path','rev','seconds','sid','start','v']);
  now+=2000;
  root.dataset.locale='fr';
  events.pagehide();
  await start();
  events.pagehide();
  await start();
  assert.match(sent.at(-1).path,/DE-cn-.* \| DE-fr-.*:R/);
  assert.equal(sent.at(-1).sid,first.sid);
  assert.ok(sent.at(-1).rev>first.rev);
  now+=1800000;
  events.pointerdown();
  assert.notEqual(sent.at(-1).sid,first.sid);
  assert.equal(sent.filter(p=>p.v===1).length,1);
  session.set('pb:trace-choice','no');
  const count=sent.length;
  await start();
  assert.equal(sent.length,count);
});
