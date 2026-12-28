"use client";
import { Toggle } from '@base-ui/react/toggle';
import { ToggleGroup } from '@base-ui/react/toggle-group';
export function Segmented({options,value,onChange,label,className}:{options:{value:string;label:string}[];value:string;onChange:(value:string)=>void;label:string;className:string}){
 return <ToggleGroup className={className} aria-label={label} value={[value]} onValueChange={values=>{if(values.length)onChange(values[values.length-1]);}}>{options.map(o=><Toggle key={o.value} value={o.value}>{o.label}</Toggle>)}</ToggleGroup>;
}
