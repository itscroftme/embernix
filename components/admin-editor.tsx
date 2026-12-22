'use client';

import {useState,useEffect,useRef} from 'react';
import {adminSave,adminRemove} from '@/lib/actions';
import {toast} from 'sonner';
import {AssetUpload} from './asset-upload';
import {RichEditor} from './rich-editor';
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
  customers=[]
}:{
  kind:string;
  rows:Row[];
  categories:Row[];
  products:Row[];
  customers?:Row[]
}){

  const [editing,setEditing]=useState<Row|null>(null),
    [query,setQuery]=useState(''),
    [page,setPage]=useState(1),
    [audience,setAudience]=useState('all'),
    [busy,setBusy]=useState(false),
    [editorTab,setEditorTab]=useState('General'),
    [confirmRemove,setConfirmRemove]=useState<Row|null>(null);

  const router=useRouter();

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
      <input
        name={name}
        type={type}
        defaultValue={value??editing?.[name]??''}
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
      <input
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
      <select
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
      </select>
    </label>;

  const canCreate=![
    'orders','customers','reviews'
  ].includes(kind);

  const canEdit=[
    'products','categories','pages',
    'reviews','releases','coupons'
  ].includes(kind);

  const canRemove=[
    'products','categories','coupons','addons'
  ].includes(kind);

  const filtered=rows.filter(r=>[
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
    kind==='addons'?nameFor(r.addon_id):''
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

  const remove=async(r:Row)=>{
    const res=await adminRemove(
      kind,
      kind==='addons'?r.product_id:r.id,
      kind==='addons'?r.addon_id:undefined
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
      ?nameFor(r.addon_id)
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

    <div className="page-heading-row">
      <h1>
        {kind==='addons'
          ?'Add-ons'
          :kind[0].toUpperCase()+kind.slice(1)}
      </h1>

      {canCreate&&
        <button
          className="button primary"
          onClick={()=>{
            setEditing({});
            setAudience('all');
            setEditorTab('General');
          }}
        >
          {kind==='notifications'
            ?'Create notification'
            :'Add '+labels[kind]}
        </button>
      }
    </div>

    {editing&&
      <form
        key={editing.id||editing.slug||'new'}
        className="panel form-stack admin-form"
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

        <h2>
          {editing.id||editing.slug?'Edit':'Create'} {labels[kind]}
        </h2>

        <input
          type="hidden"
          name="id"
          value={editing.id||''}
        />

        {kind==='categories'&&<>
          {field('name','Name','text',undefined,true)}
          {field('slug','Slug','text',undefined,true)}
          {area('description','Description')}
          {field('position','Position','number',editing.position??0)}
        </>}

        {kind==='products'&&<>

          <nav
            className="editor-tabs"
            aria-label="Product editor sections"
          >
            {[
              'General',
              'Content',
              'Releases',
              'Add-ons',
              'SEO'
            ].map(tab=>
              <button
                type="button"
                key={tab}
                className={editorTab===tab?'active':''}
                aria-pressed={editorTab===tab}
                onClick={()=>setEditorTab(tab)}
              >
                {tab}
              </button>
            )}
          </nav>

          <div
            data-editor-tab="General"
            hidden={editorTab!=='General'}
            className="editor-tab-body"
          >

            <div className="product-editor-grid">

              <div className="editor-tab-body">
                {field('title','Product title','text',undefined,true)}
                {field('slug','Slug','text',undefined,true)}
                {select('category_id','Category',categories)}
                {field('summary','Short description')}
                {field('license','License','text',editing.license??'Standard')}
                {field('demo_url','Live demo URL','url')}
                {field('docs_url','Documentation URL','url')}
              </div>

              <div className="editor-tab-body editor-side">

                <AssetUpload
                  bucket="product-covers"
                  name="cover_url"
                  label="Cover image"
                  initial={editing.cover_url||''}
                />

                {field(
                  'price',
                  'Price (USD)',
                  'number',
                  Number(editing.price_cents??0)/100,
                  true
                )}

                {check('featured','Featured')}
                {check('published','Published')}

              </div>
            </div>

            <h3>Payment mapping</h3>

            <div className="form-grid">
              {field('paddle_price_id','Paddle price ID')}
              {field('whop_plan_id','Whop variant ID')}
            </div>

          </div>

          <div
            data-editor-tab="Content"
            hidden={editorTab!=='Content'}
            className="editor-tab-body"
          >

            <RichEditor
              initial={editing.description_json}
              legacy={editing.description||''}
            />

            {area('requirements','Requirements')}

          </div>

          <div
            data-editor-tab="Releases"
            hidden={editorTab!=='Releases'}
            className="editor-tab-body"
          >

            <p className="muted">
              Save the product before managing its downloadable releases.
            </p>

            <Link
              className="text-link"
              href="/admin/releases"
            >
              Manage releases
            </Link>

          </div>

          <div
            data-editor-tab="Add-ons"
            hidden={editorTab!=='Add-ons'}
            className="editor-tab-body"
          >

            <p className="muted">
              Save the product before managing its add-on relationships.
            </p>

            <Link
              className="text-link"
              href="/admin/addons"
            >
              Manage add-ons
            </Link>

          </div>

          <div
            data-editor-tab="SEO"
            hidden={editorTab!=='SEO'}
            className="editor-tab-body"
          >

            {field('seo_title','SEO title')}
            {field('seo_description','SEO description')}

            <AssetUpload
              bucket="product-images"
              name="social_image_url"
              label="Social preview image (optional)"
              initial={editing.social_image_url||''}
            />

            {check('seo_index','Allow search indexing',true)}

          </div>

        </>}

        {kind==='releases'&&<>

          {editing.id?
            <p className="muted">
              {nameFor(editing.product_id)} | v{editing.version}
            </p>
            :
            <>
              {select('product_id','Product',products)}
              {field('version','Version','text',undefined,true)}

              <AssetUpload
                bucket="product-downloads"
                name="file_path"
                label="Release ZIP"
                privateFile
              />
            </>
          }

          {area('notes','Release notes')}

        </>}

        {kind==='addons'&&<>
          {select('product_id','Base product',products)}
          {select('addon_id','Add-on',products)}
        </>}

        {kind==='notifications'&&<>

          {field('title','Title','text',undefined,true)}
          {area('message','Message',2000)}

          <label>
            Recipients

            <select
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

            </select>
          </label>

          {audience==='owners'
            ?select('target','Product',products)
            :audience==='user'
            ?select('target','Customer',customers)
            :null
          }

          {field('link','Destination path')}

        </>}

        {kind==='pages'&&<>
          {field('slug','Slug','text',undefined,true)}
          {field('title','Title','text',undefined,true)}
          {area('body','Content')}
          {check('published','Published')}
        </>}

        {kind==='reviews'&&<>

          <p>{editing.body}</p>

          {area('team_reply','Embernix team reply',2000)}
          {check('visible','Visible')}

        </>}

        {kind==='coupons'&&<>

          {field('code','Coupon code','text',undefined,true)}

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

        <div className="form-actions">

          <button
            type="button"
            className="button secondary"
            onClick={()=>setEditing(null)}
            disabled={busy}
          >
            Cancel
          </button>

          <button
            className="button primary"
            disabled={busy}
          >
            {busy
              ?'Saving…'
              :kind==='notifications'
              ?'Send notification'
              :'Save'
            }
          </button>

        </div>

      </form>
    }

    <div className="panel table-wrap">

      <div className="admin-table-tools">

        <input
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

      <table>

        <thead>
          <tr>
            <th>
              {kind==='customers'
                ?'Username'
                :'Name / reference'}
            </th>

            <th>Details</th>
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

              <td>{recordName(r)}</td>

              <td className="table-description">
                {recordDetails(r)}
              </td>

              <td>{status(r)}</td>

              {(canEdit||canRemove||kind==='orders')&&
                <td>
                  <div className="table-actions">

                    {canEdit&&
                      <button
                        className="text-link"
                        onClick={()=>{
                          setEditing(r);
                          setEditorTab('General');
                        }}
                      >
                        Edit
                      </button>
                    }

                    {canRemove&&
                      <button
                        className="text-link muted"
                        onClick={()=>setConfirmRemove(r)}
                      >
                        {kind==='products'
                          ?'Unpublish'
                          :kind==='coupons'
                          ?'Deactivate'
                          :'Remove'
                        }
                      </button>
                    }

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

          <button
            className="button secondary"
            disabled={current===1}
            onClick={()=>setPage(current-1)}
          >
            Previous
          </button>

          <span>
            Page {current} of {pageCount}
          </span>

          <button
            className="button secondary"
            disabled={current===pageCount}
            onClick={()=>setPage(current+1)}
          >
            Next
          </button>

        </div>
      }

    </div>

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
      :'Remove add-on';

  const description=
    kind==='products'
      ?'Existing purchases will remain accessible.'
      :kind==='coupons'
      ?'Customers will no longer be able to apply this coupon.'
      :kind==='categories'
      ?'Categories containing products cannot be deleted.'
      :'Remove this product relationship?';

  return (
    <dialog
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

        <button
          type="button"
          className="button secondary"
          autoFocus
          disabled={pending}
          onClick={onCancel}
        >
          Cancel
        </button>

        <button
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
          {pending?'Please wait…':title}
        </button>

      </div>

    </dialog>
  )
}