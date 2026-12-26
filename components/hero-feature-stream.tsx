import {Download, Layers, RefreshCw, Check} from 'lucide-react';

const cards = [
  {Icon:Download,title:'Instant access',text:'Purchase, download and start building.'},
  {Icon:Layers,title:'Designed to be yours',points:['Thoughtfully crafted designs','Flexible customization','Responsive layouts','Ready-to-use templates']},
  {Icon:RefreshCw,title:'Beyond the first release',text:'Access new improvements and product updates.'},
];
export function HeroFeatureStream(){
 return <div className="hero-feature-showcase">
  
  <div className="hero-feature-window"><div className="hero-feature-track">
   <div className="hero-feature-cycle">
    {cards.map(({Icon,title,text,points},i)=><div key={title} className={`hero-feature-tile ${points?'hero-feature-tile-dark':''} ${i%2===0?'hero-feature-tile-right':''}`}>
     <div className="hero-feature-title"><Icon size={19} aria-hidden="true"/><strong>{title}</strong></div>
     {text&&<div className="hero-feature-description">{text}</div>}
     {points&&<ul>{points.map(point=><li key={point}><Check size={16} aria-hidden="true"/>{point}</li>)}</ul>}
    </div>)}
   </div>
  </div></div>
 </div>;
}
