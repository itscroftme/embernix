'use client';
import {useAdminBulk} from './admin-bulk';
import { UISearchField } from './ui/search-field';
import { UIInput } from './ui/input';
import { UIButton } from './ui/button';
import { UIDialog } from './ui/dialog';


import {ProductDiscordRole} from './product-discord-role';
import type {ProductDiscordSettings} from '@/lib/product-discord';
import {AdminSelect,EditorTabs} from './admin-form-controls';
import {useState,useEffect,useRef} from 'react';
import {Pencil,Trash2,ExternalLink,Search,Folder} from 'lucide-react';
import './admin-content.css';
import {adminSave,adminRemove} from '@/lib/actions';
import {toast} from '@/components/site-toast';
import {AssetUpload} from './asset-upload';
import {RichEditor} from './rich-editor';
import {NavigationLinksEditor} from './navigation-links-editor';
import {Loader} from './loader';
import {useRouter} from 'next/navigation';
import Link from 'next/link';
import {money} from '@/lib/types';

type Row=Record<string,any>;

const labels:Record<string,string>={
  products:'product',
  categories:'category',
  releases:'release',
  addons:'add-on',
  notifications:'notification',
  pages:'page',
  reviews:'review',
  coupons:'coupon'
};

export function AdminEditor({
  kind,
  rows,
  categories,
  products,
  customers=[],
  discordSettings,
  scopedProductId,releaseRows=[],addonRows=[]
}:{
  kind:string;
  rows:Row[];
  categories:Row[];
  products:Row[];
  customers?:Row[];
  scopedProductId?:string;
  releaseRows?:Row[]; addonRows?:Row[];
  discordSettings?:ProductDiscordSettings
}){

  const [editing,setEditing]=useState<Row|null>(null),
    [query,setQuery]=useState(''),
    [page,setPage]=useState(1),
    [audience,setAudience]=useState('all'),
    [busy,setBusy]=useState(false),
    [editorTab,setEditorTab]=useState('General'),
    [confirmRemove,setConfirmRemove]=useState<Row|null>(null);

  const router=useRouter();
  const embedded=kind==='products'&&!!editing?.id&&['Releases','Add-ons'].includes(editorTab);
  const catalog=['products','categories','releases','addons'].includes(kind);
  const [publication,setPublication]=useState('all');
  const [productFilter,setProductFilter]=useState(scopedProductId||'');
  const [slug,setSlug]=useState('');
  const [slugEdited,setSlugEdited]=useState(false);
  const modalRef=useRef<HTMLDialogElement>(null);
  const modal=!!editing&&['categories','coupons'].includes(kind);
  useEffect(()=>{if(modal&&!modalRef.current?.open)modalRef.current?.showModal();},[modal]);
  const startEdit=(r:Row)=>{setSlug(r.slug||'');setSlugEdited(!!r.slug);setEditing(r);setEditorTab(kind==='pages'?'Content':'General');};
  const slugify=(v:string)=>v.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/g,'-').replace(/^-+|-+$/g,'');
  const categoryName=(id:string)=>categories.find(c=>c.id===id)?.name||'—';
  const date=(v:string)=>v?new Date(v).toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric'}):'—';
  const latest=(r:Row)=>!rows.some(x=>x.product_id===r.product_id&&String(x.created_at)>String(r.created_at));


  const nameFor=(id:string)=>
    products.find(p=>p.id===id)?.title||id;

  const field=(
    name:string,
    label:string,
    type='text',
    value?:string|number,
    required=false
  )=>
    <label key={name}>
      {label}
      <UIInput
        name={name}
        type={type}
        value={catalog&&name==='slug'?slug:undefined}
        defaultValue={catalog&&name==='slug'?undefined:value??editing?.[name]??''}
        onChange={(catalog||kind==='pages')?(e)=>{if(name==='slug'){setSlugEdited(true);setSlug(e.target.value);}else if((name==='title'||name==='name')&&!slugEdited)setSlug(slugify(e.target.value));}:undefined}
        required={required}
        step={type==='number'?'any':undefined}
      />
    </label>;

  const area=(
    name:string,
    label:string,
    maxLength?:number
  )=>
    <label>
      {label}
      <textarea
        name={name}
        defaultValue={editing?.[name]??''}
        maxLength={maxLength}
      />
    </label>;

  const check=(
    name:string,
    label:string,
    defaultValue=false
  )=>
    <label className="check-label">
      <UIInput
        type="checkbox"
        name={name}
        defaultChecked={
          editing?.[name]===undefined
            ?defaultValue
            :!!editing?.[name]
        }
      />
      {label}
    </label>;

  const select=(
    name:string,
    label:string,
    options:Row[],
    value?:string
  )=>
    <label>
      {label}
      <AdminSelect
        name={name}
        required
        defaultValue={value??editing?.[name]??''}
      >
        <option value="">
          Choose {label.toLowerCase()}
        </option>

        {options.map(o=>
          <option value={o.id} key={o.id}>
            {o.title||o.name||o.username}
          </option>
        )}
      </AdminSelect>
    </label>;

  const canCreate=![
    'orders','customers','reviews'
  ].includes(kind);

  const canEdit=[
    'products','categories','pages',
    'reviews','releases','coupons','addons'
  ].includes(kind);

  const canRemove=[
    'products','categories','coupons','addons','pages','releases'
  ].includes(kind);

  const filtered=rows.filter(r=>(kind!=='products'||publication==='all'||!!r.published===(publication==='published'))&&(!productFilter||!['releases','addons'].includes(kind)||r.product_id===productFilter)).filter(r=>[
    r.title,
    r.name,
    r.username,
    r.slug,
    r.code,
    r.version,
    r.id,
    r.product_id,
    r.addon_id,
    r.status,
    r.role,
    r.message,
    r.body,
    kind==='addons'?nameFor(r.product_id):'',
    kind==='addons'?r.title:''
  ].filter(Boolean).join(' ').toLowerCase()
    .includes(query.toLowerCase()));

  const pageCount=Math.max(
    1,
    Math.ceil(filtered.length/20)
  );

  const current=Math.min(page,pageCount);

  const visible=filtered.slice(
    (current-1)*20,
    current*20
  );

  const pageRows=filtered.filter(r=>publication==='all'||(publication==='published'?r.published:!r.published));
  const bulk=useAdminBulk(canRemove?kind as import('@/lib/admin-management-policy').ManagedKind:null,(kind==='pages'?pageRows:visible).map(r=>String(kind==='pages'?r.slug:r.id)));
  const remove=async(r:Row)=>{
    const res=await adminRemove(
      kind,
      kind==='pages'?r.slug:r.id,
      kind==='addons'?r.product_id:undefined
    );

    res.error
      ?toast.error(res.error)
      :toast.success(res.message);

    router.refresh();
  };

  const recordName=(r:Row)=>
    kind==='addons'
      ?nameFor(r.product_id)
      :kind==='releases'
      ?nameFor(r.product_id)+' | v'+r.version
      :r.title||r.name||r.username||r.code||r.id||r.slug;

  const recordDetails=(r:Row)=>
    kind==='addons'
      ?r.title
      :kind==='coupons'
      ?r.percent_off+'% off'
      :kind==='orders'
      ?money(r.total_cents)
      :kind==='products'
      ?money(r.price_cents)+' · '+(
        categories.find(c=>c.id===r.category_id)?.name||''
      )
      :r.summary||r.notes||r.body||r.message||
        r.provider||r.description||'';

  const status=(r:Row)=>
    r.published!==undefined
      ?r.published?'Published':'Draft'
      :r.active!==undefined
      ?r.active?'Active':'Inactive'
      :(r.payment_review
        ?r.status+' · Review required'
        :r.status
      )||r.role||(
        r.visible!==undefined
          ?r.visible?'Visible':'Hidden'
          :''
      );

  return <>

    <div className="page-heading-row" hidden={!!editing&&!modal}>
      <h1>
        {kind==='addons'
          ?'Add-ons'
          :kind[0].toUpperCase()+kind.slice(1)}
      </h1>

      {canCreate&&
        <UIButton
          className="button primary"
          onClick={()=>{
            startEdit(scopedProductId?{product_id:scopedProductId}:{});
            setAudience('all');
            setEditorTab(kind==='pages'?'Content':'General');
          }}
        >
          {kind==='notifications'
            ?'Create notification'
            :'Add '+labels[kind]}
        </UIButton>
      }
    </div>

    {editing&&
      <EditorFrame modal={modal} dialogRef={modalRef} close={()=>{if(!busy)setEditing(null);}}>
      <form
        hidden={embedded}
        key={editing.id||editing.slug||'new'}
        className={"panel form-stack admin-form "+((catalog||kind==='coupons'||kind==='pages')?"catalog-editor "+kind:"")}
        noValidate
        onSubmit={async e=>{
          e.preventDefault();

          const form=e.currentTarget;

          // Prevent saving while overview images are loading.
          if(
            form.querySelector(
              '[data-overview-uploading="true"]'
            )
          ){
            toast.error(
              'Wait for the overview image to finish loading.'
            );
            return;
          }

          const invalid=Array.from(form.elements).find(
            el=>(
              el instanceof HTMLInputElement||
              el instanceof HTMLSelectElement||
              el instanceof HTMLTextAreaElement
            )&&!el.validity.valid
          ) as HTMLInputElement|
            HTMLSelectElement|
            HTMLTextAreaElement|
            undefined;

          if(invalid){
            const section=invalid.closest<HTMLElement>(
              '[data-editor-tab]'
            );

            if(section?.dataset.editorTab){
              setEditorTab(section.dataset.editorTab);
            }

            requestAnimationFrame(
              ()=>invalid.reportValidity()
            );

            return;
          }

          const f=new FormData(form);

          setBusy(true);

          try{
            const r=await adminSave(
              labels[kind]==='add-on'
                ?'addon'
                :labels[kind],
              f
            );

            if(r.error){
              toast.error(r.error);
            }else{
              toast.success(r.message);
              setEditing(null);
              router.refresh();
            }
          }finally{
            setBusy(false);
          }
        }}
      >

<div className="af-heading">        <h2>
          {editing.id||editing.slug?'Edit':'Create'} {labels[kind]}
        </h2>        <div className="form-actions">

          <UIButton
            type="button"
            className="button secondary"
            onClick={()=>setEditing(null)}
            disabled={busy}
          >
            Cancel
          </UIButton>

          <UIButton
            className="button primary"
            disabled={busy}
          >
            {busy
              ?<Loader label="Saving"/>
              :kind==='notifications'
              ?'Send notification'
              :'Save'
            }
          </UIButton>

        </div></div>

        <UIInput
          type="hidden"
          name="id"
          value={kind==='pages'?editing.slug||'':editing.id||''}
        />

        {kind==='categories'&&<>
          {field('name','Name','text',undefined,true)}
          {field('slug','Slug','text',undefined,true)}
          {area('description','Description')}
          {field('position','Position','number',editing.position??0)}
        </>}

        {kind==='products'&&<>

          <EditorTabs tabs={["General","Content","Pricing","Media","Navigation","SEO",...(editing.id?["Releases","Add-ons"]:[])]} value={editorTab} onChange={setEditorTab}/><div className="catalog-product-grid af-tab-grid">
            <div className="catalog-editor-column">
              <section className="catalog-editor-card" data-editor-tab="General" hidden={editorTab!=="General"}><h3>General information</h3>
                {field('title','Product title','text',undefined,true)}
                {field('slug','Slug','text',undefined,true)}
                {field('summary','Short description')}
                {field('demo_url','Live demo URL','url')}{field('docs_url','Documentation URL','url')}
              </section>
              <section className="catalog-editor-card" data-editor-tab="Content" hidden={editorTab!=="Content"}><h3>Description</h3><RichEditor initial={editing.description_json} legacy={editing.description||''}/>{area('requirements','Requirements')}</section>
              <section className="catalog-editor-card" data-editor-tab="Navigation" hidden={editorTab!=="Navigation"}><h3>Navigation links</h3><NavigationLinksEditor initial={editing.navigation_links}/></section>
              <section className="catalog-editor-card" data-editor-tab="SEO" hidden={editorTab!=="SEO"}><h3>SEO settings</h3>{field('seo_title','SEO title')}{field('seo_description','SEO description')}<AssetUpload bucket="product-images" name="social_image_url" label="Social preview image (optional)" initial={editing.social_image_url||''}/>{check('seo_index','Allow search indexing',true)}</section>
            </div>
            <div className="catalog-editor-column">
              <section className="catalog-editor-card" data-editor-tab="General" hidden={editorTab!=="General"}><h3>Publishing</h3>{check('published','Published')}{check('featured','Featured')}</section>
              <section className="catalog-editor-card" data-editor-tab="Media" hidden={editorTab!=="Media"}><h3>Cover image</h3><AssetUpload bucket="product-covers" name="cover_url" label="Cover image" initial={editing.cover_url||''}/></section>
              <section className="catalog-editor-card" data-editor-tab="Pricing" hidden={editorTab!=="Pricing"}><h3>Pricing</h3>{field('price','Price (USD)','number',Number(editing.price_cents??0)/100,true)}{field('license','License','text',editing.license??'Standard')}</section>
              <section className="catalog-editor-card" data-editor-tab="General" hidden={editorTab!=="General"}><h3>Organization</h3>{select('category_id','Category',categories)}</section>
              <section className="catalog-editor-card" data-editor-tab="Pricing" hidden={editorTab!=="Pricing"}><h3>Payment mapping</h3>{field('paddle_price_id','Paddle price ID')}{field('whop_plan_id','Whop variant ID')}</section>
              <section className="catalog-editor-card" data-editor-tab="General" hidden={editorTab!=="General"}><h3>Discord integration</h3><ProductDiscordRole key={editing.id||"new"} productId={editing.id} settings={discordSettings}/></section>

            </div>
          </div>
        </>}

        {kind==='releases'&&<>

          {editing.id?
            <p className="muted">
              {nameFor(editing.product_id)} | v{editing.version}
            </p>
            :
            <>
              {scopedProductId?<UIInput type="hidden" name="product_id" value={scopedProductId}/>:select('product_id','Product',products)}
              {field('version','Version','text',undefined,true)}

              <AssetUpload
                bucket="product-downloads"
                name="file_path"
                label="Release ZIP"
                privateFile
              />
            </>
          }

          <RichEditor initial={editing.notes_json} legacy={editing.notes||''} fieldName="notes" label="Release notes"/>

        </>}

        {kind==='addons'&&<>
          {scopedProductId?<UIInput type="hidden" name="product_id" value={scopedProductId}/>:select('product_id','Base product',products)}
          {field('title','Name','text',undefined,true)}
          {field('price','Price (USD)','number',Number(editing.price_cents??0)/100,true)}
          {field('version','Version','text',undefined,true)}
          <RichEditor initial={editing.description_json} legacy={editing.description||''}/>
          <AssetUpload bucket="product-downloads" name="file_path" label="Add-on ZIP" initial={editing.file_path||''} privateFile/>
          {check('published','Published',false)}
        </>}

        {kind==='notifications'&&<>

          {field('title','Title','text',undefined,true)}
          {area('message','Message',2000)}

          <label>
            Recipients

            <AdminSelect
              name="audience"
              value={audience}
              onChange={e=>setAudience(e.target.value)}
            >
              <option value="all">
                All customers
              </option>

              <option value="owners">
                Product owners
              </option>

              <option value="user">
                Specific customer
              </option>

            </AdminSelect>
          </label>

          {audience==='owners'
            ?select('target','Product',products)
            :audience==='user'
            ?select('target','Customer',customers)
            :null
          }

          {field('link','Destination path')}

        </>}

        {kind==='pages'&&<><EditorTabs tabs={['Content','Publishing','SEO']} value={editorTab} onChange={setEditorTab}/><div className="content-columns af-tab-grid"><div className="content-column"><section className="content-card" data-editor-tab="Content" hidden={editorTab!=="Content"}><h3>Page information</h3>
          {field('title','Page title','text',undefined,true)}
          <label>URL slug<UIInput name="slug" value={slug} onChange={e=>{setSlugEdited(true);setSlug(e.target.value)}} required readOnly={!!editing.slug} pattern="[a-z0-9]+(-[a-z0-9]+)*" /></label></section><section className="content-card" data-editor-tab="Content" hidden={editorTab!=="Content"}>
          <RichEditor initial={editing.body_json} legacy={editing.body||''} fieldName="body" label="Content" /></section></div><div className="content-column"><section className="content-card" data-editor-tab="Publishing" hidden={editorTab!=="Publishing"}><h3>Publishing</h3>{check('published','Published')}{editing.slug&&editing.published&&<Link href={'/'+editing.slug} className="button secondary">View page</Link>}</section><section className="content-card" data-editor-tab="SEO" hidden={editorTab!=="SEO"}><h3>SEO settings</h3>
            {field('seo_title','SEO title')}{area('seo_description','SEO description',320)}{check('seo_index','Allow search engine indexing',true)}</section></div></div></>}

        {kind==='reviews'&&<>

          <p>{editing.body}</p>

          {area('team_reply','Embernix team reply',2000)}
          {check('visible','Visible')}

        </>}

        {kind==='coupons'&&<>

          <label>Coupon code<div className="catalog-tools"><UIInput name="code" defaultValue={editing.code||''} required/><UIButton type="button" className="button secondary" onClick={e=>{const input=e.currentTarget.form?.elements.namedItem('code') as HTMLInputElement|null;if(input)input.value='SAVE-'+crypto.randomUUID().slice(0,8).toUpperCase()}}>Generate</UIButton></div></label>

          {field(
            'percent_off',
            'Percentage discount',
            'number',
            editing.percent_off??10,
            true
          )}

          {field('whop_promo_id','Whop promo ID (optional)')}
          {check('active','Active',true)}

          <p className="muted">
            Applies to all products. A paid product cannot be
            claimed for free using a coupon through checkout.
          </p>

        </>}



      </form>
      {embedded&&<div className="panel form-stack admin-form catalog-editor"><div className="af-heading"><h2>Edit {editing.title}</h2><UIButton type="button" className="button secondary" onClick={()=>setEditing(null)}>Close</UIButton></div><EditorTabs tabs={["General","Content","Pricing","Media","Navigation","SEO","Releases","Add-ons"]} value={editorTab} onChange={setEditorTab}/><AdminEditor key={editing.id+editorTab} kind={editorTab==='Releases'?'releases':'addons'} rows={(editorTab==='Releases'?releaseRows:addonRows).filter(r=>r.product_id===editing.id)} categories={categories} products={products} scopedProductId={editing.id}/></div>}
      </EditorFrame>
    }

    {kind==='pages'?(!editing&&<div className="panel catalog-table"><div className="catalog-tools"><UISearchField className="catalog-search"><Search aria-hidden="true" size={17}/><UIInput aria-label="Search pages" placeholder="Search pages" value={query} onChange={e=>setQuery(e.target.value)}/></UISearchField><div className="catalog-segments">{["all","published","draft"].map(v=><UIButton key={v} className={publication===v?"active":""} onClick={()=>setPublication(v)}>{v[0].toUpperCase()+v.slice(1)}</UIButton>)}</div></div>{bulk.toolbar}<table><thead><tr>{bulk.header}{["Page","Slug","Updated","Status","Actions"].map(v=><th key={v}>{v}</th>)}</tr></thead><tbody>{filtered.filter(r=>publication==="all"||(publication==="published"?r.published:!r.published)).map(r=><tr key={r.slug}>{bulk.cell(r.slug)}<td>{r.title}</td><td>/{r.slug}</td><td>{date(r.updated_at)}</td><td className={r.published?"catalog-positive":""}>{r.published?"Published":"Draft"}</td><td><div className="catalog-actions">{r.published&&<Link href={"/"+r.slug} aria-label="View"><ExternalLink size={17}/></Link>}<UIButton aria-label="Edit" onClick={()=>startEdit(r)}><Pencil size={17}/></UIButton><UIButton className="danger" aria-label="Delete" onClick={()=>setConfirmRemove(r)}><Trash2 size={17}/></UIButton></div></td></tr>)}</tbody></table></div>):catalog?(!editing||modal)&&<div className="panel catalog-table">
      <div className="catalog-tools"><UISearchField className="catalog-search"><Search aria-hidden="true" size={17}/><UIInput aria-label={'Search '+kind} placeholder={'Search '+kind} value={query} onChange={e=>{setQuery(e.target.value);setPage(1);}}/></UISearchField>
      {kind==='products'&&<div className="catalog-segments">{['all','published','draft'].map(v=><UIButton key={v} type="button" aria-pressed={publication===v} className={publication===v?'active':''} onClick={()=>{setPublication(v);setPage(1);}}>{v[0].toUpperCase()+v.slice(1)}</UIButton>)}</div>}
      {!scopedProductId&&['releases','addons'].includes(kind)&&<AdminSelect aria-label="Filter by product" value={productFilter} onChange={e=>{setProductFilter(e.target.value);setPage(1);}}><option value="">All products</option>{products.map(p=><option key={p.id} value={p.id}>{p.title}</option>)}</AdminSelect>}</div>
      {bulk.toolbar}<table><thead><tr>{bulk.header}{(kind==='products'?['Product','Category','Price','Status','Actions']:kind==='categories'?['Category','Slug','Products','Actions']:kind==='releases'?['Product / Version','Released','Status','Actions']:['Add-on','Version','Price','Status','Actions']).map(h=><th key={h}>{h}</th>)}</tr></thead><tbody>
      {visible.map(r=><tr key={r.id||r.product_id+':'+r.addon_id}>{bulk.cell(r.id)}
      {kind==='products'?<><td>{r.title}</td><td>{categoryName(r.category_id)}</td><td>{money(r.price_cents)}</td><td className={r.published?'catalog-positive':'muted'}>{r.published?'Published':'Draft'}</td></>:kind==='categories'?<><td><span className="catalog-name"><Folder size={17}/>{r.name}</span></td><td>{r.slug}</td><td>{products.filter(p=>p.category_id===r.id).length}</td></>:kind==='releases'?<><td>{nameFor(r.product_id)} · {r.version}</td><td>{date(r.created_at)}</td><td className={latest(r)?'catalog-positive':'muted'}>{latest(r)?'Latest':'Previous'}</td></>:<><td>{r.title}</td><td>{r.version}</td><td>{money(r.price_cents)}</td><td>{r.published?'Published':'Draft'}</td></>}
      <td><div className="catalog-actions">{kind==='products'&&r.published&&<Link title="View product" aria-label="View product" href={'/products/'+(categories.find(c=>c.id===r.category_id)?.slug||'')+'/'+r.slug}><ExternalLink size={17}/></Link>}{kind==='categories'&&<Link title="View category" aria-label="View category" href={'/products/'+r.slug}><ExternalLink size={17}/></Link>}{canEdit&&<UIButton type="button" title="Edit" aria-label="Edit" onClick={()=>startEdit(r)}><Pencil size={17}/></UIButton>}{canRemove&&<UIButton type="button" className="danger" title={kind==='products'?'Unpublish':'Remove'} aria-label={kind==='products'?'Unpublish':'Remove'} onClick={()=>['products','addons'].includes(kind)?setConfirmRemove(r):bulk.one(r.id)}><Trash2 size={17}/></UIButton>}{['products','addons'].includes(kind)&&<UIButton type="button" className="danger" title="Delete permanently" aria-label="Delete permanently" onClick={()=>bulk.one(r.id)}>Delete</UIButton>}</div></td></tr>)}
      </tbody></table>{!visible.length&&<div className="empty">No records found.</div>}{pageCount>1&&<div className="pagination"><UIButton className="button secondary" disabled={current===1} onClick={()=>setPage(current-1)}>Previous</UIButton><span>Page {current} of {pageCount}</span><UIButton className="button secondary" disabled={current===pageCount} onClick={()=>setPage(current+1)}>Next</UIButton></div>}</div>:<div className="panel table-wrap">

      <div className="admin-table-tools">

        <UIInput
          aria-label="Search records"
          placeholder={'Search '+kind}
          value={query}
          onChange={e=>{
            setQuery(e.target.value);
            setPage(1);
          }}
        />

        <span className="muted">
          {filtered.length} records
        </span>

      </div>

      {bulk.toolbar}<table>

        <thead>
          <tr>{bulk.header}
            <th>
              {kind==='customers'
                ?'Username'
                :'Name / reference'}
            </th>

            <th>{kind==='pages'?'Last updated':'Details'}</th>
            <th>Status</th>

            {(canEdit||canRemove||kind==='orders')&&
              <th>Actions</th>
            }

          </tr>
        </thead>

        <tbody>

          {visible.map((r,i)=>
            <tr
              key={
                r.id||
                r.slug||
                r.product_id+':'+r.addon_id||
                i
              }
            >

              {bulk.cell(kind==='pages'?r.slug:r.id)}<td>{recordName(r)}{kind==='pages'&&<div className="muted cms-slug">/{r.slug}</div>}</td>

              <td className="table-description">
                {kind==='pages'?(r.updated_at?new Date(r.updated_at).toISOString().slice(0,10):'—'):recordDetails(r)}
              </td>

              <td>{kind==='pages'?<span className={'cms-status '+(r.published?'published':'draft')}>{status(r)}</span>:status(r)}</td>

              {(canEdit||canRemove||kind==='orders')&&
                <td>
                  <div className="table-actions">

                    {canEdit&&
                      <UIButton
                        className="text-link"
                        onClick={()=>{
                          startEdit(r);
                        }}
                      >
                        Edit
                      </UIButton>
                    }

                    {kind==='pages'&&r.published&&<Link className="text-link" href={'/'+r.slug} target="_blank" rel="noopener">View</Link>}
{canRemove&&
                      <UIButton
                        className="text-link muted"
                        onClick={()=>setConfirmRemove(r)}
                      >
                        {kind==='products'
                          ?'Unpublish'
                          :kind==='coupons'
                          ?'Deactivate'
                          :kind==='pages'?'Delete':'Remove'
                        }
                      </UIButton>
                    }

                    {kind==='coupons'&&<UIButton className="text-link admin-bulk-danger" type="button" onClick={()=>bulk.one(r.id)}>Delete</UIButton>}
                    {kind==='orders'&&
                      <Link
                        className="text-link"
                        href={'/admin/orders/'+r.id}
                      >
                        View
                      </Link>
                    }

                  </div>
                </td>
              }

            </tr>
          )}

        </tbody>

      </table>

      {!visible.length&&
        <div className="empty">
          No records found.
        </div>
      }

      {pageCount>1&&
        <div className="pagination">

          <UIButton
            className="button secondary"
            disabled={current===1}
            onClick={()=>setPage(current-1)}
          >
            Previous
          </UIButton>

          <span>
            Page {current} of {pageCount}
          </span>

          <UIButton
            className="button secondary"
            disabled={current===pageCount}
            onClick={()=>setPage(current+1)}
          >
            Next
          </UIButton>

        </div>
      }

    </div>

    }
    {bulk.confirmation}
    {confirmRemove&&
      <RemoveDialog
        kind={kind}
        onCancel={()=>setConfirmRemove(null)}
        onConfirm={async()=>{
          await remove(confirmRemove);
          setConfirmRemove(null);
        }}
      />
    }

  </>
}

function EditorFrame({modal,dialogRef,close,children}:{modal:boolean;dialogRef:React.RefObject<HTMLDialogElement|null>;close:()=>void;children:React.ReactNode}){return modal?<UIDialog ref={dialogRef} className="catalog-modal" onCancel={e=>{e.preventDefault();close();}}>{children}</UIDialog>:<>{children}</>;}

function RemoveDialog({
  kind,
  onCancel,
  onConfirm
}:{
  kind:string;
  onCancel:()=>void;
  onConfirm:()=>Promise<void>
}){

  const ref=useRef<HTMLDialogElement>(null);

  const [pending,setPending]=useState(false);

  useEffect(()=>{
    ref.current?.showModal();
  },[]);

  const title=
    kind==='products'
      ?'Unpublish product'
      :kind==='coupons'
      ?'Deactivate coupon'
      :kind==='categories'
      ?'Delete category'
      :kind==='pages'?'Delete page':kind==='releases'?'Delete release':'Remove add-on';

  const description=
    kind==='products'
      ?'Existing purchases will remain accessible.'
      :kind==='coupons'
      ?'Customers will no longer be able to apply this coupon.'
      :kind==='categories'
      ?'Categories containing products cannot be deleted.'
      :kind==='pages'?'This page and its content will be permanently deleted.':kind==='releases'?'This release will no longer be downloadable. Customer ownership and stored files will remain.':'Remove this add-on from sale? Its record and stored files will be retained.';

  return (
    <UIDialog
      ref={ref}
      className="confirm-dialog"
      onCancel={e=>{
        e.preventDefault();
        if(!pending)onCancel();
      }}
      aria-labelledby="confirm-title"
    >

      <h2 id="confirm-title">
        {title}?
      </h2>

      <p className="muted">
        {description}
      </p>

      <div className="form-actions">

        <UIButton
          type="button"
          className="button secondary"
          autoFocus
          disabled={pending}
          onClick={onCancel}
        >
          Cancel
        </UIButton>

        <UIButton
          type="button"
          className="button danger"
          disabled={pending}
          onClick={async()=>{
            setPending(true);

            try{
              await onConfirm();
            }finally{
              setPending(false);
            }
          }}
        >
          {pending?(kind==='products'?'Unpublishing…':kind==='coupons'?'Deactivating…':kind==='addons'?'Removing…':'Deleting…'):title}
        </UIButton>

      </div>

    </UIDialog>
  )
}
