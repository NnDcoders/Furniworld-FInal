/* Furniworld admin: shell, generic CRUD engine, dashboard, content, settings. Login/session is handled by PHP. */

/* ==========================================================================
   NAVIGATION & SMALL HELPERS
   ========================================================================== */

const NAV = [
  ['dashboard', 'bi-grid', 'Dashboard'],
  ['products', 'bi-box-seam', 'Products'],
  ['categories', 'bi-tags', 'Categories'],
  ['orders', 'bi-receipt', 'Orders'],
  ['customers', 'bi-people', 'Customers'],
  ['inquiries', 'bi-chat-dots', 'Inquiries'],
  ['careers', 'bi-briefcase', 'Careers'],
  ['vendors', 'bi-shop', 'Vendors'],
  ['feedback', 'bi-star', 'Feedback'],
  ['gallery', 'bi-images', 'Gallery'],
  ['projects', 'bi-building', 'Projects'],
  ['services', 'bi-tools', 'Services'],
  ['content', 'bi-pencil-square', 'Website content'],
  ['settings', 'bi-gear', 'Settings']
];

const pill = s => {
  const c = {
    Delivered: 'g',
    Approved: 'g',
    Hired: 'g',
    Paid: 'g',
    Active: 'g',
    Published: 'g',
    Responded: 'g',
    Closed: '',
    Shipped: 'b',
    Processing: 'b',
    Confirmed: 'b',
    'In Progress': 'b',
    Reviewing: 'b',
    Shortlisted: 'b',
    Interview: 'y',
    Pending: 'y',
    New: 'y',
    Cancelled: 'r',
    Rejected: 'r',
    Inactive: 'r',
    Unpublished: ''
  }[s];
  return `<span class="pill ${c||''}">${esc(s)}</span>`;
};

const IS_ = s => s;

/* ==========================================================================
   ADMIN APP OBJECT (A)
   ========================================================================== */

const A = {

  /* ------------------------------------------------------------------------
     UI utilities: toast, modal, close
     ------------------------------------------------------------------------ */

  toast(m, e) {
    let t = $('#toast');
    if (!t) {
      t = document.createElement('div');
      t.id = 'toast';
      t.className = 'toast';
      document.body.append(t);
    }
    t.textContent = m;
    t.classList.toggle('err', !!e);
    t.classList.add('on');
    clearTimeout(t._t);
    t._t = setTimeout(() => t.classList.remove('on'), 2600);
  },

  modal(html, id = 'mo') {
    let m = document.getElementById(id);
    if (!m) {
      m = document.createElement('div');
      m.id = id;
      m.className = 'mo' + (id === 'mo2' ? ' top2' : '');
      m.onclick = e => {
        if (e.target === m) m.classList.remove('on');
      };
      document.body.append(m);
    }
    m.innerHTML = '<div class="bx">' + html + '</div>';
    m.classList.add('on');
    return m;
  },

  close(id = 'mo') {
    document.getElementById(id)?.classList.remove('on');
  },

  /* ------------------------------------------------------------------------
     Session / security helpers
     Admin pages are protected on the server: every admin/*.php starts with
     admin_page_guard() (api/auth.php).
     ------------------------------------------------------------------------ */

  guard() {
    return true;
  },

  csrf() {
    return document.querySelector('meta[name="csrf-token"]')?.content || '';
  },

  logout() {
    const f = document.createElement('form');
    f.method = 'post';
    f.action = 'logout.php';
    const i = document.createElement('input');
    i.type = 'hidden';
    i.name = 'csrf';
    i.value = A.csrf();
    f.appendChild(i);
    document.body.appendChild(f);
    f.submit();
  },

  /* ------------------------------------------------------------------------
     Page shell (sidebar, top bar, profile menu)
     ------------------------------------------------------------------------ */

  shell(pg) {
    const n =
      DB.getData('inquiries').filter(i => i.status === 'New').length +
      DB.getData('orders').filter(o => o.orderStatus === 'Pending').length +
      DB.getData('feedback').filter(f => f.status === 'Pending').length;

    document.body.insertAdjacentHTML('afterbegin', `<div class="app"><aside class="sb" id="sb"><div class="lg"><img src="../assets/brand/logo-full.png" alt="Furniworld"></div>${NAV.map(([k,i,l])=>`<a href="${k}.php" class="${k===pg?'on':''}"><i class="bi ${i}"></i>${l}</a>`).join('')}<h6>Storefront</h6><a href="../index.html" target="_blank"><i class="bi bi-box-arrow-up-right"></i>View website</a></aside><div class="mn"><header class="top"><button class="ib burger" id="bgr" aria-label="Menu"><i class="bi bi-list"></i></button><span class="demo-b">Admin panel</span><span class="sp"></span><button class="ib" id="nt" aria-label="Notifications"><i class="bi bi-bell"></i>${n?`<span class="dot">${n}</span>`:''}</button><div class="pf"><button class="ib" id="pb" aria-label="Profile"><i class="bi bi-person-circle"></i></button><div class="pm" id="pm"><div style="padding:.6rem .8rem;font-weight:700">${esc(DB.getData('settings',{}).adminName||'Admin')}</div><a href="settings.php">Settings</a><button id="lo">Sign out</button></div></div></header><main class="ct" id="ct"></main></div></div>`);

    $('#bgr').onclick = () => $('#sb').classList.toggle('on');
    $('#lo').onclick = () => A.logout();
    $('#pb').onclick = () => $('#pm').classList.toggle('on');
    $('#nt').onclick = () => A.toast(`${n} items need attention: new inquiries, pending orders & feedback`);
  },

  /* ------------------------------------------------------------------------
     Image library & image widget: multi (max N) or single
     ------------------------------------------------------------------------ */

  imgs: () => [],

  imgField(f, val) {
    const arr = f.t === 'image' ? (val ? [val] : []) : (val || []),
          max = f.t === 'image' ? 1 : (f.max || 5);
    return `<div class="imgw" data-k="${f.k}" data-max="${max}" data-single="${f.t==='image'?1:0}"><div class="imgs"></div><div class="ir"><label class="btn sm ac" style="cursor:pointer"><i class="bi bi-upload"></i> Upload image<input type="file" accept="image/jpeg,image/png,image/webp,image/svg+xml" ${f.t==='image'?'':'multiple'} hidden></label><button type="button" class="btn sm gh" data-a="pick"><i class="bi bi-images"></i> Library</button><button type="button" class="btn sm gh" data-a="url"><i class="bi bi-link-45deg"></i> Image link</button></div><p class="note">${f.t==='image'?'1 image':'Up to '+max+' images'} · ${Media.LABEL}. You can also paste an images.unsplash.com link (other web links are not accepted).</p><script type="application/json">${JSON.stringify(arr).replace(/</g,'\\u003c')}<\/script></div>`;
  },

  /* ------------------------------------------------------------------------
     Product options builder (bindOpts)
     ------------------------------------------------------------------------ */

  bindOpts(root) {
    const w = $('.ob', root);
    if (!w) return;

    const ta = $('textarea[name=optionsText]', w),
          gE = $('.ob-g', w),
          aE = $('.ob-add', w),
          zE = $('.ob-z', w);
    let G = [],
        cz = null;

    const PT = [
      ['', 'Same price'],
      ['+', 'Add ₹'],
      ['-', 'Less ₹'],
      ['+%', 'Add %'],
      ['-%', 'Less %']
    ];

    const PRE = {
      Size: ['Small', 'Medium', 'Large'],
      Fabric: ['Cotton', 'Velvet', 'Leather'],
      Finish: ['Natural', 'Walnut', 'Black'],
      Colour: ['Beige', 'Grey', 'Brown'],
      'Number of seats': ['2-Seater', '3-Seater', '4-Seater'],
      Other: ['', '']
    };

    const pc = t => {
      t = t.trim();
      const m = t.match(/\s*([+\-−])\s*₹?\s*([\d,]+(?:\.\d+)?)\s*(%?)\s*$/);
      if (!m) return { l: t, t: '', v: '' };
      return {
        l: t.slice(0, m.index).trim() || t,
        t: (m[1] === '+' ? '+' : '-') + (m[3] ? '%' : ''),
        v: m[2].replace(/,/g, '')
      };
    };

    const parse = x => {
      G = [];
      cz = null;
      String(x || '').split(/\r?\n/).forEach(l => {
        l = l.trim();
        if (!l || l[0] === '#') return;
        const i = l.indexOf(':');
        if (i < 1) return;
        const n = l.slice(0, i).trim(),
              r = l.slice(i + 1).trim();
        if (/^custom\s*size$/i.test(n)) {
          const c = pc('x ' + (r || '+0'));
          cz = { t: c.t === '+%' ? '+%' : '+', v: c.v || '0' };
          return;
        }
        G.push({ n, c: r.split('|').map(pc).filter(q => q.l) });
      });
    };

    const ser = () => {
      const L = G
        .filter(g => g.n.trim() && g.c.some(c => c.l.trim()))
        .map(g =>
          g.n.replace(/[:|]/g, ' ').trim() + ': ' +
          g.c
            .filter(c => c.l.trim())
            .map(c => {
              let t = c.l.replace(/\|/g, '/').trim();
              const v = parseFloat(c.v);
              if (c.t && v > 0) t += ' ' + c.t[0] + v + (c.t.includes('%') ? '%' : '');
              return t;
            })
            .join(' | ')
        );
      if (cz) L.push('Custom size: +' + (parseFloat(cz.v) || 0) + (cz.t === '+%' ? '%' : ''));
      return L.join('\n');
    };

    const sync = () => {
      ta.value = ser();
    };

    const draw = () => {
      gE.innerHTML = G.length
        ? G.map((g, gi) => `<div class="ob-grp" data-g="${gi}"><div class="ob-h"><input data-f="n" value="${esc(g.n)}" placeholder="Option name (e.g. Fabric)" aria-label="Option name"><button type="button" class="btn sm dg" data-a="rg">Remove option</button></div>${g.c.map((c,ci)=>`<div class="ob-c" data-c="${ci}"><input data-f="l" value="${esc(c.l)}" placeholder="Choice (e.g. Velvet)" aria-label="Choice"><select data-f="t" aria-label="Price change">${PT.map(q=>`<option value="${q[0]}" ${q[0]===c.t?'selected':''}>${q[1]}</option>`).join('')}</select><input data-f="v" type="number" min="0" step="any" value="${esc(c.v)}" placeholder="0" aria-label="Amount" ${c.t?'':'disabled'}><button type="button" class="ob-x" data-a="rc" aria-label="Remove choice">×</button></div>`).join('')}<button type="button" class="btn sm gh" data-a="ac"><i class="bi bi-plus-lg"></i> Add choice</button></div>`).join('')
        : '<p class="note">No options added yet. Tap a button below to add one. If you add none, the website shows automatic options.</p>';

      aE.innerHTML = '<span class="ob-l">Add option:</span>' + Object.keys(PRE).map(k => `<button type="button" class="btn sm gh" data-p="${esc(k)}">+ ${k==='Other'?'Your own':k}</button>`).join('');

      zE.innerHTML = `<label class="ob-cz"><input type="checkbox" data-f="cz" ${cz?'checked':''}> Customer can enter a custom size (length × width × height)</label>${cz?`<div class="ob-c ob-zr"><span>Extra charge</span><select data-f="zt"><option value="+%" ${cz.t==='+%'?'selected':''}>Add %</option><option value="+" ${cz.t==='+'?'selected':''}>Add ₹</option></select><input data-f="zv" type="number" min="0" step="any" value="${esc(cz.v)}" aria-label="Extra charge"></div>`:''}`;
    };

    parse(ta.value);
    draw();

    w.addEventListener('input', e => {
      const t = e.target,
            f = t.dataset.f;
      if (t === ta) {
        parse(ta.value);
        draw();
        return;
      }
      if (!f) return;
      const g = t.closest('.ob-grp'),
            gi = g ? +g.dataset.g : -1;
      if (f === 'n') G[gi].n = t.value;
      else if (f === 'l' || f === 'v') G[gi].c[+t.closest('.ob-c').dataset.c][f] = t.value;
      else if (f === 'zv') cz.v = t.value;
      sync();
    });

    w.addEventListener('change', e => {
      const t = e.target,
            f = t.dataset.f;
      if (!f) return;
      if (f === 't') {
        const g = G[+t.closest('.ob-grp').dataset.g].c[+t.closest('.ob-c').dataset.c];
        g.t = t.value;
        if (!t.value) g.v = '';
        draw();
        sync();
      } else if (f === 'cz') {
        cz = t.checked ? { t: '+%', v: '0' } : null;
        draw();
        sync();
      } else if (f === 'zt') {
        cz.t = t.value;
        sync();
      }
    });

    w.addEventListener('click', e => {
      const b = e.target.closest('button');
      if (!b || b.closest('details') && b.tagName === 'SUMMARY') return;
      const d = b.dataset;
      if (d.p) {
        G.push({
          n: d.p === 'Other' ? '' : d.p,
          c: PRE[d.p].map(l => ({ l, t: '', v: '' }))
        });
        draw();
        sync();
      } else if (d.a === 'rg') {
        G.splice(+b.closest('.ob-grp').dataset.g, 1);
        draw();
        sync();
      } else if (d.a === 'ac') {
        G[+b.closest('.ob-grp').dataset.g].c.push({ l: '', t: '', v: '' });
        draw();
        sync();
      } else if (d.a === 'rc') {
        const g = G[+b.closest('.ob-grp').dataset.g];
        g.c.splice(+b.closest('.ob-c').dataset.c, 1);
        draw();
        sync();
      }
    });
  },

  /* ------------------------------------------------------------------------
     Image widget binding (upload / library / link)
     ------------------------------------------------------------------------ */

  bindImgs(root) {
    $$('.imgw', root).forEach(w => {
      let L = JSON.parse($('script', w).textContent);

      const max = +w.dataset.max,
            draw = () => {
              $('.imgs', w).innerHTML = L.map((s, i) => `<div><img src="${/^(data:|http)/.test(s)?'':'../'}${esc(s)}" alt="" onerror="this.style.opacity=.3"><button type="button" data-i="${i}" aria-label="Remove">×</button></div>`).join('');
              w._v = L;
            },
            add = u => {
              if (!u) return;
              if (w.dataset.single === '1') L = [u];
              else {
                if (L.length >= max) return A.toast('Maximum ' + max + ' images', 1);
                L.push(u);
              }
              draw();
            };

      draw();

      w.onclick = e => {
        const b = e.target.closest('button');
        if (!b) return;
        if (b.dataset.i !== undefined) {
          L.splice(+b.dataset.i, 1);
          draw();
        } else if (b.dataset.a === 'url') {
          const u = (prompt('Paste an image link (must start with https://images.unsplash.com/)') || '').trim();
          if (!u) return;
          if (!Media.isAllowedSrc(u)) return A.toast('Only https://images.unsplash.com/ links are allowed', 1);
          add(u);
        } else if (b.dataset.a === 'pick') {
          const m = A.modal(`<h2>Choose an image</h2><div class="pick">${A.imgs().map(s=>`<img src="${IS(s)}" data-s="${s}" alt="" loading="lazy">`).join('')}</div>`, 'mo2');
          m.onclick = ev => {
            const im = ev.target.closest('img');
            if (im) {
              add(im.dataset.s);
              A.close('mo2');
            } else if (ev.target === m) A.close('mo2');
          };
        }
      };

      $('input[type=file]', w).onchange = async e => {
        const inp = e.target,
              fs = [...inp.files];
        let bad = 0;
        for (const f of fs) {
          const c = Media.check(f);
          if (!c.ok) {
            bad++;
            A.toast(c.reason, 1);
            continue;
          }
          try {
            add(await Media.process(f));
          } catch (x) {
            bad++;
            A.toast(x.message || 'Could not read that image', 1);
          }
        }
        inp.value = '';
      };
    });
  },

  /* ------------------------------------------------------------------------
     Form field rendering & reading
     ------------------------------------------------------------------------ */

  field(f, v) {
    if (f.h) return `<h3 class="fsec full">${f.h}${f.sub?`<small>${f.sub}</small>`:''}</h3>`;

    const n = `f_${f.k}`;
    let c;

    if (f.t === 'opts') return `<div class="full"><label>${f.l}</label><div class="ob"><div class="ob-g"></div><div class="ob-add"></div><div class="ob-z"></div><details class="ob-adv"><summary>Advanced: edit as text</summary><textarea name="${f.k}" id="${n}" rows="5">${esc(v??'')}</textarea></details></div>${f.hint?`<small class="hint">${f.hint}</small>`:''}</div>`;

    if (f.t === 'textarea') c = `<textarea name="${f.k}" id="${n}">${esc(v??'')}</textarea>`;
    else if (f.t === 'select') c = `<select name="${f.k}" id="${n}">${(typeof f.o==='function'?f.o():f.o).map(o=>{const a=Array.isArray(o)?o:[o,o];return `<option value="${esc(a[0])}" ${a[0]==v?'selected':''}>${esc(a[1])}</option>`}).join('')}</select>`;
    else if (f.t === 'check') c = `<input type="checkbox" name="${f.k}" id="${n}" ${v?'checked':''}>`;
    else if (f.t === 'image' || f.t === 'images') return `<div class="${f.half?'':'full'}"><label>${f.l}</label>${A.imgField(f,v)}</div>`;
    else if (f.t === 'lines') c = `<textarea name="${f.k}" id="${n}" rows="8" placeholder="One per line">${esc((v||[]).join('\n'))}</textarea>`;
    else if (f.t === 'list') c = `<input name="${f.k}" id="${n}" value="${esc((v||[]).join(', '))}" placeholder="comma separated">`;
    else c = `<input name="${f.k}" id="${n}" type="${f.t||'text'}" value="${esc(v??'')}" ${f.req?'required':''} ${f.t==='number'?'step="any" min="0"':''}>`;

    return `<div class="${f.full||f.t==='textarea'||f.t==='lines'?'full':''}"><label for="${n}">${f.l}${f.req?' *':''}</label>${c}${f.hint?`<small class="hint">${f.hint}</small>`:''}</div>`;
  },

  read(form, fields, base = {}) {
    const o = { ...base };
    for (const f of fields) {
      if (f.t === 'image') o[f.k] = Media.sanitize($(`.imgw[data-k="${f.k}"]`, form)._v?.[0] || '');
      else if (f.t === 'images') o[f.k] = ($(`.imgw[data-k="${f.k}"]`, form)._v || []).filter(Media.isAllowedSrc);
      else {
        const i = form.elements[f.k];
        if (!i) continue;
        o[f.k] =
          f.t === 'check' ? i.checked
          : f.t === 'number' ? +i.value || 0
          : f.t === 'lines' ? i.value.split('\n').map(x => x.trim()).filter(Boolean)
          : f.t === 'list' ? i.value.split(',').map(s => s.trim()).filter(Boolean)
          : i.value.trim();
      }
    }
    return o;
  },

  /* ------------------------------------------------------------------------
     Initialisation
     ------------------------------------------------------------------------ */

  init() {
    if (!A.guard()) return;
    const pg = document.body.dataset.admin;
    if (pg === 'login') return A.login();
    A.shell(pg);
    const f = A.pages[pg] || (CFG[pg] && (() => A.crud(CFG[pg])));
    f && f();
    document.addEventListener('click', e => {
      if (!e.target.closest('.pf')) $('#pm')?.classList.remove('on');
    });
  },

  login() {},

  /* ------------------------------------------------------------------------
     Generic CRUD engine
     ------------------------------------------------------------------------ */

  crud(c) {
    const ct = $('#ct');
    let page = 1,
        q = '',
        flt = {};
    const per = 10;

    ct.innerHTML = `<div class="ph"><div><h1>${c.title}</h1><p>${c.sub||''}</p></div>${c.add===false?'':`<button class="btn ac" id="ad"><i class="bi bi-plus-lg"></i> Add ${c.one}</button>`}</div><div class="tbw"><div class="tbar"><input id="q" placeholder="Search ${c.title.toLowerCase()}…" aria-label="Search">${(c.filters||[]).map(f=>`<select data-f="${f.k}" aria-label="${f.l}"><option value="">All ${f.l}</option>${(typeof f.o==='function'?f.o():f.o).map(o=>`<option>${esc(o)}</option>`).join('')}</select>`).join('')}</div><div class="scr"><table><thead><tr>${c.cols.map(x=>`<th>${x.l}</th>`).join('')}<th>Actions</th></tr></thead><tbody id="tb"></tbody></table></div><div class="pg" id="pg"></div></div>`;

    /* ---- filtering ---- */
    const rows = () => DB.getData(c.coll).filter(r =>
      (
        !q ||
        JSON.stringify(Object.values(r).filter(v => typeof v !== 'object')).toLowerCase().includes(q) ||
        (c.sk || []).some(k => String(k.split('.').reduce((a, b) => a?.[b], r) || '').toLowerCase().includes(q))
      ) &&
      Object.entries(flt).every(([k, v]) => !v || String(r[k]) === v)
    );

    /* ---- table rendering ---- */
    const draw = () => {
      const l = rows(),
            pages = Math.max(1, Math.ceil(l.length / per));
      page = Math.min(page, pages);

      $('#tb').innerHTML = l.slice((page - 1) * per, page * per).map(r => `<tr>${c.cols.map(x=>`<td>${x.r?x.r(r):esc(r[x.k]??'')}</td>`).join('')}<td class="ac-c"><button class="btn sm gh" data-v="${r.id}">View</button>${c.edit===false?'':`<button class="btn sm gh" data-e="${r.id}">Edit</button>`}${(c.extra||[]).map(x=>x.show?.(r)===false?'':`<button class="btn sm gh" data-x="${x.k}" data-id="${r.id}">${x.l}</button>`).join('')}${c.del===false?'':`<button class="btn sm dg" data-d="${r.id}">Delete</button>`}</td></tr>`).join('') || `<tr><td colspan="${c.cols.length+1}" class="empty">No records found.</td></tr>`;

      $('#pg').innerHTML = `<span>${l.length} record${l.length==1?'':'s'}</span><span><button class="btn sm gh" id="pv" ${page<2?'disabled':''}>‹ Prev</button> ${page}/${pages} <button class="btn sm gh" id="nx" ${page>=pages?'disabled':''}>Next ›</button></span>`;

      $('#pv').onclick = () => {
        page--;
        draw();
      };
      $('#nx').onclick = () => {
        page++;
        draw();
      };
    };

    /* ---- add / edit form ---- */
    const form = r => {
      const m = A.modal(`<h2>${r?'Edit':'Add'} ${c.one}</h2><form class="f" id="ef" novalidate>${c.fields.map(f=>A.field(f,r?.[f.k])).join('')}<div class="full fa"><button type="button" class="btn gh" id="cx">Cancel</button>${c.again&&!r?'<button type="button" class="btn gh" id="sa"><i class="bi bi-plus-lg"></i> Save &amp; add another</button>':''}<button class="btn ac" type="submit">Save</button></div></form>`);

      const fm = $('#ef', m);
      let again = false;
      const sa = $('#sa', m);
      if (sa) sa.onclick = () => {
        again = true;
        fm.requestSubmit();
      };

      A.bindImgs(fm);
      A.bindOpts(fm);

      /* products: category -> sub-category (type) dropdown */
      if (c.coll === 'products') {
        const cs = fm.elements.category,
              ss = fm.elements.subcategory,
              fill = v => {
                const k = Cats.all().find(x => x.name === cs.value),
                      l = Cats.subs(k);
                ss.innerHTML = '<option value="">— none —</option>' + l.map(x => `<option ${x===v?'selected':''}>${esc(x)}</option>`).join('') + '<option value="__new">+ Add a new type…</option>';
              };

        fill(r?.subcategory || '');
        cs.onchange = () => fill('');
        ss.onchange = async () => {
          if (ss.value !== '__new') return;
          const k = Cats.all().find(x => x.name === cs.value),
                nm = (prompt('Name of the new type for ' + cs.value + ' (e.g. Recliners)') || '').trim();
          if (k && nm) {
            const cur = Cats.subs(k);
            if (!cur.includes(nm)) {
              try {
                await DB.updateItem('categories', k.id, { subcategories: [...cur, nm] });
              } catch (x) {
                A.toast(x.message || 'Could not add that type', 1);
                fill('');
                return;
              }
            }
            fill(nm);
          } else fill('');
        };
      }

      $('#cx').onclick = () => A.close();

      fm.onsubmit = async e => {
        e.preventDefault();
        const bad = c.fields.find(f => f.req && !String(fm.elements[f.k]?.value || '').trim());
        if (bad) return A.toast(bad.l + ' is required', 1);
        let o = A.read(fm, c.fields, r || {});
        if (c.before) o = c.before(o, !r);
        const sb = fm.querySelector('button.ac');
        if (sb) sb.disabled = true;
        try {
          r ? await DB.updateItem(c.coll, r.id, o) : await DB.addItem(c.coll, o);
        } catch (x) {
          if (sb) sb.disabled = false;
          const el = x.field && fm.elements[x.field];
          if (el && el.focus) el.focus();
          return A.toast(x.message || 'Could not save', 1);
        }
        if (c.after) c.after(r, o);
        A.close();
        A.toast(c.one + ' saved' + (DB.warnings && DB.warnings.length ? ' — ' + DB.warnings[0] : ''));
        draw();
        if (again) {
          again = false;
          setTimeout(() => form(null), 150);
        }
      };
    };

    /* ---- detail view ---- */
    const view = r => {
      const m = A.modal(`<h2>${c.one} details</h2>${c.detail?c.detail(r):`<dl class="kv">${(c.fields||[]).filter(f=>!f.h).map(f=>`<dt>${f.l}</dt><dd>${f.t==='image'?(r[f.k]?`<img src="${IS(esc(r[f.k]))}" style="width:120px;border-radius:8px">`:''):f.t==='images'?(r[f.k]||[]).map(s=>`<img src="${s.startsWith('data:')||s.startsWith('http')?'':'../'}${esc(s)}" style="width:70px;height:70px;object-fit:cover;border-radius:8px;margin:0 4px 4px 0">`).join(''):f.t==='file'?(r[f.k]?`<a href="../api/admin-file.php?t=${f.file}&id=${r.id}" target="_blank" rel="noopener">Open ${esc(r[f.k])}</a> &nbsp;·&nbsp; <a href="../api/admin-file.php?t=${f.file}&id=${r.id}&download=1">Download</a>`:'No file'):f.t==='check'?(r[f.k]?'Yes':'No'):esc(Array.isArray(r[f.k])?r[f.k].join(', '):r[f.k]??'')}</dd>`).join('')}<dt>Created</dt><dd>${fdate(r.createdAt||Date.now())}</dd></dl>`}<div class="fa"><button class="btn gh" id="cx">Close</button></div>`);
      $('#cx').onclick = () => A.close();
    };

    /* ---- event wiring ---- */
    ct.onclick = async e => {
      const b = e.target.closest('button');
      if (!b) return;
      const D = b.dataset,
            get = id => DB.getItemById(c.coll, id);
      if (D.v) view(get(D.v));
      else if (D.e) form(get(D.e));
      else if (D.d) {
        if (confirm('Delete this record permanently?')) {
          try {
            await DB.deleteItem(c.coll, D.d);
            A.toast('Deleted');
          } catch (x) {
            A.toast(x.message || 'Could not delete', 1);
          }
          draw();
        }
      } else if (D.x) {
        try {
          await c.extra.find(x => x.k === D.x).run(get(D.id));
        } catch (x) {
          A.toast(x.message || 'Could not complete that action', 1);
        }
        draw();
      } else if (b.id === 'ad') form(null);
    };

    ct.addEventListener('change', async e => {
      const s = e.target.closest('select[data-s]');
      if (s) {
        try {
          await DB.updateItem(c.coll, s.dataset.s, { [s.dataset.k]: s.value });
          A.toast('Updated');
        } catch (x) {
          A.toast(x.message || 'Could not update', 1);
        }
        draw();
        return;
      }
      const n = e.target.closest('input[data-n]');
      if (n) {
        try {
          await DB.updateItem(c.coll, n.dataset.n, { [n.dataset.k]: +n.value });
          A.toast('Updated');
        } catch (x) {
          A.toast(x.message || 'Could not update', 1);
          draw();
        }
        return;
      }
      const f = e.target.closest('select[data-f]');
      if (f) {
        flt[f.dataset.f] = f.value;
        page = 1;
        draw();
      }
    });

    $('#q').oninput = e => {
      q = e.target.value.toLowerCase();
      page = 1;
      draw();
    };

    draw();
  },

  /* status <select> cell renderer used by CFG column definitions */
  stSel: (coll, k, opts) => r => `<select class="st" data-s="${r.id}" data-k="${k}">${opts.map(o=>`<option ${o==r[k]?'selected':''}>${o}</option>`).join('')}</select>`,

  /* ------------------------------------------------------------------------
     Custom pages: dashboard, content, settings
     ------------------------------------------------------------------------ */

  pages: {

    dashboard() {
      const o = DB.getData('orders'),
            ps = DB.getData('products'),
            cu = DB.getData('customers'),
            inq = DB.getData('inquiries'),
            fb = DB.getData('feedback');

      const rev = o.filter(x => x.orderStatus !== 'Cancelled').reduce((a, x) => a + x.total, 0);

      /* sales by month */
      const mo = {};
      o.forEach(x => {
        if (x.orderStatus === 'Cancelled') return;
        const k = new Date(x.createdAt).toLocaleString('en-IN', { month: 'short' });
        mo[k] = (mo[k] || 0) + x.total;
      });
      const mk = Object.keys(mo).slice(-7).reverse(),
            mx = Math.max(...mk.map(k => mo[k]), 1);

      /* order status statistics (donut) */
      const sc = {};
      o.forEach(x => sc[x.orderStatus] = (sc[x.orderStatus] || 0) + 1);
      const col = {
        Pending: '#d9a441',
        Confirmed: '#6c8ebf',
        Processing: '#8e7cc3',
        Shipped: '#4a90a4',
        Delivered: '#4f8a5b',
        Cancelled: '#b24a3a'
      };
      let acc = 0;
      const tot = o.length || 1,
            grad = Object.entries(sc).map(([k, v]) => {
              const s = acc / tot * 100;
              acc += v;
              return `${col[k]} ${s}% ${acc/tot*100}%`;
            }).join(',');

      /* popular products */
      const pop = {};
      o.forEach(x => x.products.forEach(p => pop[p.name] = (pop[p.name] || 0) + p.qty));

      $('#ct').innerHTML = `<div class="ph"><div><h1>Dashboard</h1><p>Welcome back. Orders, enquiries and customers saved on this browser are listed here. Every order is also e-mailed to sales@ (copy info@).</p></div></div><div class="cards">${[['bi-box-seam','Total products',ps.length],['bi-receipt','Total orders',o.length],['bi-people','Customers',cu.length],['bi-currency-rupee','Revenue',money(rev)],['bi-chat-dots','Inquiries',inq.length],['bi-hourglass-split','Pending inquiries',inq.filter(i=>i.status==='New').length]].map(x=>`<div class="stat"><i class="bi ${x[0]}"></i><small>${x[1]}</small><b>${x[2]}</b></div>`).join('')}</div>
   <div class="g2"><div class="pn"><h3>Sales by month</h3><div class="bars">${mk.map(k=>`<div><em>${money(Math.round(mo[k]/1000))}k</em><span style="height:${mo[k]/mx*150}px"></span>${k}</div>`).join('')}</div></div><div class="pn"><h3>Order statistics</h3><div class="donut" style="background:conic-gradient(${grad||'#eee 0 100%'})"></div><div class="leg">${Object.entries(sc).map(([k,v])=>`<span><i style="background:${col[k]}"></i>${k}: <b>${v}</b></span>`).join('')}</div></div></div>
   <div class="g2b"><div class="pn"><h3>Recent orders</h3><table>${o.slice(0,5).map(x=>`<tr><td>${x.orderId}</td><td>${esc(x.customer.name)}</td><td>${money(x.total)}</td><td>${pill(x.orderStatus)}</td></tr>`).join('')}</table></div><div class="pn"><h3>Popular products</h3><table>${Object.entries(pop).sort((a,b)=>b[1]-a[1]).slice(0,5).map(([k,v])=>`<tr><td>${esc(k)}</td><td><b>${v}</b> sold</td></tr>`).join('')}</table></div></div><div class="pn" style="margin-top:1rem"><h3>Recent feedback</h3><table>${fb.slice(0,4).map(f=>`<tr><td>${esc(f.name)}</td><td>${'★'.repeat(f.rating)}</td><td>${esc(f.content.slice(0,80))}…</td><td>${pill(f.status)}</td></tr>`).join('')}</table></div>`;
    },

    content() {
      const c = DB.getData('content', {});

      const S = [
        ['Announcement bar', [
          ['announcement', 'Messages (one per line)', 'lines']
        ]],
        ['Homepage hero (3 slides)', [0, 1, 2].flatMap(i => [
          [`hero.${i}.title`, `Slide ${i+1} title`],
          [`hero.${i}.sub`, `Slide ${i+1} text`],
          [`hero.${i}.image`, `Slide ${i+1} image`, 'image'],
          [`hero.${i}.cta`, `Slide ${i+1} button`]
        ])],
        ['Brand story', [
          ['story.title', 'Title'],
          ['story.text', 'Text', 'textarea'],
          ['story.image', 'Image', 'image']
        ]],
        ['Custom furniture banner', [
          ['custom.title', 'Title'],
          ['custom.text', 'Text', 'textarea'],
          ['custom.image', 'Image', 'image']
        ]],
        ['About page', [
          ['about.vision', 'Vision', 'textarea'],
          ['about.mission', 'Mission', 'textarea'],
          ['about.philosophy', 'Philosophy', 'textarea']
        ]],
        ['Contact information', [
          ['contact.address', 'Address'],
          ['contact.phone', 'Phone'],
          ['contact.email', 'Email'],
          ['contact.hours', 'Hours']
        ]],
        ['Social links', [
          ['social.instagram', 'Instagram'],
          ['social.facebook', 'Facebook'],
          ['social.pinterest', 'Pinterest']
        ]],
        ['Footer & newsletter', [
          ['footer.description', 'Footer description', 'textarea'],
          ['newsletter.title', 'Newsletter title'],
          ['newsletter.text', 'Newsletter text']
        ]],
        ['Homepage sections (show/hide)', Object.keys(c.sections || {}).map(k => [
          `sections.${k}`,
          k[0].toUpperCase() + k.slice(1),
          'check'
        ])]
      ];

      A.objForm(
        'content',
        S,
        'Website content',
        'Edit homepage, announcement bar, brand story, footer and more. Featured products and testimonials are controlled from Products and Feedback.'
      );
    },

    settings() {
      A.objForm(
        'settings',
        [
          ['Store information', [
            ['storeName', 'Store name'],
            ['logo', 'Logo', 'image'],
            ['currency', 'Currency symbol'],
            ['address', 'Address']
          ]],
          ['Contact', [
            ['phone', 'Phone'],
            ['email', 'Email']
          ]],
          ['Shipping & tax', [
            ['shippingFlat', 'Flat shipping (₹)', 'number'],
            ['freeShippingAbove', 'Free shipping above (₹)', 'number'],
            ['taxPercent', 'Tax % (included in price)', 'number']
          ]],
          ['Online payment (UPI / QR)', [
            ['upiId', 'Your UPI ID (e.g. name@bank)'],
            ['upiName', 'Payee name (shown in the customer\'s UPI app)'],
            ['payQr', 'Static QR image (optional, used only if no UPI ID is set)', 'image'],
            ['payNote', 'Note shown on the payment page (optional)']
          ]],
          ['Admin profile', [
            ['adminName', 'Admin name'],
            ['adminEmail', 'Admin email']
          ]]
        ],
        'Settings',
        'Store, shipping, tax, online payment and admin profile. '
      );
    }
  },

  /* ------------------------------------------------------------------------
     Object-form engine (used by content & settings pages)
     ------------------------------------------------------------------------ */

  objForm(coll, S, title, sub) {
    const d = DB.getData(coll, {}),
          get = (o, p) => p.split('.').reduce((a, b) => a?.[b], o),
          set = (o, p, v) => {
            const k = p.split('.');
            k.slice(0, -1).reduce((a, b) => a[b] ??= {}, o)[k.at(-1)] = v;
          };

    $('#ct').innerHTML = `<div class="ph"><div><h1>${title}</h1><p>${sub}</p></div></div><form id="of">${S.map(([h,fs])=>`<div class="pn" style="margin-bottom:1rem"><h3>${h}</h3><div class="f">${fs.map(([p,l,t])=>{const v=get(d,p);return t==='lines'?A.field({k:p,l,t:'textarea'},(v||[]).join('\n')):A.field({k:p,l,t},v)}).join('')}</div></div>`).join('')}<button class="btn ac">Save changes</button></form>`;

    A.bindImgs($('#of'));

    $('#of').onsubmit = async e => {
      e.preventDefault();
      const n = JSON.parse(JSON.stringify(d));
      S.forEach(([h, fs]) => fs.forEach(([p, l, t]) => {
        let v;
        const w = $(`.imgw[data-k="${p}"]`, e.target);
        if (t === 'image') v = Media.sanitize(w._v?.[0] || '');
        else {
          const i = e.target.elements[p];
          v =
            t === 'check' ? i.checked
            : t === 'number' ? +i.value
            : t === 'lines' ? i.value.split('\n').map(s => s.trim()).filter(Boolean)
            : i.value.trim();
        }
        set(n, p, v);
      }));
      try {
        await DB.saveData(coll, n);
        A.toast('Saved — changes are live on the website');
      } catch (x) {
        A.toast(x.message || 'Could not save', 1);
      }
    };
  }
};

/* ==========================================================================
   CATEGORY / OPTION HELPERS & CRUD CONFIGURATION
   ========================================================================== */

const catOpts = () => Cats.leaf().map(c => c.name),
      catPairs = () => Cats.leaf().map(c => [c.name, (Cats.isChild(c) ? c.parent + ' › ' : '') + c.name]),
      topOpts = () => [
        ['', '— Main category (no parent) —'],
        ...Cats.top().map(c => [c.name, c.name])
      ];

const subOpts = () => [...new Set(Cats.all().flatMap(c => Cats.subs(c)))];

const slugify = s => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

const OS = ['Pending', 'Confirmed', 'Processing', 'Shipped', 'Delivered', 'Cancelled'];

const CFG = {

  /* ---------------------------------------------------------------- products */
  products: {
    coll: 'products',
    title: 'Products',
    one: 'product',
    sub: 'Manage catalogue, pricing, inventory and merchandising flags.',
    again: true,
    extra: [
      {
        k: 'dup',
        l: 'Duplicate',
        run: async r => {
          const n = { ...r };
          delete n.id;
          delete n.productId;
          delete n.createdAt;
          n.name = r.name + ' (copy)';
          n.slug = slugify(n.name) + '-' + Math.random().toString(36).slice(2, 5);
          await DB.addItem('products', n);
          A.toast('Duplicated — edit the copy');
        }
      }
    ],
    sk: ['category', 'subcategory', 'name', 'productId'],
    filters: [
      { k: 'category', l: 'categories', o: catOpts },
      { k: 'subcategory', l: 'sub-categories', o: subOpts },
      { k: 'status', l: 'status', o: ['Active', 'Inactive'] }
    ],
    cols: [
      { l: 'Image', r: p => `<img class="th" src="${IS(p.images[0])}" alt="">` },
      { l: 'Name', r: p => `<b>${esc(p.name)}</b><br><small>${p.productId}</small>` },
      {
        l: 'Category',
        r: p => `${(()=>{const k=Cats.all().find(c=>c.name===p.category);return k&&Cats.isChild(k)?'<small style="opacity:.6">'+esc(k.parent)+' › </small>':''})()}${esc(p.category||'')}${p.subcategory?`<br><small style="opacity:.7">${esc(p.subcategory)}</small>`:''}`
      },
      { l: 'Price', r: p => `${money(p.discountPrice||p.price)}<br><s style="color:#999">${money(p.price)}</s>` },
      { l: 'Qty', r: p => `<input class="num" type="number" min="0" value="${p.quantity}" data-n="${p.id}" data-k="quantity" aria-label="Quantity">` },
      {
        l: 'Flags',
        r: p => [p.featured && 'Featured', p.bestSeller && 'Best seller', p.newArrival && 'New']
          .filter(Boolean)
          .map(x => `<span class="pill y">${x}</span>`)
          .join(' ')
      },
      { l: 'Status', r: p => pill(p.status) }
    ],
    fields: [
      { h: '1 · Basics' },
      { k: 'name', l: 'Product name', req: 1, full: 1, hint: 'e.g. Oslo 3-Seater Sofa' },
      { k: 'category', l: 'Category (room / department)', t: 'select', o: catPairs, hint: 'Pick where it appears in the shop. Home Furniture rooms are listed as “Home Furniture › Living Room”.' },
      { k: 'subcategory', l: 'Type (sub-category)', t: 'select', o: () => [''], hint: 'Choose “+ Add a new type…” to create one on the spot.' },
      { k: 'material', l: 'Material', full: 1, hint: 'e.g. Teak frame, linen blend' },
      { h: '2 · Price & stock' },
      { k: 'price', l: 'Price / MRP (₹)', t: 'number', req: 1 },
      { k: 'discountPrice', l: 'Sale price (₹)', t: 'number', hint: 'Leave 0 for no discount. Must be lower than the MRP.' },
      { k: 'quantity', l: 'Quantity in stock', t: 'number' },
      { k: 'status', l: 'Status', t: 'select', o: ['Active', 'Inactive'], hint: 'Inactive hides the product from the shop.' },
      { h: '3 · Photos' },
      { k: 'images', l: 'Product images (up to 5)', t: 'images', max: 5, hint: 'The first image is the main photo. Upload JPG/PNG/WebP up to 2 MB, or pick from the library.' },
      { h: '4 · Description' },
      { k: 'shortDescription', l: 'Short description', t: 'textarea' },
      { k: 'longDescription', l: 'Long description', t: 'textarea' },
      { h: '5 · Size, colour & options', sub: 'optional' },
      { k: 'height', l: 'Height (cm)', t: 'number' },
      { k: 'width', l: 'Width (cm)', t: 'number' },
      { k: 'length', l: 'Length (cm)', t: 'number' },
      { k: 'weight', l: 'Weight (kg)', t: 'number' },
      { k: 'color', l: 'Colour name' },
      { k: 'colors', l: 'Colour swatches (hex)', t: 'list', hint: 'e.g. #b18a63, #6a4934' },
      { k: 'optionsText', l: 'Custom options (what the customer can choose)', t: 'opts', hint: 'Tap the buttons to add choices such as Size, Fabric or Finish. Leave empty to use automatic options.' },
      { h: '6 · Labels' },
      { k: 'featured', l: 'Featured', t: 'check' },
      { k: 'bestSeller', l: 'Best seller', t: 'check' },
      { k: 'newArrival', l: 'New arrival', t: 'check' },
      { k: 'slug', l: 'Web address (auto if blank)' },
      { k: 'productId', l: 'Product ID (auto if blank)' }
    ],
    before: (o, n) => {
      o.slug = o.slug || slugify(o.name);
      {
        const all = DB.getData('products');
        let sl = o.slug,
            i = 2;
        while (all.some(x => x.slug === sl && x.id !== o.id)) sl = o.slug + '-' + i++;
        o.slug = sl;
      }
      if (o.discountPrice && o.discountPrice >= o.price) o.discountPrice = 0;
      if (n && !o.status) o.status = 'Active';
      if (!o.images.length) o.images = ['assets/images/categories/living-room.svg'];
      if (!o.colors.length) o.colors = ['#b18a63'];
      return o;
    }
  },

  /* -------------------------------------------------------------- categories */
  categories: {
    coll: 'categories',
    title: 'Categories & sub-categories',
    one: 'category',
    sub: 'Main categories (e.g. Home Furniture, Hotel & Resort Furniture), the rooms inside them (e.g. Living Room under Home Furniture) and their types (e.g. Sofas). Products pick from these.',
    filters: [
      { k: 'group', l: 'groups', o: ['Home Furniture', 'Commercial & Projects'] }
    ],
    cols: [
      { l: '#', r: c => `<b>${+c.order||'–'}</b>` },
      { l: 'Image', r: c => `<img class="th" src="${IS(c.image)}" alt="" onerror="this.onerror=null;this.src='../${esc(c.fallback||'assets/images/categories/living-room.svg')}'">` },
      {
        l: 'Category',
        r: c => `<div style="display:flex;gap:.6rem;align-items:center;${Cats.isChild(c)?'padding-left:1.4rem':''}">${Cats.isChild(c)?'<span style="opacity:.5">↳</span>':''}<i class="bi ${esc(c.icon||'bi-grid')}" style="font-size:1.25rem;color:#C9962B"></i><div><b>${esc(c.name)}</b><br><small style="opacity:.7">${esc(c.group||'')}</small></div></div>`
      },
      {
        l: 'Sub-categories',
        r: c => {
          const l = Cats.subs(c);
          return l.length
            ? `<small>${l.slice(0,4).map(esc).join(' · ')}${l.length>4?` · +${l.length-4} more`:''}</small>`
            : '<small style="opacity:.6">None yet</small>';
        }
      },
      {
        l: 'Products',
        r: c => {
          const n = Cats.names(c.name);
          return DB.getData('products').filter(p => n.includes(p.category)).length;
        }
      }
    ],
    fields: [
      { k: 'name', l: 'Category name', req: 1 },
      { k: 'parent', l: 'Sits inside (parent category)', t: 'select', o: topOpts, hint: 'Choose “Home Furniture” to make this a room inside it (like Living Room). Leave as “Main category” for a top-level category.' },
      { k: 'group', l: 'Menu group (main categories only)', t: 'select', o: ['Home Furniture', 'Commercial & Projects'] },
      { k: 'order', l: 'Order (1 = first)', t: 'number' },
      {
        k: 'icon',
        l: 'Icon',
        t: 'select',
        o: [
          'bi-grid', 'bi-lamp', 'bi-moon-stars', 'bi-cup-hot', 'bi-laptop',
          'bi-archive', 'bi-flower1', 'bi-tree', 'bi-rulers', 'bi-building',
          'bi-briefcase', 'bi-shop', 'bi-heart-pulse', 'bi-mortarboard', 'bi-cup-straw',
          'bi-moon', 'bi-door-open', 'bi-house-gear', 'bi-boxes', 'bi-stars'
        ]
      },
      { k: 'slug', l: 'Slug (auto if blank)' },
      { k: 'description', l: 'Description', t: 'textarea' },
      { k: 'subcategories', l: 'Sub-categories — one per line (e.g. Hotel Chairs, Revolving Chairs, Sofas)', t: 'lines' },
      { k: 'image', l: 'Image (upload, library or Unsplash link)', t: 'image' }
    ],
    before: o => {
      if (o.parent === o.name) o.parent = '';
      if (o.parent) {
        const pr = Cats.all().find(x => x.name === o.parent);
        if (pr) o.group = pr.group;
      }
      o.slug = o.slug || slugify(o.name);
      o.fallback = o.fallback || 'assets/images/categories/living-room.svg';
      o.image = o.image || o.fallback;
      o.order = +o.order || 99;
      o.group = o.group || 'Commercial & Projects';
      o.icon = o.icon || 'bi-grid';
      o.subcategories = o.subcategories || [];
      return o;
    }
  },

  /* ------------------------------------------------------------------ orders */
  orders: {
    coll: 'orders',
    title: 'Orders',
    del: false,
    one: 'order',
    sub: 'Orders placed through the storefront checkout appear here instantly.',
    add: false,
    edit: false,
    sk: ['customer.name', 'customer.phone'],
    filters: [
      { k: 'orderStatus', l: 'statuses', o: OS },
      { k: 'paymentStatus', l: 'payments', o: ['Pending', 'Paid', 'Cancelled'] }
    ],
    cols: [
      { k: 'orderId', l: 'Order' },
      { l: 'Customer', r: o => esc(o.customer.name) },
      { l: 'Items', r: o => o.products.reduce((a, p) => a + p.qty, 0) },
      { l: 'Total', r: o => money(o.total) },
      { l: 'Payment', r: o => esc(o.paymentMethod) + (o.payTxn ? '<br><small>Txn: <b>' + esc(o.payTxn) + '</b>' + (o.hasProof ? ' · <a href="../api/admin-file.php?t=payment&id=' + o.id + '" target="_blank" rel="noopener">View proof</a>' : '') + '</small>' : (/^Online/.test(o.paymentMethod) && o.orderStatus !== 'Cancelled' ? '<br><small style="color:#b24a3a">Awaiting payment proof</small>' : '')) + '<br>' + A.stSel('orders', 'paymentStatus', ['Pending', 'Paid', 'Cancelled'])(o) },
      { l: 'Status', r: A.stSel('orders', 'orderStatus', OS) },
      { l: 'Date', r: o => fdate(o.createdAt) }
    ],
    detail: o => `<dl class="kv"><dt>Order ID</dt><dd>${o.orderId}</dd><dt>Date</dt><dd>${fdate(o.createdAt)}</dd><dt>Customer</dt><dd>${esc(o.customer.name)} · ${esc(o.customer.phone)} · ${esc(o.customer.email)}</dd><dt>Address</dt><dd>${esc([o.customer.address1,o.customer.address2,o.customer.landmark,o.customer.area,o.customer.city,o.customer.state,o.customer.pincode].filter(Boolean).join(', '))}</dd><dt>Payment</dt><dd>${esc(o.paymentMethod)} — ${o.paymentStatus}${/^Online/.test(o.paymentMethod) ? `<br>Amount to receive: <b>${money(o.total)}</b><br>Transaction ID: ${o.payTxn ? '<b>' + esc(o.payTxn) + '</b>' : '— not sent yet'}${o.hasProof ? ` · <a href="../api/admin-file.php?t=payment&id=${o.id}" target="_blank" rel="noopener">Open screenshot</a> · <a href="../api/admin-file.php?t=payment&id=${o.id}&download=1">Download</a><br><small>Sent ${fdate(o.payProofAt)}. Check your bank / UPI app for this exact amount and ID before setting Paid.</small>` : (o.payExpiresAt && o.orderStatus !== 'Cancelled' ? `<br><small>Unpaid orders are cancelled automatically on ${fdate(o.payExpiresAt)}.</small>` : '')}` : ''}</dd><dt>Status</dt><dd>${o.orderStatus}</dd></dl><table style="margin-top:1rem">${o.products.map(p=>`<tr><td><img class="th" src="${IS(p.image)}" alt=""></td><td>${esc(p.name)}${p.options?`<br><small>${esc(p.options)}</small>`:''}${p.note?`<br><small>Note: ${esc(p.note)}</small>`:''}</td><td>× ${p.qty}</td><td>${money(p.salePrice*p.qty)}</td></tr>`).join('')}<tr><td colspan="3" align="right">Subtotal</td><td>${money(o.subtotal)}</td></tr><tr><td colspan="3" align="right">Discount</td><td>− ${money(o.discount)}</td></tr><tr><td colspan="3" align="right">Shipping</td><td>${money(o.shipping)}</td></tr><tr><td colspan="3" align="right"><b>Total</b></td><td><b>${money(o.total)}</b></td></tr></table>`
  },

  /* --------------------------------------------------------------- customers */
  customers: {
    coll: 'customers',
    add: false,
    title: 'Customers',
    one: 'customer',
    sub: 'Created automatically at checkout; editable here.',
    sk: ['city'],
    filters: [
      { k: 'state', l: 'states', o: () => [...new Set(DB.getData('customers').map(c => c.state))] }
    ],
    cols: [
      { k: 'name', l: 'Name' },
      { k: 'phone', l: 'Phone' },
      { k: 'email', l: 'Email' },
      { k: 'city', l: 'City' },
      { l: 'Orders', r: c => DB.getData('orders').filter(o => o.customer.email === c.email || o.customer.phone === c.phone).length }
    ],
    fields: [
      { k: 'name', l: 'Name', req: 1 },
      { k: 'phone', l: 'Phone' },
      { k: 'email', l: 'Email', t: 'email' },
      { k: 'address1', l: 'Address 1' },
      { k: 'address2', l: 'Address 2' },
      { k: 'landmark', l: 'Landmark' },
      { k: 'area', l: 'Area' },
      { k: 'pincode', l: 'Pincode' },
      { k: 'city', l: 'City' },
      { k: 'state', l: 'State' }
    ],
    detail: c => `<dl class="kv"><dt>Name</dt><dd>${esc(c.name)}</dd><dt>Contact</dt><dd>${esc(c.phone)} · ${esc(c.email)}</dd><dt>Address</dt><dd>${esc([c.address1,c.address2,c.landmark,c.area,c.city,c.state,c.pincode].filter(Boolean).join(', '))}</dd><dt>Orders</dt><dd>${DB.getData('orders').filter(o=>o.customer.email===c.email||o.customer.phone===c.phone).map(o=>`${o.orderId} (${money(o.total)}, ${o.orderStatus})`).join('<br>')||'None yet'}</dd></dl>`
  },

  /* --------------------------------------------------------------- inquiries */
  inquiries: {
    coll: 'inquiries',
    edit: false,
    title: 'Contact inquiries',
    one: 'inquiry',
    sub: 'Submissions from Contact and Services forms.',
    add: false,
    sk: ['category'],
    filters: [
      { k: 'status', l: 'statuses', o: ['New', 'In Progress', 'Responded', 'Closed'] },
      { k: 'category', l: 'categories', o: () => [...new Set(DB.getData('inquiries').map(i => i.category))] }
    ],
    cols: [
      { k: 'name', l: 'Name' },
      { k: 'email', l: 'Email' },
      { k: 'contactNumber', l: 'Number' },
      { k: 'category', l: 'Category' },
      { l: 'Context', r: i => esc((i.context || '').slice(0, 70)) },
      { l: 'Status', r: A.stSel('inquiries', 'status', ['New', 'In Progress', 'Responded', 'Closed']) },
      { l: 'Date', r: i => fdate(i.createdAt) }
    ],
    fields: [
      { k: 'name', l: 'Name' },
      { k: 'email', l: 'Email' },
      { k: 'contactNumber', l: 'Number' },
      { k: 'category', l: 'Category' },
      { k: 'context', l: 'Context', t: 'textarea' },
      { k: 'status', l: 'Status', t: 'select', o: ['New', 'In Progress', 'Responded', 'Closed'] }
    ]
  },

  /* ----------------------------------------------------------------- careers */
  careers: {
    coll: 'careers',
    edit: false,
    title: 'Career applications',
    one: 'application',
    sub: 'Click a resume to open it. Files are stored privately on the server.',
    add: false,
    filters: [
      { k: 'status', l: 'statuses', o: ['New', 'Reviewing', 'Shortlisted', 'Interview', 'Rejected', 'Hired'] },
      { k: 'position', l: 'positions', o: () => [...new Set(DB.getData('careers').map(i => i.position))] }
    ],
    cols: [
      { k: 'name', l: 'Name' },
      { k: 'email', l: 'Email' },
      { k: 'contactNumber', l: 'Number' },
      { k: 'position', l: 'Position' },
      { l: 'Resume', r: i => i.resume ? `<a href="../api/admin-file.php?t=career&id=${i.id}" target="_blank" rel="noopener">${esc(i.resume)}</a>` : '—' },
      { l: 'Status', r: A.stSel('careers', 'status', ['New', 'Reviewing', 'Shortlisted', 'Interview', 'Rejected', 'Hired']) },
      { l: 'Date', r: i => fdate(i.createdAt) }
    ],
    fields: [
      { k: 'name', l: 'Name' },
      { k: 'email', l: 'Email' },
      { k: 'contactNumber', l: 'Number' },
      { k: 'position', l: 'Position' },
      { k: 'experience', l: 'Experience' },
      { k: 'resume', l: 'Resume file', t: 'file', file: 'career' },
      { k: 'portfolio', l: 'Portfolio' },
      { k: 'context', l: 'Message', t: 'textarea' },
      { k: 'status', l: 'Status', t: 'select', o: ['New', 'Reviewing', 'Shortlisted', 'Interview', 'Rejected', 'Hired'] }
    ]
  },

  /* ----------------------------------------------------------------- vendors */
  vendors: {
    coll: 'vendors',
    edit: false,
    title: 'Vendor applications',
    one: 'vendor',
    sub: 'Vendor registrations from the public form.',
    add: false,
    filters: [
      { k: 'status', l: 'statuses', o: ['New', 'Reviewing', 'Approved', 'Rejected'] }
    ],
    cols: [
      { k: 'businessName', l: 'Business' },
      { k: 'contactPerson', l: 'Contact' },
      { k: 'email', l: 'Email' },
      { k: 'phone', l: 'Phone' },
      { k: 'category', l: 'Category' },
      { k: 'gstNumber', l: 'GST' },
      { l: 'Status', r: A.stSel('vendors', 'status', ['New', 'Reviewing', 'Approved', 'Rejected']) }
    ],
    fields: [
      { k: 'businessName', l: 'Business' },
      { k: 'contactPerson', l: 'Contact person' },
      { k: 'email', l: 'Email' },
      { k: 'phone', l: 'Phone' },
      { k: 'category', l: 'Category' },
      { k: 'address', l: 'Address' },
      { k: 'gstNumber', l: 'GST' },
      { k: 'website', l: 'Website' },
      { k: 'portfolio', l: 'Portfolio file', t: 'file', file: 'vendor' },
      { k: 'productsServices', l: 'Products/services', t: 'textarea' },
      { k: 'message', l: 'Message', t: 'textarea' },
      { k: 'status', l: 'Status', t: 'select', o: ['New', 'Reviewing', 'Approved', 'Rejected'] }
    ]
  },

  /* ---------------------------------------------------------------- feedback */
  feedback: {
    coll: 'feedback',
    title: 'Feedback',
    one: 'feedback',
    sub: 'Approve, reject or feature reviews shown on the website.',
    add: false,
    filters: [
      { k: 'status', l: 'statuses', o: ['Pending', 'Approved', 'Rejected'] }
    ],
    cols: [
      { k: 'name', l: 'Customer' },
      { l: 'Rating', r: f => '★'.repeat(f.rating) },
      { k: 'productOrService', l: 'About' },
      { l: 'Content', r: f => esc(f.content.slice(0, 70)) + '…' },
      { l: 'Status', r: f => pill(f.status) + (f.featured ? ' <span class="pill y">Featured</span>' : '') },
      { l: 'Date', r: f => fdate(f.createdAt) }
    ],
    extra: [
      { k: 'ap', l: 'Approve', run: f => DB.updateItem('feedback', f.id, { status: 'Approved' }) },
      { k: 'rj', l: 'Reject', run: f => DB.updateItem('feedback', f.id, { status: 'Rejected', featured: false }) },
      { k: 'ft', l: 'Feature', run: f => DB.updateItem('feedback', f.id, { featured: !f.featured, status: 'Approved' }) }
    ],
    fields: [
      { k: 'name', l: 'Name' },
      { k: 'contactNumber', l: 'Contact' },
      { k: 'email', l: 'Email' },
      { k: 'rating', l: 'Rating', t: 'number' },
      { k: 'productOrService', l: 'Product / service' },
      { k: 'content', l: 'Content', t: 'textarea' },
      { k: 'status', l: 'Status', t: 'select', o: ['Pending', 'Approved', 'Rejected'] },
      { k: 'featured', l: 'Featured', t: 'check' }
    ]
  },

  /* ----------------------------------------------------------------- gallery */
  gallery: {
    coll: 'gallery',
    title: 'Gallery',
    one: 'image',
    sub: 'Images shown on the public gallery and homepage inspiration strip.',
    filters: [
      { k: 'category', l: 'categories', o: ['Living Room', 'Bedroom', 'Dining', 'Office', 'Custom Furniture', 'Projects', 'Interiors'] }
    ],
    cols: [
      { l: 'Image', r: g => `<img class="th" src="${g.image.startsWith('data:')||g.image.startsWith('http')?'':'../'}${esc(g.image)}" alt="">` },
      { k: 'title', l: 'Title' },
      { k: 'category', l: 'Category' },
      { k: 'caption', l: 'Caption' },
      { l: 'Featured', r: g => g.featured ? 'Yes' : '—' }
    ],
    fields: [
      { k: 'title', l: 'Title', req: 1 },
      { k: 'category', l: 'Category', t: 'select', o: ['Living Room', 'Bedroom', 'Dining', 'Office', 'Custom Furniture', 'Projects', 'Interiors'] },
      { k: 'caption', l: 'Caption' },
      { k: 'image', l: 'Image', t: 'image' },
      { k: 'featured', l: 'Featured', t: 'check' }
    ],
    before: o => {
      o.image = o.image || 'assets/images/gallery/g1.svg';
      return o;
    }
  },

  /* ---------------------------------------------------------------- projects */
  projects: {
    coll: 'projects',
    title: 'Projects',
    one: 'project',
    sub: 'Portfolio projects and their detail pages.',
    filters: [
      { k: 'category', l: 'categories', o: ['Residential', 'Commercial', 'Hospitality', 'Office', 'Custom Projects'] },
      { k: 'status', l: 'status', o: ['Published', 'Unpublished'] }
    ],
    cols: [
      { l: 'Cover', r: p => `<img class="th" src="${p.coverImage.startsWith('data:')||p.coverImage.startsWith('http')?'':'../'}${esc(p.coverImage)}" alt="">` },
      { k: 'name', l: 'Name' },
      { k: 'category', l: 'Category' },
      { k: 'location', l: 'Location' },
      { k: 'completionDate', l: 'Completed' },
      { l: 'Status', r: p => pill(p.status) }
    ],
    fields: [
      { k: 'name', l: 'Name', req: 1 },
      { k: 'category', l: 'Category', t: 'select', o: ['Residential', 'Commercial', 'Hospitality', 'Office', 'Custom Projects'] },
      { k: 'location', l: 'Location' },
      { k: 'completionDate', l: 'Completion date', t: 'month' },
      { k: 'description', l: 'Description', t: 'textarea' },
      { k: 'coverImage', l: 'Cover image', t: 'image' },
      { k: 'images', l: 'Gallery images', t: 'images', max: 8 },
      { k: 'productsUsed', l: 'Furniture used', t: 'list', full: 1 },
      { k: 'status', l: 'Status', t: 'select', o: ['Published', 'Unpublished'] }
    ],
    before: o => {
      o.coverImage = o.coverImage || o.images[0] || 'assets/images/projects/lakeview-residence-1.svg';
      if (!o.images.length) o.images = [o.coverImage];
      return o;
    }
  },

  /* ---------------------------------------------------------------- services */
  services: {
    coll: 'services',
    title: 'Services',
    one: 'service',
    sub: 'Shown on the Services page with inquiry forms. Use "Order" to change the position on the website.',
    filters: [
      { k: 'status', l: 'status', o: ['Published', 'Unpublished'] }
    ],
    cols: [
      { l: '#', r: s => `<b>${+s.order||'–'}</b>` },
      { l: 'Image', r: s => `<img class="th" src="${/^(data:|https?:)/.test(s.image||'')?'':'../'}${esc(s.image||'')}" alt="" onerror="this.onerror=null;this.src='../${esc(s.fallback||'assets/images/services/interior-design.svg')}'">` },
      { l: 'Service', r: s => `<div style="display:flex;gap:.6rem;align-items:center"><i class="bi ${esc(s.icon||'bi-stars')}" style="font-size:1.3rem;color:var(--ac,#C9962B)"></i><div><b>${esc(s.name)}</b><br><small style="opacity:.7">${esc(s.tagline||'')}</small></div></div>` },
      { l: 'Details', r: s => `<small>${esc((s.description||'').slice(0,90))}${(s.description||'').length>90?'…':''}</small><br><small style="opacity:.7">${(s.benefits||[]).length} benefits</small>` },
      { k: 'cta', l: 'Button' },
      { l: 'Status', r: s => pill(s.status) }
    ],
    fields: [
      { k: 'name', l: 'Service name', req: 1 },
      { k: 'tagline', l: 'Short tagline' },
      { k: 'order', l: 'Order on website (1 = first)', t: 'number' },
      { k: 'icon', l: 'Icon', t: 'select', o: ['bi-vector-pen', 'bi-tools', 'bi-rulers', 'bi-boxes', 'bi-kanban', 'bi-house-check', 'bi-stars', 'bi-hammer', 'bi-truck', 'bi-building', 'bi-lamp', 'bi-tree'] },
      { k: 'slug', l: 'Slug (auto if blank)' },
      { k: 'description', l: 'Description', t: 'textarea', full: 1 },
      { k: 'benefits', l: 'Benefits (comma separated)', t: 'list', full: 1 },
      { k: 'image', l: 'Image (upload, library or Unsplash link)', t: 'image' },
      { k: 'cta', l: 'Button text' },
      { k: 'status', l: 'Status', t: 'select', o: ['Published', 'Unpublished'] }
    ],
    before: o => {
      o.slug = o.slug || slugify(o.name);
      o.fallback = o.fallback || 'assets/images/services/interior-design.svg';
      o.image = o.image || o.fallback;
      o.cta = o.cta || 'Request this service';
      o.order = +o.order || 99;
      o.icon = o.icon || 'bi-stars';
      return o;
    }
  }
};

/* ==========================================================================
   BOOTSTRAP
   ========================================================================== */

document.addEventListener('DOMContentLoaded', () => DB.ready.then(A.init));