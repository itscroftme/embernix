'use client';
import { UIButton } from './ui/button';

import {useState} from 'react';
import {ThumbsUp,ThumbsDown} from 'lucide-react';
import {voteKB} from '@/lib/kb-feedback';
export function KBFeedback({articleId}:{articleId:string}){
 const [selected,setSelected]=useState<boolean|null>(null),[pending,setPending]=useState(false),[message,setMessage]=useState('');
 async function vote(value:boolean){setPending(true);try{const result=await voteKB(articleId,value);if(result.error)setMessage(result.error);else{setSelected(value);setMessage('Thanks for your feedback.');}}catch{setMessage('Could not save feedback. Please try again.');}finally{setPending(false);}}
 return <section style={{borderTop:'1px solid #DEDEE2',paddingTop:20,marginTop:24}}><div style={{display:'flex',alignItems:'center',gap:12,flexWrap:'wrap'}}><strong style={{marginRight:'auto'}}>Was this article helpful?</strong>{[true,false].map(value=>{const Icon=value?ThumbsUp:ThumbsDown;return <UIButton key={String(value)} type="button" disabled={pending} aria-pressed={selected===value} onClick={()=>vote(value)} style={{display:'inline-flex',alignItems:'center',gap:6,padding:'8px 14px',border:'1px solid #DEDEE2',borderRadius:6,background:selected===value?'#E7DEFA':'#F7F7F9',color:'#211B30'}}><Icon size={16}/>{value?'Yes':'No'}</UIButton>})}</div><p role="status">{message}</p></section>;
}
