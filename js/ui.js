/* Shared UI: shell (header/footer), drawers, modals, forms, product cards, motion */

/* ==========================================================================
   UI OBJECT
   ========================================================================== */

const UI = {

  /* ------------------------------------------------------------------------
     Toast, overlay, drawers & modal
     ------------------------------------------------------------------------ */

  toast(m, err) {
    let t = $('#toast');
    if (!t) {
      t = document.createElement('div');
      t.id = 'toast';
      t.className = 'toast';
      t.setAttribute('role', 'status');
      document.body.append(t);
    }
    t.textContent = m;
    t.classList.toggle('err', !!err);
    t.classList.add('on');
    clearTimeout(t._t);
    t._t = setTimeout(() => t.classList.remove('on'), 3000);
  },

  ovl(on) {
    let o = $('#ovl');
    if (!o) {
      o = document.createElement('div');
      o.id = 'ovl';
      o.className = 'ovl';
      o.onclick = () => UI.closeAll();
      document.body.append(o);
    }
    o.classList.toggle('on', on);
  },

  closeAll() {
    $$('.drawer.on,.search.on').forEach(d => d.classList.remove('on'));
    $$('.modal.on').forEach(m => m.classList.remove('on'));
    UI.ovl(false);
    document.body.style.overflow = '';
    document.documentElement.classList.remove('no-scroll');
    document.body.classList.remove('no-scroll');
  },

  open(el) {
    UI.closeAll();
    el.classList.add('on');
    if (!el.classList.contains('search')) UI.ovl(true);
    document.body.style.overflow = 'hidden';
    document.documentElement.classList.add('no-scroll');
    document.body.classList.add('no-scroll');
  },

  modal(html, wide) {
    let m = $('#modal');
    if (!m) {
      m = document.createElement('div');
      m.id = 'modal';
      m.className = 'modal';
      m.setAttribute('role', 'dialog');
      m.setAttribute('aria-modal', 'true');
      m.innerHTML = '<div class="bx"><button class="x" aria-label="Close">×</button><div id="mb"></div></div>';
      m.onclick = e => {
        if (e.target === m || e.target.classList.contains('x')) UI.closeAll();
      };
      document.body.append(m);
    }
    m.classList.toggle('wide', !!wide);
    $('#mb').innerHTML = html;
    UI.open(m);
    return $('#mb');
  },

  /* ------------------------------------------------------------------------
     Stars, product card & quick view
     ------------------------------------------------------------------------ */

  stars: n => '<span class="stars" aria-label="' + n + ' out of 5">' + '★'.repeat(n) + '<span style="opacity:.3">' + '★'.repeat(5 - n) + '</span></span>',

  card(p) {
    const d = Shop.pct(p);
    return `<article class="pc rv"><div class="im"><div class="bd">${p.newArrival?'<span>New</span>':''}${p.bestSeller?'<span>Best Seller</span>':''}${d?`<span class="sale">-${d}%</span>`:''}</div><a href="product.html?slug=${p.slug}" aria-label="${esc(p.name)}"><img src="${p.images[0]}" alt="${esc(p.name)}" loading="lazy" width="600" height="750"><img src="${p.images[1]||p.images[0]}" alt="" loading="lazy" aria-hidden="true"></a><div class="pa"><button data-qv="${p.id}" aria-label="Quick view"><i class="bi bi-eye"></i></button></div><div class="pcb"><a class="btn-fw" href="product.html?slug=${p.slug}"><i class="bi bi-sliders"></i> Choose options</a></div></div><div class="pi"><small>${esc(p.category)}</small><h3><a href="product.html?slug=${p.slug}">${esc(p.name)}</a></h3><div class="pr"><b>${money(Shop.sale(p))}</b>${d?`<s>${money(p.price)}</s><em>${d}% off</em>`:''}</div><div class="sw">${(p.colors||[]).map(c=>`<i style="background:${c}" title="${COLOR_NAMES[c]||c}"></i>`).join('')}</div><span class="cust"><i class="bi bi-rulers"></i> Custom size &amp; options</span></div></article>`;
  },

  quick(id) {
    const p = DB.getItemById('products', id);
    if (!p) return;
    const d = Shop.pct(p);
    UI.modal(`<div class="g2" style="gap:1.5rem"><img src="${p.images[0]}" alt="${esc(p.name)}" style="border-radius:4px"><div><small class="eyebrow">${esc(p.category)}</small><h2 style="font-size:2.2rem;margin:.5rem 0">${esc(p.name)}</h2><div class="pr"><b style="font-size:1.5rem">${money(Shop.sale(p))}</b>${d?`<s>${money(p.price)}</s>`:''}</div><p style="margin:1rem 0;color:var(--mut)">${esc(p.shortDescription)}</p><p class="cust" style="margin:.2rem 0 1rem"><i class="bi bi-rulers"></i> Choose size, number of chairs, fabric &amp; more</p><div class="acts"><a class="btn-fw" href="product.html?slug=${p.slug}">Choose options &amp; add to cart</a></div></div></div>`, true);
  },

  /* ------------------------------------------------------------------------
     Cart badge & mini-cart drawer
     ------------------------------------------------------------------------ */

  cartBadge() {
    const q = Shop.cart().reduce((a, c) => a + c.qty, 0);
    $$('[data-cartn]').forEach(e => {
      e.textContent = q;
      e.classList.toggle('on', q > 0);
    });
    UI.renderCart();
  },

  renderCart() {
    const b = $('#cartBody');
    if (!b) return;
    const L = Shop.lines(),
          T = Shop.totals(L);
    b.innerHTML = L.length ? L.map(l => `<div class="ci"><img src="${l.p.images[0]}" alt="${esc(l.p.name)}"><div><h4><a href="product.html?slug=${l.p.slug}">${esc(l.p.name)}</a></h4>${l.opt?`<small class="ot">${esc(l.opt)}</small>`:''}<small><b>${money(l.unitSale)}</b> each</small><div class="qty" style="margin-top:.4rem"><button data-q="${esc(l.k)}" data-d="-1" aria-label="Decrease">−</button><span>${l.qty}</span><button data-q="${esc(l.k)}" data-d="1" aria-label="Increase">+</button></div></div><button data-rm="${esc(l.k)}" aria-label="Remove"><i class="bi bi-trash"></i></button></div>`).join('') : '<div class="empty"><i class="bi bi-bag"></i><p>Your cart is empty.</p></div>';
    $('#cartFoot').innerHTML = L.length ? `<div class="sum" style="box-shadow:none;padding:0;position:static"><div class="r"><span>Subtotal</span><b>${money(T.sub-T.disc)}</b></div><div class="r"><span>Shipping</span><b>${T.ship?money(T.ship):'Free'}</b></div><div class="r"><span>Payment</span><b>Cash on Delivery</b></div></div><a class="btn-fw block" href="checkout.html">Checkout · ${money(T.total)}</a><a class="lnk" style="display:inline-block;margin-top:.8rem" href="cart.html">View cart</a>` : '<a class="btn-fw block" href="shop.html">Continue shopping</a>';
    if (typeof window.onCartChange === 'function') window.onCartChange();
  },

  /* ------------------------------------------------------------------------
     Scroll reveal, counters & drag-scroll rails
     ------------------------------------------------------------------------ */

  reveal(root = document) {
    const io = UI._io || (UI._io = new IntersectionObserver(es => es.forEach(e => {
      if (e.isIntersecting) {
        e.target.classList.add('in');
        UI._io.unobserve(e.target);
      }
    }), { threshold: .12, rootMargin: '0px 0px -6% 0px' }));

    const io2 = UI._io2 || (UI._io2 = new IntersectionObserver(es => es.forEach(e => {
      if (e.isIntersecting) {
        (e.target._rv || []).forEach(x => x.classList.add('in'));
        e.target._rv = null;
        UI._io2.unobserve(e.target);
      }
    }), { threshold: 0, rootMargin: '0px 0px -6% 0px' }));

    /* .imgrv is hidden with clip-path:inset(0 100% 0 0); Chrome then reports it as never intersecting, so it never revealed.
       Watch its parent instead and reveal the image from there. */
    $$('.rv:not(.in),.imgrv:not(.in)', root).forEach((e, i) => {
      e.style.transitionDelay = Math.min(i % 4, 3) * .08 + 's';
      if (e.classList.contains('imgrv')) {
        const p = e.parentElement;
        (p._rv = p._rv || []).push(e);
        io2.observe(p);
      } else UI._io.observe(e);
    });

    $$('[data-n]:not([data-c])', root).forEach(b => {
      b.dataset.c = 1;
      new IntersectionObserver((es, o) => es.forEach(x => {
        if (!x.isIntersecting) return;
        const n = +b.dataset.n;
        let c = 0;
        const t = setInterval(() => {
          c = Math.min(n, c + Math.ceil(n / 50));
          b.textContent = c.toLocaleString('en-IN') + (b.dataset.s || '');
          if (c >= n) clearInterval(t);
        }, 30);
        o.disconnect();
      })).observe(b);
    });

    $$('.rail,.insp', root).forEach(r => {
      if (r._d) return;
      r._d = 1;
      let d = 0,
          x = 0,
          s = 0;
      r.onmousedown = e => {
        d = 1;
        x = e.pageX;
        s = r.scrollLeft;
        r.style.scrollSnapType = 'none';
      };
      addEventListener('mouseup', () => {
        d = 0;
        r.style.scrollSnapType = '';
      });
      r.onmousemove = e => {
        if (d) r.scrollLeft = s - (e.pageX - x);
      };
    });
  },

  /* ------------------------------------------------------------------------
     Site shell: announcement bar, header, drawers, search, footer, events
     ------------------------------------------------------------------------ */

  shell() {
    const C = DB.getData('content', {}),
          cats = Cats.all(),
          pg = document.body.dataset.page,
          cu = C.contact || {},
          so = C.social || {},
          cp = location.pathname.split('/').pop() || 'index.html';

    /* ---- announcement bar ---- */
    const A = $('#ann');
    if (A) {
      const m = C.announcement || [];
      A.innerHTML = m.map((t, i) => `<span ${i?'hidden':''}>${esc(t)}</span>`).join('');
      if (!m.length) A.style.display = 'none';
      let i = 0;
      if (m.length > 1) setInterval(() => {
        const s = $$('span', A);
        s[i].hidden = true;
        i = (i + 1) % s.length;
        s[i].hidden = false;
      }, 4500);
    }

    /* ---- navigation helpers ---- */
    const nav = L('nav'),
          CT = [
            ['general', 'contact.tab.general'],
            ['vendor', 'contact.tab.vendor'],
            ['careers', 'contact.tab.careers'],
            ['feedback', 'contact.tab.feedback']
          ];

    const isOn = n => {
      const f = (n.href || '').split('#')[0].split('?')[0];
      return n.type === 'contact' ? pg === 'contact' : f === cp || (f === 'index.html' && cp === '');
    };

    const mega = () => {
      const top = cats.filter(c => !Cats.isChild(c)),
            g = [...new Set(top.map(c => c.group || 'More'))],
            en = encodeURIComponent;
      return `<div class="dd mega mega3">${g.map(n=>{const hd=top.find(c=>c.name===n),items=hd?Cats.kids(n):top.filter(c=>(c.group||'More')===n);return `<div><h5>${hd?`<a href="shop.html?cat=${en(n)}">${esc(n)}</a>`:esc(n)}</h5>${hd?`<a href="shop.html?cat=${en(n)}"><b>All ${esc(n)}</b></a>`:''}${items.map(c=>`<a href="shop.html?cat=${en(c.name)}">${esc(c.name)}</a>`).join('')}</div>`}).join('')}<div><h5>Edit</h5><a href="shop.html?tag=best">Best Sellers</a><a href="shop.html?tag=new">New Arrivals</a><a href="shop.html?tag=featured">Featured</a><a href="shop.html">Shop all</a></div></div>`;
    };

    const ctDD = () => `<div class="dd">${CT.map(([k,tk])=>`<a href="contact.html#${k}" data-ct="${k}">${T(tk)}</a>`).join('')}</div>`;

    /* ---- header, mobile menu, cart drawer, search ---- */
    $('#hdr').innerHTML = `<div class="progress" id="prog" aria-hidden="true"></div><header class="hdr" id="hd"><div class="wrap hb"><button class="ib burger" id="bg" aria-label="Open menu"><i class="bi bi-list"></i></button><a class="logo" href="index.html" aria-label="Furniworld — home"><img src="assets/brand/logo-wordmark.png" alt="Furniworld" width="300" height="47"></a>
  <ul class="nav">${nav.map(n=>`<li><a class="t ${isOn(n)?'on':''}" href="${esc(n.href||'#')}">${esc(n.label)}</a>${n.type==='shop'?mega():n.type==='contact'?ctDD():''}</li>`).join('')}</ul>
  <div class="ic"><button class="ib" id="sb" aria-label="Search"><i class="bi bi-search"></i></button><button class="ib" id="cb" aria-label="Open cart"><i class="bi bi-bag"></i><span class="n" data-cartn>0</span></button></div></div></header>
  <aside class="drawer left" id="mm" aria-label="Menu"><div class="dh"><a class="logo" href="index.html"><img src="assets/brand/logo-wordmark.png" alt="Furniworld" width="240" height="38"></a><button class="ib" data-close aria-label="Close"><i class="bi bi-x-lg"></i></button></div><div class="db"><ul class="mnav">${nav.map(n=>`<li><a href="${esc(n.href||'#')}">${esc(n.label)}</a>${n.type==='contact'?`<ul class="sub">${CT.map(([k,tk])=>`<li><a href="contact.html#${k}" data-ct="${k}">${T(tk)}</a></li>`).join('')}</ul>`:''}</li>`).join('')}</ul><div class="mcon"><a href="tel:${SITE.phoneTel}"><i class="bi bi-telephone"></i> ${esc(SITE.phoneDisplay)}</a><a href="tel:${SITE.phone2Tel}"><i class="bi bi-telephone"></i> ${esc(SITE.phone2Display)}</a><a href="${Mailer.whatsapp(Content.t('whatsapp.msg'))}" target="_blank" rel="noopener"><i class="bi bi-whatsapp"></i> WhatsApp us</a><a href="mailto:${SITE.emails.info}"><i class="bi bi-envelope"></i> ${SITE.emails.info}</a></div></div></aside>
  <aside class="drawer" id="cd" aria-label="Cart"><div class="dh"><h3>Your cart</h3><button class="ib" data-close aria-label="Close"><i class="bi bi-x-lg"></i></button></div><div class="db" id="cartBody"></div><div class="df" id="cartFoot"></div></aside>
  <div class="search" id="se"><div class="wrap"><button class="ib" data-close style="float:right" aria-label="Close search"><i class="bi bi-x-lg"></i></button><label class="eyebrow" for="sq">Search Furniworld</label><input id="sq" placeholder="Sofa, bed, walnut…" autocomplete="off"><div class="sres" id="sr"></div></div></div>`;

    /* ---- footer ---- */
    const pol = L('policies');

    const SOC = [
            ['instagram', 'Instagram', so.instagram || SITE.social.instagram],
            ['facebook', 'Facebook', so.facebook || SITE.social.facebook],
            ['pinterest', 'Pinterest', so.pinterest || SITE.social.pinterest],
            ['youtube', 'YouTube', so.youtube || SITE.social.youtube]
          ].filter(s => s[2]),
          waU = Mailer.whatsapp(Content.t('whatsapp.msg'));

    $('#ftr').innerHTML = `<footer class="ft ft2"><div class="wrap"><div class="ft2-g">
  <div class="ft2-brand"><a class="logo flogo" href="index.html" aria-label="Furniworld, home"><img src="assets/brand/logo-full.png" alt="Furniworld, The Craft of Luxurious Living" width="320" height="110" loading="lazy"></a><p>${esc(C.footer?.description||'')}</p><div class="ft2-soc">${SOC.map(([n,l,u])=>`<a href="${esc(u)}" target="_blank" rel="noopener" aria-label="${l}"><i class="bi bi-${n}"></i>${l}</a>`).join('')}</div></div>
  <nav aria-label="Shop"><h4>Shop</h4><ul>${Cats.top().map(c=>`<li><a href="shop.html?cat=${encodeURIComponent(c.name)}">${esc(c.name)}</a></li>`).join('')}</ul></nav>
  <nav aria-label="Company"><h4>Company</h4><ul><li><a href="about.html">About us</a></li><li><a href="services.html">Services</a></li><li><a href="projects.html">Projects</a></li><li><a href="gallery.html">Gallery</a></li>${CT.map(([k,tk])=>`<li><a href="contact.html#${k}" data-ct="${k}">${T(tk)}</a></li>`).join('')}</ul></nav>
  <div><h4>Contact</h4><ul class="ft2-con"><li><i class="bi bi-geo-alt"></i><a href="${esc(SITE.mapLink)}" target="_blank" rel="noopener">${esc(cu.address||SITE.address)}<small>Open in Google Maps</small></a></li><li><i class="bi bi-telephone"></i><span><a href="tel:${SITE.phoneTel}">${esc(SITE.phoneDisplay)}</a><a href="tel:${SITE.phone2Tel}">${esc(SITE.phone2Display)}</a></span></li><li><i class="bi bi-whatsapp"></i><a href="${waU}" target="_blank" rel="noopener">Chat on WhatsApp</a></li><li><i class="bi bi-envelope"></i><a href="mailto:${SITE.emails.info}">${SITE.emails.info}</a></li><li><i class="bi bi-clock"></i><span>${esc(cu.hours||SITE.hours)}</span></li></ul></div></div>
  <div class="ft2-b"><span>© ${new Date().getFullYear()} Furniworld Pvt. Ltd. ${T('footer.copy')}</span><span class="ft2-pol">${pol.map(p=>`<a href="policy.html#${esc(p.id)}">${esc(p.title)}</a>`).join('')}<a href="admin/login.html">Admin</a></span></div></div></footer>`;

    /* ---- sticky header & scroll progress ---- */
    const hd = $('#hd'),
          pr = $('#prog'),
          sc = () => {
            hd.classList.toggle('stuck', scrollY > 40);
            const h = document.documentElement.scrollHeight - innerHeight;
            pr.style.transform = `scaleX(${h>0?Math.min(1,scrollY/h):0})`;
          };
    sc();
    addEventListener('scroll', sc, { passive: true });

    /* ---- drawers & search ---- */
    $('#bg').onclick = () => UI.open($('#mm'));
    $('#cb').onclick = () => UI.open($('#cd'));
    $$('[data-close]').forEach(b => b.onclick = UI.closeAll);

    $('#sb').onclick = () => {
      UI.open($('#se'));
      setTimeout(() => $('#sq').focus(), 200);
    };

    $('#sq').oninput = e => {
      const q = e.target.value.trim().toLowerCase();
      $('#sr').innerHTML = q.length < 2 ? '' : (Shop.active().filter(p => (p.name + p.category + p.material).toLowerCase().includes(q)).slice(0, 8).map(p => `<a href="product.html?slug=${p.slug}"><img src="${p.images[0]}" alt=""><b>${esc(p.name)}</b><span>${money(Shop.sale(p))}</span></a>`).join('') || '<p>No results found.</p>');
    };

    $('#sq').onkeydown = e => {
      if (e.key === 'Enter' && e.target.value.trim()) location.href = 'shop.html?q=' + encodeURIComponent(e.target.value.trim());
    };

    /* ---- global click handling (contact tabs, add to cart, quick view, qty, remove) ---- */
    document.addEventListener('click', e => {
      const ct = e.target.closest('a[data-ct]');
      if (ct && pg === 'contact') {
        e.preventDefault();
        history.pushState(0, '', 'contact.html#' + ct.dataset.ct);
        UI.closeAll();
        dispatchEvent(new HashChangeEvent('hashchange'));
        $('#ctabs')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        return;
      }
      const t = e.target.closest('[data-add],[data-qv],[data-q],[data-rm]');
      if (!t) return;
      const D = t.dataset;
      if (D.add) {
        const p = DB.getItemById('products', D.add);
        if (p && p.quantity < 1) return UI.toast('Sorry, out of stock', 1);
        Shop.add(D.add, +(D.qty || 1));
        UI.toast((p ? p.name : 'Item') + ' added to cart');
        if (!$('.modal.on')) UI.open($('#cd'));
      } else if (D.qv) UI.quick(D.qv);
      else if (D.q) {
        const c = Shop.cart().find(i => i.k === D.q);
        if (c) Shop.setQty(D.q, c.qty + +D.d);
      } else if (D.rm) Shop.setQty(D.rm, 0);
    });

    addEventListener('keydown', e => {
      if (e.key === 'Escape') UI.closeAll();
    });
    UI.cartBadge();
  },

  /* ------------------------------------------------------------------------
     Initialisation
     ------------------------------------------------------------------------ */

  init() {
    document.body.insertAdjacentHTML('afterbegin', '<a href="#main" class="hide" style="position:absolute;z-index:999">Skip to content</a><div class="ambient" aria-hidden="true"><i></i><i></i><i></i></div>');
    UI.shell();

    /* parallax */
    const par = $$('[data-par]');
    if (par.length && !matchMedia('(prefers-reduced-motion:reduce)').matches) {
      let t = 0;
      addEventListener('scroll', () => {
        if (t) return;
        t = requestAnimationFrame(() => {
          t = 0;
          par.forEach(p => {
            const r = p.parentElement.getBoundingClientRect();
            p.style.transform = `translateY(${(r.top-innerHeight/2)*-.12}px)`;
          });
        });
      }, { passive: true });
    }
  }
};

/* ==========================================================================
   FORMS
   ========================================================================== */

/* Declarative forms: field = {k,l,t(text|email|tel|textarea|select|file|rating|url),req,o(options),full,ph} */
const F = {

  render(fs, id, btn = 'Submit') {
    return `<form id="${id}" class="fw-form" novalidate>${fs.map(f => {
      const n = `${id}_${f.k}`,
            r = f.req ? '<i>*</i>' : '';
      let c;
      if (f.t === 'textarea') c = `<textarea id="${n}" name="${f.k}" placeholder="${esc(f.ph||'')}"></textarea>`;
      else if (f.t === 'select') c = `<select id="${n}" name="${f.k}"><option value="">Select…</option>${f.o.map(o=>`<option>${esc(o)}</option>`).join('')}</select>`;
      else if (f.t === 'rating') c = `<div class="rate" role="radiogroup" aria-label="Rating">${[1,2,3,4,5].map(i=>`<button type="button" data-r="${i}" aria-label="${i} star">★</button>`).join('')}</div><input type="hidden" name="${f.k}" id="${n}">`;
      else c = `<input id="${n}" name="${f.k}" type="${f.t==='file'?'file':f.t||'text'}" placeholder="${esc(f.ph||'')}" ${f.t==='file'?'accept=".pdf,.doc,.docx,.zip,.jpg,.jpeg,.png"':''}>`;
      return `<div class="fld ${f.full||f.t==='textarea'||f.t==='rating'?'full':''}" data-k="${f.k}"><label for="${n}">${f.l}${r}</label>${c}<span class="err" role="alert"></span></div>`;
    }).join('')}<div class="hpf" aria-hidden="true"><label>Leave this empty<input type="text" name="_hp" tabindex="-1" autocomplete="off"></label></div><button class="btn-fw" type="submit"><span>${btn}</span></button><div class="form-ok" hidden role="status"></div></form>`;
  },

  check(form) {
    let ok = true;
    const fs = form._f || [];
    $$('.fld', form).forEach(w => {
      const i = $('input,select,textarea', w),
            v = (i.value || '').trim(),
            req = w.querySelector('label i'),
            e = $('.err', w);
      let m = '';
      if (req && !v) m = 'This field is required.';
      else if (v) {
        if (i.type === 'file' && i.files[0] && i.files[0].size > 5 * 1048576) m = 'File is larger than 5 MB.';
        else if (i.type === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)) m = 'Enter a valid email address.';
        if (i.type === 'tel' && !/^(\+?91)?[6-9]\d{9}$/.test(v.replace(/[\s-]/g, ''))) m = 'Enter a valid 10-digit Indian mobile number.';
        if (i.name === 'pincode' && !/^\d{6}$/.test(v)) m = 'Pincode must be 6 digits.';
        if (i.type === 'url' && !/^https?:\/\/.+\..+/.test(v)) m = 'Enter a full URL starting with http(s)://';
        if (i.name === 'gstNumber' && !/^[0-9A-Z]{15}$/i.test(v)) m = 'GST number must be 15 characters.';
        if (i.name === 'context' && v.length < 10) m = 'Please write at least 10 characters.';
      }
      w.classList.toggle('bad', !!m);
      e.textContent = m;
      if (m) ok = false;
    });
    if (!ok) $('.bad input,.bad select,.bad textarea', form)?.focus();
    return ok;
  },

  values(form) {
    const o = {};
    $$('input,select,textarea', form).forEach(i => {
      if (i.name === '_hp') return;
      o[i.name] = i.type === 'file' ? (i.files[0]?.name || '') : i.value.trim();
    });
    return o;
  },

  bind(form, cb, msg) {
    if (!form) return;

    $$('.rate', form).forEach(r => r.onclick = e => {
      const b = e.target.closest('button');
      if (!b) return;
      r.nextElementSibling.value = b.dataset.r;
      $$('button', r).forEach(x => x.classList.toggle('on', +x.dataset.r <= +b.dataset.r));
    });

    form.onsubmit = e => {
      e.preventDefault();
      if (form._busy || !F.check(form)) return;
      form._busy = 1;
      const b = $('button[type=submit]', form),
            h = b.innerHTML;
      b.disabled = true;
      b.innerHTML = '<span class="spin"></span><span>Sending…</span>';
      const t0 = Date.now(),
            vals = F.values(form),
            hp = $('input[name=_hp]', form);

      Promise.resolve()
        .then(() => hp && hp.value ? { ok: true } : cb(vals, form))
        .catch(err => {
          console.error(err);
          return { ok: false };
        })
        .then(r => {
          const wait = Math.max(0, 700 - (Date.now() - t0));
          setTimeout(() => {
            form._busy = 0;
            b.disabled = false;
            b.innerHTML = h;
            if (r === 'noreset') return;
            const ok = $('.form-ok', form);
            const bad = !!(r && typeof r === 'object' && r.ok === false);   // the server said no: show why, keep what they typed
            let m = msg;
            if (bad) m = r.msg || 'We could not send your message right now. Please try again, or call us on ' + SITE.phoneDisplay + '.';
            else if (r && typeof r === 'object' && r.msg) m = r.msg;
            if (m) {
              ok.hidden = false;
              ok.classList.toggle('err', bad);
              ok.textContent = m;
              ok.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
            }
            if (bad) return;
            form.reset();
            $$('.rate button', form).forEach(x => x.classList.remove('on'));
          }, wait);
        });
    };
  }
};

/* ==========================================================================
   BOOTSTRAP
   ========================================================================== */

document.addEventListener('DOMContentLoaded', () => DB.ready.then(UI.init));

/* Optional real-photo layer: js/photos.js maps local image paths -> photo files. Falls back to the built-in illustration if a photo fails. */