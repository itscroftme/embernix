"use client";
import { Children, isValidElement, type ReactNode } from 'react';
import { UISelect } from './ui/select';
import { Segmented } from './ui/segmented';
export function AdminSelect({children,name,value,defaultValue,onChange,required,disabled=false,...rest}:{children:ReactNode;name?:string;value?:string;defaultValue?:string;onChange?:(e:{target:{value:string}})=>void;required?:boolean;disabled?:boolean;"aria-label"?:string}){
 const options=Children.toArray(children).filter(isValidElement<{value?:string;children?:ReactNode;disabled?:boolean}>).map(x=>({value:String(x.props.value??''),label:x.props.children,disabled:x.props.disabled}));
 return <UISelect options={options} name={name} value={value} defaultValue={defaultValue} onChange={v=>onChange?.({target:{value:v}})} required={required} disabled={disabled} label={rest['aria-label']}/>;
}
export function EditorTabs({tabs,value,onChange}:{tabs:string[];value:string;onChange:(s:string)=>void}){
 return <Segmented className="af-tabs" label="Editor sections" options={tabs.map(t=>({value:t,label:t}))} value={value} onChange={onChange}/>;
}
