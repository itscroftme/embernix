export type Category={id:string;slug:string;name:string;description:string;position:number};
export type Product={addonParentId?:string;navigation_links?:import('./navigation-links').NavigationLink[];id:string;category_id:string;slug:string;title:string;summary:string;description:string;description_json?:unknown;seo_index?:boolean;social_image_url?:string|null;cover_url:string|null;price_cents:number;featured:boolean;published:boolean;created_at:string;updated_at:string;license:string;demo_url:string|null;docs_url:string|null;requirements:string;seo_title?:string|null;seo_description?:string|null;rating:number;review_count:number;purchase_count:number;category?:Category;version?:string};
export type Release={id:string;product_id:string;version:string;notes:string;notes_json?:unknown;created_at:string};
export type Notice={id:string;title:string;message:string;type:string;link:string|null;read_at:string|null;created_at:string};
export type Profile={id:string;username:string;email?:string;avatar_url:string|null;role?:string};
export const money=(c:number)=>c===0?'Free':new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(c/100);
export const productHref=(p:Product)=>'/products/'+(p.category?.slug??'all')+'/'+p.slug;
