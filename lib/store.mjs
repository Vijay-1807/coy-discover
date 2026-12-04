import { randomInt, randomUUID } from 'node:crypto';
import { mkdirSync, readFileSync, renameSync, writeFileSync, unlinkSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { profiles } from './profiles.mjs';
const byId = new Map(profiles.map(p=>[p.id,p]));
export class SwipeError extends Error { constructor(status,message){super(message);this.status=status;} }
export function createStore(file=process.env.COY_DATA_FILE || resolve('.data','state.json'), chooseLikes=()=>{
  const ids=profiles.map(p=>p.id);
  // Guarantee one mutual match in the first four likes; hide all seed choices from clients.
  const first=ids.splice(randomInt(4),1);
  for(let i=ids.length-1;i>0;i--){const j=randomInt(i+1);[ids[i],ids[j]]=[ids[j],ids[i]];}
  return [...first,...ids.slice(0,7)];
}){
  function save(state){
    mkdirSync(dirname(file),{recursive:true});
    const staging=file+'.'+randomUUID()+'.tmp';
    try{writeFileSync(staging,JSON.stringify(state),{mode:0o600,flag:'wx'});renameSync(staging,file);}
    catch(error){try{unlinkSync(staging);}catch{} throw error;}
  }
  function read(){
    try{return JSON.parse(readFileSync(/*turbopackIgnore: true*/ file,'utf8'));}
    catch(error){if(error.code!=='ENOENT')throw error;const initial={incoming:chooseLikes(),swipes:{}};save(initial);return initial;}
  }
  return {
    feed(){const {swipes}=read();return profiles.filter(p=>!Object.hasOwn(swipes,p.id));},
    matches(){
      const {swipes}=read();
      return Object.entries(swipes).filter(([,s])=>s.matched).reverse().map(([id])=>byId.get(id)).filter(Boolean);
    },
    swipe(profileId,direction){
      if(typeof profileId!=='string'||!byId.has(profileId))throw new SwipeError(404,'Profile not found.');
      if(direction!=='like'&&direction!=='pass')throw new SwipeError(400,'Direction must be like or pass.');
      const state=read();
      if(Object.hasOwn(state.swipes,profileId)){
        const prior=state.swipes[profileId];
        if(prior.direction!==direction)throw new SwipeError(409,'You already swiped on this profile.');
        return {createdMatch:false};
      }
      const matched=direction==='like'&&state.incoming.includes(profileId);
      state.swipes[profileId]={direction,matched};save(state);
      return matched ? {createdMatch:true,match:byId.get(profileId)} : {createdMatch:false};
    }
  };
}
