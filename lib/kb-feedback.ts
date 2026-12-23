'use server';
import {currentUser,db} from './supabase';
export async function voteKB(articleId:string,helpful:boolean){
 if(!/^[0-9a-f-]{36}$/i.test(articleId)||typeof helpful!=='boolean')return {error:'Invalid vote.'};
 const user=await currentUser();if(!user)return {error:'Sign in to submit feedback.'};
 const s=await db();const {error}=await s.from('kb_feedback').upsert({article_id:articleId,user_id:user.id,helpful},{onConflict:'article_id,user_id'});
 return error?{error:'Could not save feedback. Please try again.'}:{error:null};
}
