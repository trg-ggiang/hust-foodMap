import type { AccountState } from '@hust-foodmap/contracts';
export type { AccountState, AccountPlan } from '@hust-foodmap/contracts';
export const guestAccount:AccountState={user:null,saved:[],plan:null,reviews:{}};
export async function accountRequest<T=AccountState>(path:string,method='GET',body?:unknown):Promise<T> {
  const response=await fetch('/api/'+path,{method,credentials:'same-origin',cache:'no-store',headers:{Accept:'application/json',...(method!=='GET'?{'Content-Type':'application/json'}:{})},body:method!=='GET'?JSON.stringify(body??{}):undefined,signal:AbortSignal.timeout(35000)});
  const result=await response.json().catch(()=>({message:'Máy chủ chưa phản hồi. Hãy thử lại.'}));
  if(!response.ok) throw Object.assign(
    new Error(Array.isArray(result.message)?result.message.join('. '):result.message||'Không thực hiện được. Hãy thử lại.'),
    {status:response.status},
  );
  return result;
}
