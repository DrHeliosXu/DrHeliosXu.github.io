import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {randomUUID} from 'node:crypto';
import {readVisitorCounts} from './sheet-parser.mjs';

test('拒绝回退、缺失、重复的地区，不读取日报',()=>{
  const parse = rows=>readVisitorCounts('/*O_o*/google.visualization.Query.setResponse('+
    JSON.stringify({status:'ok',table:{rows:rows.map(([v,n])=>({c:[{v},null,null,{v:n}]}))}})+');',{CN:12});
  assert.deepEqual(parse([['CN',13],['DE',3]]),{CN:13,DE:3});
  for(const rows of [[['CN',11]],[['DE',15]],[['CN',12],['CN',13]]])assert.throws(()=>parse(rows));
});

test('模拟浏览、点击、切换和后台暂停；测试不请求网络',async()=>{
  const source=readFileSync('js/analytics.mjs','utf8').replace(/^const endpoint = .*;$/m,"const endpoint = 'test';").replace('export function track','function track');
  let time=0,section='about';
  const events={}, storage=new Map(), reports=[], intervals={};
  const on=(key,fn)=>events[key]=fn;
  const document={hidden:false,referrer:'https://www.linkedin.com/in/example',
    documentElement:{dataset:{locale:'en'},hasAttribute:()=>false},addEventListener:on,
    querySelectorAll:()=>['about','contact'].map(id=>({id,getBoundingClientRect:()=>({
      top:id===section?0:900,bottom:id===section?800:1700,height:800})}))};
  const localStorage={getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)};
  const ctx=vm.createContext({document,URL,location:{hostname:'dr.h-xu.com'},innerHeight:800,
    localStorage,sessionStorage:localStorage,matchMedia:()=>({matches:true}),crypto:{randomUUID},
    addEventListener:on,performance:{now:()=>time},setTimeout:()=>{},setInterval:(fn,n)=>intervals[n]=fn,
    fetch:async(_,init)=>reports.push(...JSON.parse(init.body).rows)});
  vm.runInContext(source,ctx);
  const visitor=Promise.resolve({country:'DE'});
  ctx.track(visitor,false);
  await visitor;
  time=1000;section='contact';intervals[1000]();
  for(const data of [{recordId:'A019'},{eid:'leaving-the-lab'},{protocol:'mailto:',dataset:{}}]){
    events.click({target:{closest:q=>q==='[data-record-id]'&&data.recordId?{dataset:data}:
      q.startsWith('.work-row')&&data.recordId?{}:q.startsWith('.essay-card')&&data.eid?{dataset:data}:
      q==='#contact a'&&data.protocol?data:null}});
  }
  events.click({target:{closest:q=>q==='[data-eid]'?{dataset:{eid:'leaving-the-lab'}}:null}});
  document.hidden=true;events.visibilitychange();time+=20000;intervals[1000]();
  document.hidden=false;events.visibilitychange();document.documentElement.dataset.locale='fr';
  ctx.track(visitor,{fromLocale:'en'});await visitor;
  for(let i=0;i<2;i++) events.click({target:{closest:q=>q==='[data-record-id]'?
    {dataset:{recordId:'A019'}}:q.startsWith('.work-row')?{}:null}});
  events.pagehide();
  assert.deepEqual(reports.filter(r=>r[0]==='paper').map(r=>[r[2],...r.slice(5)]),
    [[1,'DE','en','mobile'],[2,'DE','fr','mobile']]);
  assert.equal(reports.find(r=>r[0]==='switch')[6],'en');
  assert.deepEqual(reports.filter(r=>r[1]==='footer').map(r=>r[6]),['en','fr']);
  for(const [k,g] of [['entry','en'],['source','linkedin'],['device','mobile'],['switch','fr'],
    ['essay','E001'],['contact','email'],['country','DE']]){
    assert.equal(reports.filter(r=>r[0]===k&&r[1]===g).reduce((a,r)=>a+r[2],0),1,k);
  }
  assert.equal(reports.find(r=>r[1]==='footer')[4],1);
  assert.equal(reports.filter(r=>r[0]==='language').reduce((a,r)=>a+r[3],0),1);
});
