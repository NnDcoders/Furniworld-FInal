/* Public page controllers. Each page renders into #main from DB (LocalStorage). */

/* ==========================================================================
   SHARED HELPERS
   ========================================================================== */

const Q = new URLSearchParams(location.search),
      M = () => $('#main'),
      C = () => DB.getData('content', {});

const head = (e, t, l) => `<section class="ph"><div class="wrap"><div class="crumb"><a href="index.html">Home</a> / ${e}</div><h1 class="rv">${t}</h1>${l?`<p class="lead rv">${l}</p>`:''}</div></section>`;

const approved = () => DB.getData('feedback').filter(f => f.status === 'Approved');

const pub = a => a.filter(x => x.status === 'Published');

const rowsOf = (fs, v) => fs
  .map(f => ({ l: f.l.replace(/\*$/, ''), v: v[f.k] }))
  .filter(r => r.v !== '' && r.v != null);

/* ==========================================================================
   PAGE CONTROLLERS
   ========================================================================== */

const Pages = {

  /* ------------------------------------------------------------------------
     HOME
     ------------------------------------------------------------------------ */

  home() {
    const c = C(),
          S = c.sections || {},
          ps = Shop.active(),
          pr = pub(DB.getData('projects')),
          fb = approved().filter(f => f.featured).slice(0, 3),
          orders = DB.getData('orders'),
          hero = c.hero || [];

    const tabs = {
      best: ['Best sellers', ps.filter(p => p.bestSeller)],
      new: ['New arrivals', ps.filter(p => p.newArrival)],
      featured: ['Featured', ps.filter(p => p.featured)],
      trend: ['Trending', [...ps].sort((a, b) => Shop.pct(b) - Shop.pct(a))]
    };

    const h0 = hero[0] || {
      title: 'Living spaces designed around you.',
      sub: 'Solid wood furniture, handcrafted in Gujarat and made to your measure.',
      cta: 'Shop furniture',
      link: 'shop.html'
    };

    const orb = '<div class="hx-orb" aria-hidden="true"><svg viewBox="-100 -100 200 200"><circle r="96"/><ellipse rx="96" ry="34" transform="rotate(-24)"/><ellipse rx="88" ry="28" transform="rotate(38)"/><circle r="58"/><circle class="sat" cx="89" cy="-36" r="2.6"/></svg></div>';

    const woodsSw = [
      ['Teak', '#A9743A'],
      ['Walnut', '#5B3A29'],
      ['Sheesham', '#7A4A2B'],
      ['Oak', '#C8A06A']
    ];

    /* ---- homepage sections (rendered in the order given by Content.order()) ---- */
    const SEC = {
      categories: () => '',

      featured: () => `<section class="hx-sec hx-paper"><div class="hx-w"><div class="hx-sh"><h2>${X('home.feat.title')}</h2><div class="hx-tabs" id="ft" role="tablist">${Object.entries(tabs).map(([k,v],i)=>`<button type="button" data-t="${k}" class="${i?'':'on'}">${v[0]}</button>`).join('')}</div></div><div class="rail hx-rail" id="fr"></div></div></section>`,

      custom: () => `<section class="hx-dark">${orb}<div class="hx-w hx-cu"><div><h2>${esc(c.custom?.title||'Create something made for your space.')}</h2><p>${esc(c.custom?.text||'Choose your dimensions, wood and finish. Our designers sketch it and our craftsmen build it.')}</p><div class="hx-bt"><a class="hx-btn gold" href="services.html#customized-furniture">${X('home.custom.cta1')}</a><a class="hx-btn line-l" href="contact.html#general">${X('home.custom.cta2')}</a></div></div><ul class="hx-opts"><li><i class="bi bi-rulers"></i><b>Any size</b><span>Set the length, width and height to fit your room.</span></li><li><i class="bi bi-tree"></i><b>Your wood</b><span>Teak, walnut, sheesham or oak, chosen from our own stock.</span></li><li><i class="bi bi-brush"></i><b>Your finish</b><span>Polish, fabric and hardware picked with our designer.</span></li></ul></div></section>`,

      process: () => `<section class="hx-sec"><div class="hx-w"><div class="hx-sh"><div><h2>${X('home.process.title')}</h2><p class="hx-sub">${X('home.process.sub')}</p></div></div><ol class="hx-steps">${L('process').map((s,i)=>`<li><span class="n">${i+1}</span><i class="bi ${esc(s.icon)}" aria-hidden="true"></i><h3>${esc(s.title)}</h3><p>${esc(s.text)}</p></li>`).join('')}</ol></div></section>`,

      story: () => `<section class="hx-sec hx-paper"><div class="hx-w hx-story"><div><h2>${esc(c.story?.title||'')}</h2><p class="hx-sub">${esc(c.story?.text||'')}</p><a class="hx-btn navy" href="about.html">${X('home.story.cta')}</a></div><dl class="hx-stats">${L('stats').map((s,i)=>`<div><dt>${esc(s.label)}</dt><dd data-n="${i===1?Math.max(+s.n||0,orders.length*120):+s.n||0}" data-s="${esc(s.s)}">0</dd></div>`).join('')}</dl></div></section>`,

      woods: () => `<section class="hx-sec"><div class="hx-w"><div class="hx-sh"><div><h2>${X('home.woods.title')}</h2><p class="hx-sub">${X('home.woods.sub')}</p></div></div><div class="hx-woods">${L('woods').map(w=>`<article tabindex="0"><img src="${esc(w.image)}" alt="${esc(w.name)} grain" loading="lazy" width="64" height="64"><div><h3>${esc(w.name)}</h3><small>${esc(w.tag)}</small><p>${esc(w.text)}</p></div></article>`).join('')}</div></div></section>`,

      inspiration: () => '',

      projects: () => pr.length ? `<section class="hx-sec hx-paper"><div class="hx-w"><div class="hx-sh"><h2>${X('home.proj.title')}</h2><a class="hx-lnk" href="projects.html">${X('home.proj.link')} <i class="bi bi-arrow-right"></i></a></div><div class="hx-pj">${pr.slice(0,4).map(p=>`<a href="projects.html?id=${p.id}"><img src="${p.coverImage}" alt="" loading="lazy" width="168" height="112"><span class="t"><h3>${esc(p.name)}</h3><small>${esc(p.category)}, ${esc(p.location)}</small></span><i class="bi bi-arrow-right go" aria-hidden="true"></i></a>`).join('')}</div></div></section>` : '',

      testimonials: () => fb.length ? `<section class="hx-sec"><div class="hx-w"><div class="hx-sh"><h2>${X('home.tm.title')}</h2><a class="hx-lnk" href="contact.html#feedback">${X('home.tm.link')} <i class="bi bi-arrow-right"></i></a></div><div class="hx-tm">${fb.map(f=>`<figure>${UI.stars(f.rating)}<blockquote>${esc(f.content)}</blockquote><figcaption><b>${esc(f.name)}</b><span>${esc(f.productOrService)}</span></figcaption></figure>`).join('')}</div></div></section>` : '',

      faq: () => `<section class="hx-sec hx-paper"><div class="hx-w hx-faq"><div><h2>${X('home.faq.title')}</h2><p class="hx-sub">Still unsure? Message us on <a href="https://wa.me/${SITE.whatsapp}" target="_blank" rel="noopener">WhatsApp</a> and we will reply the same day.</p></div><div>${L('faq').map((f,i)=>`<details ${i?'':'open'}><summary>${esc(f.q)}<i class="bi bi-plus-lg" aria-hidden="true"></i></summary><p>${esc(f.a)}</p></details>`).join('')}</div></div></section>`,

      cta: () => `<section class="hx-dark hx-cta">${orb}<div class="hx-w hx-ctag"><div><h2>${X('home.cta.title')}</h2><p>${X('home.cta.text')}</p></div><div class="hx-bt"><a class="hx-btn gold" href="contact.html#general">${X('home.cta.btn1')}</a><a class="hx-btn line-l" href="shop.html">${X('home.cta.btn2')}</a><a class="hx-btn line-l" href="https://wa.me/${SITE.whatsapp}" target="_blank" rel="noopener"><i class="bi bi-whatsapp"></i> WhatsApp</a></div></div></section>`,

      newsletter: () => `<section class="hx-nl"><div class="hx-w hx-nlg"><div><h2>${esc(c.newsletter?.title||'Stay in the loop')}</h2><p>${esc(c.newsletter?.text||'')}</p></div><div><form id="nlf" novalidate><input type="email" name="email" placeholder="Your email address" aria-label="Email address" required><button class="hx-btn navy">${X('home.nl.btn')}</button></form><p id="nlm" role="status"></p></div></div></section>`
    };

    /* ---- page markup ---- */
    M().innerHTML = `<section class="hx-hero" id="hero">${orb}<div class="hx-w hx-hg"><div class="hx-hc"><h1>${esc(h0.title).split(' ').map((w,i)=>`<span class="w" style="--i:${i}">${w}</span>`).join(' ')}</h1><p>${esc(h0.sub)}</p><div class="hx-bt"><a class="hx-btn gold" href="${esc(h0.link||'shop.html')}">${esc(h0.cta||'Shop furniture')}</a><a class="hx-btn line-l" href="${esc(Content.t('home.hero.cta2link'))}">${X('home.hero.cta2')}</a></div></div>
 <div class="hx-cfg" aria-label="Try a custom size"><svg id="hxSvg" viewBox="0 90 600 330" role="img" aria-label="Front view of a table drawn to the chosen size"><defs><pattern id="hxg" width="20" height="20" patternUnits="userSpaceOnUse"><path d="M20 0H0V20" fill="none" stroke="rgba(255,255,255,.07)" stroke-width="1"/></pattern></defs><rect y="90" width="600" height="330" fill="url(#hxg)"/><line x1="50" x2="550" y1="318" y2="318" id="hxFloor" stroke="rgba(255,255,255,.5)" stroke-width="1.5"/><g id="hxT"><polygon id="hxL1" pathLength="1"/><polygon id="hxL2" pathLength="1"/><rect id="hxAp" pathLength="1"/><rect id="hxSl" pathLength="1" rx="2"/></g><g id="hxD" class="hx-dim"><path id="hxDw" pathLength="1"/><path id="hxDh" pathLength="1"/><text id="hxTw" text-anchor="middle"></text><text id="hxTh" text-anchor="middle"></text></g></svg>
 <div class="hx-ctl"><label>Width <output id="hxOw">180 cm</output><input type="range" id="hxW" min="120" max="240" step="5" value="180"></label><label>Height <output id="hxOh">76 cm</output><input type="range" id="hxH" min="60" max="110" step="2" value="76"></label><div class="hx-sw" role="group" aria-label="Wood">${woodsSw.map(([n,col],i)=>`<button type="button" data-c="${col}" data-w="${n}" aria-pressed="${i?'false':'true'}" style="--c:${col}"><i></i>${n}</button>`).join('')}</div></div></div></div></section>
 <div class="hx-usp"><div class="hx-w"><ul>${L('usp').map(x=>`<li><i class="bi ${esc(x.icon)}" aria-hidden="true"></i><span><b>${esc(x.title)}</b>${esc(x.text)}</span></li>`).join('')}</ul></div></div>
 <div class="hx-mq" aria-hidden="true"><div>${[0,1].map(()=>L('marquee').map(t=>`<span>${esc(t)}</span>`).join('')).join('')}</div></div>
 ${Content.order().map(k=>SEC[k]?SEC[k]():'').join('')}`;

    /* made-to-measure drawing */
    const svg = $('#hxSvg');
    if (svg) {
      const sc = 1.9,
            cx = 300,
            fy = 318,
            $s = id => svg.querySelector('#' + id);
      let wood = '#A9743A',
          wn = 'Teak';

      const draw = (wo, ho) => {
        const wc = typeof wo === 'number' ? wo : +$('#hxW').value,
              hc = typeof ho === 'number' ? ho : +$('#hxH').value,
              W = wc * sc,
              Hh = hc * sc,
              x0 = cx - W / 2,
              x1 = cx + W / 2,
              top = fy - Hh,
              th = 9,
              ah = 20,
              ins = 16,
              lw = 14;

        $s('hxSl').setAttribute('x', x0);
        $s('hxSl').setAttribute('y', top);
        $s('hxSl').setAttribute('width', W);
        $s('hxSl').setAttribute('height', th);

        $s('hxAp').setAttribute('x', x0 + ins);
        $s('hxAp').setAttribute('y', top + th);
        $s('hxAp').setAttribute('width', W - 2 * ins);
        $s('hxAp').setAttribute('height', ah);

        const y1 = top + th;
        $s('hxL1').setAttribute('points', `${x0+ins},${y1} ${x0+ins+lw},${y1} ${x0+ins+lw-3},${fy} ${x0+ins+3},${fy}`);
        $s('hxL2').setAttribute('points', `${x1-ins},${y1} ${x1-ins-lw},${y1} ${x1-ins-lw+3},${fy} ${x1-ins-3},${fy}`);

        svg.querySelectorAll('#hxT>*').forEach(e => e.style.fill = wood);

        const by = fy + 34,
              rx = x1 + 38;
        $s('hxDw').setAttribute('d', `M${x0} ${fy+8}V${by+7}M${x1} ${fy+8}V${by+7}M${x0} ${by}H${x1}M${x0} ${by-6}V${by+6}M${x1} ${by-6}V${by+6}`);
        $s('hxDh').setAttribute('d', `M${x1+6} ${top}H${rx+7}M${x1+6} ${fy}H${rx+7}M${rx} ${top}V${fy}M${rx-6} ${top}H${rx+6}M${rx-6} ${fy}H${rx+6}`);

        const tw = $s('hxTw'),
              tt = $s('hxTh');
        tw.setAttribute('x', cx);
        tw.setAttribute('y', by + 24);
        tw.textContent = Math.round(wc) + ' cm';
        tt.setAttribute('x', 0);
        tt.setAttribute('y', 0);
        tt.setAttribute('transform', `translate(${rx+22} ${(top+fy)/2}) rotate(-90)`);
        tt.textContent = Math.round(hc) + ' cm';

        $('#hxOw').textContent = Math.round(wc) + ' cm';
        $('#hxOh').textContent = Math.round(hc) + ' cm';
        svg.setAttribute('aria-label', `Front view of a ${wn} table, ${wc} cm wide and ${hc} cm high`);
      };

      ['hxW', 'hxH'].forEach(id => $('#' + id).addEventListener('input', () => draw()));

      $$('.hx-sw button').forEach(b => b.onclick = () => {
        wood = b.dataset.c;
        wn = b.dataset.w;
        $$('.hx-sw button').forEach(x => x.setAttribute('aria-pressed', x === b));
        draw();
      });

      draw();

      const RM = matchMedia('(prefers-reduced-motion:reduce)').matches;
      let demo = !RM && !EDIT,
          vis = true;
      const cfg = $('.hx-cfg');

      const stop = () => {
        if (!demo) return;
        demo = false;
        draw();
      };
      ['pointerdown', 'keydown', 'input'].forEach(ev => cfg.addEventListener(ev, stop));

      new IntersectionObserver(e => vis = e[0].isIntersecting).observe(cfg);

      const startHero = () => {
        $('#hero').classList.add('go');
        svg.classList.add('go');
        if (demo) {
          const t0 = performance.now() + 3600;
          const f = t => {
            if (!demo) return;
            if (vis && t > t0) {
              const k = (t - t0) / 1000;
              const w = 180 + 42 * Math.sin(k * .7),
                    h = 76 + 13 * Math.sin(k * .5 + 1);
              draw(w, h);
              $('#hxW').value = w;
              $('#hxH').value = h;
            }
            requestAnimationFrame(f);
          };
          requestAnimationFrame(f);
        }
      };

      let tries = 0;
      const iv = setInterval(() => {
        tries++;
        if ((!document.body.classList.contains('intro-on') && tries > 2) || tries > 70) {
          clearInterval(iv);
          startHero();
        }
      }, 150);
    }

    /* scroll-in motion */
    if (!EDIT && !matchMedia('(prefers-reduced-motion:reduce)').matches && 'IntersectionObserver' in window) {
      M().classList.add('hx-anim');
      $$('.hx-sh,.hx-opts li,.hx-steps li,.hx-woods article,.hx-pj a,.hx-tm figure,.hx-faq>div:first-child,.hx-faq details,.hx-story>div:first-child,.hx-stats>div,.hx-cu>div:first-child,.hx-ctag>*,.hx-nlg>*,.hx-usp li').forEach(el => {
        el.classList.add('hx-a');
        el.style.setProperty('--d', Math.min([...el.parentElement.children].indexOf(el), 6) * 90 + 'ms');
      });
      const io = new IntersectionObserver(es => es.forEach(e => {
        if (e.isIntersecting) {
          e.target.classList.add('in');
          io.unobserve(e.target);
        }
      }), { threshold: .15, rootMargin: '0px 0px -6% 0px' });
      $$('.hx-a').forEach(el => io.observe(el));
    }

    /* featured tabs */
    const fr = () => {
      const t = $('#ft .on');
      if (t) $('#fr').innerHTML = tabs[t.dataset.t][1].slice(0, 8).map(UI.card).join('');
      UI.reveal();
      UI.cartBadge();
    };
    if ($('#ft')) {
      $$('#ft button').forEach(b => b.onclick = () => {
        $$('#ft button').forEach(x => x.classList.toggle('on', x === b));
        fr();
      });
      fr();
    }

    /* newsletter form: saved in the database (newsletter_subscribers) and the info@ mailbox is told */
    $('#nlf') && ($('#nlf').onsubmit = e => {
      e.preventDefault();
      const f = e.target,
            v = f.email.value.trim(),
            btn = f.querySelector('button');
      if (!/^\S+@\S+\.\S{2,}$/.test(v)) return $('#nlm').textContent = 'Please enter a valid email.';
      if (btn) btn.disabled = true;
      $('#nlm').textContent = 'Subscribing…';
      Mailer.submit('newsletter', { email: v }, f).then(r => {
        $('#nlm').textContent = r.ok
          ? (r.already ? 'You are already on our list. Thank you!' : 'Thank you, you are on the list.')
          : r.msg;
        if (r.ok) f.reset();
        if (btn) btn.disabled = false;
      });
    });
  },

  /* ------------------------------------------------------------------------
     SHOP
     ------------------------------------------------------------------------ */

  shop() {
    const ps = Shop.active(),
          MX = Math.max(200000, Math.ceil(Math.max(...Shop.active().map(p => Shop.sale(p))) / 10000) * 10000),
          cats = Cats.all(),
          st = {
            cat: Q.get('cat') || '',
            sub: Q.get('sub') || '',
            col: [],
            mat: [],
            max: MX,
            q: Q.get('q') || '',
            sort: 'pop',
            tag: Q.get('tag') || '',
            n: 12
          };

    if (!cats.some(c => c.name === st.cat)) {
      st.cat = '';
      st.sub = '';
    }

    const mats = [...new Set(ps.map(p => p.material.split(',')[0]))].sort(),
          cols = [...new Set(ps.flatMap(p => p.colors || []))];

    const cn = {
      '#b9a68a': 'Taupe',
      '#a67c52': 'Tan',
      '#b18a63': 'Oak',
      '#e8dfd1': 'Ivory',
      '#d9cdb8': 'Linen',
      '#6a4934': 'Walnut',
      '#8a7a64': 'Olive grey',
      '#d5c3aa': 'Sand',
      '#35261e': 'Espresso',
      '#6f7b66': 'Sage'
    };

    const tg = {
      best: 'Best Sellers',
      new: 'New Arrivals',
      featured: 'Featured Collection'
    };

    const top = cats.filter(c => !Cats.isChild(c)),
          groups = [...new Set(top.map(c => c.group || 'More categories'))],
          open = new Set(['Home Furniture']);

    const names = n => Cats.names(n);
    const nOf = (c, sb) => ps.filter(p => (!c || names(c).includes(p.category)) && (!sb || p.subcategory === sb)).length;
    const cur = () => cats.find(c => c.name === st.cat);

    {
      const k0 = cur();
      if (k0) {
        open.add(k0.name);
        if (Cats.isChild(k0)) open.add(k0.parent);
      }
    }

    M().innerHTML = head('Shop', st.tag ? tg[st.tag] || 'Shop' : X('page.shop.title'), X('page.shop.lead')) + `<section class="wrap shopx" style="padding-bottom:6rem"><div id="catband"></div><div class="shop" id="shopTop"><aside class="fp" id="fp" aria-label="Filters"><div class="tb" style="margin:0"><b style="font:500 1.8rem var(--fh)">Browse</b><button class="ib fbtn" id="fx" aria-label="Close filters"><i class="bi bi-x-lg"></i></button></div><input class="fi" id="fq" placeholder="Search products" style="width:100%;margin-top:1rem" value="${esc(st.q)}"><h4>Category</h4><div class="ctree" id="ctree"></div><button class="btn-fw sm" id="fc" style="margin-top:1.5rem">Clear all</button></aside><div><div class="tb"><button class="btn-fw sm fbtn" id="fo"><i class="bi bi-list-ul"></i> Categories</button><div class="tbl"><button class="btn-fw sm ghost" id="fb" type="button" aria-expanded="false" aria-controls="adv"><i class="bi bi-funnel"></i> Filters <b id="fbc"></b></button><span id="cnt" style="font:600 .85rem var(--fu)"></span></div><select id="so" aria-label="Sort"><option value="pop">Popularity</option><option value="new">Newest</option><option value="lo">Price: low to high</option><option value="hi">Price: high to low</option><option value="rt">Top rated</option></select></div><div class="adv" id="adv" hidden><div class="adv-g"><div class="adv-p"><h4>Max price: <span id="pv"></span></h4><input type="range" id="pr" min="5000" max="${MX}" step="1000" value="${MX}" aria-label="Maximum price"></div><div><h4>Colour</h4><div style="display:flex;gap:.5rem;flex-wrap:wrap">${cols.map(c=>`<label title="${cn[c]||c}"><input type="checkbox" name="col" value="${c}" style="position:absolute;opacity:0"><i class="cs" style="width:26px;height:26px;border-radius:50%;background:${c};box-shadow:0 0 0 1px #0004;display:block"></i></label>`).join('')}</div></div><div class="adv-m"><h4>Material</h4><div class="adv-ml">${mats.map(m=>`<label><input type="checkbox" name="mat" value="${esc(m)}">${esc(m)}</label>`).join('')}</div></div></div><div class="adv-a"><button class="btn-fw sm ghost" id="fa" type="button">Reset</button><button class="btn-fw sm" id="fd" type="button">Show results</button></div></div><div class="chips" id="chips"></div><div class="pgrid" id="pg"></div><p class="center" style="margin-top:2.5rem"><button class="btn-fw ghost" id="more">Load more</button></p></div></div></section>`;

    const rating = p => {
      const r = approved().filter(f => f.productOrService === p.name);
      return r.length ? r.reduce((a, f) => a + f.rating, 0) / r.length : 0;
    };

    const ico = c => `<i class="bi ${esc(c.icon||'bi-grid')}"></i>`;

    /* ---- category banner ---- */
    const band = () => {
      const c = cur();
      if (!c) {
        $('#catband').innerHTML = '';
        return;
      }
      const kd = Cats.kids(c.name),
            par = Cats.isChild(c) ? cats.find(x => x.name === c.parent) : null,
            subs = kd.length ? [] : Cats.subs(c),
            com = (c.group || '') !== 'Home Furniture';
      $('#catband').innerHTML = `<div class="shb"><div class="shb-bg">${Cats.img(c,esc)}</div><div class="shb-tx"><div class="crumb" style="color:#dbe4ff"><a href="shop.html" data-c="" style="color:#fff">All categories</a> / ${par?`<a href="shop.html?cat=${encodeURIComponent(par.name)}" data-c="${esc(par.name)}" style="color:#fff">${esc(par.name)}</a> / `:''}${esc(c.name)}</div><h2>${esc(c.name)}</h2><p>${esc(c.description||'')}</p>${com?`<div class="shb-act"><a class="btn-fw sm" href="services.html#bulk-furniture-supply">Request a project quote</a><a class="shb-ph" href="tel:${SITE.phoneTel}"><i class="bi bi-telephone"></i> ${esc(SITE.phoneDisplay)}</a><a class="shb-ph" href="tel:${SITE.phone2Tel}"><i class="bi bi-telephone"></i> ${esc(SITE.phone2Display)}</a></div>`:''}</div></div>${kd.length?`<div class="subs" role="tablist" aria-label="${esc(c.name)} rooms"><button class="on" data-c="${esc(c.name)}" data-s="">All ${esc(c.name)} <em>${nOf(c.name)}</em></button>${kd.map(x=>`<button data-c="${esc(x.name)}" data-s="">${esc(x.name)} <em>${nOf(x.name)}</em></button>`).join('')}</div>`:subs.length?`<div class="subs" role="tablist" aria-label="${esc(c.name)} types"><button class="${st.sub?'':'on'}" data-c="${esc(c.name)}" data-s="">All ${esc(c.name)} <em>${nOf(c.name)}</em></button>${subs.map(x=>`<button class="${st.sub===x?'on':''}" data-c="${esc(c.name)}" data-s="${esc(x)}">${esc(x)} <em>${nOf(c.name,x)}</em></button>`).join('')}</div>`:''}`;
    };

    /* ---- category tree ---- */
    const row = (k, lv) => {
      const kd = Cats.kids(k.name),
            sb = kd.length ? [] : Cats.subs(k),
            has = kd.length || sb.length,
            isO = open.has(k.name);
      return `<div class="tn ${lv?'cn':''}"><div class="trw"><button class="tr ${st.cat===k.name&&!st.sub?'on':''}" data-c="${esc(k.name)}">${ico(k)} <span>${esc(k.name)}</span><em>${nOf(k.name)}</em></button>${has?`<button class="tg ${isO?'o':''}" data-t="${esc(k.name)}" aria-label="${isO?'Collapse':'Expand'} ${esc(k.name)}" aria-expanded="${isO}"><i class="bi bi-chevron-down"></i></button>`:''}</div>${kd.length&&isO?`<div class="ts kids">${kd.map(x=>row(x,1)).join('')}</div>`:''}${sb.length&&isO?`<div class="ts">${sb.map(x=>`<button class="${st.cat===k.name&&st.sub===x?'on':''}" data-c="${esc(k.name)}" data-s="${esc(x)}">${esc(x)} <em>${nOf(k.name,x)}</em></button>`).join('')}</div>`:''}</div>`;
    };

    const tree = () => {
      $('#ctree').innerHTML = `<button class="tr ${st.cat?'':'on'}" data-c="">All products <em>${ps.length}</em></button>${top.map(k=>row(k,0)).join('')}`;
    };

    /* ---- URL / title sync ---- */
    const sync = () => {
      const u = new URLSearchParams();
      if (st.cat) u.set('cat', st.cat);
      if (st.sub) u.set('sub', st.sub);
      if (st.tag) u.set('tag', st.tag);
      if (st.q) u.set('q', st.q);
      try {
        history.replaceState(null, '', location.pathname + (u.toString() ? '?' + u : ''));
      } catch (e) {}
      document.title = (st.sub || st.cat || 'Shop') + ' | Furniworld';
    };

    /* ---- product grid ---- */
    const draw = () => {
      let base = ps.filter(p => (!st.cat || names(st.cat).includes(p.category)) && (!st.sub || p.subcategory === st.sub));

      let l = base.filter(p =>
        Shop.sale(p) <= st.max &&
        (!st.col.length || (p.colors || []).some(c => st.col.includes(c))) &&
        (!st.mat.length || st.mat.includes(p.material.split(',')[0])) &&
        (!st.q || (p.name + p.category + (p.subcategory || '') + p.material + p.color).toLowerCase().includes(st.q.toLowerCase())) &&
        (!st.tag || (st.tag === 'best' ? p.bestSeller : st.tag === 'new' ? p.newArrival : p.featured))
      );

      const s = {
        pop: (a, b) => (b.bestSeller - a.bestSeller) || Shop.pct(b) - Shop.pct(a),
        new: (a, b) => new Date(b.createdAt) - new Date(a.createdAt),
        lo: (a, b) => Shop.sale(a) - Shop.sale(b),
        hi: (a, b) => Shop.sale(b) - Shop.sale(a),
        rt: (a, b) => rating(b) - rating(a)
      };
      l.sort(s[st.sort]);

      const none = !base.length && (st.cat || st.sub);

      $('#pg').innerHTML = l.slice(0, st.n).map(UI.card).join('') || (none ? `<div class="shq" style="grid-column:1/-1"><i class="bi bi-chat-square-text"></i><h3>${esc(st.sub||st.cat)} — made to order</h3><p>We supply this range on enquiry. Tell us the quantity, size and finish you need and our team will send designs and a quotation.</p><div class="shq-a"><a class="btn-fw sm" href="services.html#bulk-furniture-supply">Request a quote</a><a class="btn-fw sm ghost" href="tel:${SITE.phoneTel}"><i class="bi bi-telephone"></i> ${esc(SITE.phoneDisplay)}</a><a class="btn-fw sm ghost" href="tel:${SITE.phone2Tel}"><i class="bi bi-telephone"></i> ${esc(SITE.phone2Display)}</a></div></div>` : '<div class="empty" style="grid-column:1/-1"><i class="bi bi-search"></i><p>No products match your filters.</p></div>');

      $('#cnt').textContent = l.length + ' products';

      {
        const n = st.mat.length + st.col.length + (st.max < MX ? 1 : 0);
        $('#fbc').textContent = n ? n : '';
        $('#fb').classList.toggle('act', n > 0);
      }

      $('#more').hidden = l.length <= st.n;
      $('#pv').textContent = money(st.max);

      $('#chips').innerHTML = [
        ...(st.cat ? [['cat', st.cat]] : []),
        ...(st.sub ? [['sub', st.sub]] : []),
        ...st.mat.map(x => ['mat', x]),
        ...st.col.map(x => ['col', x])
      ].map(([k, v]) => `<span data-k="${k}" data-v="${esc(v)}">${esc(cn[v]||v)}</span>`).join('');

      band();
      tree();
      sync();
      UI.reveal();
      UI.cartBadge();
    };

    /* ---- event wiring ---- */
    $('#main').onclick = e => {
      const tg = e.target.closest('[data-t]');
      if (tg && $('#main').contains(tg)) {
        e.preventDefault();
        const n = tg.dataset.t;
        open.has(n) ? open.delete(n) : open.add(n);
        tree();
        return;
      }
      const b = e.target.closest('[data-c]');
      if (!b || !$('#main').contains(b)) return;
      e.preventDefault();
      const was = st.cat;
      st.cat = b.dataset.c;
      st.sub = b.dataset.s || '';
      st.n = 12;
      {
        const k = cur();
        if (k) {
          open.add(k.name);
          if (Cats.isChild(k)) open.add(k.parent);
        }
      }
      draw();
      if (b.closest('#fp')) {
        $('#fp').classList.remove('on');
        UI.ovl(false);
      }
      if (st.cat && st.cat !== was) $('#catband').scrollIntoView({ behavior: 'smooth', block: 'start' });
    };

    $$('input[name=mat]').forEach(i => i.onchange = () => {
      st.mat = $$('input[name=mat]:checked').map(x => x.value);
      st.n = 12;
      draw();
    });

    $$('input[name=col]').forEach(i => i.onchange = () => {
      i.nextElementSibling.style.outline = i.checked ? '2px solid var(--walnut)' : '';
      i.nextElementSibling.style.outlineOffset = '2px';
      st.col = $$('input[name=col]:checked').map(x => x.value);
      draw();
    });

    $('#fq').oninput = e => {
      st.q = e.target.value;
      st.n = 12;
      draw();
    };
    $('#pr').oninput = e => {
      st.max = +e.target.value;
      draw();
    };
    $('#so').onchange = e => {
      st.sort = e.target.value;
      draw();
    };
    $('#more').onclick = () => {
      st.n += 12;
      draw();
    };

    $('#chips').onclick = e => {
      const c = e.target.closest('span');
      if (!c) return;
      const k = c.dataset.k;
      if (k === 'cat') {
        st.cat = '';
        st.sub = '';
      } else if (k === 'sub') st.sub = '';
      else {
        st[k] = st[k].filter(x => x !== c.dataset.v);
        $$(`input[name=${k}]`).forEach(i => {
          if (i.value === c.dataset.v) {
            i.checked = false;
            if (i.nextElementSibling) i.nextElementSibling.style.outline = '';
          }
        });
      }
      draw();
    };

    $('#fc').onclick = () => {
      Object.assign(st, { cat: '', sub: '', col: [], mat: [], max: MX, q: '', tag: '' });
      $('#fq').value = '';
      $('#pr').value = MX;
      $$('#adv input[type=checkbox]').forEach(i => {
        i.checked = false;
        if (i.nextElementSibling) i.nextElementSibling.style.outline = '';
      });
      draw();
    };

    $('#fb').onclick = e => {
      e.stopPropagation();
      const h = $('#adv').hidden;
      $('#adv').hidden = !h;
      $('#fb').setAttribute('aria-expanded', String(h));
    };
    $('#fd').onclick = () => {
      $('#adv').hidden = true;
      $('#fb').setAttribute('aria-expanded', 'false');
    };

    $('#fa').onclick = () => {
      Object.assign(st, { col: [], mat: [], max: MX });
      $('#pr').value = MX;
      $$('#adv input[type=checkbox]').forEach(i => {
        i.checked = false;
        if (i.nextElementSibling) i.nextElementSibling.style.outline = '';
      });
      draw();
    };

    document.addEventListener('click', e => {
      if (!$('#adv') || $('#adv').hidden) return;
      if (!e.target.closest('#adv,#fb')) $('#fd').click();
    });

    $('#fo').onclick = () => {
      $('#fp').classList.add('on');
      UI.ovl(true);
    };
    $('#fx').onclick = () => {
      $('#fp').classList.remove('on');
      UI.ovl(false);
    };

    window.addEventListener('fw:data', () => {});

    draw();
  },

  /* ------------------------------------------------------------------------
     PRODUCT DETAIL
     ------------------------------------------------------------------------ */

  product() {
    const p = DB.getData('products').find(x => x.slug === Q.get('slug')) || Shop.active()[0];
    if (!p) return;
    document.title = p.name + ' | Furniworld';

    const d = Shop.pct(p),
          rv = approved().filter(f => f.productOrService === p.name),
          rel = Shop.active().filter(x => x.category === p.category && x.id !== p.id).concat(Shop.active().filter(x => x.category !== p.category)).slice(0, 4),
          cf = Opts.get(p);

    const grp = cf.groups.map((g, i) => `<fieldset class="og"><legend>${esc(g.name)}</legend><div class="pills">${g.choices.map((c,j)=>{const dl=Opts.delta(p,c);return `<label class="pl"><input type="radio" name="g${i}" value="${j}" ${j?'':'checked'}><span>${esc(c.label.replace(/ \(as shown\)$/,''))}${/\(as shown\)$/.test(c.label)?'<small>as shown</small>':''}${dl?`<em>${dl}</em>`:''}</span></label>`}).join('')}</div></fieldset>`).join('');

    const csz = cf.custom ? `<fieldset class="og"><legend>Size</legend><div class="pills"><label class="pl"><input type="radio" name="sz" value="std" checked><span>Standard size<em>${p.length} × ${p.width} × ${p.height} cm</em></span></label><label class="pl"><input type="radio" name="sz" value="cus"><span>Custom size<em>${Opts.delta(p,cf.custom)||'made to measure'}</em></span></label></div><div class="csz" id="csz" hidden><div class="szg"><label>Length (cm)<input type="number" id="cl" inputmode="numeric" min="20" max="500" placeholder="${p.length}"></label><label>Width (cm)<input type="number" id="cw" inputmode="numeric" min="20" max="500" placeholder="${p.width}"></label><label>Height (cm)<input type="number" id="ch" inputmode="numeric" min="20" max="500" placeholder="${p.height}"></label></div><p class="note"><i class="bi bi-info-circle"></i> Enter the size you need. Our team will call you to confirm the final measurements and price before we start making it.</p><p class="err" id="szerr" role="alert"></p></div></fieldset>` : '';

    M().innerHTML = `<div class="wrap" style="padding:1rem 0 5rem"><div class="crumb" style="margin-bottom:2rem"><a href="index.html">Home</a> / <a href="shop.html">Shop</a> / ${(()=>{const k=Cats.all().find(c=>c.name===p.category);return k&&Cats.isChild(k)?`<a href="shop.html?cat=${encodeURIComponent(k.parent)}">${esc(k.parent)}</a> / `:''})()}<a href="shop.html?cat=${encodeURIComponent(p.category)}">${esc(p.category)}</a>${p.subcategory?` / <a href="shop.html?cat=${encodeURIComponent(p.category)}&sub=${encodeURIComponent(p.subcategory)}">${esc(p.subcategory)}</a>`:''} / ${esc(p.name)}</div><div class="pd"><div class="gal"><div class="thumbs">${p.images.map((s,i)=>`<button class="${i?'':'on'}" data-i="${i}" aria-label="Image ${i+1}"><img src="${s}" alt="" loading="lazy"></button>`).join('')}</div><div class="zoom" id="zm"><img id="mi" src="${p.images[0]}" alt="${esc(p.name)}"></div></div><div><span class="eyebrow">${esc(p.category)}</span><h1 style="margin:.8rem 0">${esc(p.name)}</h1><p style="color:var(--mut);font:600 .8rem var(--fu)">Product ID: ${esc(p.productId)} ${rv.length?' · '+UI.stars(Math.round(rv.reduce((a,f)=>a+f.rating,0)/rv.length))+' ('+rv.length+')':''}</p><div class="pr" style="margin:1.2rem 0 .3rem"><b id="pp">${money(Shop.sale(p))}</b><s id="pm">${d?money(p.price):''}</s><em id="pd">${d?d+'% off':''}</em><small style="color:var(--mut)">incl. taxes</small></div><p class="pbrk" id="pbrk"></p><p style="color:var(--mut);margin-top:.6rem">${esc(p.shortDescription)}</p>
 ${(p.colors||[]).length?`<h4 class="cfh">Colour · <span id="cn">${esc(COLOR_NAMES[p.colors[0]]||p.color)}</span></h4><div class="opts">${p.colors.map((c,i)=>`<i style="background:${c}" data-c="${c}" data-n="${esc(COLOR_NAMES[c]||c)}" tabindex="0" role="button" aria-label="${esc(COLOR_NAMES[c]||c)}" class="${i?'':'sel'}"></i>`).join('')}</div>`:''}
 <div class="cfg" id="cfg"><h4 class="cfh"><i class="bi bi-sliders"></i> Customise your piece</h4>${grp}${csz}<label class="nt">Special instructions <small>(optional)</small><textarea id="cnote" maxlength="300" placeholder="Fabric colour code, polish preference, delivery floor, anything else…"></textarea></label></div>
 <p style="font:600 .85rem var(--fu);color:${p.quantity>0?'#2f7a4a':'#b24a3a'}">${p.quantity>0?(p.quantity<6?'Only '+p.quantity+' left':'In stock'):'Out of stock'}</p><div class="acts"><div class="qty"><button id="qm" aria-label="Decrease">−</button><span id="qn">1</span><button id="qp" aria-label="Increase">+</button></div><button class="btn-fw" id="ad"><i class="bi bi-bag-plus"></i> Add to cart</button><button class="btn-fw ghost" id="bn">Buy now</button></div><p class="codn"><i class="bi bi-cash-coin"></i> Pay by <b>Cash on Delivery</b> — no advance payment.</p><div class="info"><div><i class="bi bi-truck"></i>Free delivery above ₹50,000 · 5–10 days</div><div><i class="bi bi-shield-check"></i>5-year structural warranty</div><div><i class="bi bi-tools"></i>Free expert installation</div><div><i class="bi bi-cash-coin"></i>Cash on Delivery</div></div></div></div>
 <div style="margin-top:4rem"><div class="tabs" id="pt">${['Description','Specifications','Delivery & Warranty','Reviews ('+rv.length+')'].map((t,i)=>`<button data-t="${i}" class="${i?'':'on'}">${t}</button>`).join('')}</div><div id="pb" style="margin-top:1.5rem;max-width:820px"></div></div><div style="margin-top:5rem"><h2 style="margin-bottom:2rem">You may also like</h2><div class="pgrid">${rel.map(UI.card).join('')}</div></div></div>`;

    /* ---- tabs ---- */
    let q = 1;
    const tabs = [
      () => `<p>${esc(p.longDescription)}</p>`,
      () => `<table class="tbl">${[['Product ID',p.productId],['Length',p.length+' cm'],['Width',p.width+' cm'],['Height',p.height+' cm'],['Weight',p.weight+' kg'],['Material',p.material],['Colour',p.color],['Availability',p.quantity>0?'In stock':'Out of stock']].map(r=>`<tr><td>${r[0]}</td><td>${esc(r[1])}</td></tr>`).join('')}</table><p class="note" style="margin-top:1rem">Listed dimensions are for the standard size. Choose “Custom size” above for made-to-measure.</p>`,
      () => '<p><b>Delivery:</b> 5–10 working days across India. Orders above ₹50,000 ship free; white-glove delivery and installation included.</p><p style="margin-top:1rem"><b>Payment:</b> Cash on Delivery only — pay when your furniture arrives.</p><p style="margin-top:1rem"><b>Warranty:</b> 5 years on structure and joinery. 7-day easy returns on unused standard items; custom-size pieces are made to order and are non-returnable.</p>',
      () => rv.length ? rv.map(f => `<div style="padding:1rem 0;border-bottom:1px solid var(--line)">${UI.stars(f.rating)} <b>${esc(f.name)}</b><p>${esc(f.content)}</p></div>`).join('') : '<p>No reviews yet. <a class="lnk" href="contact.html#feedback">Write the first review</a></p>'
    ];

    const tb = i => {
      $('#pb').innerHTML = tabs[i]();
      $$('#pt button').forEach(b => b.classList.toggle('on', +b.dataset.t === i));
    };
    tb(0);
    $$('#pt button').forEach(b => b.onclick = () => tb(+b.dataset.t));

    /* ---- gallery & zoom ---- */
    $$('.thumbs button').forEach(b => b.onclick = () => {
      $('#mi').src = p.images[b.dataset.i];
      $$('.thumbs button').forEach(x => x.classList.toggle('on', x === b));
    });

    const z = $('#zm');
    z.onmousemove = e => {
      const r = z.getBoundingClientRect();
      z.classList.add('z');
      $('#mi').style.transformOrigin = ((e.clientX - r.left) / r.width * 100) + '% ' + ((e.clientY - r.top) / r.height * 100) + '%';
    };
    z.onmouseleave = () => z.classList.remove('z');

    /* ---- colour selection ---- */
    let colour = (p.colors || []).length ? (COLOR_NAMES[p.colors[0]] || p.colors[0]) : '';
    const pick = i => {
      colour = i.dataset.n;
      $('#cn').textContent = colour;
      $$('.opts i').forEach(x => x.classList.toggle('sel', x === i));
    };
    $$('.opts i').forEach(i => {
      i.onclick = () => pick(i);
      i.onkeydown = e => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          pick(i);
        }
      };
    });

    /* ---- read the chosen options ---- */
    const dims = () => ({ l: +$('#cl').value, w: +$('#cw').value, h: +$('#ch').value });

    const cur = () => {
      const sel = {};
      if (colour) sel['Colour'] = colour;
      cf.groups.forEach((g, i) => {
        const r = $(`input[name=g${i}]:checked`);
        sel[g.name] = g.choices[r ? +r.value : 0].label;
      });
      const cus = cf.custom && $('input[name=sz]:checked')?.value === 'cus';
      return { sel, size: cus ? dims() : null, note: ($('#cnote').value || '').trim() };
    };

    const refresh = () => {
      const c = cur(),
            u = Opts.unit(p, c);
      $('#pp').textContent = money(u.sale * q);
      $('#pm').textContent = d ? money(u.mrp * q) : '';
      $('#pbrk').textContent = (u.extra ? 'Base ' + money(Shop.sale(p)) + ' ' + (u.extra > 0 ? '+' : '−') + ' options ' + money(Math.abs(u.extra)) : '') + (q > 1 ? (u.extra ? ' · ' : '') + q + ' × ' + money(u.sale) : '');
      if (cf.custom) $('#csz').hidden = !c.size;
    };

    $('#cfg').addEventListener('change', refresh);
    $('#cfg').addEventListener('input', e => {
      if (e.target.closest('#csz')) $('#szerr').textContent = '';
    });

    const ok = () => {
      const c = cur();
      if (c.size) {
        const v = Object.values(c.size);
        if (v.some(n => !(n >= 20 && n <= 500))) {
          $('#szerr').textContent = 'Please enter length, width and height between 20 and 500 cm.';
          $('#csz').scrollIntoView({ block: 'center', behavior: 'smooth' });
          return null;
        }
      }
      return c;
    };

    /* ---- quantity & purchase buttons ---- */
    $('#qm').onclick = () => {
      $('#qn').textContent = q = Math.max(1, q - 1);
      refresh();
    };
    $('#qp').onclick = () => {
      $('#qn').textContent = q = Math.min(p.quantity || 1, q + 1);
      refresh();
    };

    $('#ad').onclick = () => {
      if (p.quantity < 1) return UI.toast('Out of stock', 1);
      const c = ok();
      if (!c) return;
      Shop.add(p.id, q, c);
      UI.toast('Added to cart');
      UI.open($('#cd'));
    };
    $('#bn').onclick = () => {
      if (p.quantity < 1) return UI.toast('Out of stock', 1);
      const c = ok();
      if (!c) return;
      Shop.add(p.id, q, c);
      location.href = 'checkout.html';
    };

    refresh();
  },

  /* ------------------------------------------------------------------------
     CART
     ------------------------------------------------------------------------ */

  cart() {
    const draw = () => {
      const L = Shop.lines(),
            T = Shop.totals(L);
      M().innerHTML = head('Cart', 'Your cart') + `<section class="wrap" style="padding-bottom:6rem">${L.length?`<div class="cart"><div>${L.map(l=>`<div class="ci" style="grid-template-columns:110px 1fr auto"><img src="${l.p.images[0]}" alt="${esc(l.p.name)}" style="width:110px;height:110px"><div><h4><a href="product.html?slug=${l.p.slug}">${esc(l.p.name)}</a></h4><small>${esc(l.p.category)} · ${money(l.unitSale)} each</small>${l.opt?`<small class="ot">${esc(l.opt)}</small>`:''}${l.note?`<small class="ot"><i class="bi bi-chat-left-text"></i> ${esc(l.note)}</small>`:''}<div class="qty" style="margin-top:.6rem"><button data-q="${esc(l.k)}" data-d="-1" aria-label="Decrease">−</button><span>${l.qty}</span><button data-q="${esc(l.k)}" data-d="1" aria-label="Increase">+</button></div></div><div style="text-align:right"><b>${money(l.unitSale*l.qty)}</b><br><button data-rm="${esc(l.k)}" class="lnk" style="margin-top:.6rem">Remove</button></div></div>`).join('')}<p style="margin-top:1.5rem"><a class="lnk" href="shop.html">← Continue shopping</a></p></div><aside class="sum"><h3 style="margin-bottom:1rem">Order summary</h3><div class="r"><span>Subtotal</span><span>${money(T.sub)}</span></div><div class="r"><span>Discount</span><span style="color:#2f7a4a">− ${money(T.disc)}</span></div><div class="r"><span>Shipping</span><span>${T.ship?money(T.ship):'Free'}</span></div><div class="r t"><span>Total</span><span>${money(T.total)}</span></div><p class="codn" style="margin:.8rem 0 0"><i class="bi bi-cash-coin"></i> Pay by <b>Cash on Delivery</b></p><a class="btn-fw block" style="margin-top:1.2rem" href="checkout.html">Proceed to checkout</a></aside></div>`:`<div class="empty"><i class="bi bi-bag"></i><h3 style="margin:1rem 0">Your cart is empty</h3><a class="btn-fw" href="shop.html">Continue shopping</a></div>`}</section>`;
      UI.reveal();
    };
    window.onCartChange = draw;
    draw();
  },

  /* ------------------------------------------------------------------------
     PAY — the customer's private online-payment page (link from the order e-mail): QR code, then proof of payment
     ------------------------------------------------------------------------ */

  pay() {
    const t = Q.get('t') || '';
    const BOX = 'background:#fff;border:1px solid #e3e8f3;border-radius:16px;padding:1.6rem;margin-bottom:1.2rem;box-shadow:0 8px 30px rgba(10,27,84,.06)';
    const call = '<a href="tel:+919104624488">+91 91046 24488</a>';
    const wrap = h => { M().innerHTML = head('Payment', 'Complete your payment') + `<section class="wrap" style="padding-bottom:6rem"><div style="max-width:640px;margin:0 auto">${h}</div></section>`; };
    const msg = (title, text, icon) => wrap(`<div style="${BOX};text-align:center"><div style="font-size:2.6rem;color:var(--gold)"><i class="bi ${icon || 'bi-info-circle'}"></i></div><h3 style="margin:.6rem 0">${title}</h3><p>${text}</p></div>`);
    let timer = null;

    const qrOf = link => {
      if (!link || typeof qrcode !== 'function') return '';
      try { const q = qrcode(0, 'M'); q.addData(link); q.make(); return q.createSvgTag({ cellSize: 6, margin: 2, scalable: true }); } catch (e) { return ''; }
    };

    const draw = o => {
      clearInterval(timer);
      if (o.state === 'cancelled') return msg('This order has been cancelled', `Order <b>${esc(o.orderId)}</b> is cancelled. If this is not what you expected, please call us on ${call}. You are welcome to place the order again.`, 'bi-x-circle');
      if (o.state === 'paid') return msg('Payment confirmed — thank you!', `We have confirmed the payment for order <b>${esc(o.orderId)}</b>. Our team will contact you about delivery.`, 'bi-check-circle');

      const dyn = qrOf(o.upiLink);
      const qr = dyn
        ? `<div style="width:250px;max-width:100%;margin:0 auto;background:#fff;padding:6px;border:1px solid #e3e8f3;border-radius:12px" aria-label="UPI QR code">${dyn}</div>`
        : (o.payQr ? `<img src="${esc(o.payQr)}" alt="Payment QR code" style="width:250px;max-width:100%;display:block;margin:0 auto;border-radius:12px;border:1px solid #e3e8f3">` : '');
      const exp = o.expiresAt ? new Date(o.expiresAt).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : '';
      const waiting = o.state === 'awaiting';

      const payBox = !waiting ? '' : `<div style="${BOX};text-align:center">
        <span class="eyebrow">Order ${esc(o.orderId)}</span>
        <h2 style="margin:.6rem 0 .2rem">Pay ${money(o.total)}</h2>
        <p style="margin:0 0 1rem;color:var(--mut)">Scan this QR code with any UPI app (Google Pay, PhonePe, Paytm, BHIM…)</p>
        ${qr || '<p>The QR code is not available right now. Please call us on ' + call + '.</p>'}
        ${dyn ? `<p style="margin:.9rem 0 0;font-size:.9rem;color:var(--mut)">The amount <b>${money(o.total)}</b> is already filled in. Please do not change it.</p>` : `<p style="margin:.9rem 0 0;font-size:.9rem;color:#b24a3a"><b>Please enter exactly ${money(o.total)}</b> in your UPI app.</p>`}
        ${o.upiId ? `<p style="margin:.7rem 0 0;font-size:.95rem">UPI ID: <b>${esc(o.upiId)}</b>${o.upiName ? ' · ' + esc(o.upiName) : ''}</p>` : ''}
        ${o.payNote ? `<p style="margin:.6rem 0 0;font-size:.9rem;color:var(--mut)">${esc(o.payNote)}</p>` : ''}
        ${o.upiLink ? `<p style="margin:1rem 0 0"><a class="btn-fw ghost" href="${esc(o.upiLink)}"><i class="bi bi-phone"></i> Pay with UPI app (on this phone)</a></p>` : ''}
        <p id="cd" style="margin:1.1rem 0 0;font-weight:600;color:var(--navy)"></p>
        <p style="margin:.8rem 0 0"><button class="btn-fw" id="ihp" type="button">I have paid — send payment details</button></p>
      </div>`;

      const sent = o.state === 'proof'
        ? `<div style="${BOX};border-color:#bfe3cc;background:#f3fbf6"><h3 style="margin:0 0 .4rem"><i class="bi bi-check-circle" style="color:#2f7a4a"></i> We received your payment details</h3><p style="margin:0">Order <b>${esc(o.orderId)}</b> · Transaction ID <b>${esc(o.txn)}</b>. Our team will verify the payment and contact you shortly. We will also confirm by e-mail.</p><p style="margin:.8rem 0 0"><button class="btn-fw ghost" id="again" type="button">Entered something wrong? Send again</button></p></div>`
        : '';

      const form = `<div id="pf" ${waiting || o.state === 'proof' ? 'hidden' : ''} style="${BOX}">
        <h3 style="margin:0 0 .3rem">Send your payment details</h3>
        <p style="margin:0 0 1rem;color:var(--mut);font-size:.92rem">Enter the transaction ID shown in your UPI app after paying ${money(o.total)}, and attach a screenshot of the payment.</p>
        <label style="display:block;font-weight:600;margin-bottom:.3rem" for="px">Transaction ID (UTR / UPI Ref No.)</label>
        <input id="px" type="text" maxlength="40" autocomplete="off" placeholder="e.g. 412345678901" style="width:100%;padding:.8rem 1rem;border:1px solid #cfd7ea;border-radius:10px;font:inherit;margin-bottom:1rem">
        <label style="display:block;font-weight:600;margin-bottom:.3rem" for="pfile">Payment screenshot (JPG, PNG or PDF, up to 5 MB)</label>
        <input id="pfile" type="file" accept="image/png,image/jpeg,application/pdf" style="width:100%;margin-bottom:1.2rem">
        <button class="btn-fw" id="psend" type="button">Submit payment details</button>
      </div>`;

      const cancel = o.canCancel ? `<p style="text-align:center;margin-top:1rem"><a href="#" id="pcancel" style="color:#b24a3a">Cancel this order</a><br><small style="color:var(--mut)">You can cancel only until you send your payment details.${exp ? ' Unpaid orders are cancelled automatically on ' + esc(exp) + '.' : ''}</small></p>` : '';

      wrap(payBox + sent + form + cancel);

      /* the 2-minute payment window: when it ends (or when the customer says "I have paid") the proof form opens */
      const openForm = () => { const f = $('#pf'); if (f) { f.hidden = false; f.scrollIntoView({ behavior: 'smooth', block: 'center' }); } };
      if (waiting) {
        let left = 120;
        const tick = () => {
          const cd = $('#cd'); if (!cd) return clearInterval(timer);
          if (left > 0) { cd.textContent = 'Please complete the payment within ' + Math.floor(left / 60) + ':' + String(left % 60).padStart(2, '0'); left--; }
          else { clearInterval(timer); cd.textContent = 'Time is up. If you have already paid, send your payment details below. You can come back to this page from the link in your e-mail.'; $('#pf').hidden = false; }
        };
        tick(); timer = setInterval(tick, 1000);
        $('#ihp').onclick = openForm;
      }
      if ($('#again')) $('#again').onclick = () => { $('#pf').hidden = false; openForm(); };

      if ($('#psend')) $('#psend').onclick = () => {
        const txn = $('#px').value.trim(), file = $('#pfile').files[0];
        if (!/^[A-Za-z0-9][A-Za-z0-9_\/-]{5,39}$/.test(txn)) return UI.toast('Enter the transaction ID from your UPI app (6 to 40 letters or numbers)', true);
        if (!file) return UI.toast('Please attach the payment screenshot', true);
        if (file.size > 5 * 1048576) return UI.toast('The file is larger than 5 MB', true);
        const b = $('#psend'); b.disabled = true; b.innerHTML = '<span class="spin"></span> Sending…';
        DB.payProof(t, txn, file).then(o2 => { UI.toast('Payment details received. Thank you!'); draw(o2); scrollTo({ top: 0 }); })
          .catch(e => { b.disabled = false; b.textContent = 'Submit payment details'; UI.toast(e.message, true); });
      };
      if ($('#pcancel')) $('#pcancel').onclick = ev => {
        ev.preventDefault();
        if (!confirm('Cancel order ' + o.orderId + '? This cannot be undone.')) return;
        DB.payCancel(t).then(o2 => draw(o2)).catch(e => UI.toast(e.message, true));
      };
    };

    if (!t) return msg('This payment link is not valid', 'Please use the link from your order e-mail, or call us on ' + call + '.', 'bi-link-45deg');
    M().innerHTML = head('Payment', 'Complete your payment') + '<section class="wrap" style="padding-bottom:6rem"><p style="text-align:center"><span class="spin"></span> Loading…</p></section>';
    DB.payInfo(t).then(draw).catch(e => msg('We could not open this payment page', esc(e.message), 'bi-exclamation-circle'));
  },

  /* ------------------------------------------------------------------------
     CHECKOUT
     ------------------------------------------------------------------------ */

  checkout() {
    /* ---- order confirmation screen ---- */
    const done = Q.get('done');
    if (done) {
      let o = null;
      try {
        const r = JSON.parse(sessionStorage.getItem('fw_last_order') || 'null');
        if (r && r.orderId === done) o = { orderId: r.orderId, total: r.total, products: r.items || [], customer: r.customer || {} };
      } catch (e) {}
      const mailed = !!(o && o.customer.email);   // the server e-mails the confirmation to the address given at checkout
      const wa = o
        ? Mailer.whatsapp('Hello Furniworld, I have placed order ' + o.orderId + ' (Cash on Delivery, total ' + money(o.total) + '). Items: ' + o.products.map(x => x.name + ' x' + x.qty + (x.options ? ' [' + x.options + ']' : '')).join('; ') + '. Name: ' + o.customer.name + ', Phone: ' + o.customer.phone)
        : Mailer.whatsapp('Hello Furniworld, I have placed order ' + done);
      M().innerHTML = `<section class="wrap" style="padding:3rem 0 6rem"><div class="done"><div class="ck"><i class="bi bi-check-lg"></i></div><span class="eyebrow">Order confirmed</span><h1 style="font-size:clamp(2.4rem,6vw,3.4rem);margin:1rem 0">Thank you${o?', '+esc(o.customer.name.split(' ')[0]):''}.</h1><p class="lead" style="margin:auto">Your order <b>${esc(done)}</b> has been placed${o?' — total '+money(o.total):''}. Payment is <b>Cash on Delivery</b>: pay when your furniture arrives.</p><p class="codn" style="display:inline-flex;margin:1.5rem 0 .6rem"><i class="bi bi-telephone"></i> Our team will call you shortly to confirm size, finish and delivery date.</p>${o&&mailed?`<p style="color:var(--mut);font-size:.92rem">A confirmation email is on its way to <b>${esc(o.customer.email)}</b>.</p>`:`<p style="color:var(--mut);font-size:.92rem">Your order is saved with us. For the fastest confirmation, message us on WhatsApp.</p>`}<div class="bt" style="justify-content:center;margin-top:1.4rem"><a class="btn-fw wab" href="${wa}" target="_blank" rel="noopener"><i class="bi bi-whatsapp"></i> Confirm on WhatsApp</a><a class="btn-fw ghost" href="shop.html">Continue shopping</a></div></div></section>`;
      return;
    }

    /* ---- empty cart ---- */
    const L = Shop.lines();
    if (!L.length) {
      M().innerHTML = head('Cart', 'Checkout') + '<div class="empty wrap"><i class="bi bi-bag"></i><p>Your cart is empty.</p><br><a class="btn-fw" href="shop.html">Shop now</a></div>';
      return;
    }

    /* ---- checkout form ---- */
    const T = Shop.totals(L),
          u = DB.getData('user', {}),
          fl = [
            { k: 'name', l: 'Full name', req: 1 },
            { k: 'phone', l: 'Phone', t: 'tel', req: 1 },
            { k: 'email', l: 'Email', t: 'email', req: 1 }
          ],
          al = [
            { k: 'address1', l: 'Address line 1', req: 1, full: 1 },
            { k: 'address2', l: 'Address line 2', full: 1 },
            { k: 'landmark', l: 'Landmark' },
            { k: 'area', l: 'Area', req: 1 },
            { k: 'pincode', l: 'Pincode', req: 1 },
            { k: 'city', l: 'City', req: 1 },
            {
              k: 'state',
              l: 'State',
              req: 1,
              t: 'select',
              o: ['Gujarat', 'Maharashtra', 'Rajasthan', 'Karnataka', 'Delhi', 'Tamil Nadu', 'Telangana', 'Uttar Pradesh', 'West Bengal', 'Madhya Pradesh', 'Kerala', 'Punjab', 'Other']
            }
          ];

    const sf = (fs, id) => F.render(fs, id, 'Continue').replace(/<button class="btn-fw"[\s\S]*?<\/button>/, '');

    M().innerHTML = head('Cart', 'Checkout') + `<section class="wrap" style="padding-bottom:6rem"><div class="stp" id="stp">${['Customer','Delivery','Review','Confirm'].map((s,i)=>`<div>${i+1}. ${s}</div>`).join('')}</div><div class="cart"><div id="steps"><div data-s="0">${sf(fl,'s1')}</div><div data-s="1" hidden>${sf(al,'s2')}</div><div data-s="2" hidden><h3>Review your order</h3><div id="rv2" style="margin-top:1rem"></div></div><div data-s="3" hidden><h3 style="margin-bottom:1rem">Payment method</h3><div class="pay" id="pm"><label class="on" data-pm="cod" tabindex="0"><i class="bi bi-cash-coin" style="font-size:1.8rem;color:var(--gold)"></i><div><b>Cash on Delivery</b><br><small style="color:var(--mut)">Pay in cash when your furniture is delivered. No advance payment.</small></div><i class="bi bi-check-circle-fill ck" style="margin-left:auto;color:var(--blue)"></i></label><label data-pm="upi" id="pmu" tabindex="0"><i class="bi bi-qr-code" style="font-size:1.8rem;color:var(--gold)"></i><div><b>Online payment (UPI / QR)</b><br><small style="color:var(--mut)">Pay now by scanning a QR code with any UPI app, then send us the transaction ID and a screenshot.</small></div><i class="bi bi-check-circle-fill ck" style="margin-left:auto;color:var(--blue);visibility:hidden"></i></label></div><p class="codn" id="pmn" style="margin-top:1rem"><i class="bi bi-telephone"></i> After you place the order, our team will call you to confirm the details.</p></div><div class="bt" style="margin-top:1.8rem"><button class="btn-fw ghost" id="bk" hidden>Back</button><button class="btn-fw" id="nx">Continue</button></div></div><aside class="sum"><h3 style="margin-bottom:1rem">Summary</h3>${L.map(l=>`<div class="r"><span>${esc(l.p.name)} × ${l.qty}${l.opt?`<small class="ot">${esc(l.opt)}</small>`:''}</span><span>${money(l.unitSale*l.qty)}</span></div>`).join('')}<div class="r"><span>Shipping</span><span>${T.ship?money(T.ship):'Free'}</span></div><div class="r t"><span>Total</span><span>${money(T.total)}</span></div><p class="codn" id="sumpm" style="margin:.8rem 0 0"><i class="bi bi-cash-coin"></i> Cash on Delivery</p></aside></div></section>`;

    let s = 0;
    /* one random id per checkout screen: if "Place order" is pressed twice, or retried after a bad connection, the server returns the SAME order */
    const REQ = window.crypto && crypto.getRandomValues
      ? Array.from(crypto.getRandomValues(new Uint8Array(16)), x => x.toString(16).padStart(2, '0')).join('')
      : Array.from({ length: 32 }, () => Math.floor(Math.random() * 16).toString(16)).join('');
    const f1 = $('#s1'),
          f2 = $('#s2');

    /* ---- payment method: Cash on Delivery, or online (UPI / QR) when the shop has switched it on ---- */
    let PM = 'cod';
    const btnTxt = () => PM === 'upi' ? 'Place order · Pay online' : 'Place order · Cash on Delivery';
    const setPM = m => {
      PM = m;
      $$('#pm label').forEach(l => {
        const on = l.dataset.pm === m;
        l.classList.toggle('on', on);
        l.style.borderColor = on ? 'var(--navy)' : '#d5dcec';
        l.style.background = on ? '#f6f8fd' : '#fff';
        const c = $('.ck', l); if (c) c.style.visibility = on ? 'visible' : 'hidden';
      });
      $('#pmn').innerHTML = m === 'upi'
        ? '<i class="bi bi-qr-code"></i> After you place the order you will get a QR code to pay. Orders that are not paid within 24 hours are cancelled automatically.'
        : '<i class="bi bi-telephone"></i> After you place the order, our team will call you to confirm the details.';
      $('#sumpm').innerHTML = m === 'upi' ? '<i class="bi bi-qr-code"></i> Online payment (UPI / QR)' : '<i class="bi bi-cash-coin"></i> Cash on Delivery';
      if (s === 3) $('#nx').textContent = btnTxt();
    };
    $$('#pm label').forEach(l => {
      l.onclick = () => { if (!l.dataset.off) setPM(l.dataset.pm); };
      l.onkeydown = e => { if ((e.key === 'Enter' || e.key === ' ') && !l.dataset.off) { e.preventDefault(); setPM(l.dataset.pm); } };
    });
    /* online payment is always listed; when the shop has not set it up (UPI ID / QR in Settings) it is greyed out and cannot be chosen */
    const offPM = () => {
      const u = $('#pmu'); u.dataset.off = '1'; u.style.opacity = '.55'; u.style.cursor = 'not-allowed';
      const sm = $('small', u); if (sm) sm.textContent = 'Currently unavailable. Please choose Cash on Delivery.';
    };
    DB.payConfig().then(ok => { if (!ok) offPM(); });
    if (u.name) f1.name.value = u.name;
    if (u.email) f1.email.value = u.email;

    /* ---- step navigation ---- */
    const go = n => {
      s = n;
      $$('[data-s]').forEach(e => e.hidden = +e.dataset.s !== n);
      $$('#stp div').forEach((e, i) => {
        e.className = i === n ? 'on' : i < n ? 'dn' : '';
      });
      $('#bk').hidden = !n;
      $('#nx').textContent = n === 3 ? btnTxt() : 'Continue';
      if (n === 2) {
        const a = F.values(f2);
        $('#rv2').innerHTML = `<p><b>${esc(F.values(f1).name)}</b> · ${esc(F.values(f1).phone)}<br>${esc(a.address1)}, ${esc(a.area)}, ${esc(a.city)}, ${esc(a.state)} ${esc(a.pincode)}</p>` + L.map(l => `<div class="ci" style="grid-template-columns:70px 1fr auto"><img src="${l.p.images[0]}" alt="" style="width:70px;height:70px"><div><h4>${esc(l.p.name)} × ${l.qty}</h4>${l.opt?`<small class="ot">${esc(l.opt)}</small>`:''}${l.note?`<small class="ot">Note: ${esc(l.note)}</small>`:''}</div><b>${money(l.unitSale*l.qty)}</b></div>`).join('');
        scrollTo({ top: 0 });
      }
    };

    $('#bk').onclick = () => go(s - 1);
    [f1, f2].forEach(f => f.onsubmit = e => e.preventDefault());

    /* ---- continue / place order ---- */
    $('#nx').onclick = () => {
      if (s === 0 && !F.check(f1)) return;
      if (s === 1 && !F.check(f2)) return;
      if (s < 3) return go(s + 1);

      const b = $('#nx');
      b.disabled = true;
      b.innerHTML = '<span class="spin"></span> Placing order…';

      const cu = { ...F.values(f1), ...F.values(f2) };
      const hp = ($('[name="_hp"]', f1) || {}).value || '';

      /* Only WHAT the visitor chose goes to the server. It works out every price, the shipping, the stock and the order
         number itself, saves the order, and e-mails the confirmation. `REQ` makes a double click or a retry harmless. */
      DB.placeOrder({
        requestId: REQ,
        paymentMethod: PM,
        hp,
        expectTotal: T.total,
        customer: {
          name: cu.name, phone: cu.phone, email: cu.email,
          address1: cu.address1, address2: cu.address2, landmark: cu.landmark,
          area: cu.area, pincode: cu.pincode, city: cu.city, state: cu.state
        },
        items: L.map(l => ({ id: l.p.id, qty: l.qty, sel: l.sel, size: l.size, note: l.note }))
      }).then(r => {
        try { sessionStorage.setItem('fw_last_order', JSON.stringify(r)); } catch (e) {}
        DB.saveData('cart', []);
        UI.cartBadge();
        if (r.payMethod === 'upi' && r.payToken) { location.href = 'pay.html?t=' + encodeURIComponent(r.payToken); return; }   // online payment: on to the QR page
        location.href = 'checkout.html?done=' + encodeURIComponent(r.orderId);
      }).catch(err => {
        b.disabled = false;
        b.textContent = btnTxt();
        if (err.code === 'changed' || err.code === 'stock') {   // price, stock or options changed: reload the cart with fresh data
          alert(err.message);
          location.href = 'cart.html';
          return;
        }
        if (err.code === 'invalid' && err.field === 'paymentMethod') { offPM(); setPM('cod'); UI.toast(err.message, true); return; }
        if (err.code === 'invalid') {
          UI.toast(err.message, true);
          go(/^(name|phone|email)$/.test(err.field || '') ? 0 : 1);
          return;
        }
        UI.toast(err.message, true);
      });
    };
  },

  /* ------------------------------------------------------------------------
     ABOUT
     ------------------------------------------------------------------------ */

  about() {
    const c = C(),
          a = c.about || {};
    M().innerHTML = head('About Us', X('page.about.title'), X('page.about.lead')) + `<section class="sec" style="padding-top:1rem"><div class="wrap story"><div class="photo imgrv"><img src="${T('img.about1')}" alt="Workshop" style="aspect-ratio:4/4.4"></div><div><span class="eyebrow">Brand story</span><h2 class="rv" style="margin:1rem 0">${esc((c.story||{}).title)}</h2><p class="lead">${esc((c.story||{}).text)}</p></div></div></section>
 <section class="sec alt"><div class="wrap g3">${[['bi-eye','Vision',a.vision],['bi-bullseye','Mission',a.mission],['bi-pencil','Design philosophy',a.philosophy]].map(x=>`<div class="card rv"><i class="bi ${x[0]}"></i><h3 style="margin:.8rem 0">${x[1]}</h3><p style="color:var(--mut)">${esc(x[2])}</p></div>`).join('')}</div></section>
 <section class="sec"><div class="wrap"><div class="center" style="margin-bottom:3rem"><span class="eyebrow">Values</span><h2 style="margin-top:1rem">${X('about.values.title')}</h2></div><div class="g4">${L('values').map(x=>`<div class="card rv"><i class="bi ${esc(x.icon)}"></i><h3 style="margin:.6rem 0;font-size:1.4rem">${esc(x.title)}</h3><p style="color:var(--mut);font-size:.92rem">${esc(x.text)}</p></div>`).join('')}</div></div></section>
 <section class="sec alt"><div class="wrap g2"><div><span class="eyebrow">${X('about.craft.eyebrow')}</span><h2 class="rv" style="margin:1rem 0">${X('about.craft.title')}</h2><p class="lead">${X('about.craft.text')}</p></div><div class="photo imgrv"><img src="${T('img.craft')}" alt="Crafted detail" loading="lazy"></div></div></section>
 <section class="sec"><div class="wrap g2" style="align-items:start"><div><span class="eyebrow">Timeline</span><h2 style="margin:1rem 0 2rem">${X('about.timeline.title')}</h2><div class="tl">${L('timeline').map(x=>`<div class="rv"><b>${esc(x.year)}</b><p style="color:var(--mut)">${esc(x.text)}</p></div>`).join('')}</div></div><div><span class="eyebrow">The team</span><div class="g2 team" style="margin-top:2rem;gap:1.2rem">${DB.getData('team').map(t=>`<figure class="rv"><img src="${t.image}" alt="${esc(t.name)}" loading="lazy"><figcaption><b>${esc(t.name)}</b><span>${esc(t.role)}</span></figcaption></figure>`).join('')}</div></div></div></section>`;
  },

  /* ------------------------------------------------------------------------
     SERVICES
     ------------------------------------------------------------------------ */

  services() {
    const sv = pub(DB.getData('services')).slice().sort((x, y) => (+x.order || 99) - (+y.order || 99));
    const fb = 'assets/images/services/interior-design.svg',
          pn = i => String(i + 1).padStart(2, '0');
    const steps = [
      ['bi-chat-dots', 'Discuss', 'Tell us about your space, needs and budget.'],
      ['bi-vector-pen', 'Design', 'We plan the layout, materials and finishes.'],
      ['bi-hammer', 'Build', 'Your pieces are crafted and quality-checked.'],
      ['bi-truck', 'Deliver & install', 'Our crew delivers, fits and hands over.']
    ];

    M().innerHTML = head('Services', X('page.services.title'), X('page.services.lead')) + `<div class="wrap svx"><nav class="sv-chips" aria-label="Services">${sv.map(s=>`<a href="#${s.slug}"><i class="bi ${esc(s.icon||'bi-stars')}"></i>${esc(s.name)}</a>`).join('')}</nav>
 <div class="sv-grid">${sv.map((s,i)=>`<article class="svc2" id="${s.slug}"><div class="sv-img imgrv"><img src="${esc(s.image)}" alt="${esc(s.name)}" loading="lazy" onerror="this.onerror=null;this.src='${esc(s.fallback||fb)}'"><span class="sv-no">${pn(i)}</span><span class="sv-ic"><i class="bi ${esc(s.icon||'bi-stars')}"></i></span></div><div class="sv-tx"><span class="eyebrow">Service ${pn(i)}</span><h2 class="rv">${esc(s.name)}</h2>${s.tagline?`<p class="sv-tag">${esc(s.tagline)}</p>`:''}<p class="lead">${esc(s.description)}</p><ul class="sv-b">${(s.benefits||[]).map(b=>`<li>${esc(b)}</li>`).join('')}</ul><div class="sv-act"><button class="btn-fw" data-svc="${s.id}">${esc(s.cta||'Enquire now')}</button><a class="btn-fw ghost" href="tel:${SITE.phoneTel}"><i class="bi bi-telephone"></i> Call us</a></div></div></article>`).join('')||'<p class="empty">No services published.</p>'}</div>
 <section class="sv-proc"><div class="center"><span class="eyebrow">How we work</span><h2 style="margin-top:1rem">A simple, transparent process</h2></div><div class="sv-steps">${steps.map((t,i)=>`<div class="sv-step"><span class="n">${i+1}</span><i class="bi ${t[0]}"></i><h3>${t[1]}</h3><p>${t[2]}</p></div>`).join('')}</div></section>
 <section class="sv-cta"><div><h2>Ready to start your project?</h2><p>Talk to our team — we usually reply the same day.</p></div><div class="sv-ct"><a href="tel:${SITE.phoneTel}"><i class="bi bi-telephone"></i> ${esc(SITE.phoneDisplay)}</a><a href="tel:${SITE.phone2Tel}"><i class="bi bi-telephone"></i> ${esc(SITE.phone2Display)}</a><a href="${Mailer.whatsapp(Content.t('whatsapp.msg'))}" target="_blank" rel="noopener"><i class="bi bi-whatsapp"></i> WhatsApp</a></div></section></div>`;

    $$('[data-svc]').forEach(b => b.onclick = () => {
      const s = DB.getItemById('services', b.dataset.svc);
      UI.modal(`<h3 style="font-size:2rem;margin-bottom:1rem">${esc(s.name)}</h3>` + F.render([
        { k: 'name', l: 'Full name', req: 1 },
        { k: 'email', l: 'Email', t: 'email', req: 1 },
        { k: 'contactNumber', l: 'Phone', t: 'tel', req: 1 },
        { k: 'context', l: 'Tell us about your space', t: 'textarea', req: 1 }
      ], 'sf', 'Send inquiry'));
      F.bind($('#sf'), (v, form) => Mailer.submit('inquiry', { ...v, category: 'Service: ' + s.name }, form),
        'Thank you! Your inquiry has reached our sales team. We will call you shortly.');
    });
  },

  /* ------------------------------------------------------------------------
     GALLERY
     ------------------------------------------------------------------------ */

  gallery() {
    const g = DB.getData('gallery'),
          cs = ['All', ...new Set(g.map(x => x.category))];
    let cur = 'All',
        list = g;

    M().innerHTML = head('Gallery', X('page.gallery.title'), X('page.gallery.lead')) + `<section class="wrap" style="padding-bottom:6rem"><div class="tabs" id="gt" style="margin-bottom:2rem">${cs.map((c,i)=>`<button class="${i?'':'on'}">${c}</button>`).join('')}</div><div class="masonry" id="gm"></div></section><div class="lbx" id="lb" role="dialog" aria-modal="true"><button class="cl" aria-label="Close">×</button><button class="pv" aria-label="Previous">‹</button><div style="text-align:center"><img id="li" alt=""><p id="lc"></p></div><button class="nx" aria-label="Next">›</button></div>`;

    let i = 0;

    const dr = () => {
          list = g.filter(x => cur === 'All' || x.category === cur);
          $('#gm').innerHTML = list.map((x, n) => `<figure class="rv" data-idx="${n}"><img src="${x.image}" alt="${esc(x.title)}" loading="lazy" style="aspect-ratio:${[4/3,3/4,1,4/3,4/5][n%5]};object-fit:cover"><figcaption><b>${esc(x.title)}</b><br>${esc(x.caption)}</figcaption></figure>`).join('');
          UI.reveal();
        },
        sh = n => {
          i = (n + list.length) % list.length;
          $('#li').src = list[i].image;
          $('#li').alt = list[i].title;
          $('#lc').textContent = list[i].title + ' — ' + list[i].caption;
        };

    $('#gt').onclick = e => {
      const b = e.target.closest('button');
      if (!b) return;
      cur = b.textContent;
      $$('#gt button').forEach(x => x.classList.toggle('on', x === b));
      dr();
    };

    $('#gm').onclick = e => {
      const f = e.target.closest('figure');
      if (f) {
        sh(+f.dataset.idx);
        $('#lb').classList.add('on');
      }
    };

    $('#lb').onclick = e => {
      const b = e.target.closest('button');
      if (e.target.id === 'lb' || b?.classList.contains('cl')) $('#lb').classList.remove('on');
      else if (b?.classList.contains('pv')) sh(i - 1);
      else if (b?.classList.contains('nx')) sh(i + 1);
    };

    addEventListener('keydown', e => {
      if (!$('#lb').classList.contains('on')) return;
      if (e.key === 'Escape') $('#lb').classList.remove('on');
      if (e.key === 'ArrowLeft') sh(i - 1);
      if (e.key === 'ArrowRight') sh(i + 1);
    });

    dr();
  },

  /* ------------------------------------------------------------------------
     PROJECTS (list + detail)
     ------------------------------------------------------------------------ */

  projects() {
    const all = pub(DB.getData('projects')),
          id = Q.get('id');

    /* ---- project detail ---- */
    if (id) {
      const p = all.find(x => x.id === id);
      if (p) {
        document.title = p.name + ' | Furniworld';
        M().innerHTML = head('<a href="projects.html">Projects</a> / ' + esc(p.name), esc(p.name), esc(p.description)) + `<section class="wrap" style="padding-bottom:6rem"><div class="g4" style="margin-bottom:2.5rem">${[['Category',p.category],['Location',p.location],['Completed',p.completionDate],['Furniture used',(p.productsUsed||[]).join(', ')||'Custom pieces']].map(x=>`<div><span class="eyebrow">${x[0]}</span><p style="margin-top:.5rem;font-weight:600">${esc(x[1])}</p></div>`).join('')}</div><div class="masonry" style="columns:2">${p.images.map((s,i)=>`<figure class="rv"><img src="${s}" alt="${esc(p.name)} ${i+1}" loading="lazy"></figure>`).join('')}</div><p style="margin-top:2rem"><a class="btn-fw" href="contact.html#general">Plan a similar project</a></p></section>`;
        return;
      }
    }

    /* ---- project list ---- */
    const cs = ['All', ...new Set(all.map(x => x.category))];
    M().innerHTML = head('Projects', X('page.projects.title'), X('page.projects.lead')) + `<section class="wrap" style="padding-bottom:6rem"><div class="tabs" id="pt" style="margin-bottom:2rem">${cs.map((c,i)=>`<button class="${i?'':'on'}">${c}</button>`).join('')}</div><div class="g3" id="pl"></div></section>`;

    const dr = c => {
      $('#pl').innerHTML = all.filter(p => c === 'All' || p.category === c).map(p => `<a class="pjc rv" href="projects.html?id=${p.id}" style="min-height:380px"><img src="${p.coverImage}" alt="${esc(p.name)}" loading="lazy"><div><small>${esc(p.category)} · ${esc(p.location)}</small><h3>${esc(p.name)}</h3></div></a>`).join('');
      UI.reveal();
    };

    $('#pt').onclick = e => {
      const b = e.target.closest('button');
      if (!b) return;
      $$('#pt button').forEach(x => x.classList.toggle('on', x === b));
      dr(b.textContent);
    };

    dr('All');
  },

  /* ------------------------------------------------------------------------
     CONTACT (general / vendor / careers / feedback tabs)
     ------------------------------------------------------------------------ */

  contact() {
    const K = ['general', 'vendor', 'careers', 'feedback'],
          cc = C().contact || {};

    const T2 = {
      general: {
        f: [
          { k: 'name', l: 'Full name', req: 1 },
          { k: 'email', l: 'Email', t: 'email', req: 1 },
          { k: 'contactNumber', l: 'Contact number', t: 'tel', req: 1 },
          { k: 'category', l: 'Category', t: 'select', req: 1, o: L('contactCategories') },
          { k: 'subject', l: 'Subject', req: 1, full: 1 },
          { k: 'context', l: 'Message', t: 'textarea', req: 1 }
        ],
        kind: 'inquiry',
        ok: 'Thank you! Your message has reached our sales team. We usually reply within one working day.'
      },
      vendor: {
        h: 'contact.vendor.title',
        l: 'contact.vendor.lead',
        f: VF(),
        kind: 'vendor',
        ok: 'Thank you! Your vendor application has been received by our purchase team. We will contact you if it is a good fit.'
      },
      careers: {
        h: 'contact.careers.title',
        l: 'contact.careers.lead',
        f: CF(),
        kind: 'careers',
        ok: 'Thank you for applying! Our HR team has received your application and will get in touch if your profile matches.'
      }
    };

    const map = Content.t('contact.map').trim();

    M().innerHTML = head('Contact', X('page.contact.title'), X('page.contact.lead')) + `<section class="wrap" style="padding-bottom:6rem"><div class="ctab"><div id="ctabs"><div class="tabs tabbar" id="ct" role="tablist">${K.map(k=>`<button data-k="${k}" role="tab">${T('contact.tab.'+k)}</button>`).join('')}</div><div id="cf" class="panel"></div></div><aside class="ci2">${[['bi-geo-alt','Visit us',`<a href="${esc(SITE.mapLink)}" target="_blank" rel="noopener">${esc(cc.address||SITE.address)}</a><a class="lnk maplink" href="${esc(SITE.mapLink)}" target="_blank" rel="noopener">Open in Google Maps ↗</a>`],['bi-telephone','Call',`<a href="tel:${SITE.phoneTel}">${esc(SITE.phoneDisplay)}</a><small class="dep">Alternate · <a href="tel:${SITE.phone2Tel}">${esc(SITE.phone2Display)}</a></small>`],['bi-whatsapp','WhatsApp',`<a href="${Mailer.whatsapp(Content.t('whatsapp.msg'))}" target="_blank" rel="noopener">Chat with us on ${esc(SITE.phoneDisplay)}</a><small class="dep">or <a href="https://wa.me/${SITE.whatsapp2}" target="_blank" rel="noopener">${esc(SITE.phone2Display)}</a></small>`],['bi-envelope','Email',`<a href="mailto:${SITE.emails.info}">${SITE.emails.info}</a><small class="dep">Sales · <a href="mailto:${SITE.emails.sales}">${SITE.emails.sales}</a></small><small class="dep">Purchase · <a href="mailto:${SITE.emails.purchase}">${SITE.emails.purchase}</a></small><small class="dep">HR · <a href="mailto:${SITE.emails.hr}">${SITE.emails.hr}</a></small><small class="dep">Customer care · <a href="mailto:${SITE.emails.cc}">${SITE.emails.cc}</a></small>`],['bi-clock','Hours',esc(cc.hours||SITE.hours)]].map(x=>`<div><i class="bi ${x[0]}"></i><b>${x[1]}</b><p>${x[2]}</p></div>`).join('')}<div class="socc"><b>Follow us</b><span>${[['facebook',SITE.social.facebook],['instagram',SITE.social.instagram],['pinterest',SITE.social.pinterest]].map(([n,u])=>`<a href="${esc(u)}" target="_blank" rel="noopener" aria-label="${n}"><i class="bi bi-${n}"></i></a>`).join('')}</span></div>${/^https:\/\/(www\.)?google\.[a-z.]+\/maps\/embed/.test(map)?`<div class="mapbox"><iframe src="${esc(map)}" loading="lazy" title="Map" referrerpolicy="no-referrer-when-downgrade"></iframe></div>`:''}</aside></div></section>`;

    /* ---- feedback tab ---- */
    const fbBlock = () => {
      let flt = 0;
      const fs = [
        { k: 'name', l: 'Name', req: 1 },
        { k: 'contactNumber', l: 'Contact number', t: 'tel', req: 1 },
        { k: 'email', l: 'Email', t: 'email', req: 1 },
        { k: 'productOrService', l: 'Product / Service', t: 'select', o: [...DB.getData('products').map(p => p.name), ...DB.getData('services').map(s => s.name)], req: 1 },
        { k: 'rating', l: 'Rating', t: 'rating', req: 1 },
        { k: 'content', l: 'Your feedback', t: 'textarea', req: 1 }
      ];

      $('#cf').innerHTML = `<h2 class="ph2">${X('contact.feedback.title')}</h2><p class="lead" style="margin-bottom:1.6rem">${X('contact.feedback.lead')}</p><div class="fbg"><div>${F.render(fs,'cf1','Submit feedback')}</div><div><div class="tabs" id="fl" style="margin-bottom:1.2rem">${['All',5,4,3].map((x,i)=>`<button data-r="${x}" class="${i?'':'on'}">${x==='All'?'All':x+' ★'}</button>`).join('')}</div><div id="fv"></div></div></div>`;

      const dr = () => {
        const l = approved().filter(f => !flt || f.rating === flt);
        $('#fv').innerHTML = l.map(f => `<div class="tc rv" style="margin-bottom:1rem;padding:1.4rem">${UI.stars(f.rating)}<q style="font-size:1.15rem">${esc(f.content)}</q><cite>${esc(f.name)}</cite> <small style="color:var(--mut)">· ${esc(f.productOrService)}</small></div>`).join('') || '<p>No reviews for this filter yet.</p>';
        UI.reveal();
      };

      $('#fl').onclick = e => {
        const b = e.target.closest('button');
        if (!b) return;
        flt = b.dataset.r === 'All' ? 0 : +b.dataset.r;
        $$('#fl button').forEach(x => x.classList.toggle('on', x === b));
        dr();
      };

      F.bind($('#cf1'), (v, form) => Mailer.submit('feedback', v, form),
        'Thank you for your feedback! Our customer-care team has received it. It will appear on the site once it has been approved.');

      dr();
    };

    /* ---- tab selection ---- */
    const sel = k => {
      if (!K.includes(k)) k = 'general';
      $$('#ct button').forEach(b => {
        const on = b.dataset.k === k;
        b.classList.toggle('on', on);
        b.setAttribute('aria-selected', on);
      });
      document.title = Content.t('contact.tab.' + k) + ' | ' + Content.t('brand.a') + Content.t('brand.b');
      if (k === 'feedback') {
        fbBlock();
        UI.reveal();
        return;
      }
      const o = T2[k];
      $('#cf').innerHTML = (o.h ? `<h2 class="ph2">${X(o.h)}</h2><p class="lead" style="margin-bottom:1.6rem">${X(o.l)}</p>` : '') + F.render(o.f, 'cf1', 'Submit');
      /* General inquiry -> sales@   Vendor registration -> purchase@   Careers -> hr@   (saved in the database first, then e-mailed) */
      F.bind($('#cf1'), (v, form) => Mailer.submit(o.kind, v, form), o.ok);
    };

    const go = () => sel(location.hash.slice(1));

    $('#ct').onclick = e => {
      const b = e.target.closest('button');
      if (b) {
        history.replaceState(0, '', '#' + b.dataset.k);
        sel(b.dataset.k);
      }
    };

    addEventListener('hashchange', go);
    go();
    if (location.hash && K.includes(location.hash.slice(1))) setTimeout(() => $('#ctabs').scrollIntoView({ behavior: 'smooth', block: 'start' }), 350);
  },

  /* ------------------------------------------------------------------------
     REDIRECTS (legacy pages now living under Contact)
     ------------------------------------------------------------------------ */

  vendors() {
    location.replace('contact.html#vendor');
  },
  careers() {
    location.replace('contact.html#careers');
  },
  feedback() {
    location.replace('contact.html#feedback');
  },

  /* ------------------------------------------------------------------------
     POLICIES
     ------------------------------------------------------------------------ */

  policy() {
    const P = L('policies');
    M().innerHTML = head('Policies', 'Policies') + `<div class="wrap" style="padding-bottom:6rem;max-width:800px">${P.map(v=>`<section id="${esc(v.id)}" style="margin-bottom:2.5rem"><h2 style="font-size:2.2rem">${esc(v.title)}</h2><p class="lead">${esc(v.body)}</p></section>`).join('')}</div>`;
    if (location.hash) setTimeout(() => document.getElementById(location.hash.slice(1))?.scrollIntoView({ behavior: 'smooth' }), 300);
  }
};

/* ==========================================================================
   FORM FIELD DEFINITIONS (vendor & careers)
   ========================================================================== */

function VF() {
  return [
    { k: 'businessName', l: 'Business name', req: 1 },
    { k: 'contactPerson', l: 'Contact person', req: 1 },
    { k: 'email', l: 'Email', t: 'email', req: 1 },
    { k: 'phone', l: 'Phone number', t: 'tel', req: 1 },
    { k: 'category', l: 'Business category', t: 'select', req: 1, o: L('vendorCategories') },
    { k: 'gstNumber', l: 'GST number', ph: '15-character GSTIN' },
    { k: 'address', l: 'Company address', req: 1, full: 1 },
    { k: 'website', l: 'Website', t: 'url', ph: 'https://' },
    { k: 'portfolio', l: 'Portfolio (file)', t: 'file' },
    { k: 'productsServices', l: 'Products / services offered', t: 'textarea', req: 1 },
    { k: 'message', l: 'Message', t: 'textarea' }
  ];
}

function CF() {
  return [
    { k: 'name', l: 'Full name', req: 1 },
    { k: 'email', l: 'Email', t: 'email', req: 1 },
    { k: 'contactNumber', l: 'Phone number', t: 'tel', req: 1 },
    { k: 'position', l: 'Position applied for', t: 'select', req: 1, o: L('positions') },
    { k: 'experience', l: 'Experience', t: 'select', req: 1, o: ['Fresher', '1-3 years', '3-5 years', '5+ years'] },
    { k: 'resume', l: 'Resume', t: 'file', req: 1 },
    { k: 'portfolio', l: 'Portfolio link', t: 'url', ph: 'https://' },
    { k: 'message', l: 'Message', t: 'textarea' }
  ];
}

/* ==========================================================================
   BOOTSTRAP
   ========================================================================== */

document.addEventListener('DOMContentLoaded', () => DB.ready.then(() => {
  const f = Pages[document.body.dataset.page];
  if (f) {
    f();
    UI.reveal();
    UI.cartBadge();
  }
}));