// 站点运行时（确定性，非模型）：数据驱动渲染 + 留资提交后端 + 交互增强。
// 数据源：优先 fetch data/site.json（服务模式，后台改完即新）；file:// 直开 fetch 被禁时
// 回退 window.__SITE_DATA__（data/site-data.js 内联快照），保证静态文件夹拷到哪都能完整渲染。
// 数据模型「类 → 实例」：categories 服务于多个集合（c.collection 指明 products/posts/services/cases…），
// 任何集合的实例用 categoryId 归类；data-classify 容器实现两级浏览（无 ?cat= 显示分类卡，有则显示实例卡）。
(function () {
  var SLUG = (location.pathname.match(/\/preview\/([^/]+)\//) || [])[1] || '';
  function qs(s, r) { return (r || document).querySelector(s); }
  function qsa(s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); }
  function get(obj, pth) { var c = obj; pth.split('/').forEach(function (k) { c = c == null ? c : c[k]; }); return c; }
  function img(keyword, w, h) { return 'https://loremflickr.com/' + (w || 800) + '/' + (h || 600) + '/' + encodeURIComponent((keyword || 'abstract').replace(/\s+/g, ',')); }
  function itemImg(item, coll, w, h) { return (item && item.image && /^https?:/.test(item.image)) ? item.image : img((item && item.imageKeyword) || coll, w, h); }
  function el(tag, cls, txt) { var e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; }
  function param(n) { return new URLSearchParams(location.search).get(n); }
  function mediaGet(data, id) { var m = (data.media || []).filter(function (x) { return x && x.id === id; })[0]; return m || null; }
  // 界面标签按站点语言切换（英文站不再漏中文）；默认中文，tInit(data) 后按 site.lang / <html lang> 切换
  var T = { all: '全部', viewDetail: '查看详情', viewAll: '查看全部', empty: '暂无内容', home: '首页', category: '分类：', challenge: '挑战', solution: '方案', highlights: '亮点', specs: '规格', badEmail: '邮箱格式不正确', ok: '提交成功，我们会尽快联系你', ok2: '提交成功' };
  function tInit(data) {
    var l = (data && data.site && (data.site.lang || (data.site.seo && data.site.seo.lang))) || document.documentElement.lang || '';
    if (/^en/i.test(l)) T = { all: 'All', viewDetail: 'View details', viewAll: 'View all', empty: 'Nothing here yet', home: 'Home', category: 'Category: ', challenge: 'Challenge', solution: 'Solution', highlights: 'Highlights', specs: 'Specifications', badEmail: 'Please enter a valid email address.', ok: 'Submitted successfully. We will be in touch soon.', ok2: 'Submitted successfully.' };
  }
  function routes(data) { return data.routes || {}; }
  function colls(data) { return data.collections || {}; }
  function catCollOf(c) { return (c && c.collection) || 'products'; }
  function allCats(data) { return colls(data).categories || []; }
  function catsOf(data, coll) { return allCats(data).filter(function (c) { return c && catCollOf(c) === coll; }); }
  function catById(data, id) { return allCats(data).filter(function (c) { return c && c.id === id; })[0] || null; }
  function detailPageFor(data, coll) {
    var r = routes(data);
    if (r[coll + 'Detail']) return r[coll + 'Detail'];
    return coll === 'products' ? 'product-detail.html' : coll === 'cases' ? 'case-detail.html' : coll === 'posts' ? 'post-detail.html' : '';
  }
  function listPageFor(data, coll) {
    var r = routes(data);
    if (r[coll]) return r[coll];
    var hit = (data.nav || []).filter(function (n) { return new RegExp(coll.replace(/s$/, ''), 'i').test(n.href || n.file || ''); })[0];
    return hit ? (hit.href || hit.file) : (coll + '.html');
  }
  // 分类卡链接：跳到该类所属集合的列表页并带 ?cat=（两级浏览的钻取）
  function catLink(data, cat) {
    return listPageFor(data, catCollOf(cat)) + '?cat=' + encodeURIComponent(cat.slug || cat.id);
  }
  // 实例详情链接：优先物理页（products/<slug>.html，静态物化产物），无则回退 ?slug= 模板
  function detailLink(data, coll, item) {
    if (!item || !item.slug) return '';
    var dir = routes(data)[coll + 'DetailDir'];
    if (dir) return dir + encodeURIComponent(item.slug) + '.html';
    var d = detailPageFor(data, coll);
    return d ? d + '?slug=' + encodeURIComponent(item.slug) : '';
  }
  function currentSlug() { return window.__DETAIL_SLUG__ || param('slug'); }
  function countIn(data, cat) {
    var items = colls(data)[catCollOf(cat)] || [];
    return items.filter(function (p) { return p && p.categoryId === cat.id; }).length;
  }

  function card(item, coll, data) {
    // 注意：运行时生成的卡片不用 reveal 入场动画类——观察器在卡片生成前已注册，后生成的会永久 opacity:0"隐身"
    var c = el('article', 'card in-view');
    // 配图规则：条目自带 image 或 imageKeyword 才配图；都没有就不强行配随机图
    //（曾经的事故：faq 条目无图被回退到 loremflickr/faq 关键词，渲染出莫名其妙的扫描文档照片）
    if ((item.image && /^https?:/.test(item.image)) || item.imageKeyword) {
      var media = el('div', 'media'); var im = el('img'); im.src = itemImg(item, coll, 800, 560); im.alt = item.name || item.title || ''; im.loading = 'lazy'; media.appendChild(im);
      c.appendChild(media);
    }
    var pad = el('div', 'pad');
    pad.appendChild(el('h3', null, item.name || item.title || ''));
    if (item.price) { var pr = el('div', 'price'); pr.textContent = item.price; pad.appendChild(pr); }
    if (coll !== 'categories' && item.categoryId) { var cb = catById(data, item.categoryId); if (cb) pad.appendChild(el('div', 'muted', cb.name)); }
    pad.appendChild(el('p', null, item.summary || item.desc || item.excerpt || item.bio || ''));
    if (coll === 'categories') {
      var n = countIn(data, item);
      var a0 = el('a', 'btn btn-ghost', T.viewAll + ' (' + n + ')'); a0.href = catLink(data, item); pad.appendChild(a0);
    } else {
      var dl = detailLink(data, coll, item);
      if (dl) { var a = el('a', 'btn btn-ghost', T.viewDetail); a.href = dl; pad.appendChild(a); }
    }
    c.appendChild(pad);
    return c;
  }

  // FAQ 专属渲染：问答折叠列表（纯文本，永不配图）
  function ensureFaqStyle() {
    if (qs('#faq-style')) return;
    var st = document.createElement('style'); st.id = 'faq-style';
    st.textContent = '.faq-item{border-bottom:1px solid rgba(127,127,127,.25);padding:4px 0}.faq-item summary{cursor:pointer;padding:14px 4px;font-weight:600;font-size:16px;list-style:none;display:flex;justify-content:space-between;align-items:center}.faq-item summary::after{content:"+";font-weight:400;opacity:.55;font-size:20px}.faq-item[open] summary::after{content:"\\2212"}.faq-item p{padding:0 4px 16px;opacity:.85;line-height:1.7;margin:0}';
    (document.head || document.body).appendChild(st);
  }
  function faqBlock(items) {
    ensureFaqStyle();
    var w = el('div', 'faq-list');
    items.forEach(function (it) {
      if (!it) return;
      var d = document.createElement('details'); d.className = 'faq-item';
      var s = document.createElement('summary'); s.textContent = it.q || it.question || it.title || it.name || ''; d.appendChild(s);
      d.appendChild(el('p', null, it.a || it.answer || it.desc || it.summary || ''));
      w.appendChild(d);
    });
    return w;
  }

  function grid(host, items, coll, data) {
    host.innerHTML = '';
    if (!items.length) { host.appendChild(el('p', 'muted', T.empty)); return; }
    if (coll === 'faq') { host.appendChild(faqBlock(items)); return; }
    host.classList.add('grid');
    (host.getAttribute('data-cols') || 'cols-3').split(/\s+/).forEach(function (c) { if (c) host.classList.add(c); });
    items.forEach(function (it) { host.appendChild(card(it, coll, data)); });
  }

  // 按 URL ?cat= 过滤任意集合的实例（分类页→实例列表的钻取，泛化到 products/posts/services/cases…）
  function filterByCat(data, coll, items) {
    var cat = param('cat');
    if (!cat) return { items: items, cat: null };
    var hit = allCats(data).filter(function (c) { return c && (c.slug === cat || c.id === cat); })[0];
    if (!hit || catCollOf(hit) !== coll) return { items: items, cat: null };
    return { items: items.filter(function (p) { return p && p.categoryId === hit.id; }), cat: hit };
  }
  function applyCatTitle(data, cat) {
    if (!cat) return;
    var h1 = qs('h1');
    if (h1 && h1.textContent.indexOf(cat.name) < 0) h1.textContent = cat.name;
    document.title = cat.name + ' | ' + ((data.site && data.site.name) || '');
  }

  function renderLists(data) {
    qsa('[data-list]').forEach(function (host) {
      var coll = host.getAttribute('data-list');
      var items = (colls(data)[coll]) || [];
      if (coll === 'categories') {
        var of = host.getAttribute('data-of');
        if (of) items = catsOf(data, of);
        grid(host, items, 'categories', data);
        return;
      }
      var f = filterByCat(data, coll, items);
      applyCatTitle(data, f.cat);
      grid(host, f.items, coll, data);
    });
  }

  // 「类 → 实例」容器：<div data-classify="products"></div>
  // 行业标准模式：顶部分类条（全部/各分类+计数）+ 实例卡网格。点分类 JS 就地过滤（不跳页、
  // 不存在分类单独页面），URL 同步 ?cat=（可分享；首页分类卡链接落地自动选中）。点实例卡进详情。
  function ensureCatbarStyle() {
    if (qs('#catbar-style')) return;
    var st = document.createElement('style'); st.id = 'catbar-style';
    st.textContent = '.cat-bar{display:flex;flex-wrap:wrap;gap:10px;margin:0 0 26px}.cat-chip{cursor:pointer;padding:8px 18px;border-radius:999px;border:1px solid rgba(127,127,127,.35);background:transparent;font:inherit;font-size:14px;color:inherit;opacity:.72;transition:opacity .15s}.cat-chip:hover{opacity:1}.cat-chip.active{opacity:1;border-color:currentColor;font-weight:600}';
    (document.head || document.body).appendChild(st);
  }
  function renderClassify(data) {
    qsa('[data-classify]').forEach(function (host) {
      var coll = host.getAttribute('data-classify');
      var items = (colls(data)[coll]) || [];
      var cats = catsOf(data, coll);
      if (!cats.length) { grid(host, items, coll, data); return; }
      ensureCatbarStyle();
      host.innerHTML = '';
      var bar = el('div', 'cat-bar');
      var gridHost = el('div');
      if (host.getAttribute('data-cols')) gridHost.setAttribute('data-cols', host.getAttribute('data-cols'));
      host.appendChild(bar); host.appendChild(gridHost);
      var h1 = qs('h1'); var h1Orig = h1 ? h1.textContent : null; var titleOrig = document.title;
      var current = null;
      var pc = param('cat');
      if (pc) { var hit0 = cats.filter(function (c) { return c.slug === pc || c.id === pc; })[0]; if (hit0) current = hit0.id; }
      function apply() {
        bar.innerHTML = '';
        function chip(label, id, count) {
          var b = el('button', 'cat-chip' + (id === current ? ' active' : ''), label + (count != null ? ' (' + count + ')' : ''));
          b.type = 'button';
          b.onclick = function () {
            current = id;
            var c2 = cats.filter(function (c) { return c.id === id; })[0];
            try {
              var u = new URL(location.href);
              if (c2) u.searchParams.set('cat', c2.slug || c2.id); else u.searchParams.delete('cat');
              history.replaceState(null, '', u);
            } catch (_) {}
            apply();
            try { renderBreadcrumb(data); } catch (_) {}
          };
          return b;
        }
        bar.appendChild(chip(T.all, null, items.length));
        cats.forEach(function (c) { bar.appendChild(chip(c.name || c.id, c.id, items.filter(function (p) { return p && p.categoryId === c.id; }).length)); });
        var show = current ? items.filter(function (p) { return p && p.categoryId === current; }) : items;
        grid(gridHost, show, coll, data);
        var c3 = cats.filter(function (c) { return c.id === current; })[0];
        if (c3) applyCatTitle(data, c3);
        else { if (h1 && h1Orig != null) h1.textContent = h1Orig; document.title = titleOrig; }
      }
      apply();
    });
  }

  // 首页受控绑定·原样对位（index-bind）：容器第 i 张卡 ↔ 集合第 i 条。
  // 不清空、不克隆、不增删——手作首页每张卡的独特设计 100% 保留，只替换卡内标了 field 的文本/图片/链接。
  // 数据多于卡数：多出的不上首页（首页是精选）；数据少于卡数：多余的卡保持原文。
  function renderBindEach(data) {
    qsa('[data-bind-each]').forEach(function (host) {
      var coll = host.getAttribute('data-bind-each');
      var items = (colls(data)[coll]) || [];
      var cards = [];
      for (var i = 0; i < host.children.length; i++) { if (host.children[i].nodeType === 1) cards.push(host.children[i]); }
      cards.forEach(function (card, idx) {
        var it = items[idx];
        if (!it) return;
        var fields = qsa('[data-bind-field]', card);
        if (card.hasAttribute && card.hasAttribute('data-bind-field')) fields.push(card);
        fields.forEach(function (e) {
          var f = e.getAttribute('data-bind-field');
          if (f === 'image') {
            // 原样优先：后台有明确图片 URL 才替换，否则保持首页原图（绝不用随机图改变首页视觉）
            if (it.image && /^https?:/.test(it.image)) {
              if (e.tagName === 'IMG') e.src = it.image;
              else e.style.backgroundImage = 'url(' + it.image + ')';
            }
          } else if (f === 'link') {
            var d = coll === 'categories' ? catLink(data, it) : detailLink(data, coll, it);
            if (d) e.setAttribute('href', d);
          } else {
            var v = it[f]; if (v == null && f === 'name') v = it.title;
            if (v != null && v !== '' && (typeof v === 'string' || typeof v === 'number')) e.textContent = v;
          }
        });
      });
    });
  }

  // 克隆式列表绑定（卡片同构的生成页用；首页一律用上面的 data-bind-each）
  function renderBindLists(data) {
    qsa('[data-bind-list]').forEach(function (host) {
      var coll = host.getAttribute('data-bind-list');
      var items = (colls(data)[coll]) || [];
      var limit = parseInt(host.getAttribute('data-bind-limit') || '0', 10);
      if (limit > 0) items = items.slice(0, limit);
      var tpl = host.firstElementChild;
      if (!tpl || !items.length) return;
      var tplNode = tpl.cloneNode(true);
      host.innerHTML = '';
      items.forEach(function (it) {
        var n = tplNode.cloneNode(true);
        var fields = qsa('[data-bind-field]', n);
        if (n.hasAttribute && n.hasAttribute('data-bind-field')) fields.push(n);
        fields.forEach(function (e) {
          var f = e.getAttribute('data-bind-field');
          if (f === 'image') {
            var u = itemImg(it, coll, 800, 560);
            if (e.tagName === 'IMG') { e.src = u; e.alt = it.name || it.title || ''; }
            else e.style.backgroundImage = 'url(' + u + ')';
          } else if (f === 'link') {
            var d = coll === 'categories' ? catLink(data, it) : detailLink(data, coll, it);
            if (d) e.setAttribute('href', d);
          } else {
            var v = it[f]; if (v == null && f === 'name') v = it.title;
            if (v != null && v !== '' && (typeof v === 'string' || typeof v === 'number')) e.textContent = v;
          }
        });
        host.appendChild(n);
      });
    });
  }

  // 全局媒体绑定：<img data-media="hero"> 或任意元素(背景图)，src 来自 site.json 的 media（后台可换）。
  function renderMedia(data) {
    qsa('[data-media]').forEach(function (e) {
      var m = mediaGet(data, e.getAttribute('data-media'));
      if (!m || !m.src) return;
      if (e.tagName === 'IMG') { e.src = m.src; if (m.alt) e.alt = m.alt; }
      else e.style.backgroundImage = 'url(' + m.src + ')';
    });
  }

  function renderDetail(data) {
    var host = qs('[data-detail]'); if (!host) return;
    var coll = host.getAttribute('data-detail');
    var items = (colls(data)[coll]) || [];
    var slug = currentSlug();
    var it = items.filter(function (x) { return x.slug === slug; })[0] || items[0];
    if (!it) { host.appendChild(el('p', 'muted', T.empty)); return; }
    document.title = (it.name || it.title || '详情');
    var wrap = el('div', 'container');
    wrap.appendChild(el('h1', null, it.name || it.title || ''));
    if (it.categoryId) {
      var cat = catById(data, it.categoryId);
      if (cat) { var cl = el('a', 'muted', T.category + cat.name); cl.href = catLink(data, cat); wrap.appendChild(cl); }
    }
    if (it.price) wrap.appendChild(el('div', 'price', it.price));
    var im = el('img'); im.src = itemImg(it, coll, 1000, 600); im.alt = it.name || it.title || ''; im.style.cssText = 'width:100%;border-radius:var(--radius-lg);margin:18px 0'; wrap.appendChild(im);
    wrap.appendChild(el('p', 'lead', it.summary || ''));
    if (it.description) wrap.appendChild(el('p', null, it.description));
    if (it.content) wrap.appendChild(el('p', null, it.content));
    if (it.challenge) { wrap.appendChild(el('h3', null, T.challenge)); wrap.appendChild(el('p', null, it.challenge)); }
    if (it.solution) { wrap.appendChild(el('h3', null, T.solution)); wrap.appendChild(el('p', null, it.solution)); }
    (it.highlights || it.results || []).forEach(function (h, i) { if (i === 0) wrap.appendChild(el('h3', null, T.highlights)); wrap.appendChild(el('p', null, '• ' + h)); });
    if (it.specs && it.specs.length) { wrap.appendChild(el('h3', null, T.specs)); var ul = el('ul'); it.specs.forEach(function (sp) { ul.appendChild(el('li', null, (sp.k || '') + ': ' + (sp.v || ''))); }); wrap.appendChild(ul); }
    host.innerHTML = ''; host.appendChild(wrap);
    // 详情页的留资表单自动带上当前实例（后台留言里能看到客户问的是哪个产品/服务）
    var form = qs('form');
    if (form && !form.querySelector('[name="product"]')) {
      var hid = document.createElement('input');
      hid.type = 'hidden'; hid.name = 'product'; hid.value = (it.name || it.title || '') + (it.slug ? ' (' + it.slug + ')' : '');
      form.appendChild(hid);
    }
  }

  function renderBind(data) {
    qsa('[data-bind],[data-bind-text]').forEach(function (e) {
      var pth = e.getAttribute('data-bind') || e.getAttribute('data-bind-text');
      var v = get(data, pth);
      if (typeof v === 'string' || typeof v === 'number') e.textContent = v;
    });
  }

  function renderBreadcrumb(data) {
    var host = qs('[data-breadcrumb]'); if (!host) return;
    // 文件名归一化匹配（忽略大小写/路径前缀），修复"导航里匹配不上只剩『首页』"的 bug
    var normF = function (s) { return String(s || '').toLowerCase().replace(/^\.\//, '').split('/').pop(); };
    var file = normF(location.pathname.split('/').pop() || 'index.html');
    var crumbs = [{ label: T.home, file: 'index.html' }];
    var nav = (data.nav || []);
    var hit = nav.filter(function (n) { return normF(n.href || n.file) === file; })[0];
    if (hit && file !== 'index.html') crumbs.push({ label: hit.label, file: hit.href || hit.file });
    var dHost = qs('[data-detail]');
    if (dHost && currentSlug()) {
      var coll = dHost.getAttribute('data-detail');
      var items = (colls(data)[coll]) || [];
      var dslug = currentSlug();
      var it = items.filter(function (x) { return x.slug === dslug; })[0];
      if (!hit) {
        var lp = listPageFor(data, coll);
        var lhit = nav.filter(function (n) { return normF(n.href || n.file) === normF(lp); })[0];
        crumbs.push({ label: lhit ? lhit.label : lp.replace(/\.html?$/i, ''), file: lp });
      }
      if (it && it.categoryId) { var cat = catById(data, it.categoryId); if (cat) crumbs.push({ label: cat.name, file: catLink(data, cat) }); }
      crumbs.push({ label: (it && (it.name || it.title)) || dslug, file: '' });
    } else if (param('cat')) {
      var chit = allCats(data).filter(function (c) { return c.slug === param('cat') || c.id === param('cat'); })[0];
      if (chit) crumbs.push({ label: chit.name, file: '' });
    } else if (param('slug')) {
      crumbs.push({ label: param('slug'), file: '' });
    }
    // 一级页不显示面包屑（只有"首页/本页"两项以内时与导航重复、无定位价值）；
    // 深层级（≥3 项：详情页、分类筛选页）才显示——面包屑的价值在于告诉你"在树的哪个枝上"。
    if (crumbs.length < 3) { host.innerHTML = ''; host.style.display = 'none'; return; }
    host.style.display = '';
    host.innerHTML = '';
    crumbs.forEach(function (c, i) {
      if (i) host.appendChild(el('span', 'sep', ' / '));
      if (c.file && i < crumbs.length - 1) { var a = el('a', null, c.label); a.href = c.file; host.appendChild(a); }
      else host.appendChild(el('span', null, c.label));
    });
  }

  function wireForms() {
    qsa('form').forEach(function (f) {
      f.addEventListener('submit', function (e) {
        e.preventDefault();
        var em = f.querySelector('input[type=email]');
        if (em && !/.+@.+\..+/.test(em.value)) { alert(T.badEmail); return; }
        var data = {}; qsa('[name]', f).forEach(function (i) { data[i.name] = i.value; });
        data._time = new Date().toISOString(); data._page = location.pathname;
        fetch('/api/inquiries?slug=' + encodeURIComponent(SLUG), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) })
          .then(function (r) { return r.ok ? r.json() : Promise.reject(); })
          .then(function () { alert(T.ok); f.reset(); })
          .catch(function () {
            try { var k = 'was_submissions', a = JSON.parse(localStorage.getItem(k) || '[]'); a.push(data); localStorage.setItem(k, JSON.stringify(a)); } catch (_) {}
            alert(T.ok2);
            f.reset();
          });
      });
    });
  }

  function enhance() {
    document.addEventListener('click', function (e) { var t = e.target.closest && e.target.closest('.nav-toggle'); if (t) { var n = qs('.nav-links'); if (n) n.classList.toggle('open'); } });
    window.addEventListener('scroll', function () { var n = qs('.nav'); if (n) n.classList.toggle('scrolled', window.scrollY > 10); });
    try { var io = new IntersectionObserver(function (en) { en.forEach(function (x) { if (x.isIntersecting) { x.target.classList.add('in-view'); io.unobserve(x.target); } }); }); qsa('.reveal').forEach(function (e) { io.observe(e); }); } catch (_) {}
  }

  function boot(data) {
    try { tInit(data); } catch (e) {}
    try { renderBind(data); } catch (e) {}
    try { renderMedia(data); } catch (e) {}
    try { renderBindEach(data); } catch (e) {}
    try { renderBindLists(data); } catch (e) {}
    try { renderClassify(data); } catch (e) {}
    try { renderLists(data); } catch (e) {}
    try { renderDetail(data); } catch (e) {}
    try { renderBreadcrumb(data); } catch (e) {}
    wireForms();
  }

  enhance();
  fetch('data/site.json').then(function (r) { if (!r.ok) throw 0; return r.json(); }).then(boot)
    .catch(function () {
      // file:// 直开或离线：用内联快照 window.__SITE_DATA__（data/site-data.js）
      if (window.__SITE_DATA__) boot(window.__SITE_DATA__);
      else wireForms();
    });
})();
