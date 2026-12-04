/* Furniworld shared helpers + data gateway (see DB below). */
const $=(s,o=document)=>o.querySelector(s),$$=(s,o=document)=>[...o.querySelectorAll(s)];
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=n=>'₹'+Number(n||0).toLocaleString('en-IN');
const fdate=d=>new Date(d).toLocaleDateString('en-IN',{day:'2-digit',month:'short',year:'numeric'});
/* ==========================================================================
   DATA LAYER — intentionally empty.
   The old browser-storage (localStorage) database and demo seed data were removed.
   Every read/write in the site goes through these 6 methods, so this is the ONLY place
   where the PHP/MySQL connection has to be attached.

   Collections used by the site:
   products, categories, orders, customers, inquiries, careers, vendors, feedback,
   gallery, projects, services, team, newsletter, content (object), settings (object), cart, user
   ========================================================================== */
const DB=(()=>{
 /* ---------------------------------------------------------------------------------------------
    Data layer. The page asks the PHP API ONCE (api/bootstrap.php, or api/admin-bootstrap.php inside
    the admin panel), keeps the answer in memory, and DB.getData()/getItemById() read from it
    synchronously — so all the existing page code keeps working unchanged.
    Pages and the admin start only after DB.ready (see ui.js / pages.js / fx.js / admin.js).
    --------------------------------------------------------------------------------------------- */
 const ds=(document.body&&document.body.dataset)||{},isAdmin=!!ds.admin,isLogin=ds.admin==='login';
 const base=new URL('../api/',(document.currentScript&&document.currentScript.src)||location.href).href;
 /* the visitor's CART lives in this browser (localStorage) and holds only choices: product id, quantity, options. Never prices: the server prices the order. */
 const CART_KEY='fw_cart_v1';
 const cartRead=()=>{try{const v=JSON.parse(localStorage.getItem(CART_KEY)||'[]');return Array.isArray(v)?v.filter(x=>x&&typeof x==='object'):[]}catch(e){return[]}};
 const cartWrite=v=>{try{localStorage.setItem(CART_KEY,JSON.stringify(v))}catch(e){}};
 let cache={};
 const clone=v=>typeof structuredClone==='function'?structuredClone(v):JSON.parse(JSON.stringify(v));   /* callers may sort/push freely without touching the shared copy */
 const onDom=f=>document.readyState==='loading'?document.addEventListener('DOMContentLoaded',f):f();
 const ready=isLogin?Promise.resolve():fetch(base+(isAdmin?'admin-bootstrap.php':'bootstrap.php'),{credentials:'same-origin',headers:{Accept:'application/json'}})
  .then(r=>{
   if(r.status===401&&isAdmin){location.href='login.php';return new Promise(()=>{})}     /* session ended: back to the login page */
   if(!r.ok)throw new Error('HTTP '+r.status);
   return r.json()})
  .then(j=>{if(!j||j.ok!==true)throw new Error('Unexpected response');cache=j.data||{};api.me=j.me||null})
  .catch(e=>{api.failed=true;console.error('[Furniworld] could not load data:',e);
   onDom(()=>document.body.insertAdjacentHTML('afterbegin','<div role="alert" style="position:relative;z-index:9999;padding:.9rem 1rem;text-align:center;background:#fff3cd;color:#664d03;font:600 14px/1.4 sans-serif">We could not load the latest data. Please refresh the page in a moment.</div>'))});
 const csrf=()=>{const m=document.querySelector('meta[name="csrf-token"]');return m?m.content:''};
 const send=async body=>{
  let r;
  try{r=await fetch(base+'admin-write.php',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json',Accept:'application/json','X-CSRF-Token':csrf()},body:JSON.stringify(body)})}
  catch(e){throw new Error('Could not reach the server. Check your connection and try again.')}
  let j=null;try{j=await r.json()}catch(e){}
  if(r.status===401){location.href='login.php';return new Promise(()=>{})}                 /* signed out meanwhile */
  if(!r.ok||!j||j.ok!==true){const err=new Error((j&&j.error)||('Could not save (error '+r.status+')'));err.field=j&&j.field;err.status=r.status;throw err}
  for(const k in (j.refresh||{}))cache[k]=j.refresh[k];                                    /* swap in the fresh data the server sent back */
  api.warnings=j.warnings||[];
  return j};
 const api={
  ready,failed:false,me:null,
  /* collection (list) or object (content / settings). `f` is the fallback when the collection does not exist. */
  getData(c,f=[]){if(c==='cart'&&!isAdmin)return cartRead();const v=cache[c];return v===undefined?f:clone(v)},
  /* SELECT one row by id (ids are strings everywhere) */
  getItemById(c,id){const l=cache[c];const r=Array.isArray(l)?l.find(x=>String(x.id)===String(id)):undefined;return r===undefined?undefined:clone(r)},
  /* ---- WRITES (admin panel): one request to api/admin-write.php, which validates everything, saves in one transaction,
         and answers with the refreshed data. Each method returns a PROMISE: await it, and catch() to show the message.
         Visitors' CART is kept in this browser and their ORDER goes to api/order.php (Step 5); the other public forms are connected in Step 6. ---- */
  warnings:[],
  addItem(c,item){return isAdmin&&c!=='cart'?send({op:'create',coll:c,data:item}).then(j=>clone(j.item)):item},
  updateItem(c,id,patch){return isAdmin&&c!=='cart'?send({op:'update',coll:c,id:String(id),data:patch}).then(j=>clone(j.item)):null},
  deleteItem(c,id){return isAdmin&&c!=='cart'?send({op:'delete',coll:c,id:String(id)}).then(()=>{}):undefined},
  saveData(c,d){if(c==='cart'&&!isAdmin){cartWrite(d);return d}return isAdmin&&c!=='cart'&&c!=='user'?send({op:'save',coll:c,data:d}).then(()=>clone(cache[c])):d},
  /* Media library: replace one image with another EVERYWHERE it is used. Resolves with how many places changed. */
  replaceImage(oldV,newV){return isAdmin?send({op:'replace_image',coll:'media',data:{old:oldV,new:newV}}).then(j=>j.count||0):Promise.resolve(0)},
  /* Visitors: place the order. We send only WHAT was chosen; the server prices it. Resolves with the server's answer {ok,orderId,total,...};
     rejects with an Error whose .message is safe to show and whose .code is 'changed' | 'stock' | 'invalid' | 'rate' | 'busy' | 'server' | 'network'. */
  placeOrder(payload){return fetch(new URL('order.php',base).href,{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json',Accept:'application/json'},body:JSON.stringify(payload)}).then(
   r=>r.json().catch(()=>({ok:false,error:'The server sent an unreadable answer'})).then(j=>{if(!r.ok||!j.ok){const e=new Error((j.error||'We could not place your order')+(j.detail?'  [local debug: '+j.detail+']':''));e.code=j.code||'server';e.field=j.field;throw e}return j}),
   ()=>{const e=new Error('No connection. Please check your internet and try again');e.code='network';throw e})},
  /* Online payment (UPI / QR): the customer's private payment page. Nothing here can mark an order paid. */
  payFetch(u,o){return fetch(new URL(u,base).href,Object.assign({credentials:'same-origin',headers:{Accept:'application/json'}},o)).then(r=>r.json().catch(()=>({ok:false,error:'The server sent an unreadable answer'})).then(j=>{if(!j.ok){const e=new Error((j.error||'Something went wrong')+(j.detail?'  [local debug: '+j.detail+']':''));e.code=j.code||'server';e.field=j.field;throw e}return j}),()=>{const e=new Error('No connection. Please check your internet and try again');e.code='network';throw e})},
  payConfig(){return api.payFetch('pay.php?cfg=1').then(j=>!!j.online).catch(()=>false)},
  payInfo(t){return api.payFetch('pay.php?t='+encodeURIComponent(t)).then(j=>j.order)},
  payProof(t,txn,file){const fd=new FormData();fd.append('action','proof');fd.append('t',t);fd.append('txn',txn);fd.append('proof',file);return api.payFetch('pay.php',{method:'POST',body:fd}).then(j=>j.order)},
  payCancel(t){const fd=new FormData();fd.append('action','cancel');fd.append('t',t);return api.payFetch('pay.php',{method:'POST',body:fd}).then(j=>j.order)}
 };
 return api;
})();
const Cats={all:()=>DB.getData('categories').slice().sort((a,b)=>(a.order===0||a.order==='0'||+a.order?+a.order:99)-(b.order===0||b.order==='0'||+b.order?+b.order:99)),subs:c=>Array.isArray(c&&c.subcategories)?c.subcategories:[],
 /* hierarchy: a category with parent:'Home Furniture' is a child (room) of Home Furniture */
 isChild:c=>!!(c&&c.parent&&DB.getData('categories').some(x=>x.name===c.parent)),top:()=>Cats.all().filter(c=>!Cats.isChild(c)),kids:n=>Cats.all().filter(c=>c.parent===n),isParent:c=>Cats.kids(c.name).length>0,leaf:()=>Cats.all().filter(c=>!Cats.isParent(c)),names:n=>[n,...Cats.kids(n).map(k=>k.name)],img:(c,e)=>`<img src="${e(c.image)}" alt="${e(c.name)}" loading="lazy" onerror="this.onerror=null;this.src='${e(c.fallback||'assets/images/categories/living-room.svg')}'">`};
const Shop={
 sale:p=>p.discountPrice&&p.discountPrice<p.price?p.discountPrice:p.price,
 pct:p=>Shop.sale(p)<p.price?Math.round((1-Shop.sale(p)/p.price)*100):0,
 active:()=>DB.getData('products').filter(p=>p.status==='Active'),
 /* cart entries: {k:lineKey,id,qty,sel:{option:choice},size:{l,w,h}|null,note} — one line per product + chosen options */
 cart:()=>DB.getData('cart').map(c=>c.k?c:{...c,k:c.id,sel:c.sel||{},size:null,note:''}),
 /* each line carries its own unit prices (base + chosen options) */
 lines(){const ps=DB.getData('products');return Shop.cart().map(c=>{const p=ps.find(p=>p.id===c.id);if(!p)return null;const u=Opts.unit(p,c);return{k:c.k,p,qty:c.qty,sel:c.sel||{},size:c.size||null,note:c.note||'',unitSale:u.sale,unitMrp:u.mrp,opt:Opts.text(p,c)}}).filter(Boolean)},
 totals(lines){const S=DB.getData('settings',{});const sub=lines.reduce((a,l)=>a+l.unitMrp*l.qty,0),tot=lines.reduce((a,l)=>a+l.unitSale*l.qty,0);const ship=!lines.length||tot>=(S.freeShippingAbove||50000)?0:(S.shippingFlat||1500);return{sub,disc:sub-tot,ship,total:tot+ship,tax:Math.round(tot*(S.taxPercent||18)/(100+(S.taxPercent||18)))}},
 /* add a configured product. cfg = {sel,size,note}; with no cfg the default options are used */
 add(id,q=1,cfg){const p=DB.getItemById('products',id);if(!p)return false;const c=Shop.cart(),line={sel:cfg?.sel||Opts.defSel(p),size:cfg?.size||null,note:(cfg?.note||'').trim().slice(0,300)},k=Opts.key(id,line),x=c.find(i=>i.k===k);
  const inCart=c.filter(i=>i.id===id&&i.k!==k).reduce((a,i)=>a+i.qty,0),max=Math.max(0,(p.quantity||0)-inCart);
  if(x)x.qty=Math.min(x.qty+q,max||99);else c.push({k,id,qty:Math.min(q,max||99),...line});DB.saveData('cart',c);UI.cartBadge();return true},
 setQty(k,q){let c=Shop.cart();if(q<=0)c=c.filter(i=>i.k!==k);else{const x=c.find(i=>i.k===k);if(x){const p=DB.getItemById('products',x.id),other=c.filter(i=>i.id===x.id&&i.k!==k).reduce((a,i)=>a+i.qty,0);x.qty=Math.min(q,Math.max(1,(p?.quantity||99)-other))}}DB.saveData('cart',c);UI.cartBadge()}
};
/* ---------- Media API: validation of images chosen by the admin ----------
   Rules: direct file upload only (no URLs), JPG/PNG/WebP/SVG, max 2 MB. */
const Media={
 URL:new URL('../api/admin-upload.php',(document.currentScript&&document.currentScript.src)||location.href).href,
 MAX:2*1024*1024,
 TYPES:['image/jpeg','image/png','image/webp','image/svg+xml'],
 LABEL:'JPG, PNG, WebP or SVG · max 2 MB',
 fmt:b=>b>=1048576?(b/1048576).toFixed(1)+' MB':Math.round(b/1024)+' KB',
 /* validate a File object before reading it */
 check(f){
  if(!f||typeof f.size!=='number')return{ok:false,reason:'No file selected.'};
  const t=(f.type||'').toLowerCase(),named=/\.(jpe?g|png|webp|svg)$/i.test(f.name||''),nm='"'+(f.name||'file')+'"';
  if(!(Media.TYPES.includes(t)||(!t&&named)))return{ok:false,reason:nm+' is not a supported image. Use JPG, PNG, WebP or SVG.'};
  if(f.size===0)return{ok:false,reason:nm+' is empty.'};
  if(f.size>Media.MAX)return{ok:false,reason:nm+' is '+Media.fmt(f.size)+'. Images must be 2 MB or smaller.'};
  return{ok:true}},
 /* an image reference is allowed only if it is an uploaded data: image or one of the site's own assets/ files — or an https://images.unsplash.com photo link — no other web links */
 isAllowedSrc:s=>s==null||s===''||/^data:image\/(jpeg|png|webp|svg\+xml);base64,/i.test(s)||/^assets\/[\w\-\/.]+$/.test(s)||/^https:\/\/images\.unsplash\.com\/[\w\-\/.?=&%]+$/.test(s),
 sanitize:s=>Media.isAllowedSrc(s)?(s||''):'',
 /* Uploads the file to api/admin-upload.php (admin only) and resolves with the stored path, e.g. 'assets/uploads/20261130-ab12.jpg'. */
 process(file){return new Promise(async(res,rej)=>{const c=Media.check(file);if(!c.ok)return rej(new Error(c.reason));
  const m=document.querySelector('meta[name="csrf-token"]'),fd=new FormData();fd.append('file',file);
  let r,j=null;
  try{r=await fetch(Media.URL,{method:'POST',credentials:'same-origin',headers:{Accept:'application/json','X-CSRF-Token':m?m.content:''},body:fd})}
  catch(e){return rej(new Error('Could not reach the server. Check your connection and try again.'))}
  try{j=await r.json()}catch(e){}
  if(r.status===401){location.href='login.php';return}
  if(!r.ok||!j||j.ok!==true||!j.path)return rej(new Error((j&&j.error)||('Upload failed (error '+r.status+').')));
  res(j.path)})}
};