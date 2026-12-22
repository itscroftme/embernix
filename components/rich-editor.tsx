'use client';

import {useEditor,EditorContent} from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Image from '@tiptap/extension-image';
import {
  Bold,Italic,Underline,Strikethrough,Heading2,
  List,ListOrdered,Quote,Code,Link as LinkIcon,
  Image as ImageIcon,Undo,Redo,Upload
} from 'lucide-react';
import {useRef,useState} from 'react';
import {createBrowserClient} from '@supabase/ssr';
import {toast} from 'sonner';
import {
  legacyToRich,
  normalizeRichContent,
  safeContentUrl
} from '@/lib/rich-content';

export function RichEditor({
  initial,
  legacy
}:{
  initial?:unknown;
  legacy:string;
}){

  const [initialDoc]=useState(()=>{
    try{
      return initial
        ?normalizeRichContent(initial)
        :legacyToRich(legacy);
    }catch{
      return legacyToRich(legacy);
    }
  });

  const [json,setJson]=useState(JSON.stringify(initialDoc));
  const [mode,setMode]=useState<'link'|'image'|null>(null);
  const [url,setUrl]=useState('');
  const [busy,setBusy]=useState(false);

  const fileInput=useRef<HTMLInputElement>(null);

  const editor=useEditor({
    extensions:[
      StarterKit.configure({
        link:{
          openOnClick:false,
          autolink:false
        }
      }),
      Image.configure({
        allowBase64:false
      })
    ],
    content:initialDoc,
    immediatelyRender:false,
    shouldRerenderOnTransaction:true,
    onUpdate:({editor})=>{
      setJson(JSON.stringify(editor.getJSON()));
    }
  });

  const insertImage=(src:string,description:string='')=>{
    if(!editor||editor.isDestroyed){
      throw new Error('Editor is not ready.');
    }

    const $from=editor.state.selection.$from;

    const pos=$from.depth>0
      ?$from.after(1)
      :$from.pos;

    const inserted=editor.chain().focus()
      .insertContentAt(pos,{
        type:'image',
        attrs:{
          src,
          alt:description
        }
      }).run();

    if(!inserted){
      throw new Error('Unable to insert image.');
    }

    setJson(JSON.stringify(editor.getJSON()));
  };

  const verifyImage=(src:string)=>
    new Promise<void>((resolve,reject)=>{
      const image=new window.Image();

      const timer=window.setTimeout(()=>{
        image.onload=null;
        image.onerror=null;
        reject(new Error('Image did not load. Check the URL.'));
      },10000);

      image.onload=()=>{
        clearTimeout(timer);
        resolve();
      };

      image.onerror=()=>{
        clearTimeout(timer);
        reject(new Error('Use a direct, accessible image URL.'));
      };

      image.src=src;
    });

  const apply=async()=>{
    if(!editor||!mode||busy)return;

    const target=safeContentUrl(
      url.trim(),
      mode==='image'
    );

    if(!target){
      toast.error('Enter a valid URL.');
      return;
    }

    if(mode==='image'){
      setBusy(true);

      try{
        await verifyImage(target);
        insertImage(target);
        toast.success('Image inserted');
      }catch(e){
        toast.error(
          e instanceof Error
            ?e.message
            :'Unable to insert image.'
        );
        return;
      }finally{
        setBusy(false);
      }
    }else{
      editor.chain().focus()
        .extendMarkRange('link')
        .setLink({href:target})
        .run();
    }

    setMode(null);
    setUrl('');
  };

  const upload=async(file:File)=>{
    if(!editor||busy)return;

    if(
      !['image/png','image/jpeg','image/webp','image/gif']
        .includes(file.type)||
      file.size>10*1024*1024
    ){
      toast.error('Choose a supported image under 10 MB.');
      return;
    }

    setBusy(true);

    try{
      const s=createBrowserClient(
        process.env.NEXT_PUBLIC_SUPABASE_URL!,
        process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!
      );

      const path=crypto.randomUUID()+'/'+
        file.name.replace(/[^a-zA-Z0-9._-]/g,'_');

      const {error}=await s.storage
        .from('product-images')
        .upload(path,file,{
          contentType:file.type,
          upsert:false
        });

      if(error){
        throw new Error(error.message);
      }

      const src=s.storage
        .from('product-images')
        .getPublicUrl(path).data.publicUrl;

      await verifyImage(src);

      insertImage(src,file.name);

      setMode(null);
      setUrl('');

      toast.success('Image inserted. Save the product.');

    }catch(e){
      toast.error(
        e instanceof Error
          ?e.message
          :'Image upload failed.'
      );
    }finally{
      setBusy(false);
    }
  };

  const tools=editor?[
    {
      Icon:Bold,
      title:'Bold',
      active:editor.isActive('bold'),
      run:()=>editor.chain().focus().toggleBold().run()
    },
    {
      Icon:Italic,
      title:'Italic',
      active:editor.isActive('italic'),
      run:()=>editor.chain().focus().toggleItalic().run()
    },
    {
      Icon:Underline,
      title:'Underline',
      active:editor.isActive('underline'),
      run:()=>editor.chain().focus().toggleUnderline().run()
    },
    {
      Icon:Strikethrough,
      title:'Strikethrough',
      active:editor.isActive('strike'),
      run:()=>editor.chain().focus().toggleStrike().run()
    },
    {
      Icon:Heading2,
      title:'Heading',
      active:editor.isActive('heading'),
      run:()=>editor.chain().focus().toggleHeading({level:2}).run()
    },
    {
      Icon:List,
      title:'Bullet list',
      active:editor.isActive('bulletList'),
      run:()=>editor.chain().focus().toggleBulletList().run()
    },
    {
      Icon:ListOrdered,
      title:'Numbered list',
      active:editor.isActive('orderedList'),
      run:()=>editor.chain().focus().toggleOrderedList().run()
    },
    {
      Icon:Quote,
      title:'Quote',
      active:editor.isActive('blockquote'),
      run:()=>editor.chain().focus().toggleBlockquote().run()
    },
    {
      Icon:Code,
      title:'Code block',
      active:editor.isActive('codeBlock'),
      run:()=>editor.chain().focus().toggleCodeBlock().run()
    },
    {
      Icon:LinkIcon,
      title:'Insert link',
      active:mode==='link'||editor.isActive('link'),
      run:()=>{
        if(mode==='link'){
          setMode(null);
          setUrl('');
          return;
        }

        setMode('link');
        setUrl(editor.getAttributes('link').href||'');
      }
    },
    {
      Icon:ImageIcon,
      title:'Insert image',
      active:mode==='image',
      run:()=>{
        if(mode==='image'){
          setMode(null);
          setUrl('');
          return;
        }

        setMode('image');
        setUrl('');
      }
    },
    {
      Icon:Undo,
      title:'Undo',
      active:false,
      run:()=>editor.chain().focus().undo().run()
    },
    {
      Icon:Redo,
      title:'Redo',
      active:false,
      run:()=>editor.chain().focus().redo().run()
    }
  ]:[];

  return (
    <div
      className="rich-editor-field"
      data-overview-uploading={busy}
    >

      <span className="field-label">
        Product overview
      </span>

      <input
        type="hidden"
        name="description_json"
        value={json}
      />

      <input
        type="hidden"
        name="description"
        value={editor?editor.getText():legacy}
      />

      <input
        ref={fileInput}
        type="file"
        hidden
        accept="image/png,image/jpeg,image/webp,image/gif"
        onChange={e=>{
          const file=e.target.files?.[0];
          e.target.value='';
          if(file)void upload(file);
        }}
      />

      <div className="rich-editor">

        <div className="editor-toolbar">

          {tools.map(({Icon,title,active,run})=>(
            <button
              type="button"
              aria-label={title}
              title={title}
              aria-pressed={active}
              key={title}
              className={active?'active':''}
              disabled={busy}
              onMouseDown={e=>e.preventDefault()}
              onClick={run}
            >
              <Icon size={18}/>
            </button>
          ))}

        </div>

        {mode==='image'&&(
          <div
            className="editor-insert"
            style={{
              display:'flex',
              alignItems:'center',
              gap:8,
              flexWrap:'wrap'
            }}
          >

            <input
              value={url}
              onChange={e=>setUrl(e.target.value)}
              placeholder="Enter image URL"
              aria-label="Image URL"
              disabled={busy}
              style={{
                flex:'1 1 180px',
                minWidth:0
              }}
              onKeyDown={e=>{
                if(e.key==='Enter'){
                  e.preventDefault();
                  void apply();
                }
              }}
            />

            <button
              type="button"
              className="button primary"
              disabled={busy||!url.trim()}
              onMouseDown={e=>e.preventDefault()}
              onClick={()=>void apply()}
            >
              Insert
            </button>

            <span className="muted">or</span>

            <button
              type="button"
              className="button secondary"
              disabled={busy||!editor}
              onMouseDown={e=>e.preventDefault()}
              onClick={()=>fileInput.current?.click()}
            >
              <Upload size={16}/>
              {busy?'Loading…':'Upload'}
            </button>

          </div>
        )}

        {mode==='link'&&(
          <div
            className="editor-insert"
            onKeyDown={e=>{
              if(
                e.key==='Enter'&&
                e.target instanceof HTMLInputElement
              ){
                e.preventDefault();
                void apply();
              }
            }}
          >

            <input
              value={url}
              onChange={e=>setUrl(e.target.value)}
              placeholder="Link URL"
              aria-label="Link URL"
            />

            <button
              type="button"
              className="button primary"
              disabled={busy||!url.trim()}
              onClick={()=>void apply()}
            >
              Insert
            </button>

            <button
              type="button"
              className="button secondary"
              onClick={()=>{
                setMode(null);
                setUrl('');
              }}
            >
              Cancel
            </button>

            <button
              type="button"
              className="button secondary"
              onClick={()=>{
                editor?.chain().focus().unsetLink().run();
                setMode(null);
                setUrl('');
              }}
            >
              Remove link
            </button>

          </div>
        )}

        <EditorContent
          editor={editor}
          className="rich-content editor-content"
        />

      </div>
    </div>
  );
}