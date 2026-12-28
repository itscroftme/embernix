// Read-only unless both --apply and an exact --path are supplied.
// Pause product/release uploads and admin changes while applying cleanup.
import {createClient} from '@supabase/supabase-js';
const args=process.argv.slice(2);
const option=(name)=>args.find(x=>x.startsWith(name+'='))?.slice(name.length+1);
const bucket=option('--bucket')??'support-attachments',path=option('--path')??null,apply=args.includes('--apply');
if(!['support-attachments','product-downloads'].includes(bucket))throw Error('Unsupported private bucket');
if(apply&&!path)throw Error('Apply requires the exact reviewed --path=... value');
if(!process.env.NEXT_PUBLIC_SUPABASE_URL||!process.env.SUPABASE_SERVICE_ROLE_KEY)throw Error('Supabase server credentials not configured');
const db=createClient(process.env.NEXT_PUBLIC_SUPABASE_URL,process.env.SUPABASE_SERVICE_ROLE_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
const {data,error}=await db.rpc('admin_private_storage_candidates',{p_bucket:bucket,p_path:path});
if(error)throw Error('Unable to check storage references: '+error.message);
const candidates=data??[];
console.log(bucket,apply?'apply (one exact reviewed path)':'preview — no files deleted');
console.table(candidates);
if(apply){
 if(candidates.length!==1||candidates[0].object_path!==path)throw Error('File is referenced, too recent, missing, or not eligible. Nothing removed.');
 const {error}=await db.storage.from(bucket).remove([path]);
 if(error)throw Error('Storage removal failed: '+error.message);
 console.log('Storage API removal accepted for the selected path.');
}
