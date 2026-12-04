export function json(data,status=200){return Response.json(data,{status,headers:{'Cache-Control':'no-store'}});}
export function problem(error){if(error?.name==='Error' && Number.isInteger(error.status))return json({error:error.message},error.status);console.error('Coy data operation failed');return json({error:'Could not complete the request. Please retry.'},500);}
