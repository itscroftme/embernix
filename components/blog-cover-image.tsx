'use client';
import {blogFallback} from '@/lib/blog-fallback';
export function BlogCoverImage({src,title,excerpt='',article=false,className}:{src?:string|null;title:string;excerpt?:string;article?:boolean;className?:string}){const fallback=blogFallback(title,excerpt,article);return <img key={src||fallback} className={className} src={src||fallback} alt="" onError={e=>{if(e.currentTarget.getAttribute('src')!==fallback)e.currentTarget.src=fallback;}}/>;}
