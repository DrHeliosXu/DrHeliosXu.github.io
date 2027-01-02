import test from 'node:test';
import assert from 'node:assert/strict';
import {client,record,encode,advance,actionFor,track} from '../js/analytics.mjs';
import {readVisitorCounts,readBiography,parseSheetResponse} from './sheet-parser.mjs';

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

test('未授权时不创建界面、监听器或轨迹定时器',()=>{
  const previous=Object.getOwnPropertyDescriptor(globalThis,'sessionStorage');
  try {
    for(const answer of [null,'no']){
      Object.defineProperty(globalThis,'sessionStorage',{configurable:true,value:{getItem:()=>answer}});
      track(Promise.resolve({country:'ZZ'}));
    }
  } finally {
    if(previous)Object.defineProperty(globalThis,'sessionStorage',previous);
    else delete globalThis.sessionStorage;
  }
});
