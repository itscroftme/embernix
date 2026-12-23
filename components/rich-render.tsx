import {webLink} from '@/lib/navigation-links';
import {Fragment,createElement,type ReactNode} from 'react';
import {legacyToRich,normalizeRichContent,safeContentUrl,type RichNode} from '@/lib/rich-content';
function render(n:RichNode,key:number):ReactNode{
 const children=n.content?.map((c,i)=>render(c,i));
 if(n.type==='text'){let value:ReactNode=n.text;for(const m of n.marks||[]){const tags:Record<string,string>={bold:'strong',italic:'em',underline:'u',strike:'s',code:'code'};if(m.type==='link'){const href=safeContentUrl(m.attrs?.href);if(href)value=<a href={href} rel="noopener noreferrer">{value}</a>;}else if(tags[m.type])value=createElement(tags[m.type],{},value);}return <Fragment key={key}>{value}</Fragment>;}
 if(n.type==='image'){const src=safeContentUrl(n.attrs?.src,true);if(!src)return null;const href=webLink(n.attrs?.href);const img=<img key={key} src={src} alt={String(n.attrs?.alt||'Product showcase')} loading="lazy"/>;return href?<a key={key} className="linked-content-image" href={href} target={n.attrs?.external!==false?'_blank':undefined} rel="noopener noreferrer">{img}</a>:img;}
 if(n.type==='hardBreak')return <br key={key}/>;
 if(n.type==='horizontalRule')return <hr key={key}/>;
 if(n.type==='codeBlock')return <pre key={key}><code>{children}</code></pre>;
 if(n.type==='heading')return createElement('h'+(Number(n.attrs?.level)||2),{key},children);
 if(n.type==='orderedList')return <ol key={key} start={Number(n.attrs?.start)||1}>{children}</ol>;
 const tags:Record<string,string>={paragraph:'p',bulletList:'ul',listItem:'li',blockquote:'blockquote'};
 return n.type==='doc'?<Fragment key={key}>{children}</Fragment>:tags[n.type]?createElement(tags[n.type],{key},children):null;
}
export function RichRender({content,legacy}:{content?:unknown;legacy:string}){let doc:RichNode;try{doc=content?normalizeRichContent(content):legacyToRich(legacy)}catch{doc=legacyToRich(legacy)}return <div className="product-description rich-content">{render(doc,0)}</div>}
