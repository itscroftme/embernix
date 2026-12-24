import type {Metadata} from 'next';
export const siteOrigin='https://www.embernix.org';
export function publicMetadata(path:string,title:string,description?:string|null,image?:string|null,index=true,type:'website'|'article'='website'):Metadata {
 const url=siteOrigin+path;
 const text=description||'Discover premium website templates, themes and digital add-ons from Embernix.';
 const images=[image||'/og-image.png'];
 return {title,description:text,alternates:{canonical:url},robots:{index,follow:index},openGraph:{type,siteName:'Embernix',url,title,description:text,images},twitter:{card:'summary_large_image',title,description:text,images}};
}
export function breadcrumbs(items:{name:string;path:string}[]){return {'@context':'https://schema.org','@type':'BreadcrumbList',itemListElement:items.map((item,i)=>({'@type':'ListItem',position:i+1,name:item.name,item:siteOrigin+item.path}))};}
