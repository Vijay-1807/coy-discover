import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync, readFileSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createStore} from '../lib/store.mjs';
const setup=t=>{const dir=mkdtempSync(join(tmpdir(),'coy-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));const file=join(dir,'state.json');return {file,store:createStore(file,()=>['p1','p3'])};};
test('32 complete fictional profiles and local illustrations; no private like indicators',t=>{
  const {store}=setup(t);const list=store.feed();
  assert.equal(list.length,32);assert.equal(new Set(list.map(p=>p.id)).size,32);
  for(const p of list){assert.deepEqual(Object.keys(p),['id','name','age','city','bio','photo','interests']);assert.ok(p.age>=18&&p.interests.length>=3);assert.match(readFileSync('public'+p.photo,'utf8'),/<svg/);}
  assert.deepEqual(store.matches(),[]);
});
test('only reciprocal likes match; pass on incoming like does not leak it',t=>{
  const {store}=setup(t);
  assert.deepEqual(store.swipe('p2','like'),{createdMatch:false});
  assert.deepEqual(store.swipe('p3','pass'),{createdMatch:false});
  assert.deepEqual(store.matches(),[]);
  const result=store.swipe('p1','like');
  assert.equal(result.createdMatch,true);assert.equal(result.match.id,'p1');
  assert.deepEqual(store.matches().map(p=>p.id),['p1']);
});
test('state persists when opened again; duplicate and contradictory requests do not create matches',t=>{
  const {store,file}=setup(t);
  store.swipe('p1','like');store.swipe('p2','pass');
  const fresh=createStore(file,()=>{throw Error('should not reseed');});
  assert.equal(fresh.feed().length,30);assert.ok(!fresh.feed().some(p=>['p1','p2'].includes(p.id)));
  assert.deepEqual(fresh.swipe('p1','like'),{createdMatch:false});
  assert.throws(()=>fresh.swipe('p1','pass'),{status:409});
  assert.deepEqual(fresh.matches().map(x=>x.id),['p1']);
});
test('invalid requests never consume a profile; fully processed feed is empty',t=>{
  const {store}=setup(t);
  assert.throws(()=>store.swipe('p999','like'),{status:404});
  assert.throws(()=>store.swipe('p1','maybe'),{status:400});
  assert.equal(store.feed().length,32);
  for(const p of store.feed())store.swipe(p.id,'pass');
  assert.deepEqual(store.feed(),[]);assert.deepEqual(store.matches(),[]);
});
