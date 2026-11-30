/* Furniworld admin extensions: full website-content editor, media library, team, subscribers. */

/* ==========================================================================
   HELPERS
   ========================================================================== */

const IS = s => !s ? '' : /^(data:|https?:|\/)/.test(s) ? s : '../' + s;

const fsize = b => b > 1048576 ? (b / 1048576).toFixed(1) + ' MB' : Math.round(b / 1024) + ' KB';

/* all images currently in use (from stored data, not just seed) */
A.imgMap = () => {
  const s = new Map;
  const walk = v => {
    if (typeof v === 'string') {
      if (/^assets\/.+\.(svg|jpg|jpeg|png|webp|gif)$/i.test(v) || /^data:image\//.test(v) || /^https?:\/\/.+\.(jpg|jpeg|png|webp|svg)(\?.*)?$/i.test(v)) s.set(v, (s.get(v) || 0) + 1);
    } else if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === 'object') Object.values(v).forEach(walk);
  };
  ['products', 'categories', 'gallery', 'projects', 'services', 'team', 'content', 'settings'].forEach(k => walk(DB.getData(k, [])));
  Object.values(TXT).forEach(t => {
    if (t.type === 'image') walk(Content.t(Object.keys(TXT).find(x => TXT[x] === t)));
  });
  return s;
};

A.imgs = () => [...A.imgMap().keys()].filter(Media.isAllowedSrc);

/* universal replace of an image everywhere */
/* Replaces an image path everywhere it is used (server-side, one transaction). Returns a Promise of how many places changed. */
A.replaceImg = (oldV, newV) => DB.replaceImage(oldV, newV);

/* compact image input: hidden value + thumb + buttons */
A.imgIn = (name, val, attr = '') => `<div class="imgin" ${attr}><img class="tn" src="${esc(IS(val))}" alt="" onerror="this.style.opacity=.25"><input type="hidden" name="${name}" value="${esc(val||'')}"><div class="ib2"><label class="btn sm gh" style="cursor:pointer"><i class="bi bi-upload"></i> Upload<input type="file" accept="image/jpeg,image/png,image/webp,image/svg+xml" hidden></label><button type="button" class="btn sm gh" data-ii="lib"><i class="bi bi-images"></i> Library</button></div><small style="display:block;margin-top:.3rem;font-size:.7rem;opacity:.7">${Media.LABEL}</small></div>`;

A.bindImgIn = root => {
  root.addEventListener('change', async e => {
    const f = e.target.closest('.imgin input[type=file]');
    if (!f || !f.files[0]) return;
    const w = f.closest('.imgin');
    const c = Media.check(f.files[0]);
    if (!c.ok) {
      A.toast(c.reason, 1);
      f.value = '';
      return;
    }
    try {
      setIn(w, await Media.process(f.files[0]));
    } catch (x) {
      A.toast(x.message || 'Could not read that image', 1);
    }
    f.value = '';
  });

  root.addEventListener('click', e => {
    const b = e.target.closest('.imgin [data-ii]');
    if (!b) return;
    const w = b.closest('.imgin');
    {
      const m = A.modal(`<h2>Choose an image</h2><div class="pick">${A.imgs().map(s=>`<img src="${esc(IS(s))}" data-s="${esc(s)}" alt="" loading="lazy">`).join('')}</div>`, 'mo2');
      m.onclick = ev => {
        const im = ev.target.closest('img');
        if (im) {
          setIn(w, im.dataset.s);
          A.close('mo2');
        } else if (ev.target === m) A.close('mo2');
      };
    }
  });

  function setIn(w, v) {
    v = Media.sanitize(v);
    $('input[type=hidden]', w).value = v;
    $('.tn', w).src = IS(v);
    $('.tn', w).style.opacity = 1;
  }
};

/* ================= WEBSITE CONTENT EDITOR ================= */

const SECN = {
  categories: 'Shop by room (categories)',
  process: 'Craft process',
  featured: 'Featured products',
  story: 'Brand story',
  woods: 'Timber cards',
  custom: 'Custom furniture banner',
  inspiration: 'Interior inspiration',
  projects: 'Featured projects',
  testimonials: 'Testimonials',
  faq: 'FAQ',
  cta: 'Final call-to-action',
  newsletter: 'Newsletter'
};

const OLD = { /* structured fields stored directly on the content object */
  global: [
    ['Contact details (header, footer, contact page)', [
      ['contact.address', 'Address'],
      ['contact.phone', 'Phone (also used for WhatsApp button)'],
      ['contact.email', 'Email'],
      ['contact.hours', 'Opening hours']
    ]],
    ['Social links', [
      ['social.instagram', 'Instagram URL'],
      ['social.facebook', 'Facebook URL'],
      ['social.pinterest', 'Pinterest URL'],
      ['social.youtube', 'YouTube URL']
    ]],
    ['Footer text', [
      ['footer.description', 'Footer description', 'textarea']
    ]]
  ],
  home: [
    ['Brand story', [
      ['story.title', 'Title'],
      ['story.text', 'Text', 'textarea'],
      ['story.image', 'Image', 'image']
    ]],
    ['Custom furniture banner', [
      ['custom.title', 'Title'],
      ['custom.text', 'Text', 'textarea'],
      ['custom.image', 'Background image', 'image']
    ]],
    ['Newsletter', [
      ['newsletter.title', 'Title'],
      ['newsletter.text', 'Text']
    ]]
  ],
  pages: [
    ['About – vision, mission, philosophy', [
      ['about.vision', 'Vision', 'textarea'],
      ['about.mission', 'Mission', 'textarea'],
      ['about.philosophy', 'Design philosophy', 'textarea']
    ]]
  ]
};

const REPS = [ /* repeaters stored at a content path */
  {
    id: 'announcement',
    path: 'announcement',
    tab: 'global',
    title: 'Announcement bar messages',
    strings: 1,
    def: []
  },
  {
    id: 'hero',
    path: 'hero',
    tab: 'home',
    title: 'Hero slides (add as many as you like)',
    fields: [
      ['title', 'Heading (end sentences with a full stop to break lines)'],
      ['sub', 'Text', 'area'],
      ['image', 'Image', 'image'],
      ['cta', 'Button text'],
      ['link', 'Button link']
    ],
    def: [],
    blank: { title: 'New slide.', sub: '', image: '', cta: 'Explore', link: 'shop.html' }
  }
];

Object.entries(LISTS).forEach(([k, v]) => REPS.push({
  id: k,
  path: 'lists.' + k,
  tab: v.tab,
  title: v.title,
  strings: v.strings,
  fields: v.fields,
  def: v.def
}));

const gp = (o, p) => p.split('.').reduce((a, b) => a?.[b], o),
      sp = (o, p, v) => {
        const k = p.split('.');
        k.slice(0, -1).reduce((a, b) => a[b] ??= {}, o)[k.at(-1)] = v;
      };

const inp = (p, l, v, t) => {
  t = t || 'text';
  const n = 'o:' + p;
  return `<div class="${t==='textarea'||t==='area'?'full':''}"><label>${l}</label>${t==='image'?A.imgIn(n,v):t==='textarea'||t==='area'?`<textarea name="${n}">${esc(v??'')}</textarea>`:`<input name="${n}" value="${esc(v??'')}" ${t==='number'?'type="number" step="any"':''}>`}</div>`;
};

const rowHTML = (r, item) => `<div class="rrow">${r.strings?`<input class="rs" value="${esc(item)}">`:`<div class="rf">${r.fields.map(([k,l,t,o])=>`<div class="${t==='area'?'full':''}"><label>${l}</label>${t==='image'?A.imgIn('x',item[k]||'','data-k="'+k+'"'):t==='area'?`<textarea data-k="${k}">${esc(item[k]??'')}</textarea>`:t==='select'?`<select data-k="${k}">${o.map(x=>`<option ${x==item[k]?'selected':''}>${x}</option>`).join('')}</select>`:`<input data-k="${k}" value="${esc(item[k]??'')}" ${t==='number'?'type="number" step="any"':''}>`}</div>`).join('')}</div>`}<div class="rc"><button type="button" class="btn sm gh" data-r="up" title="Move up">↑</button><button type="button" class="btn sm gh" data-r="dn" title="Move down">↓</button><button type="button" class="btn sm dg" data-r="rm" title="Remove">✕</button></div></div>`;

const repHTML = (r, c) => {
  let arr = gp(c, r.path);
  if (!Array.isArray(arr)) arr = r.id in LISTS ? Content.list(r.id) : (r.def || []);
  return `<div class="pn rep" data-rep="${r.id}"><h3>${r.title}</h3><div class="rows">${arr.map(i=>rowHTML(r,i)).join('')}</div><button type="button" class="btn sm ac" data-r="add"><i class="bi bi-plus-lg"></i> Add item</button>${r.id in LISTS?' <button type="button" class="btn sm gh" data-r="reset">Restore defaults</button>':''}</div>`;
};

A.pages.content = function () {
  const c = DB.getData('content', {}),
        T0 = c.t || {},
        th = { ...THEME, ...(c.theme || {}) };

  const tabs = [
    ['global', 'Global', 'bi-globe2'],
    ['home', 'Home page', 'bi-house'],
    ['pages', 'Other pages', 'bi-file-text'],
    ['look', 'Appearance', 'bi-palette']
  ];

  const txtSecs = tab => {
    const g = {};
    Object.entries(TXT).filter(([k, v]) => v.tab === tab).forEach(([k, v]) => (g[v.sec] ??= []).push([k, v]));
    return Object.entries(g).map(([sec, items]) => `<div class="pn"><h3>${sec}</h3><div class="f">${items.map(([k,v])=>{const val=T0[k]!==undefined?T0[k]:v.def,n='t:'+k;return `<div class="${v.type==='area'?'full':''}"><label>${v.label}</label>${v.type==='image'?A.imgIn(n,val):v.type==='area'?`<textarea name="${n}">${esc(val)}</textarea>`:`<input name="${n}" value="${esc(val)}">`}</div>`}).join('')}</div></div>`).join('');
  };

  const oldSecs = tab => (OLD[tab] || []).map(([h, fs]) => `<div class="pn"><h3>${h}</h3><div class="f">${fs.map(([p,l,t])=>inp(p,l,gp(c,p),t)).join('')}</div></div>`).join('');

  const reps = tab => REPS.filter(r => r.tab === tab).map(r => repHTML(r, c)).join('');

  const sections = () => {
    const ord = [...(c.order || []).filter(k => DEF_SECTIONS.includes(k))];
    DEF_SECTIONS.forEach(k => {
      if (!ord.includes(k)) ord.push(k);
    });
    return `<div class="pn" id="secs"><h3>Homepage sections – order &amp; visibility</h3><p class="note">Tick to show a section. Use the arrows to reorder.</p><div class="rows">${ord.map(k=>`<div class="rrow srow" data-k="${k}"><label class="chk"><input type="checkbox" ${(c.sections||{})[k]!==false?'checked':''}> ${SECN[k]}</label><div class="rc"><button type="button" class="btn sm gh" data-r="up">↑</button><button type="button" class="btn sm gh" data-r="dn">↓</button></div></div>`).join('')}</div></div>`;
  };

  const look = `<div class="pn"><h3>Brand colours &amp; typeface</h3><div class="f">${[['oak','Accent / gold'],['walnut','Walnut (dark brown)'],['espresso','Espresso (text &amp; buttons)'],['ivory','Page background']].map(([k,l])=>`<div><label>${l}</label><div class="colr"><input type="color" name="th:${k}" value="${esc(th[k])}"><input class="hex" value="${esc(th[k])}" aria-label="${l} hex"></div></div>`).join('')}<div><label>Heading font</label><select name="th:head">${Object.keys(FONTS).map(f=>`<option ${f===th.head?'selected':''}>${f}</option>`).join('')}</select></div></div></div>
 <div class="pn"><h3>Wood animations</h3><div class="f"><label class="chk"><input type="checkbox" name="th:intro" ${th.intro!==false?'checked':''}> Saw-cut intro animation (once per visit)</label><label class="chk"><input type="checkbox" name="th:dust" ${th.dust!==false?'checked':''}> Floating sawdust in the hero</label></div><p class="note">Visitors who prefer reduced motion never see animations.</p><button type="button" class="btn sm gh" id="rsth">Reset colours &amp; fonts to default</button></div>`;

  $('#ct').innerHTML = `<div class="ph"><div><h1>Website content</h1><p>Edit every piece of text, image and list on the website. Prefer clicking directly on the page? Use <b>Edit live site</b>.</p></div><div class="acts"><a class="btn gh" href="../index.html?edit=1" target="_blank"><i class="bi bi-pencil-square"></i> Edit live site</a><button class="btn ac" form="cf" type="submit"><i class="bi bi-check2"></i> Save all changes</button></div></div>
 <div class="tabsA" id="tA">${tabs.map(([k,l,i],n)=>`<button type="button" data-t="${k}" class="${n?'':'on'}"><i class="bi ${i}"></i> ${l}</button>`).join('')}</div>
 <form id="cf" novalidate><div class="tp on" data-t="global">${oldSecs('global')}${txtSecs('global')}${reps('global')}</div><div class="tp" data-t="home">${sections()}${reps('home').replace(/(<div class="pn rep" data-rep="hero">[\s\S]*?<\/div><\/div>)/,'$1')}${oldSecs('home')}${txtSecs('home')}</div><div class="tp" data-t="pages">${oldSecs('pages')}${txtSecs('pages')}${reps('pages')}</div><div class="tp" data-t="look">${look}</div><div class="savebar"><button class="btn ac" type="submit"><i class="bi bi-check2"></i> Save all changes</button><span class="note">Changes go live on the website instantly.</span></div></form>`;

  const f = $('#cf');
  A.bindImgIn(f);

  /* ---- tabs ---- */
  $('#tA').onclick = e => {
    const b = e.target.closest('button');
    if (!b) return;
    $$('#tA button').forEach(x => x.classList.toggle('on', x === b));
    $$('.tp').forEach(p => p.classList.toggle('on', p.dataset.t === b.dataset.t));
    scrollTo({ top: 0 });
  };

  /* ---- repeater controls (move / remove / add / reset) ---- */
  f.addEventListener('click', e => {
    const b = e.target.closest('[data-r]');
    if (!b) return;
    const row = b.closest('.rrow'),
          rep = b.closest('[data-rep]'),
          a = b.dataset.r;
    if (a === 'up' && row?.previousElementSibling) row.parentNode.insertBefore(row, row.previousElementSibling);
    else if (a === 'dn' && row?.nextElementSibling) row.parentNode.insertBefore(row.nextElementSibling, row);
    else if (a === 'rm' && confirm('Remove this item?')) row.remove();
    else if (a === 'add') {
      const r = REPS.find(x => x.id === rep.dataset.rep),
            first = $('.rrow', rep),
            blank = r.strings ? '' : r.blank || Object.fromEntries(r.fields.map(([k]) => [k, k === 'n' ? 0 : '']));
      $('.rows', rep).insertAdjacentHTML('beforeend', rowHTML(r, r.strings ? '' : blank));
      $('.rrow:last-child', rep).scrollIntoView({ block: 'center', behavior: 'smooth' });
    } else if (a === 'reset' && confirm('Restore the default items for this list?')) {
      const r = REPS.find(x => x.id === rep.dataset.rep);
      $('.rows', rep).innerHTML = r.def.map(i => rowHTML(r, i)).join('');
    }
  });

  /* ---- colour pickers ---- */
  f.addEventListener('input', e => {
    if (e.target.type === 'color') e.target.nextElementSibling.value = e.target.value;
    else if (e.target.classList.contains('hex') && /^#[0-9a-f]{6}$/i.test(e.target.value)) e.target.previousElementSibling.value = e.target.value;
  });

  /* ---- reset theme ---- */
  $('#rsth').onclick = async () => {
    const c2 = DB.getData('content', {});
    delete c2.theme;
    try {
      await DB.saveData('content', c2);
      A.toast('Theme reset');
      setTimeout(() => location.reload(), 500);
    } catch (x) {
      A.toast(x.message || 'Could not reset the theme', 1);
    }
  };

  /* ---- save everything ---- */
  f.onsubmit = async e => {
    e.preventDefault();
    const n = JSON.parse(JSON.stringify(DB.getData('content', {})));
    n.t = {};
    n.theme = {};

    const cl = i => i.closest('.imgin') ? Media.sanitize(i.value.trim()) : i.value.trim();

    $$('[name^="o:"]', f).forEach(i => sp(n, i.name.slice(2), cl(i)));

    $$('[name^="t:"]', f).forEach(i => {
      const k = i.name.slice(2),
            v = cl(i);
      if (v !== TXT[k].def) n.t[k] = v;
    });

    $$('[name^="th:"]', f).forEach(i => {
      const k = i.name.slice(3);
      n.theme[k] = i.type === 'checkbox' ? i.checked : i.value;
    });

    $$('[data-rep]', f).forEach(rep => {
      const r = REPS.find(x => x.id === rep.dataset.rep),
            items = $$('.rrow', rep).map(row => {
              if (r.strings) return $('.rs', row).value.trim();
              const o = {};
              $$('[data-k]', row).forEach(el => {
                const k = el.dataset.k,
                      v = el.classList.contains('imgin') ? Media.sanitize($('input[type=hidden]', el).value) : el.value.trim();
                o[k] = (r.fields.find(x => x[0] === k)?.[2] === 'number') ? +v || 0 : v;
              });
              return o;
            }).filter(i => r.strings ? i : Object.values(i).some(v => v !== '' && v !== 0));
      sp(n, r.path, items);
    });

    n.sections = n.sections || {};
    n.order = $$('#secs .srow', f).map(r => r.dataset.k);
    $$('#secs .srow', f).forEach(r => n.sections[r.dataset.k] = $('input', r).checked);

    try {
      await DB.saveData('content', n);
      A.toast('Saved — changes are live on the website ✓');
    } catch (x) {
      A.toast(x.message || 'Could not save', 1);
    }
  };
};

/* ================= TEAM / SUBSCRIBERS ================= */

CFG.team = {
  coll: 'team',
  title: 'Team',
  one: 'team member',
  sub: 'People shown on the About page.',
  cols: [
    { l: 'Photo', r: p => `<img class="th" src="${IS(p.image)}" alt="">` },
    { k: 'name', l: 'Name' },
    { k: 'role', l: 'Role' }
  ],
  fields: [
    { k: 'name', l: 'Name', req: 1 },
    { k: 'role', l: 'Role' },
    { k: 'image', l: 'Photo', t: 'image' }
  ],
  before: o => {
    o.image = o.image || 'assets/images/team/t1.svg';
    return o;
  }
};

CFG.newsletter = {
  coll: 'newsletter',
  title: 'Newsletter subscribers',
  one: 'subscriber',
  sub: 'Emails collected from the homepage form.',
  add: false,
  edit: false,
  cols: [
    { k: 'email', l: 'Email' },
    { l: 'Joined', r: s => fdate(s.createdAt) }
  ],
  detail: s => `<dl class="kv"><dt>Email</dt><dd>${esc(s.email)}</dd></dl>`
};

/* ================= MEDIA LIBRARY ================= */

A.pages.media = function () {
  const draw = () => {
    const im = A.imgMap();

    $('#ct').innerHTML = `<div class="ph"><div><h1>Media library</h1><p>Every image on the website. Replace one and it changes <b>everywhere</b> it is used.</p></div><div class="acts"><label class="btn ac" style="cursor:pointer"><i class="bi bi-cloud-upload"></i> Add photos to Gallery<input type="file" id="mu" accept="image/jpeg,image/png,image/webp,image/svg+xml" multiple hidden></label></div></div>
 <div class="mg">${[...im.entries()].sort((a,b)=>b[1]-a[1]).map(([s,n])=>`<div class="mc"><div class="mt"><img src="${esc(IS(s))}" alt="" loading="lazy"></div><div class="mi"><small title="${esc(s.startsWith('data:')?'Uploaded image':s)}">${esc(s.startsWith('data:')?'Uploaded image':s.split('/').slice(-2).join('/'))}</small><span>Used ${n}×</span></div><div class="imgin" data-s="${esc(s)}" style="padding:0 .7rem .7rem"><div class="ib2"><label class="btn sm ac" style="cursor:pointer"><i class="bi bi-arrow-repeat"></i> Replace<input type="file" accept="image/jpeg,image/png,image/webp,image/svg+xml" hidden></label></div></div></div>`).join('')}</div>`;

    const apply = async (old, nv) => {
      let n = 0;
      try {
        n = await A.replaceImg(old, nv);
      } catch (x) {
        return A.toast(x.message || 'Could not replace the image', 1);
      }
      A.toast(n ? `Replaced in ${n} place${n>1?'s':''} ✓` : 'Nothing to replace');
      draw();
    };

    $$('.mc .imgin input[type=file]').forEach(i => i.onchange = async e => {
      const f = e.target.files[0];
      if (!f) return;
      const c = Media.check(f);
      if (!c.ok) {
        A.toast(c.reason, 1);
        i.value = '';
        return;
      }
      try {
        await apply(i.closest('.imgin').dataset.s, await Media.process(f));
      } catch (x) {
        A.toast(x.message || 'Could not read that image', 1);
      }
    });

    $('#mu').onchange = async e => {
      const fs = [...e.target.files];
      let n = 0,
          bad = [];
      for (const f of fs) {
        const c = Media.check(f);
        if (!c.ok) {
          bad.push(c.reason);
          continue;
        }
        try {
          const d = await Media.process(f);
          await DB.addItem('gallery', {
            title: f.name.replace(/\.[^.]+$/, ''),
            category: 'Interiors',
            caption: '',
            image: d,
            featured: false
          });
          n++;
        } catch (x) {
          bad.push(x.message);
        }
      }
      A.toast((n ? n + ' photo' + (n == 1 ? '' : 's') + ' added to Gallery' : 'No photos added') + (bad.length ? ' · ' + bad.length + ' rejected: ' + bad[0] : ''), !n && bad.length);
      draw();
    };
  };

  draw();
};

/* nav + shell tweaks */
(() => {
  const i = NAV.findIndex(n => n[0] === 'content');
  NAV.splice(i, 0, ['team', 'bi-person-badge', 'Team'], ['media', 'bi-images', 'Media library']);
  NAV.splice(NAV.findIndex(n => n[0] === 'feedback'), 0, ['newsletter', 'bi-envelope-paper', 'Subscribers']);
})();

const _sh = A.shell;
A.shell = function (pg) {
  _sh(pg);
  const s = $('#sb');
  if (s && !s.querySelector('[data-live]')) s.insertAdjacentHTML('beforeend', '<a href="../index.html?edit=1" target="_blank" data-live><i class="bi bi-pencil-square"></i>Edit live site</a>');
};