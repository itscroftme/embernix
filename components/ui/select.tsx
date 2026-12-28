"use client";
import { Select } from '@base-ui/react/select';
import { ChevronDown, Check } from 'lucide-react';
import type { ReactNode } from 'react';
export type SelectOption = {value:string; label:ReactNode; disabled?:boolean};
export function UISelect({options,value,defaultValue,onChange,name,required,disabled,label,variant='admin'}:{options:SelectOption[];value?:string;defaultValue?:string;onChange?:(value:string)=>void;name?:string;required?:boolean;disabled?:boolean;label?:string;variant?:'admin'|'market'}) {
 const market=variant==='market';
 return <div className={market?'market-sort':'af-select'}>
  <Select.Root items={options.map(o=>({value:o.value,label:typeof o.label==='string'?o.label:o.value}))} value={value} defaultValue={value===undefined?(defaultValue??options[0]?.value??''):undefined} onValueChange={v=>{if(v!==null)onChange?.(v)}} name={name} required={required} disabled={disabled}>
   <Select.Trigger aria-label={label||name||'Select option'}><Select.Value>{v=>options.find(o=>o.value===v)?.label??'Select option'}</Select.Value><Select.Icon><ChevronDown size={16}/></Select.Icon></Select.Trigger>
   <Select.Portal><Select.Positioner className="ember-ui-positioner" sideOffset={4} align={market?'end':'start'} alignItemWithTrigger={false}><Select.Popup className={`ember-ui-select-popup ${market?'market-sort-menu':'af-options'}`}>
    {options.map(o=><Select.Item key={o.value} value={o.value} disabled={o.disabled} className="ember-ui-select-item"><Select.ItemText>{o.label}</Select.ItemText>{market&&<Select.ItemIndicator><Check size={15}/></Select.ItemIndicator>}</Select.Item>)}
   </Select.Popup></Select.Positioner></Select.Portal>
  </Select.Root>
 </div>;
}
