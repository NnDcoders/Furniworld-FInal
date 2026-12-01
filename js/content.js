/* Furniworld content layer — every editable text / list / theme value lives here with its default.
   Public pages read through T()/X()/L(); the admin "Website content" page is generated from these registries. */
const TXT={},LISTS={};
const t_=(k,def,label,tab,sec,type)=>{TXT[k]={def,label,tab,sec,type:type||'text'}};
const l_=(k,o)=>{LISTS[k]=o};
/* ---------- GLOBAL ---------- */
t_('brand.a','Furni','Brand name – first part','global','Brand');t_('brand.b','world','Brand name – second part','global','Brand');
t_('footer.copy','All rights reserved.','Footer text after "© <year> Furniworld Pvt. Ltd." (the year changes by itself)','global','Footer');
t_('whatsapp.on','yes','Floating WhatsApp / call button (yes / no)','global','Floating button');
t_('whatsapp.msg','Hello Furniworld, I would like to know more about your furniture.','WhatsApp pre-filled message','global','Floating button','area');
/* ---------- HOME ---------- */
t_('home.hero.eyebrow','Furniworld · The Craft of Luxurious Living','Hero small heading','home','Hero');
t_('home.hero.cta2','Custom furniture','Hero 2nd button text','home','Hero');t_('home.hero.cta2link','services.html#customized-furniture','Hero 2nd button link','home','Hero');
t_('home.hero.badge1','Handcrafted in India','Hero floating card – small','home','Hero');t_('home.hero.badge2','Solid wood · 5-yr warranty','Hero floating card – big','home','Hero');
t_('home.cat.eyebrow','Shop by category','Categories – small heading','home','Categories section');t_('home.cat.title','Every corner, considered.','Categories – heading','home','Categories section');t_('home.cat.link','Shop all','Categories – link text','home','Categories section');
t_('home.feat.eyebrow','Curated for you','Products – small heading','home','Products section');t_('home.feat.title','Pieces people love.','Products – heading','home','Products section');
t_('home.story.eyebrow','Our story','Story – small heading','home','Story section');t_('home.story.cta','Read our story','Story – button','home','Story section');t_('home.story.badge','Since|2014|Hand made','Story – rotating badge (use | for new line)','home','Story section');
t_('home.custom.eyebrow','Custom furniture','Custom banner – small heading','home','Custom banner');t_('home.custom.cta1','Start a custom piece','Custom banner – button 1','home','Custom banner');t_('home.custom.cta2','Talk to a designer','Custom banner – button 2','home','Custom banner');
t_('home.insp.eyebrow','Interior inspiration','Inspiration – small heading','home','Inspiration section');t_('home.insp.title','Rooms, imagined.','Inspiration – heading','home','Inspiration section');t_('home.insp.link','Open gallery','Inspiration – link','home','Inspiration section');
t_('home.proj.eyebrow','Featured projects','Projects – small heading','home','Projects section');t_('home.proj.title','Furniture, in the real world.','Projects – heading','home','Projects section');t_('home.proj.link','All projects','Projects – link','home','Projects section');
t_('home.tm.eyebrow','Kind words','Testimonials – small heading','home','Testimonials section');t_('home.tm.title','Loved in homes across India.','Testimonials – heading','home','Testimonials section');t_('home.tm.link','Read all reviews','Testimonials – link','home','Testimonials section');
t_('home.process.eyebrow','From forest to home','Process – small heading','home','Process section');t_('home.process.title','The craft behind every piece.','Process – heading','home','Process section');t_('home.process.sub','Six patient steps, all under one roof in Gujarat.','Process – text','home','Process section','area');
t_('home.woods.eyebrow','Our timbers','Woods – small heading','home','Woods section');t_('home.woods.title','Choose your grain.','Woods – heading','home','Woods section');t_('home.woods.sub','Every species is air-dried, hand-selected and finished in-house.','Woods – text','home','Woods section','area');
t_('home.faq.eyebrow','Good to know','FAQ – small heading','home','FAQ section');t_('home.faq.title','Questions, answered.','FAQ – heading','home','FAQ section');
t_('home.cta.title','Let’s build something you’ll keep for life.','Final call-to-action – heading','home','Final CTA');t_('home.cta.text','Visit our studio, or tell us about your space and we’ll sketch it for you.','Final call-to-action – text','home','Final CTA','area');t_('home.cta.btn1','Book a consultation','Final CTA – button 1','home','Final CTA');t_('home.cta.btn2','Browse the shop','Final CTA – button 2','home','Final CTA');
t_('home.nl.eyebrow','Newsletter','Newsletter – small heading','home','Newsletter');t_('home.nl.btn','Subscribe','Newsletter – button','home','Newsletter');
/* ---------- PAGES ---------- */
t_('page.shop.title','Shop all furniture','Shop – title','pages','Shop page');t_('page.shop.lead','Solid wood and natural materials, made to be lived with.','Shop – text','pages','Shop page');
t_('page.services.title','Beyond the furniture.','Services – title','pages','Services page');t_('page.services.lead','Design, craft, delivery and installation — one team from first sketch to final placement.','Services – text','pages','Services page','area');
t_('page.projects.title','Furniture in the real world.','Projects – title','pages','Projects page');t_('page.projects.lead','Homes, hotels and offices furnished by Furniworld.','Projects – text','pages','Projects page');
t_('page.gallery.title','Rooms we love.','Gallery – title','pages','Gallery page');t_('page.gallery.lead','A look at furniture in natural light.','Gallery – text','pages','Gallery page');
t_('page.about.title','Living spaces — designed around you.','About – title','pages','About page');t_('page.about.lead','Furniworld is a furniture house built on seasoned hardwood, patient hands and honest design.','About – text','pages','About page','area');
t_('about.craft.eyebrow','Craftsmanship & materials','About – craft small heading','pages','About page');t_('about.craft.title','From timber yard to your living room.','About – craft heading','pages','About page');t_('about.craft.text','We air-dry our teak, sheesham and walnut for 18 months before cutting. Joints are mortise-and-tenon, surfaces are hand-sanded through six grits, and every finish is a plant-based oil and wax that lets the grain breathe.','About – craft text','pages','About page','area');
t_('about.values.title','What we stand for','About – values heading','pages','About page');t_('about.timeline.title','Our journey','About – timeline heading','pages','About page');
t_('page.contact.title','Let’s talk.','Contact – title','pages','Contact page');t_('page.contact.lead','Questions, custom orders, partnerships — we reply within one working day.','Contact – text','pages','Contact page','area');
t_('contact.tab.general','General Inquiry','Contact tab 1 label','pages','Contact page');t_('contact.tab.vendor','Vendor Registration','Contact tab 2 label','pages','Contact page');t_('contact.tab.careers','Careers','Contact tab 3 label','pages','Contact page');t_('contact.tab.feedback','Feedback','Contact tab 4 label','pages','Contact page');
t_('contact.vendor.title','Partner with Furniworld.','Vendor tab – heading','pages','Contact page');t_('contact.vendor.lead','Supply timber, fabrics, hardware or finishing — join our vendor network.','Vendor tab – text','pages','Contact page','area');
t_('contact.careers.title','Build beautiful things with us.','Careers tab – heading','pages','Contact page');t_('contact.careers.lead','We hire craftspeople, designers and storytellers.','Careers tab – text','pages','Contact page','area');
t_('contact.feedback.title','Tell us how we did.','Feedback tab – heading','pages','Contact page');t_('contact.feedback.lead','Your words help us — and future customers.','Feedback tab – text','pages','Contact page','area');
t_('contact.map','','Google Maps embed URL (optional – paste the “Embed a map” src link)','pages','Contact page');
/* ---------- LISTS ---------- */
l_('nav',{tab:'global',title:'Main navigation (reorder, rename, add or remove)',def:[{label:'Home',href:'index.html',type:'link'},{label:'Shop',href:'shop.html',type:'shop'},{label:'Services',href:'services.html',type:'link'},{label:'Projects',href:'projects.html',type:'link'},{label:'Gallery',href:'gallery.html',type:'link'},{label:'About Us',href:'about.html',type:'link'},{label:'Contact',href:'contact.html',type:'contact'}],fields:[['label','Label'],['href','Link (page or URL)'],['type','Dropdown type','select',['link','shop','contact']]]});
l_('usp',{tab:'home',title:'Highlights strip (under hero)',def:[{icon:'bi-truck',title:'Free delivery',text:'On orders above ₹50,000'},{icon:'bi-shield-check',title:'5-year warranty',text:'On structure & joinery'},{icon:'bi-tools',title:'Expert installation',text:'By our own crew'},{icon:'bi-pencil-square',title:'Made to measure',text:'Custom size, wood & finish'}],fields:[['icon','Icon (bootstrap-icons name)'],['title','Title'],['text','Text']]});
l_('marquee',{tab:'home',title:'Scrolling words band',strings:1,def:['Solid teak','Hand-finished walnut','Seasoned oak','Sheesham','Natural linen','Brass details']});
l_('stats',{tab:'home',title:'Story – numbers',def:[{n:12,s:'+',label:'Years of craft'},{n:2400,s:'+',label:'Homes furnished'},{n:5,s:'yr',label:'Warranty'}],fields:[['n','Number','number'],['s','Suffix'],['label','Label']]});
l_('process',{tab:'home',title:'Process steps',def:[{icon:'bi-tree',title:'Select',text:'We choose sustainably sourced hardwood logs, one tree at a time.'},{icon:'bi-scissors',title:'Saw & season',text:'Planks are cut on our mill and air-dried for 18 months.'},{icon:'bi-rulers',title:'Design',text:'Every piece is drawn, scaled and approved with you.'},{icon:'bi-hammer',title:'Hand-join',text:'Mortise-and-tenon joints, fitted by master carpenters.'},{icon:'bi-brush',title:'Finish',text:'Six grits of sanding and plant-based oil & wax.'},{icon:'bi-box-seam',title:'Deliver',text:'White-glove delivery and installation by our own crew.'}],fields:[['icon','Icon (bootstrap-icons name)'],['title','Title'],['text','Text','area']]});
l_('woods',{tab:'home',title:'Timber cards',def:[{name:'Teak',tag:'Weather-proof · Golden',text:'The classic. Oil-rich, stable and gorgeous for decades.',image:'assets/images/wood/swatch-teak.jpg'},{name:'Walnut',tag:'Deep · Refined',text:'Dark chocolate tones with a dramatic, flowing grain.',image:'assets/images/wood/swatch-walnut.jpg'},{name:'Oak',tag:'Light · Strong',text:'Honey-toned, tight-grained and effortlessly modern.',image:'assets/images/wood/swatch-oak.jpg'},{name:'Sheesham',tag:'Rich · Durable',text:'Warm red-brown Indian rosewood with bold character.',image:'assets/images/wood/swatch-sheesham.jpg'}],fields:[['name','Name'],['tag','Tag line'],['text','Text','area'],['image','Image','image']]});
l_('faq',{tab:'home',title:'FAQ',def:[{q:'Do you make furniture in custom sizes?',a:'Yes. Choose your dimensions, wood and finish — our designers will sketch it and our craftsmen will build it, usually in 4–6 weeks.'},{q:'What warranty do you offer?',a:'Every piece carries a 5-year warranty on structure and joinery. Finishes are covered for one year against defects.'},{q:'Do you deliver and install across India?',a:'We deliver nationwide in 5–10 working days. Installation by our own crew is included with every order.'},{q:'Can I visit and see the wood before buying?',a:'Absolutely — visit our studio, Mon–Sat 10:00–19:00, and we will walk you through timber samples and finishes.'}],fields:[['q','Question'],['a','Answer','area']]});
l_('values',{tab:'pages',title:'About page – values',def:[{icon:'bi-tree',title:'Natural materials',text:'Seasoned hardwoods and breathable fabrics only.'},{icon:'bi-hammer',title:'Craftsmanship',text:'Hand-fitted joinery that outlasts fashion.'},{icon:'bi-award',title:'Quality',text:'Every piece inspected three times before dispatch.'},{icon:'bi-hourglass-split',title:'Timeless design',text:'Proportion first, ornament never.'}],fields:[['icon','Icon'],['title','Title'],['text','Text','area']]});
l_('timeline',{tab:'pages',title:'About page – timeline',def:[{year:'2014',text:'A two-man workshop opens in Ahmedabad.'},{year:'2017',text:'First flagship showroom and the Heritage collection.'},{year:'2021',text:'Launch of custom furniture and interior consultation.'},{year:'2024',text:'Project division serving hotels and offices across India.'},{year:'2026',text:'Furniworld goes online with nationwide delivery.'}],fields:[['year','Year'],['text','Text']]});
l_('policies',{tab:'pages',title:'Policy pages (Shipping, Returns, Privacy, Terms…)',def:[{id:'shipping',title:'Shipping',body:'Delivery within 5–10 working days across India. Free shipping above ₹50,000; ₹1,500 otherwise. Installation is included. Payment is Cash on Delivery only — pay when your furniture arrives.'},{id:'returns',title:'Returns',body:'Unused standard items can be returned within 7 days of delivery. Custom-size and made-to-measure pieces are non-returnable.'},{id:'privacy',title:'Privacy',body:'We only use your details to process orders and reply to your enquiries. We never sell your data.'},{id:'terms',title:'Terms',body:'Prices include applicable taxes. Payment is by Cash on Delivery only. Product colours may vary slightly from photographs because natural wood differs piece to piece.'}],fields:[['id','Anchor id (no spaces)'],['title','Title'],['body','Text','area']]});
l_('contactCategories',{tab:'pages',title:'Contact form – category options',strings:1,def:['Product Inquiry','Order Inquiry','General Inquiry','Complaint','Custom Furniture','Interior Design','Other']});
l_('vendorCategories',{tab:'pages',title:'Vendor form – business categories',strings:1,def:['Raw Wood','Upholstery Fabric','Hardware','Finishes & Polish','Decor','Logistics','Other']});
l_('positions',{tab:'pages',title:'Careers form – open positions',strings:1,def:['Interior Designer','Carpenter / Woodworker','Sales Executive','Customer Support','Frontend Developer','Logistics Coordinator','Other']});
/* ---------- DEFAULT THEME ---------- */
const THEME={oak:'#C9962B',walnut:'#0B4DA2',espresso:'#0A1B54',ivory:'#F6F8FD',head:'Playfair Display',intro:true,dust:true};
const FONTS={'Cormorant Garamond':'Cormorant+Garamond:ital,wght@0,400;0,500;0,600;1,400;1,500','Playfair Display':'Playfair+Display:ital,wght@0,400;0,500;0,600;1,400','Cinzel':'Cinzel:wght@400;500;600','Libre Baskerville':'Libre+Baskerville:ital,wght@0,400;0,700;1,400','Marcellus':'Marcellus'};
const DEF_SECTIONS=['featured','custom','process','story','woods','projects','testimonials','faq','cta','newsletter','inspiration'];
/* ---------- ACCESSORS ---------- */
/* TODO PHP: set to true only when the server says an admin is logged in (live-edit mode). */
const EDIT=false;
const Content={get(){return DB.getData('content',{})},
 t(k){const o=(Content.get().t||{})[k];return o!==undefined&&o!==null?o:(TXT[k]?TXT[k].def:'')},
 list(k){const o=(Content.get().lists||{})[k];return Array.isArray(o)?o:JSON.parse(JSON.stringify(LISTS[k].def))},
 theme(){return{...THEME,...(Content.get().theme||{})}},
 order(){const s=Content.get().sections||{},o=(Content.get().order||[]).filter(k=>DEF_SECTIONS.includes(k));DEF_SECTIONS.forEach(k=>{if(!o.includes(k))o.push(k)});return o.filter(k=>s[k]!==false)},
 save(patch){const c=Content.get();DB.saveData('content',{...c,...patch})},
 applyTheme(){const th=Content.theme(),r=document.documentElement.style;r.setProperty('--oak',th.oak);r.setProperty('--walnut',th.walnut);r.setProperty('--espresso',th.espresso);r.setProperty('--ink',th.espresso);r.setProperty('--ivory',th.ivory);
  if(th.head&&FONTS[th.head])r.setProperty('--fh',`'${th.head}',Georgia,serif`)}};
/* T = plain escaped text; X = escaped text, but click-to-edit when an admin opens the site with ?edit=1 */
const T=k=>esc(Content.t(k));
const X=k=>EDIT?`<span class="ed" data-t="${k}" contenteditable="plaintext-only" spellcheck="false">${esc(Content.t(k))}</span>`:esc(Content.t(k));
const L=k=>Content.list(k);
/* The saved content arrives AFTER this script runs (it is fetched from the server), so the theme and the contact overrides
   are applied again as soon as the data is there. The first call just paints the defaults without waiting. */
function applyContact(){
  /* admin → Website content → Contact details: the phone is also the WhatsApp number; the e-mail is the main address shown on the site */
  const c=(Content.get().contact||{}),S=window.SITE;if(!S)return;
  const ph=String(c.phone||'').trim();
  if(ph){let d=ph.replace(/\D/g,'');if(d.length===10)d='91'+d;if(d.length>=10&&d.length<=15){S.phoneDisplay=ph;S.phoneTel='+'+d;S.whatsapp=d}}
  const em=String(c.email||'').trim();if(em&&/^\S+@\S+\.\S{2,}$/.test(em)&&S.emails)S.emails.info=em}
if(typeof DB!=='undefined'){Content.applyTheme();DB.ready.then(()=>{Content.applyTheme();applyContact()})}
/* image slots (editable in admin → Website content → Images) */
t_('img.heroBg','','Hero background image (optional – navy sky by default)','global','Site images','image');

t_('img.story2','assets/images/about/about-2.svg','Home story – small image','global','Site images','image');
t_('img.about1','assets/images/about/about-1.svg','About page – workshop image','global','Site images','image');
t_('img.craft','assets/images/about/about-3.svg','About page – craft image','global','Site images','image');
t_('img.ctaBg','','Final call-to-action background (optional)','global','Site images','image');
t_('img.footBg','','Footer background texture (optional)','global','Site images','image');
