import {createStore} from '../../lib/store.mjs';
import {json,problem} from '../../lib/http.mjs';
export const dynamic='force-dynamic';
export function GET(){try{return json({matches:createStore().matches()});}catch(error){return problem(error);}}
