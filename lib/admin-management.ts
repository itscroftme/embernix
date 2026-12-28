'use server';
import {requireAdmin} from './actions';
import {discordAdmin} from './discord-oauth';
import {revalidatePath} from 'next/cache';
import {z} from 'zod';
import {managementLimit,permittedAction} from './admin-management-policy';
type Outcome={id:string;ok:boolean;error?:string;paths?:string[]};
export type ManagementResult={error?:string;results?:Outcome[];warning?:string};
export async function manageAdminRecords(kind:string,action:string,ids:string[]):Promise<ManagementResult>{
 const admin=await requireAdmin();
 if(!admin)return {error:'Administrator access required.'};
 if(typeof kind!=='string'||typeof action!=='string'||!permittedAction(kind,action))return {error:'Unsupported action.'};
 const idSchema=kind==='pages'?z.string().max(100).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/):z.uuid();
 const parsed=z.array(idSchema).min(1).max(managementLimit).safeParse(ids);
 if(!parsed.success)return {error:'Invalid selection.'};
 const selected=[...new Set(parsed.data)];
 const {data,error}=await admin.s.rpc('admin_manage_records',{p_kind:kind,p_action:action,p_ids:selected});
 if(error||!Array.isArray(data))return {error:'Unable to complete action. Refresh and check the database migration.'};
 const results=data as Outcome[];
 let warning:string|undefined;
 // Only attachment paths owned by the deleted website ticket and returned by the authorized transaction.
 // Never accept storage paths from the client. Other assets remain for ADM05.
 if(kind==='tickets'&&action==='delete'){
  const paths=[...new Set(results.flatMap(r=>r.ok?(r.paths??[]).filter(p=>p.startsWith(r.id+'/')):[]))];
  if(results.some(r=>r.ok&&(r.paths??[]).some(p=>!p.startsWith(r.id+'/'))))warning='Tickets deleted; attachment files with unexpected paths were retained for inspection.';
  if(paths.length){
   try{
    const storage=discordAdmin().storage.from('support-attachments');
    for(let i=0;i<paths.length;i+=100){
     const {error}=await storage.remove(paths.slice(i,i+100));
     if(error)throw error;
    }
   }catch{warning='Tickets deleted; some attachment files could not be removed. Storage cleanup is required.';}
  }
 }
 revalidatePath('/','layout');
 return {results:results.map(({id,ok,error})=>({id,ok,error})),warning};
}
