import {createStore} from '../../lib/store.mjs';
import {json,problem} from '../../lib/http.mjs';
export async function POST(request){
  let data;
  try{data=await request.json();}
  catch{return json({error:'Invalid JSON body.'},400);}
  if(!data||typeof data!=='object'||typeof data.profileId!=='string'||!['like','pass'].includes(data.direction))return json({error:'Provide a profileId and a direction of like or pass.'},400);
  try{return json(createStore().swipe(data.profileId,data.direction));}catch(error){return problem(error);}
}
