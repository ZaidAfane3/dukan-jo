/* Dukkan's landing page in the app (components/landing/Landing.tsx). The page's markup is put in place by React; this
   wakes it up: header menus, the phone sheet, the reveals, and every live card (the buying phone, the receipt printer,
   the order tracking, payments). Run once per drawing of the page (a language switch draws it again). Made by
   scratchpad gen-landing.py from the static site (additions.js and the page's own script). */
window.__lpBoot = function (opt) {
  opt = opt || {};
  var root = document.documentElement;
  (function(){
      var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      // Header shadow on scroll
      var hdr = document.querySelector('.hdr');
      function onScroll(){ if(hdr) hdr.classList.toggle('scrolled', window.scrollY > 8); }
      window.addEventListener('scroll', onScroll, { passive: true }); onScroll();

      // Desktop dropdowns: click and hover, Escape closes
      var dds = [].slice.call(document.querySelectorAll('.dd'));
      function closeAll(except){ dds.forEach(function(d){ if(d!==except){ d.classList.remove('open'); var b=d.querySelector('button'); if(b) b.setAttribute('aria-expanded','false'); } }); }
      dds.forEach(function(d){
        var b = d.querySelector('button'); var t;
        var hov = window.matchMedia('(hover: hover)').matches;
        b.addEventListener('click', function(e){ e.stopPropagation(); var o = hov ? true : !d.classList.contains('open'); closeAll(d); d.classList.toggle('open', o); b.setAttribute('aria-expanded', String(o)); });
        d.addEventListener('click', function(e){ e.stopPropagation(); });
        if (window.matchMedia('(hover: hover)').matches) {
          d.addEventListener('mouseenter', function(){ clearTimeout(t); closeAll(d); d.classList.add('open'); b.setAttribute('aria-expanded','true'); });
          d.addEventListener('mouseleave', function(){ t=setTimeout(function(){ d.classList.remove('open'); b.setAttribute('aria-expanded','false'); }, 160); });
        }
      });
      document.addEventListener('click', function(){ closeAll(); });
      document.addEventListener('keydown', function(e){ if(e.key==='Escape'){ closeAll(); closeSheet(); } });

      // Mobile sheet
      var sheet = document.getElementById('sheet'), open = document.getElementById('burger'), close = document.getElementById('sheet-close');
      function openSheet(){ sheet.classList.add('open'); sheet.removeAttribute('inert'); open.setAttribute('aria-expanded','true'); document.body.style.overflow='hidden'; if(close) close.focus(); }
      function closeSheet(){ if(!sheet) return; sheet.classList.remove('open'); sheet.setAttribute('inert',''); if(open) open.setAttribute('aria-expanded','false'); document.body.style.overflow=''; }
      if(open) open.addEventListener('click', openSheet);
      if(close) close.addEventListener('click', function(){ closeSheet(); open.focus(); });
      if(sheet) sheet.querySelectorAll('a').forEach(function(a){ a.addEventListener('click', closeSheet); });

      // Replaying reveals
      var els = [].slice.call(document.querySelectorAll('[data-rv]'));
      if (reduce || !('IntersectionObserver' in window)) { els.forEach(function(e){ e.classList.add('in'); }); }
      else {
        var io = new IntersectionObserver(function(es){ es.forEach(function(x){ if(x.isIntersecting) x.target.classList.add('in'); else if (x.boundingClientRect.top > 0) x.target.classList.remove('in'); }); }, { threshold: .12 });
        els.forEach(function(e){ var r=e.getBoundingClientRect(); if(r.top < innerHeight) e.classList.add('in'); io.observe(e); });
        setTimeout(function(){ els.forEach(function(e){ var r=e.getBoundingClientRect(); if(r.top < innerHeight && r.bottom > 0) e.classList.add('in'); }); }, 4000);
        window.addEventListener('beforeprint', function(){ els.forEach(function(e){ e.classList.add('in'); }); });
      }

      // Magnetic primary buttons (desktop pointer only)
      if (!reduce && window.matchMedia('(pointer: fine)').matches) {
        document.querySelectorAll('[data-magnetic]').forEach(function(el){
          var r=null, tx=0, ty=0, cx=0, cy=0, raf=null;
          function loop(){ cx += (tx-cx)*.18; cy += (ty-cy)*.18; el.style.transform='translate('+cx.toFixed(2)+'px,'+cy.toFixed(2)+'px)'; if(Math.abs(tx-cx)>.1||Math.abs(ty-cy)>.1) raf=requestAnimationFrame(loop); else raf=null; }
          el.addEventListener('mouseenter', function(){ r = el.getBoundingClientRect(); });
          el.addEventListener('mousemove', function(e){ r = r || el.getBoundingClientRect(); tx=(e.clientX-(r.left+r.width/2))*.25; ty=(e.clientY-(r.top+r.height/2))*.35; if(!raf) raf=requestAnimationFrame(loop); });
          el.addEventListener('mouseleave', function(){ tx=0; ty=0; r=null; if(!raf) raf=requestAnimationFrame(loop); });
        });
      }

      // Preview forms: never send anything
      document.querySelectorAll('form[data-preview]').forEach(function(f){
        f.addEventListener('submit', function(e){ e.preventDefault(); f.classList.add('sent'); var d=f.querySelector('.form__done'); if(d) d.focus(); });
      });
    })();

  /* Our additions on top of the copied preview. */
(function () {
  /* "Choose a payment method": clicking (or Enter/Space) selects a method. */
  document.querySelectorAll(".ui__pay").forEach(function (group) {
    var opts = [].slice.call(group.children);
    group.setAttribute("role", "radiogroup");
    function pick(o) {
      opts.forEach(function (x) {
        var on = x === o;
        x.classList.toggle("sel", on);
        x.setAttribute("aria-checked", String(on));
        x.tabIndex = on ? 0 : -1;
      });
    }
    opts.forEach(function (o, i) {
      o.setAttribute("role", "radio");
      if (!o.getAttribute("aria-label")) { var img = o.querySelector("img"); if (img) o.setAttribute("aria-label", img.alt); }
      o.addEventListener("click", function () { pick(o); });
      o.addEventListener("keydown", function (e) {
        var k = e.key, n = null;
        if (k === "Enter" || k === " ") { e.preventDefault(); pick(o); return; }
        if (k === "ArrowRight" || k === "ArrowDown") n = opts[(i + 1) % opts.length];
        if (k === "ArrowLeft" || k === "ArrowUp") n = opts[(i - 1 + opts.length) % opts.length];
        if (n) { e.preventDefault(); pick(n); n.focus(); }
      });
    });
    pick(group.querySelector(".sel") || opts[0]);
    /* a small checkout under the methods: the total, and a pay button whose words follow the chosen method; until
       the visitor picks one, the choice moves from method to method by itself and the button presses itself */
    var card = group.closest(".ui"); if (!card) return;
    var ar = document.documentElement.lang === "ar";
    var LBL = ar
      ? { "Visa": "ادفع 23.00 د.أ بالبطاقة", "Apple Pay": "ادفع 23.00 د.أ", "كليك": "حوّل 23.00 د.أ عبر كليك", "الدفع عند الاستلام": "أكّد الطلب، وادفع عند الاستلام" }
      : { "Visa": "Pay 23.00 JOD by card", "Apple Pay": "Pay 23.00 JOD", "CliQ": "Send 23.00 JOD with CliQ", "Cash on delivery": "Place order, pay on delivery" };
    var DONE = ar ? "تم، وصل طلبك" : "Done, your order is in";
    var foot = document.createElement("div"); foot.className = "pay-foot";
    foot.innerHTML = '<div class="pay-tot"><span>' + (ar ? "الإجمالي" : "Total") + '</span><b' + (ar ? ' dir="rtl"' : "") + ">" + (ar ? "23.00 د.أ" : "23.00 JOD") + '</b></div><button type="button" class="pay-btn"><span class="pay-btn__t"></span><svg class="pay-btn__ok" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="m5 12.5 4.5 4.5L19 7.5"/></svg></button>';
    card.appendChild(foot);
    var btn = foot.querySelector(".pay-btn"), bt = foot.querySelector(".pay-btn__t");
    var hl = document.createElement("i"); hl.className = "pay-hl"; hl.setAttribute("aria-hidden", "true"); group.appendChild(hl);
    group.classList.add("has-hl");
    function label() { var o = group.querySelector(".sel"); return LBL[o.getAttribute("aria-label")] || LBL[(o.querySelector("img") || {}).alt] || ""; }
    function move() {
      var o = group.querySelector(".sel"); if (!o) return;
      hl.style.width = o.offsetWidth + "px"; hl.style.height = o.offsetHeight + "px";
      hl.style.transform = "translate(" + o.offsetLeft + "px," + o.offsetTop + "px)";
      btn.classList.remove("done"); bt.textContent = label();
      btn.classList.toggle("is-ap", /Apple/.test(o.getAttribute("aria-label") || ""));
      bt.classList.remove("swap"); void bt.offsetWidth; bt.classList.add("swap");
    }
    var auto = true, k = opts.indexOf(group.querySelector(".sel")), timer = null;
    opts.forEach(function (o) { o.addEventListener("click", function () { auto = false; move(); }); o.addEventListener("keydown", function () { setTimeout(move, 0); }); });
    btn.addEventListener("click", function () { auto = false; btn.classList.add("done"); bt.textContent = DONE; });
    window.addEventListener("resize", move);
    move();
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    function tick() {
      if (!auto) return;
      k = (k + 1) % opts.length; pick(opts[k]); move();
      if (k === opts.length - 1) {
        timer = setTimeout(function () { if (!auto) return; btn.classList.add("press"); setTimeout(function () { btn.classList.remove("press"); if (!auto) return; btn.classList.add("done"); bt.textContent = DONE; timer = setTimeout(tick, 2200); }, 260); }, 1400);
      } else timer = setTimeout(tick, 1600);
    }
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) { clearTimeout(timer); if (e.isIntersecting && auto) timer = setTimeout(tick, 1200); });
    }, { threshold: 0.5 });
    io.observe(card);
  });
})();

/* FAQ: answers slide open and shut smoothly; opening a question folds the one that was open. */
(function () {
  var all = [].slice.call(document.querySelectorAll(".faq details"));
  var reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var EASE = "cubic-bezier(.22,1,.36,1)";
  function closedHeight(d) { var s = d.querySelector("summary"); return s.offsetHeight + (d.offsetHeight - d.clientHeight); }
  function finish(d) { if (d._anim) { d._anim.cancel(); d._anim = null; } d.style.height = ""; d.style.overflow = ""; d.classList.remove("closing"); }
  function close(d) {
    if (!d.open || d.classList.contains("closing")) return;
    if (reduced) { d.open = false; return; }
    var from = d.offsetHeight, to = closedHeight(d), ans = d.querySelector(".ans");
    finish(d); d.classList.add("closing"); d.style.overflow = "hidden";
    if (ans) ans.animate([{ opacity: 1, transform: "none" }, { opacity: 0, transform: "translateY(-6px)" }], { duration: 200, easing: "ease-in", fill: "forwards" }).finished.then(function (a) {}, function () {});
    d._anim = d.animate([{ height: from + "px" }, { height: to + "px" }], { duration: 380, easing: EASE });
    d._anim.onfinish = function () { d.open = false; finish(d); if (ans) ans.getAnimations().forEach(function (a) { a.cancel(); }); };
  }
  function open(d) {
    all.forEach(function (o) { if (o !== d) close(o); });
    if (d.open && !d.classList.contains("closing")) return;
    if (reduced) { d.open = true; return; }
    var from = d.offsetHeight; finish(d);
    d.style.overflow = "hidden"; d.open = true;
    var to = d.offsetHeight, ans = d.querySelector(".ans");
    d._anim = d.animate([{ height: from + "px" }, { height: to + "px" }], { duration: 460, easing: EASE });
    d._anim.onfinish = function () { finish(d); };
    if (ans) ans.animate([{ opacity: 0, transform: "translateY(-8px)" }, { opacity: 1, transform: "none" }], { duration: 420, delay: 90, easing: EASE, fill: "backwards" });
  }
  all.forEach(function (d) {
    d.querySelector("summary").addEventListener("click", function (e) {
      e.preventDefault();
      if (d.open && !d.classList.contains("closing")) close(d); else open(d);
    });
  });
})();

/* Phones: the plain phone of the original preview site (no status bar, no island, no side buttons, which are
   iPhone-only details we may not copy); --pp is the frame's inner edge, which the phone animations line up to. */
(function () {
  [].forEach.call(document.querySelectorAll(".phone"), function (ph) {
    function pad() { ph.style.setProperty("--pp", getComputedStyle(ph).paddingTop); }
    pad(); addEventListener("resize", pad);
  });
})();
/* تصميم المتجر page: the big frame is our store designer with the Mada theme, working on its own. The cursor clicks
   something in the store, the side panel opens that section's settings (as in the real designer), the text is typed in
   the panel field while the store changes with it, then back to the sections list. Four edits down the page (cover
   heading, "shop by category", the men's banner picture, the product grid title), then a short "replaying" sign and it
   starts again. Every picture is a capture of our real app: the store from the public Mada demo store, the designer
   and its panel from our designer with Mada on. */
(function () {
  var pic = document.querySelector('.browser img[src*="dash-design"]');
  if (!pic) return;
  var ar = document.documentElement.lang === "ar";
  var X = {"ar":{"s":{"base":"base-ar.jpg","baseW":1440,"baseH":2600,"edits":[{"kind":"text","clip":{"x":915.5625,"y":499.703125,"width":344.4375,"height":186},"frames":["e0-ar-00.jpg","e0-ar-01.jpg","e0-ar-02.jpg","e0-ar-03.jpg","e0-ar-04.jpg","e0-ar-05.jpg","e0-ar-06.jpg","e0-ar-07.jpg","e0-ar-08.jpg","e0-ar-09.jpg","e0-ar-10.jpg","e0-ar-11.jpg","e0-ar-12.jpg"]},{"kind":"text","clip":{"x":1053.046875,"y":947,"width":230.953125,"height":48},"frames":["e1-ar-00.jpg","e1-ar-01.jpg","e1-ar-02.jpg","e1-ar-03.jpg","e1-ar-04.jpg","e1-ar-05.jpg","e1-ar-06.jpg","e1-ar-07.jpg","e1-ar-08.jpg","e1-ar-09.jpg","e1-ar-10.jpg","e1-ar-11.jpg","e1-ar-12.jpg","e1-ar-13.jpg","e1-ar-14.jpg","e1-ar-15.jpg"]},{"kind":"image","clip":{"x":919.34375,"y":1278,"width":358.65625,"height":448.3125},"frames":["e2-ar-00.jpg","e2-ar-01.jpg"]},{"kind":"text","clip":{"x":1138.8125,"y":1832.328125,"width":145.1875,"height":48},"frames":["e3-ar-00.jpg","e3-ar-01.jpg","e3-ar-02.jpg","e3-ar-03.jpg","e3-ar-04.jpg","e3-ar-05.jpg","e3-ar-06.jpg","e3-ar-07.jpg","e3-ar-08.jpg","e3-ar-09.jpg","e3-ar-10.jpg","e3-ar-11.jpg","e3-ar-12.jpg","e3-ar-13.jpg","e3-ar-14.jpg"]}]},"d":{"designer":"designer-ar.jpg","W":1440,"H":900,"store":{"x":20.5,"y":63.75,"w":1034,"h":3870.90625},"toolbar":{"x":786.9375,"y":843.75,"w":273.0625,"h":41.25}},"p":{"panel":{"x":1076,"y":45,"w":319,"h":714.875},"edits":[{"kind":"text","open":"open-ar-0.jpg","frames":["field-ar-0-00.jpg","field-ar-0-01.jpg","field-ar-0-02.jpg","field-ar-0-03.jpg","field-ar-0-04.jpg","field-ar-0-05.jpg","field-ar-0-06.jpg","field-ar-0-07.jpg","field-ar-0-08.jpg","field-ar-0-09.jpg","field-ar-0-10.jpg","field-ar-0-11.jpg","field-ar-0-12.jpg"],"field":{"x":1089,"y":172.625,"w":293,"h":45.25},"back":{"x":1350,"y":66.1875,"w":30,"h":30},"list":"list-ar-1.jpg"},{"kind":"text","open":"open-ar-1.jpg","frames":["field-ar-1-00.jpg","field-ar-1-01.jpg","field-ar-1-02.jpg","field-ar-1-03.jpg","field-ar-1-04.jpg","field-ar-1-05.jpg","field-ar-1-06.jpg","field-ar-1-07.jpg","field-ar-1-08.jpg","field-ar-1-09.jpg","field-ar-1-10.jpg","field-ar-1-11.jpg","field-ar-1-12.jpg","field-ar-1-13.jpg","field-ar-1-14.jpg","field-ar-1-15.jpg"],"field":{"x":1089,"y":172.625,"w":293,"h":45.25},"back":{"x":1350,"y":66.1875,"w":30,"h":30},"list":"list-ar-2.jpg"},{"kind":"image","open":"open-ar-2.jpg","frames":[],"pic":{"x":1104.25,"y":405.6875,"w":262.5,"h":240},"swapped":"open-ar-2-b.jpg","back":{"x":1350,"y":66.1875,"w":30,"h":30},"list":"list-ar-3.jpg"},{"kind":"text","open":"open-ar-3.jpg","frames":["field-ar-3-00.jpg","field-ar-3-01.jpg","field-ar-3-02.jpg","field-ar-3-03.jpg","field-ar-3-04.jpg","field-ar-3-05.jpg","field-ar-3-06.jpg","field-ar-3-07.jpg","field-ar-3-08.jpg","field-ar-3-09.jpg","field-ar-3-10.jpg","field-ar-3-11.jpg","field-ar-3-12.jpg","field-ar-3-13.jpg","field-ar-3-14.jpg"],"field":{"x":1089,"y":172.625,"w":293,"h":45.25},"back":{"x":1350,"y":66.1875,"w":30,"h":30},"list":"list-ar-4.jpg"}]}},"en":{"s":{"base":"base-en.jpg","baseW":1440,"baseH":2600,"edits":[{"kind":"text","clip":{"x":180,"y":555.1875,"width":459.21875,"height":135.1875},"frames":["e0-en-00.jpg","e0-en-01.jpg","e0-en-02.jpg","e0-en-03.jpg","e0-en-04.jpg","e0-en-05.jpg","e0-en-06.jpg","e0-en-07.jpg","e0-en-08.jpg","e0-en-09.jpg","e0-en-10.jpg","e0-en-11.jpg","e0-en-12.jpg","e0-en-13.jpg","e0-en-14.jpg"]},{"kind":"text","clip":{"x":156,"y":947,"width":215.84375,"height":48},"frames":["e1-en-00.jpg","e1-en-01.jpg","e1-en-02.jpg","e1-en-03.jpg","e1-en-04.jpg","e1-en-05.jpg","e1-en-06.jpg","e1-en-07.jpg","e1-en-08.jpg","e1-en-09.jpg","e1-en-10.jpg","e1-en-11.jpg","e1-en-12.jpg","e1-en-13.jpg","e1-en-14.jpg","e1-en-15.jpg","e1-en-16.jpg","e1-en-17.jpg"]},{"kind":"image","clip":{"x":162,"y":1278,"width":358.65625,"height":448.3125},"frames":["e2-en-00.jpg","e2-en-01.jpg"]},{"kind":"text","clip":{"x":156,"y":1832.328125,"width":172.71875,"height":48},"frames":["e3-en-00.jpg","e3-en-01.jpg","e3-en-02.jpg","e3-en-03.jpg","e3-en-04.jpg","e3-en-05.jpg","e3-en-06.jpg","e3-en-07.jpg","e3-en-08.jpg","e3-en-09.jpg","e3-en-10.jpg","e3-en-11.jpg","e3-en-12.jpg"]}]},"d":{"designer":"designer-en.jpg","W":1440,"H":900,"store":{"x":385.5,"y":63.75,"w":1034,"h":3837.078125},"toolbar":{"x":380.0,"y":843.75,"w":273.0625,"h":41.25}},"p":{"panel":{"x":45,"y":45,"w":319,"h":704},"edits":[{"kind":"text","open":"open-en-0.jpg","frames":["field-en-0-00.jpg","field-en-0-01.jpg","field-en-0-02.jpg","field-en-0-03.jpg","field-en-0-04.jpg","field-en-0-05.jpg","field-en-0-06.jpg","field-en-0-07.jpg","field-en-0-08.jpg","field-en-0-09.jpg","field-en-0-10.jpg","field-en-0-11.jpg","field-en-0-12.jpg","field-en-0-13.jpg"],"field":{"x":58,"y":160.25,"w":293,"h":45.25},"back":{"x":60,"y":60,"w":30,"h":30},"list":"list-en-1.jpg"},{"kind":"text","open":"open-en-1.jpg","frames":["field-en-1-00.jpg","field-en-1-01.jpg","field-en-1-02.jpg","field-en-1-03.jpg","field-en-1-04.jpg","field-en-1-05.jpg","field-en-1-06.jpg","field-en-1-07.jpg","field-en-1-08.jpg","field-en-1-09.jpg","field-en-1-10.jpg","field-en-1-11.jpg","field-en-1-12.jpg","field-en-1-13.jpg","field-en-1-14.jpg","field-en-1-15.jpg","field-en-1-16.jpg","field-en-1-17.jpg"],"field":{"x":58,"y":160.25,"w":293,"h":45.25},"back":{"x":60,"y":60,"w":30,"h":30},"list":"list-en-2.jpg"},{"kind":"image","open":"open-en-2.jpg","frames":[],"pic":{"x":73.25,"y":399.21875,"w":262.5,"h":240},"swapped":"open-en-2-b.jpg","back":{"x":60,"y":60,"w":30,"h":30},"list":"list-en-3.jpg"},{"kind":"text","open":"open-en-3.jpg","frames":["field-en-3-00.jpg","field-en-3-01.jpg","field-en-3-02.jpg","field-en-3-03.jpg","field-en-3-04.jpg","field-en-3-05.jpg","field-en-3-06.jpg","field-en-3-07.jpg","field-en-3-08.jpg","field-en-3-09.jpg","field-en-3-10.jpg","field-en-3-11.jpg","field-en-3-12.jpg"],"field":{"x":58,"y":160.25,"w":293,"h":45.25},"back":{"x":60,"y":60,"w":30,"h":30},"list":"list-en-4.jpg"}]}}}[ar ? "ar" : "en"], M = X.s, D = X.d, Q = X.p;
  var SD = "themes/mada-edit-d/", DD = "themes/mada-designer/";
  var p = function (v, of) { return (v / of * 100) + "%"; };
  var place = function (r) { return "left:" + p(r.x, D.W) + ";top:" + p(r.y, D.H) + ";width:" + p(r.w, D.W) + ";"; };
  var holder = pic.closest("picture") || pic;
  var box = document.createElement("div");
  box.className = "msd";
  box.setAttribute("role", "img");
  box.setAttribute("aria-label", ar ? "مصمّم المتجر في دكان مع ثيم مدى: تضغط على أي عنصر، فتفتح إعداداته في اللوحة الجانبية وتعدّله مباشرة" : "The Dukkan store designer with the Mada theme: click any element, its settings open in the side panel and you edit it in place");
  var edits = M.edits.map(function (ed, i) {
    return '<span class="msd__edit" style="left:' + p(ed.clip.x, M.baseW) + ";top:" + p(ed.clip.y, M.baseH) + ";width:" + p(ed.clip.width, M.baseW) + '">' +
      '<img src="' + SD + ed.frames[0] + '" alt="">' + (ed.kind === "image" ? '<img class="msd__new" src="' + SD + ed.frames[1] + '" alt="">' : "") + "</span>";
  }).join("");
  var tb = D.toolbar, PR = Q.panel;
  box.innerHTML = '<img class="msd__des" src="' + DD + D.designer + '" alt="">' +
    '<div class="msd__store" style="' + place(D.store) + 'bottom:0"><div class="msd__page"><img class="msd__base" src="' + SD + M.base + '" alt="">' + edits + "</div>" +
      '<div class="msd__replay" aria-hidden="true"><span><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/></svg>' + (ar ? "نعيد العرض من البداية" : "Replaying from the start") + "</span></div></div>" +
    '<span class="msd__tb" style="' + place(tb) + "height:" + p(tb.h, D.H) + ";background-image:url(" + DD + D.designer + ");background-size:" + p(D.W, tb.w) + " auto;background-position:" + p(tb.x, D.W - tb.w) + " " + p(tb.y, D.H - tb.h) + '"></span>' +
    '<img class="msd__panel" src="' + DD + "list-" + (ar ? "ar" : "en") + '-0.jpg" alt="" style="' + place(PR) + '">' +
    '<img class="msd__field" alt="" src="data:image/gif;base64,R0lGODlhAQABAAAAACw=">' +
    '<span class="msd__cur" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M4 2.5l15 9.2-6.6 1.3 3.9 7.4-2.9 1.5-3.9-7.5L4 19z" fill="#0e0e0c" stroke="#fff" stroke-width="1.4" stroke-linejoin="round"/></svg></span>';
  holder.replaceWith(box);
  var pre = function (f) { new Image().src = f; };
  M.edits.forEach(function (ed) { ed.frames.forEach(function (f) { pre(SD + f); }); });
  Q.edits.forEach(function (ed) { [ed.open, ed.list, ed.swapped].concat(ed.frames).forEach(function (f) { if (f) pre(DD + f); }); });
  var store = box.querySelector(".msd__store"), page = box.querySelector(".msd__page"), panel = box.querySelector(".msd__panel"),
      field = box.querySelector(".msd__field"), replay = box.querySelector(".msd__replay"), cur = box.querySelector(".msd__cur");
  var spans = [].slice.call(box.querySelectorAll(".msd__edit"));
  var reduced = matchMedia("(prefers-reduced-motion: reduce)").matches, timers = [], running = false, T = 0;
  function at(ms, fn) { timers.push(setTimeout(fn, ms)); }
  function stop() { timers.forEach(clearTimeout); timers = []; running = false; }
  function viewH() { return store.offsetHeight * M.baseW / store.offsetWidth; }
  function scrollTo(s, ms) {
    s = Math.max(0, Math.min(s, M.baseH - viewH()));
    page.style.transition = ms ? "transform " + ms + "ms cubic-bezier(.45,0,.35,1)" : "none";
    page.style.transform = "translateY(-" + p(s, M.baseH) + ")";
  }
  function toEl(el, px, py) {
    var b = box.getBoundingClientRect(), r = el.getBoundingClientRect();
    cur.style.transform = "translate(" + (r.left - b.left + r.width * px) + "px," + (r.top - b.top + r.height * py) + "px)";
  }
  function toRect(r, px, py) {   /* a rectangle in designer pixels (1440 x 900) */
    var w = box.offsetWidth / D.W;
    cur.style.transform = "translate(" + (r.x + r.w * px) * w + "px," + (r.y + r.h * py) * w + "px)";
  }
  function click() { cur.classList.add("click"); setTimeout(function () { cur.classList.remove("click"); }, 170); }
  function wheel(n) { cur.animate([{ marginTop: "0" }, { marginTop: "5px" }, { marginTop: "0" }], { duration: 420, iterations: n }); }
  function showField(r, f) {
    field.style.cssText = place(r) + "display:block";
    field.src = DD + f;
  }
  function reset() {
    scrollTo(0, 0);
    spans.forEach(function (s, i) { s.classList.remove("on", "swapped"); s.firstChild.src = SD + M.edits[i].frames[0]; });
    panel.src = DD + "list-" + (ar ? "ar" : "en") + "-0.jpg";
    field.style.display = "none";
  }
  function cycle() {
    reset(); T = 0;
    toEl(store, ar ? 0.35 : 0.65, 0.3);
    M.edits.forEach(function (ed, i) {
      var span = spans[i], q = Q.edits[i];
      if (i > 0) { at(T, function () { toEl(store, 0.5, 0.5); }); at(T + 300, function () { wheel(4); scrollTo(ed.clip.y - viewH() * 0.3, 1500); }); T += 2000; }
      else T += 700;
      /* click it in the store: its settings open in the panel */
      at(T, function () { toEl(span, 0.6, 0.5); }); T += 1000;
      at(T, function () { click(); span.classList.add("on"); panel.src = DD + q.open; }); T += 900;
      if (ed.kind === "text") {
        /* into the field, then type: the field and the store change together */
        at(T, function () { toRect(q.field, ar ? 0.8 : 0.2, 0.55); }); T += 950;
        at(T, function () { click(); showField(q.field, q.frames[0]); }); T += 350;
        var n = Math.max(q.frames.length, ed.frames.length), step = 110;
        for (var k = 0; k < n; k++) (function (k) {
          at(T + k * step, function () {
            field.src = DD + q.frames[Math.min(q.frames.length - 1, Math.round(k * (q.frames.length - 1) / (n - 1)))];
            span.firstChild.src = SD + ed.frames[Math.min(ed.frames.length - 1, Math.round(k * (ed.frames.length - 1) / (n - 1)))];
          });
        })(k);
        T += n * step + 500;
      } else {
        /* "change" on the banner picture: the new picture in the panel and in the store */
        at(T, function () { toRect(q.pic, ar ? 0.18 : 0.82, 0.1); }); T += 950;
        at(T, function () { click(); panel.src = DD + q.swapped; span.classList.add("swapped"); }); T += 1300;
      }
      /* back to the sections list */
      at(T, function () { span.classList.remove("on"); toRect(q.back, 0.5, 0.5); }); T += 950;
      at(T, function () { click(); field.style.display = "none"; panel.src = DD + q.list; }); T += 800;
    });
    /* down to the end of the store, a short pause, then straight back to the start (no "replaying" sign: owner, 6 Dec) */
    at(T, function () { toEl(store, 0.5, 0.55); wheel(6); scrollTo(M.baseH, 2600); }); T += 3400;
    at(T, function () { scrollTo(0, 1500); }); T += 1900;
    at(T, function () { reset(); }); T += 900;
    at(T, cycle);
  }
  if (reduced) return;
  new IntersectionObserver(function (es) {
    if (es[0].isIntersecting) { if (!running) { running = true; at(400, cycle); } }
    else { stop(); replay.classList.remove("show"); }
  }, { threshold: 0.25 }).observe(box);
})();

/* Order tracking card ("طلبك في الطريق", home and shipping pages): an order number and arrival chip, a little route
   from the store to the house with the truck moving along it, times beside each step (shipped is the live step,
   delivered still to come), and a big faint truck carrying our store mark behind the card. */
(function () {
  var ar = document.documentElement.lang === "ar";
  var MARK = '<path d="M14 26 18 14h28l4 12M14 26v24h36V26M14 26h36M26 50V36h12v14"/>';
  var VAN = '<svg class="trk__vanic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2"/><path d="M15 18H9"/><path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.62l-3.48-4.35A1 1 0 0 0 17.52 8H14"/><circle cx="17" cy="18" r="2"/><circle cx="7" cy="18" r="2"/></svg>';
  var HOUSE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8"/><path d="M3 10a2 2 0 0 1 .71-1.53l7-6a2 2 0 0 1 2.58 0l7 6A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>';
  var STORE = '<svg viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round">' + MARK + "</svg>";
  var CHECK = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>';
  var BIG = '<svg class="trk-bg" viewBox="0 0 320 180" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<rect x="64" y="30" width="150" height="100" rx="12"/>' +
    '<path d="M214 62h44a8 8 0 0 1 6 3l26 31a8 8 0 0 1 2 5v21a8 8 0 0 1-8 8h-70z"/><path d="M228 76h26l17 21h-43z"/>' +
    '<circle cx="110" cy="140" r="20"/><circle cx="110" cy="140" r="7"/><circle cx="252" cy="140" r="20"/><circle cx="252" cy="140" r="7"/>' +
    '<path d="M36 164h276" stroke-dasharray="2 10"/>' +
    '<g class="smoke" fill="currentColor" fill-opacity=".3"><g transform="translate(34 118) scale(1.7)"><path class="puff" d="M6 14a5 5 0 0 1-.6-10A6.5 6.5 0 0 1 17.6 3 5 5 0 1 1 19 14Z"/></g><g transform="translate(20 108) scale(2.1)"><path class="puff" d="M6 14a5 5 0 0 1-.6-10A6.5 6.5 0 0 1 17.6 3 5 5 0 1 1 19 14Z"/></g><g transform="translate(6 96) scale(2.5)"><path class="puff" d="M6 14a5 5 0 0 1-.6-10A6.5 6.5 0 0 1 17.6 3 5 5 0 1 1 19 14Z"/></g></g>' +
    '<g transform="translate(107 48) scale(1)"><rect x="0" y="0" width="64" height="64" rx="16"/><g stroke-width="4.5">' + MARK + "</g></g></svg>";
  /* shipping page: the same big truck, faded, behind the hero title */
  var here = document.querySelector(".crumbs [aria-current]");
  var hero = document.querySelector(".phero");
  if (hero && here && /^(الشحن|Shipping)$/.test(here.textContent.trim())) {
    hero.classList.add("ship-hero");
    hero.insertAdjacentHTML("afterbegin", BIG.replace('class="trk-bg"', 'class="ship-hero__bg"'));
  }
  [].forEach.call(document.querySelectorAll(".ui"), function (card) {
    var steps = card.querySelector(".ui__steps");
    if (!steps) return;
    var names = [].map.call(steps.querySelectorAll(".ui__step b"), function (b) { return b.textContent.trim(); });
    var sub = card.querySelector(".ui__title .muted");
    var courier = sub ? sub.textContent.trim() : "";
    var times = ar ? ["10:24 ص", "11:02 ص", "1:15 م", "متوقّع قبل 6 م"] : ["10:24 AM", "11:02 AM", "1:15 PM", "Expected by 6 PM"];
    var state = ["done", "done", "now", "next"];
    card.classList.add("trk");
    card.innerHTML =
      '<div class="trk__head"><div><b>' + (ar ? "طلبك في الطريق" : "Your order is on its way") + "</b><small>" + (ar ? "طلب #1042" : "Order #1042") + " · " + courier + "</small></div>" +
        '<span class="trk__eta"><i></i>' + (ar ? "يصل اليوم" : "Arrives today") + "</span></div>" +
      '<div class="trk__route" aria-hidden="true"><span class="trk__pin">' + STORE + '</span><span class="trk__road"><span class="trk__fill"></span>' +
        '<span class="trk__stop" style="--at:.3333"></span><span class="trk__stop" style="--at:.6667"></span>' +
        '<span class="trk__van"><span class="trk__trail"><i></i><i></i><i></i></span>' + VAN + '</span><span class="trk__pop"></span></span><span class="trk__pin trk__pin--end">' + HOUSE + '<span class="trk__burst"></span></span></div>' +
      '<ol class="trk__steps">' + names.map(function (n, i) {
        return '<li class="' + state[i] + '"><span class="trk__dot">' + (state[i] === "done" ? CHECK : "") + "</span><b>" + n + "</b><time>" + times[i] + "</time></li>";
      }).join("") + "</ol>";
    var pad = card.closest(".media-pad");
    if (pad) { pad.classList.add("trk-pad"); pad.insertAdjacentHTML("afterbegin", BIG); }
    drive(card, names, times);
  });
  /* the truck drives the whole road, from the store to the house, and stops at each point on it: the step it reached
     turns done with a pop, a bubble with its name rises over the road, and at the house the order is delivered
     (a burst, the arrival chip turns «تم التسليم»). It waits a little, then drives again, only while it is on screen. */
  function drive(card, names, times) {
    var road = card.querySelector(".trk__road"), pop = card.querySelector(".trk__pop"), lis = card.querySelectorAll(".trk__steps li");
    var stops = card.querySelectorAll(".trk__stop"), eta = card.querySelector(".trk__eta"), endPin = card.querySelector(".trk__pin--end");
    var burst = card.querySelector(".trk__burst"), lastT = lis[3].querySelector("time");
    var ETA = eta.innerHTML, DONE_T = ar ? "4:40 م" : "4:40 PM", OK = CHECK;
    var b = ""; for (var i = 0; i < 10; i++) { var a = (i / 10) * Math.PI * 2; b += '<i style="--dx:' + (Math.cos(a) * 30).toFixed(1) + "px;--dy:" + (Math.sin(a) * 30).toFixed(1) + 'px"></i>'; } burst.innerHTML = b;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) { road.style.setProperty("--p", ".6667"); return; }
    var seen = false, going = false;
    var wait = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
    var ease = function (x) { return x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2; };
    function to(a, z, ms) {
      road.classList.add("go");
      return new Promise(function (res) {
        var t0 = performance.now();
        (function f(t) {
          var k = Math.min(1, (t - t0) / ms); road.style.setProperty("--p", (a + (z - a) * ease(k)).toFixed(4));
          if (k < 1) requestAnimationFrame(f); else { road.classList.remove("go"); res(); }
        })(t0);
      });
    }
    function mark(i, at) {
      [].forEach.call(lis, function (li, k) { li.className = k < i ? "done" : k === i ? "now" : "next"; });
      var li = lis[i - 1];
      if (li) { li.querySelector(".trk__dot").innerHTML = OK; li.classList.add("pop"); }
      if (i - 1 < 2 && stops[i - 1]) stops[i - 1].classList.add("on");
      pop.style.setProperty("--at", at); pop.innerHTML = OK + "<span>" + names[i - 1] + "</span>";
      pop.classList.remove("on"); void pop.offsetWidth; pop.classList.add("on");
    }
    function reset() {
      road.style.setProperty("--p", "0"); pop.classList.remove("on"); card.classList.remove("trk--done"); endPin.classList.remove("on");
      [].forEach.call(stops, function (s) { s.classList.remove("on"); });
      [].forEach.call(lis, function (li, k) { li.className = k === 0 ? "done" : k === 1 ? "now" : "next"; li.querySelector(".trk__dot").innerHTML = k === 0 ? OK : ""; });
      lastT.textContent = times[3]; eta.innerHTML = ETA;
    }
    async function run() {
      if (going) return; going = true;
      reset(); await wait(700);
      await to(0, 1 / 3, 1900); mark(2, ".3333"); await wait(1100);
      await to(1 / 3, 2 / 3, 1900); mark(3, ".6667"); await wait(1100);
      await to(2 / 3, 1, 1900); mark(4, "1");
      lastT.textContent = DONE_T; card.classList.add("trk--done"); endPin.classList.remove("on"); void endPin.offsetWidth; endPin.classList.add("on");
      eta.innerHTML = "<i></i>" + names[3];
      await wait(3600);
      card.classList.add("trk--fade"); await wait(450); reset(); card.classList.remove("trk--fade");
      going = false; if (seen) run();
    }
    reset();
    if (!("IntersectionObserver" in window)) { run(); return; }
    new IntersectionObserver(function (es) { seen = es[0].isIntersecting; if (seen) run(); }, { threshold: 0.4 }).observe(card);
  }
})();

/* Coupons card (marketing page): coupon tickets built from what our coupons really have (percent / fixed / free
   shipping, minimum order, end date, status, uses): a WELCOME10 ticket in front, a free-shipping one peeking behind,
   next-order and free-shipping ones that slide out from behind it, the statuses underneath; it plays once, slowly, when it first comes into view. */
(function () {
  var card = [].filter.call(document.querySelectorAll(".ui"), function (u) { return /WELCOME10/.test(u.textContent); })[0];
  if (!card) return;
  var ar = document.documentElement.lang === "ar";
  var T = ar ? { title: "كوبونات الخصم", off: "خصم", code: "WELCOME10", min: "على الطلبات فوق 20 د.أ", until: "حتى 31 ديسمبر", active: "مفعّل", used: function (n) { return "استُخدم " + n + " مرة"; }, copied: "تم نسخ الكود",
                 ship: "توصيل مجاني", shipCode: "FREESHIP", shipMin: "فوق 25 د.أ", sched: "مجدول", st: ["مفعّل", "مجدول", "معطّل", "منتهي"], next: "5 د.أ للطلب القادم", copy: "نسخ" }
               : { title: "Discount coupons", off: "off", code: "WELCOME10", min: "On orders over 20 JOD", until: "Until 31 December", active: "Active", used: function (n) { return "Used " + n + " times"; }, copied: "Code copied",
                 ship: "Free delivery", shipCode: "FREESHIP", shipMin: "Over 25 JOD", sched: "Scheduled", st: ["Active", "Scheduled", "Disabled", "Expired"], next: "5 JOD off the next order", copy: "Copy" };
  var TAG = '<path d="M12.6 2.6A2 2 0 0 0 11.2 2H4a2 2 0 0 0-2 2v7.2a2 2 0 0 0 .6 1.4l8.7 8.7a2.4 2.4 0 0 0 3.4 0l6.6-6.6a2.4 2.4 0 0 0 0-3.4z"/><circle cx="7.5" cy="7.5" r="1.5"/>';
  var ic = function (p, cls) { return '<svg class="' + (cls || "") + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + p + "</svg>"; };
  var COPY = '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>';
  var CAL = '<rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/>';
  var CART = '<circle cx="8" cy="21" r="1"/><circle cx="19" cy="21" r="1"/><path d="M2.05 2.05h2l2.66 12.42a2 2 0 0 0 2 1.58h9.78a2 2 0 0 0 1.95-1.57l1.65-7.43H5.12"/>';
  var VAN = '<path d="M14 18V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v11a1 1 0 0 0 1 1h2"/><path d="M15 18H9"/><path d="M19 18h2a1 1 0 0 0 1-1v-3.65a1 1 0 0 0-.22-.62l-3.48-4.35A1 1 0 0 0 17.52 8H14"/><circle cx="17" cy="18" r="2"/><circle cx="7" cy="18" r="2"/>';
  var DL = '<path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/><path d="M12 15V3"/>';
  card.classList.add("cpn");
  var NEXT = '<path d="m3 7 9-4 9 4v10l-9 4-9-4V7Z"/><path d="m3 7 9 4 9-4M12 11v10M8.5 14l2 2 3.5-4"/>';
  var CHECK = '<path d="m5 12.5 4.5 4.5L19 7"/>';
  var DOTS = ["good", "", "", ""];
  card.innerHTML =
    '<div class="cpn__title"><span class="cpn__badge">' + ic(TAG) + "</span>" + T.title + "</div>" +
    '<div class="cpn__stack">' +
      '<div class="cpn__mini cpn__mini--a">' + ic(VAN) + '<b dir="ltr">' + T.shipCode + "</b><span>" + T.ship + "</span><em>" + T.sched + "</em></div>" +
      '<div class="cpn__mini cpn__mini--b">' + ic(NEXT) + '<b dir="ltr">NEXT5</b><span>' + T.next + "</span><em>" + T.active + "</em></div>" +
      '<div class="cpn__tk cpn__tk--front"><div class="cpn__stub"><strong dir="ltr">10%</strong><small>' + T.off + "</small></div>" +
        '<div class="cpn__body"><div class="cpn__code"><b dir="ltr">' + T.code + '</b><span class="cpn__copy" title="' + T.copy + '">' + ic(COPY, "cpn__ic-copy") + ic(CHECK, "cpn__ic-ok") + '</span><span class="cpn__toast">' + T.copied + "</span></div>" +
          '<div class="cpn__meta"><span>' + ic(CART) + T.min + "</span><span>" + ic(CAL) + T.until + "</span></div>" +
          '<div class="cpn__foot"><span class="cpn__chip"><i></i>' + T.active + '</span><small class="cpn__used">' + T.used(24) + "</small></div></div></div>" +
    "</div>" +
    '<div class="cpn__bar"><div class="cpn__tabs">' + T.st.map(function (s, i) { return '<span class="' + (i ? "" : "on") + '"><i class="' + (DOTS[i] ? "d-" + DOTS[i] : "") + '"></i>' + s + "</span>"; }).join("") + "</div></div>";
  var pad = card.closest(".media-pad");
  if (pad) { pad.classList.add("cpn-pad"); pad.insertAdjacentHTML("afterbegin", ic(TAG, "cpn-bg")); }
  /* the show, once, the first time the card is in view: the coupons come out from behind one another slowly,
     then the code is copied and it counts one more use */
  if (window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  var used = card.querySelector(".cpn__used");
  var io = new IntersectionObserver(function (es) {
    if (!es[0].isIntersecting) return;
    io.disconnect();
    card.classList.add("cpn--go");
    setTimeout(function () { card.classList.add("cpn--copied"); }, 4200);
    setTimeout(function () { used.textContent = T.used(25); card.classList.add("cpn--count"); }, 5100);
    setTimeout(function () { card.classList.remove("cpn--copied"); }, 7400);
  }, { threshold: 0.4 });
  io.observe(card);
})();

/* Solutions heroes (payments, marketing, store design): a big faded cluster of the app's own icons behind the title,
   like the truck on the shipping page. Payments uses the Visa, Apple Pay and CliQ logos from the app and
   Dukkan's cash-on-delivery pictogram; marketing the marketing menu's icons; store design the designer's own icons. */
(function () {
  var here = document.querySelector(".crumbs [aria-current]");
  var hero = document.querySelector(".phero");
  if (!here || !hero) return;
  var name = here.textContent.trim();
  var P = {
    megaphone: '<path d="M4 10v4l12 5V5L4 10ZM8 15l1 5h3l-1-4M19 9v6"/>',
    coupon: '<path d="M3 9a2 2 0 0 0 0 6v3h18v-3a2 2 0 0 1 0-6V6H3v3ZM9 9l6 6M9.5 9.5h.01M14.5 14.5h.01"/>',
    email: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m4 7 8 6 8-6"/>',
    truck: '<path d="M2 6h11v10H2zM13 9h5l3 3v4h-8"/><circle cx="7" cy="18" r="2"/><circle cx="17" cy="18" r="2"/>',
    sparkle: '<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3Z"/>',
    cart: '<path d="M3 4h2l2.4 11h11l2-8H6.2M9 20a1 1 0 1 0 0 .01M17 20a1 1 0 1 0 0 .01"/>',
    message: '<path d="M5 18.5V6a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H9l-4 2.5Z"/><path d="M9 9h6M9 12h4"/>',
    people: '<circle cx="9" cy="8" r="3"/><path d="M3 19c0-3 2.7-5 6-5s6 2 6 5M16 5a3 3 0 0 1 0 6M18 14c2 .6 3 2.2 3 5"/>',
    bell: '<path d="M6 17V11a6 6 0 1 1 12 0v6l2 2H4l2-2ZM10 21a2 2 0 0 0 4 0"/>',
    box: '<path d="m3 7 9-4 9 4v10l-9 4-9-4V7Z"/><path d="m3 7 9 4 9-4M12 11v10M8.5 14l2 2 3.5-4"/>',
    reports: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
    store: '<path d="M4 9 5.5 4h13L20 9M4 9v11h16V9M4 9h16M9 20v-6h6v6"/>',
    texts: '<path d="M5 6h14M12 6v13M9 19h6"/>',
    palette: '<path d="M12 3a9 9 0 1 0 0 18c1.1 0 1.5-.8 1.2-1.6-.4-1 .2-2 1.3-2H17a4 4 0 0 0 4-4c0-5-4-10.4-9-10.4Z"/><circle cx="7.5" cy="11" r="1"/><circle cx="10.5" cy="7" r="1"/><circle cx="15.5" cy="7.5" r="1"/>',
    pages: '<rect x="4" y="3" width="16" height="18" rx="2.5"/><path d="M8 8h8M8 12h8M8 16h5"/>',
    eye: '<path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12Z"/><circle cx="12" cy="12" r="2.5"/>',
    undo: '<path d="M9 14 4 9l5-5M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
    redo: '<path d="m15 14 5-5-5-5M20 9H9.5a5.5 5.5 0 0 0 0 11H13"/>',
    nav: '<rect x="3" y="4" width="18" height="5" rx="1.5"/><path d="M6.5 6.5h2M11 6.5h2M15.5 6.5h2M4 14h16M4 18h10"/>',
    upload: '<path d="M4 14v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4M12 15V4M8 8l4-4 4 4"/>',
    sidebar: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16M5.5 8h1.5M5.5 11h1.5M5.5 14h1.5"/>',
    card: '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M5 13h14M8 16.5h5M8 19h3"/>',
    bank: '<rect x="2" y="5" width="20" height="14" rx="2"/><path d="M2 10h20M6 15h4"/>',
    receipt: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2V3ZM9 8h6M9 12h6"/>',
    shield: '<path d="M12 3 5 6v5c0 4.5 3 8 7 10 4-2 7-5.5 7-10V6l-7-3Z"/><path d="m9 12 2 2 4-4"/>',
    cash: '<g transform="rotate(-14 14 7)"><rect x="8" y="2.5" width="12" height="7.5" rx="1.3"/><circle cx="14" cy="6.25" r="1.7"/></g><path d="M3 14.5h3l3.4 1.8h4.9c1.2 0 1.8 1.4.8 2.1L13 19.6H9L3 18.2"/>'
  };
  var SLOTS = [[3, 8, 112, -8], [27, 2, 84, 8], [49, 12, 104, -5], [72, 4, 78, 10], [9, 46, 88, 7], [33, 38, 124, -6], [59, 44, 92, 5], [84, 34, 70, -10], [19, 76, 80, -9], [45, 74, 104, 6], [73, 72, 86, -4]];
  var SETS = {
    "التسويق": ["coupon", "email", "sparkle", "eye", "cart", "megaphone", "message", "bell", "people", "box", "reports"],
    "تصميم المتجر": ["palette", "texts", "store", "eye", "pages", "upload", "nav", "undo", "card", "sidebar", "redo"]
  };
  SETS.Marketing = SETS["التسويق"]; SETS["Store design"] = SETS["تصميم المتجر"];
  var svg = function (p) { return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">' + p + "</svg>"; };
  var place = function (s, i, inner, cls, extra) {
    return '<i class="' + (cls || "") + '" style="inset-inline-start:' + s[0] + "%;top:" + s[1] + "%;width:" + s[2] + "px;" + (extra || "height:" + s[2] + "px;") + "rotate:" + s[3] + "deg;--d:" + (0.25 + i * 0.14).toFixed(2) + "s;--k:-" + (i * 0.9).toFixed(1) + 's">' + inner + "</i>";
  };
  var html;
  if (SETS[name]) {
    html = SETS[name].map(function (k, i) { return place(SLOTS[i], i, svg(P[k])); }).join("");
  } else if (name === "المدفوعات" || name === "Payments") {
    html =
      place([6, 28, 260, -6], 0, '<img src="/landing/logos/visa-t.png" alt="">', "lg", "") +
      place([46, 10, 220, 5], 1, '<img src="/landing/logos/applepay-t.png" alt="">', "lg", "") +
      place([64, 46, 220, -4], 2, '<img src="/landing/logos/cliq-t.png" alt="">', "lg", "") +
      place([26, 64, 118, 6], 3, svg(P.cash)) +
      place([84, 16, 90, -7], 4, svg(P.bank)) +
      place([48, 76, 84, 8], 5, svg(P.receipt)) +
      place([6, 72, 76, -5], 6, svg(P.shield));
  } else if (name === "الأسئلة الشائعة" || name === "FAQ") {
    /* FAQ: question marks and question / answer bubbles pop in one after another, like a conversation */
    var Q = document.documentElement.lang === "ar" ? "؟" : "?";
    var F = {
      help: '<circle cx="12" cy="12" r="10"/><path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3M12 17h.01"/>',
      ask: '<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12Z"/><path d="M10 10a2 2 0 1 1 2.8 1.8c-.5.3-.8.7-.8 1.2M12 15.5h.01"/>',
      ok: '<path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12Z"/><path d="m8.5 12 2.5 2.5 4.5-5"/>',
      bulb: '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5c.7.7 1 1.5 1 2.5h6c0-1 .3-1.8 1-2.5A6 6 0 0 0 12 3Z"/>',
      search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>'
    };
    var FQ = ["q", "ask", "help", "q", "bulb", "ok", "q", "search", "ask", "q", "ok"];
    html = FQ.map(function (k, i) {
      var sl = SLOTS[i];
      return k === "q" ? place(sl, i, '<b style="font-size:' + Math.round(sl[2] * 1.3) + 'px">' + Q + "</b>", "wm q", "") : place(sl, i, svg(F[k]));
    }).join("");
  } else return;
  var draw = name === "تصميم المتجر" || name === "Store design";
  var pop = name === "الأسئلة الشائعة" || name === "FAQ";
  var burst = name === "التسويق" || name === "Marketing";
  if (draw) html = html.replace(/<(path|rect|circle) /g, '<$1 pathLength="1" ');
  if (burst) html += '<span class="hero-art__wave"></span><span class="hero-art__wave"></span><span class="hero-art__wave"></span>';
  hero.classList.add("art-hero");
  hero.insertAdjacentHTML("afterbegin", '<div class="hero-art ' + (draw ? "hero-art--draw" : burst ? "hero-art--burst hero-art--prep" : pop ? "hero-art--pop" : "hero-art--rise") + '" aria-hidden="true">' + html +
    (draw ? '<span class="hero-art__brush"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="m9.06 11.9 8.07-8.06a2.85 2.85 0 1 1 4.03 4.03l-8.06 8.08"/><path d="M7.07 14.94c-1.66 0-3 1.35-3 3.02 0 1.33-2.5 1.52-2 2.02 1.08 1.1 2.49 2.02 4 2.02 2.2 0 4-1.8 4-4.04a3.01 3.01 0 0 0-3-3.02z"/></svg></span>' : "") + "</div>");
  if (burst) {
    /* marketing: the megaphone appears, sends out waves, and every other marketing icon flies out of it to its place */
    var box = hero.querySelector(".hero-art"), its = box.querySelectorAll("i"), mega = its[5];
    var cb = box.getBoundingClientRect(), m = mega.getBoundingClientRect(), mx = m.left + m.width / 2, my = m.top + m.height / 2;
    mega.classList.add("src");
    [].forEach.call(its, function (el, k) {
      if (k === 5) return;
      var r = el.getBoundingClientRect();
      el.style.setProperty("--fx", (mx - (r.left + r.width / 2)) + "px");
      el.style.setProperty("--fy", (my - (r.top + r.height / 2)) + "px");
      el.style.setProperty("--d", (0.9 + Math.abs(k - 5) * 0.12 + (k % 2) * 0.08).toFixed(2) + "s");
    });
    [].forEach.call(box.querySelectorAll(".hero-art__wave"), function (w, k) {
      w.style.left = (m.left - cb.left + m.width * 0.62) + "px";
      w.style.top = (m.top - cb.top + m.height * 0.45) + "px";
      w.style.animationDelay = (0.5 + k * 0.45) + "s";
    });
    void box.offsetWidth;
    requestAnimationFrame(function () { box.classList.remove("hero-art--prep"); box.classList.add("go"); });
    return;
  }
  if (!draw) return;
  /* store design: a paint brush travels to each icon and paints it in, one after another, then leaves */
  var art = hero.querySelector(".hero-art"), brush = art.querySelector(".hero-art__brush"), items = art.querySelectorAll("i");
  if (window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches) { art.classList.add("hero-art--done"); return; }
  var STEP = 560, B = 60;
  var c0 = art.getBoundingClientRect(), cx = c0.left + c0.width / 2, cy = c0.top + c0.height / 2;
  var pts = [].map.call(items, function (el) {
    var r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2;
    return { el: el, x: x, y: y, far: Math.hypot((x - cx) / (c0.width / 2), (y - cy) / (c0.height / 2)) > 0.78 };
  });
  /* icons in the faded edge draw in by themselves; the brush starts at the top visible icon and goes to the nearest next */
  pts.filter(function (p) { return p.far; }).forEach(function (p) { p.el.classList.add("drawn"); });
  var left = pts.filter(function (p) { return !p.far; }), path = [];
  var cur = left.sort(function (p, q) { return p.y - q.y; }).shift();
  while (cur) {
    path.push(cur);
    left.sort(function (p, q) { return Math.hypot(p.x - cur.x, p.y - cur.y) - Math.hypot(q.x - cur.x, q.y - cur.y); });
    cur = left.shift();
  }
  var go = function (k) {
    if (k >= path.length) { brush.classList.add("off"); return; }
    var c = art.getBoundingClientRect(), r = path[k].el.getBoundingClientRect();
    brush.style.left = (r.left - c.left + r.width * 0.55) + "px";
    brush.style.top = (r.top - c.top + r.height * 0.5 - B) + "px";
    setTimeout(function () { path[k].el.classList.add("drawn"); }, k ? 260 : 60);
    setTimeout(function () { go(k + 1); }, STEP);
  };
  /* start on the first icon straight away, without flying in */
  brush.style.transition = "none";
  go(0);
  void brush.offsetWidth;
  brush.style.transition = "";
  brush.classList.add("on");
})();

/* Home «أسعد عملاءك بتجربة شراء سهلة»: the phone buys from our real Mada store, step by step, once, when it comes into
   view. Every screen is a capture of the store at phone size (products/flow). The finger swipes down the Women items
   (one tall capture of the page), flicks back up and picks the top and skirt set;
   adds it (its picture is thrown along an arc into the cart, which dips to catch it), opens the cart, checks out (two fields typed, the rest filled at once),
   then the payment row pops out of the phone, enlarged, while the finger tries Card and picks cash on delivery. The
   order is placed: the screen dims, the "thank you" pops up with the order number and confetti, and a line says the
   receipt is on WhatsApp. A small button plays it again. */
(function () {
  var ph = document.querySelector(".phone.buy");
  if (!ph) return;
  var L = ph.getAttribute("data-buy"), ar = L === "ar";
  var pad = ph.parentNode;
  var reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var F = function (k) { return "/landing/products/flow/" + k + "-" + L + ".jpg"; };
  var KEYS = ["list", "thumb", "prod", "prodM", "prod2", "s2d", "cart"];
  /* where each press lands, in the 390 x 797 screen of the capture; the list page's height and where it stops */
  var P = ar
    ? { pageH: 1418, stop: 488, prod: [288, 380], pic: [195, 304], size: [240, 299], add: [195, 366], cart: [83, 30], place: [195, 730] }
    : { pageH: 1418, stop: 488, prod: [103, 380], pic: [195, 304], size: [150, 299], add: [195, 366], cart: [307, 30], place: [195, 730] };
  var STEPS = ar
    ? ["اختر المنتج", "أضف إلى السلة", "افتح السلة", "أكّد الطلب"]
    : ["Pick a product", "Add to cart", "Open the cart", "Place the order"];
  var NO = 1024;
  var DONE = ar
    ? { t: "شكرًا لك، وصلنا طلبك", no: "طلب رقم", item: "طقم بلوزة وتنورة × 1", sub: "20 د.أ", del: "التوصيل", delv: "مجاني", tot: "الإجمالي", totv: "20 د.أ", pay: "الدفع", payv: "عند الاستلام", stamp: "تم الطلب", wa: "وصلتك الفاتورة على واتساب", store: "اسم متجرك" }
    : { t: "Thank you, your order is in", no: "Order", item: "Top and skirt set × 1", sub: "20 JOD", del: "Delivery", delv: "Free", tot: "Total", totv: "20 JOD", pay: "Payment", payv: "On delivery", stamp: "Order placed", wa: "Your receipt is on WhatsApp", store: "Your store" };
  var WA = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 20.5l1.3-4A8.5 8.5 0 1 1 8 19.6z"/><path d="M9 8.6c0 3.4 2.9 6.3 6.4 6.4l1.1-1.6-2.2-1-1 .9a5 5 0 0 1-2.6-2.6l.9-1-1-2.2z" fill="currentColor" stroke="none"/></svg>';
  var AGAIN = ar ? "شاهد مرة أخرى" : "Watch again";
  if (reduced) { ph.querySelector("img").src = F("cart"); return; }

  var scr = document.createElement("div"); scr.className = "buy__scr"; scr.setAttribute("aria-hidden", "true");
  var cam = document.createElement("div"); cam.className = "buy__cam";
  var tap = document.createElement("span"); tap.className = "buy__tap";
  var cap = document.createElement("div"); cap.className = "buy__cap"; cap.setAttribute("aria-hidden", "true");
  var dots = document.createElement("div"); dots.className = "buy__dots"; dots.setAttribute("aria-hidden", "true");
  dots.innerHTML = STEPS.map(function () { return "<i></i>"; }).join("");
  var again = document.createElement("button"); again.type = "button"; again.className = "buy__again";
  again.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/></svg>' + AGAIN;
  var cur = null, running = false, listY = 0, longH = 797, longImg = null;
  var wait = function (ms) { return new Promise(function (r) { setTimeout(r, ms); }); };
  var pct = function (xy) { return [(xy[0] / 390) * 100 + "%", (xy[1] / 797) * 100 + "%"]; };

  function step(i) {
    cap.innerHTML = '<b class="buy__n">' + (i + 1) + "</b><span>" + STEPS[i] + "</span>";
    cap.classList.remove("swap"); void cap.offsetWidth; cap.classList.add("swap");
    [].forEach.call(dots.children, function (d, k) { d.className = k < i ? "done" : k === i ? "on" : ""; });
    side(i);
  }
  /* cards beside the phone, one per step, taking turns on each side: what the store sees and what the customer
     chooses (a visitor from Instagram, the cart, delivery, payment); the last is the store owner's "new order" alert */
  var IC = {
    eye: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',
    bag: '<path d="M6 7h12l1 13H5z"/><path d="M9 7a3 3 0 0 1 6 0"/>',
    cart: '<circle cx="9" cy="20" r="1.4"/><circle cx="18" cy="20" r="1.4"/><path d="M2 3h3l2.6 12.4a2 2 0 0 0 2 1.6h8.2a2 2 0 0 0 2-1.5L21 8H6"/>',
    tag: '<path d="M3 12V4a1 1 0 0 1 1-1h8l9 9-9 9z"/><circle cx="7.5" cy="7.5" r="1.5"/>',
    cash: '<rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/><path d="M6 12h.01M18 12h.01"/>'
  };
  var SIDE = ar
    ? [["eye", "زائر الآن في متجرك", "جاء من إنستغرام"], ["bag", "طقم بلوزة وتنورة", "المقاس M · 20 د.أ"], ["cart", "في السلة: منتج واحد", "المجموع 20 د.أ"], ["cash", "طلب بضغطة واحدة", "الدفع عند الاستلام"]]
    : [["eye", "A visitor in your store", "Came from Instagram"], ["bag", "Top and skirt set", "Size M · 20 JOD"], ["cart", "In the cart: 1 item", "Total 20 JOD"], ["cash", "One tap to order", "Cash on delivery"]];
  var NEW = ar ? { app: "دكان", now: "الآن", t: "طلب جديد #1024", d: "طقم بلوزة وتنورة · عند الاستلام", plus: "+20 د.أ" } : { app: "Dukkan", now: "now", t: "New order #1024", d: "Top and skirt set · cash on delivery", plus: "+20 JOD" };
  var sides = document.createElement("div"); sides.className = "buy__sides"; sides.setAttribute("aria-hidden", "true"); pad.appendChild(sides);
  function side(i) {
    [].forEach.call(sides.children, function (c) { if (c.classList.contains("on")) { c.classList.remove("on"); c.classList.add("off"); setTimeout(function () { c.remove(); }, 500); } });
    if (i >= SIDE.length) return;
    var d = SIDE[i], c = document.createElement("div");
    c.className = "chip buy__side buy__side--" + (i % 2 ? "b" : "a");
    c.innerHTML = '<span class="chip__ic"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + IC[d[0]] + "</svg></span><span>" + d[1] + "<small>" + d[2] + "</small></span>";
    sides.appendChild(c); void c.offsetWidth; c.classList.add("on");
  }
  function alertNew() {
    var c = document.createElement("div"); c.className = "buy__alert";
    c.innerHTML = '<span class="buy__alic"><img src="/landing/dukkan-icon.svg" alt=""></span><span class="buy__altx"><span><b>' + NEW.app + "</b><i>" + NEW.now + "</i></span><strong>" + NEW.t + "</strong><small>" + NEW.d + '</small></span><span class="buy__plus">' + NEW.plus + "</span>";
    sides.appendChild(c); void c.offsetWidth; c.classList.add("on");
  }
  /* the phone leans a little toward the mouse */
  if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches && window.matchMedia("(hover: hover)").matches) {
    pad.addEventListener("mousemove", function (e) {
      var r = pad.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
      ph.style.setProperty("--rx", (-y * 7).toFixed(2) + "deg"); ph.style.setProperty("--ry", (x * 9).toFixed(2) + "deg");
    });
    pad.addEventListener("mouseleave", function () { ph.style.setProperty("--rx", "0deg"); ph.style.setProperty("--ry", "0deg"); });
  }
  /* a page that scrolls is one tall picture: the Women page (list), and the product page before (prod) and after (prod2)
     it is added; at the start prod2 shows where the add button was pressed (420 down the page) */
  var TALL = { list: 0, prod: 1217, prodM: 1217, prod2: 1217 };
  function el(k, y) {
    if (!(k in TALL)) { var n = new Image(); n.src = F(k); n.alt = ""; return n; }
    var d = document.createElement("div"); d.className = "buy__list";
    longImg = new Image(); longImg.src = F(k); longImg.alt = ""; longImg.className = "buy__long";
    longH = TALL[k] || P.pageH; listY = y || 0;
    if (listY) longImg.style.transform = "translateY(" + (-listY / longH) * 100 + "%)";
    d.appendChild(longImg);
    return d;
  }
  /* a new screen: fade, push (a page from the side), drawer (the cart over the page), up / down (a scroll) or nudge (a short scroll) */
  function show(k, kind, y) {
    var n = el(k, y); cam.insertBefore(n, tap);
    var o = cur; cur = n;
    if (!o) return Promise.resolve();
    var side = ar ? -1 : 1, E = "cubic-bezier(.65,0,.35,1)", a;
    if (kind === "fade") a = n.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 320, easing: "ease-out" });
    else if (kind === "nudge") a = n.animate([{ opacity: 0, transform: "translateY(7%)" }, { opacity: 1, transform: "none" }], { duration: 600, easing: E });
    else if (kind === "up" || kind === "down") {
      var d = kind === "up" ? 1 : -1;
      a = n.animate([{ transform: "translateY(" + d * 100 + "%)" }, { transform: "none" }], { duration: 800, easing: E });
      o.animate([{ transform: "none" }, { transform: "translateY(" + -d * 100 + "%)" }], { duration: 800, easing: E, fill: "forwards" });
    } else {
      a = n.animate([{ transform: "translateX(" + side * 100 + "%)", boxShadow: "0 0 0 rgba(0,0,0,0)" }, { transform: "none", boxShadow: "0 0 40px rgba(0,0,0,.25)" }], { duration: 650, easing: E });
      o.animate([{ transform: "none", filter: "none" }, { transform: kind === "push" ? "translateX(" + -side * 28 + "%)" : "none", filter: "brightness(.62)" }], { duration: 650, easing: E, fill: "forwards" });
    }
    return a.finished.then(function () { if (o.parentNode) o.remove(); });
  }
  function put(t, xy) { var q = pct(xy); t.style.left = q[0]; t.style.top = q[1]; }
  function press(xy) {
    var on = tap.classList.contains("on");
    if (!on) tap.style.transition = "none";
    put(tap, xy);
    if (!on) { void tap.offsetWidth; tap.style.transition = ""; tap.classList.add("on"); }
    return wait(on ? 650 : 380).then(function () { tap.classList.add("press"); return wait(260); })
      .then(function () { tap.classList.remove("press"); return wait(120); });
  }
  function lift() { tap.classList.remove("on"); }
  /* a swipe on the list page: the finger drags from a to b while the page scrolls to y (page pixels) */
  function swipe(a, b, y, ms) {
    tap.style.transition = "none"; put(tap, a); void tap.offsetWidth;
    tap.style.transition = ""; tap.classList.add("on");
    return wait(320).then(function () {
      tap.style.transition = "left " + ms * 0.55 + "ms ease-out, top " + ms * 0.55 + "ms ease-out, opacity .3s";
      put(tap, b);
      var from = "translateY(" + (-listY / longH) * 100 + "%)", to = "translateY(" + (-y / longH) * 100 + "%)";
      var over = "translateY(" + (-(y + (y > listY ? 16 : -16)) / longH) * 100 + "%)";
      listY = y;
      var an = longImg.animate([{ transform: from }, { transform: over, offset: 0.8, easing: "ease-in-out" }, { transform: to }], { duration: ms, easing: "cubic-bezier(.2,.7,.3,1)", fill: "forwards" });
      setTimeout(lift, ms * 0.55);
      return an.finished;
    }).then(function () { tap.style.transition = ""; });
  }
  /* the page goes back to its top by itself (no finger), as a store does after adding */
  function quickUp(ms) {
    var from = "translateY(" + (-listY / longH) * 100 + "%)"; listY = 0;
    return longImg.animate([{ transform: from }, { transform: "translateY(0%)" }], { duration: ms, easing: "cubic-bezier(.3,.7,.2,1)", fill: "forwards" }).finished;
  }
  /* the added product's picture is thrown along an arc into the cart (from a to b, screen points), shrinking and
     rounding as it flies: the path is sampled from a curve, so it really arcs (a straight line with an ease does not) */
  function fly(a, b, ms) {
    var f = new Image(); f.src = F("thumb"); f.alt = ""; f.className = "buy__fly"; put(f, a);
    scr.appendChild(f);
    var W = scr.clientWidth, H = scr.clientHeight;
    var dx = ((b[0] - a[0]) / 390) * W, dy = ((b[1] - a[1]) / 797) * H, lift = H * 0.22, frames = [];
    for (var i = 0; i <= 18; i++) {
      var t = i / 18, e = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      var x = dx * e, y = dy * e - lift * 4 * e * (1 - e), sc = 1 - 0.82 * e;
      frames.push({ transform: "translate(calc(-50% + " + x.toFixed(1) + "px),calc(-50% + " + y.toFixed(1) + "px)) scale(" + sc.toFixed(3) + ") rotate(" + (-14 * e).toFixed(1) + "deg)", borderRadius: (8 + 42 * e).toFixed(1) + "%", opacity: t > 0.94 ? 0 : 1 });
    }
    return f.animate(frames, { duration: ms, easing: "linear", fill: "forwards" }).finished.then(function () { f.remove(); });
  }
  /* the cart catches it: a cut of the screen around the cart (with its new count) dips under the weight and springs back */
  function catchIt(k, xy) {
    var c = document.createElement("span"), box = 50;
    c.className = "buy__catch"; put(c, xy);
    c.style.width = (box / 390) * 100 + "%";
    c.style.backgroundImage = "url(" + F(k) + ")";
    c.style.backgroundSize = (390 / box) * 100 + "% auto";
    c.style.backgroundPosition = ((xy[0] - box / 2) / (390 - box)) * 100 + "% " + ((xy[1] - box / 2) / (797 - box)) * 100 + "%";
    scr.appendChild(c);
    return c.animate([
      { transform: "translate(-50%,-50%)" },
      { transform: "translate(-50%,-44%) scale(1.12,.82)", offset: 0.28 },
      { transform: "translate(-50%,-53%) scale(.94,1.08)", offset: 0.6 },
      { transform: "translate(-50%,-50%)" }
    ], { duration: 520, easing: "ease-out" }).finished.then(function () { c.remove(); });
  }
  /* the magnifier: the payment row of the screen, enlarged in a card that pops out of the phone, wider than it.
     R is the part of the 390 x 797 capture it shows; its finger presses inside it. */
  var lens = document.createElement("div"); lens.className = "buy__lens"; lens.setAttribute("aria-hidden", "true");
  var lensTap = document.createElement("span"); lensTap.className = "buy__tap"; lens.appendChild(lensTap);
  var R = { x: 12, w: 366, h: 84, y: 0 };
  /* y: where the payment row sits in that screen (picking cash shortens the form, so the last one scrolls a little) */
  function lensShow(k, y) {
    lens.style.backgroundImage = "url(" + F(k) + ")";
    if (y) lens.style.backgroundPosition = "50% " + ((y - R.h / 2) / (797 - R.h)) * 100 + "%";
  }
  function lensOpen(y) {
    R.y = y - R.h / 2;
    lens.style.backgroundSize = (390 / R.w) * 100 + "% auto";
    lens.style.backgroundPosition = "50% " + (R.y / (797 - R.h)) * 100 + "%";
    lens.style.top = ((R.y + R.h / 2) / 797) * 100 + "%";
    lens.style.aspectRatio = R.w + " / " + R.h;
    ph.appendChild(lens); void lens.offsetWidth; lens.classList.add("on");
    return wait(800);
  }
  function lensPress(xy) {
    var on = lensTap.classList.contains("on");
    if (!on) lensTap.style.transition = "none";
    lensTap.style.left = ((xy[0] - R.x) / R.w) * 100 + "%"; lensTap.style.top = ((xy[1] - R.y) / R.h) * 100 + "%";
    if (!on) { void lensTap.offsetWidth; lensTap.style.transition = ""; lensTap.classList.add("on"); }
    return wait(on ? 650 : 420).then(function () { lensTap.classList.add("press"); return wait(260); })
      .then(function () { lensTap.classList.remove("press"); return wait(120); });
  }
  function lensClose() { lens.classList.remove("on"); lensTap.classList.remove("on"); return wait(600).then(function () { lens.remove(); }); }
  /* the order is in: the screen dims and the store's thank-you pops up on it */
  /* the order is in: the screen dims, the thank-you card pops with a burst of confetti and the order number counting up
     to its own, then a line says the receipt went to his WhatsApp (he gave his phone number) */
  /* the thank-you: the screen dims and the receipt prints out of a slot line by line, the order number counting up as
     it comes; then a «تم الطلب» stamp slams onto it with a burst, and a line says the receipt went to his WhatsApp */
  function thanks() {
    var d = document.createElement("div"); d.className = "buy__dim buy__dim--rp";
    d.innerHTML = '<div class="buy__rpw"><div class="buy__rpbox"></div></div><span class="buy__wa">' + WA + DONE.wa + "</span>";
    scr.appendChild(d);
    var wrap = d.querySelector(".buy__rpw"), bx = d.querySelector(".buy__rpbox");
    wrap.style.setProperty("--k", (scr.clientWidth / 390).toFixed(4));
    if (window.dkReceipt) {
      var rc = window.dkReceipt(bx, ar);
      rc.set("idle"); rc.paper.animate([{ transform: "translateY(-100%)", opacity: 0.4 }], { fill: "forwards" });
      bx.classList.add("is-in"); setTimeout(rc.print, 450);
    }
    setTimeout(function () { d.classList.add("wa"); }, 6700);
  }

  async function play() {
    if (running) return; running = true;
    pad.classList.remove("buy--end"); sides.innerHTML = "";
    [].slice.call(scr.querySelectorAll(".buy__dim,.buy__fly,.buy__catch")).forEach(function (n) { n.remove(); });
    if (lens.parentNode) lens.remove();
    [].slice.call(cam.children).forEach(function (n) { if (n !== tap) n.remove(); });
    cur = null; await show("list"); step(0);
    await wait(800);
    /* one flick down the page that settles on the chosen product (it passes each product once) */
    await swipe([195, 640], [195, 210], P.stop, 1900); await wait(350);
    await press(P.prod); lift(); await show("prod", "push"); await wait(550);
    /* the product page scrolls down to its add button; pressed, the button turns into − 1 + */
    step(1); await swipe([195, 620], [195, 330], 420, 1300); await wait(300);
    /* the size first (M), then the add button */
    await press(P.size); await show("prodM", "fade", 420); await wait(250);
    await press(P.add); lift(); await show("prod2", "fade", 420); await wait(150);
    /* right away the picture flies into the cart while the page glides back up, and the cart catches it */
    step(2); quickUp(650); await fly(P.pic, P.cart, 640);
    /* the page is back at its top, which is the s2d screen (the top of prod2), so the cart there catches it */
    catchIt("s2d", P.cart); await wait(300);
    /* the cart opens: the item and its total, and one button. Pressed, the order is in */
    await press(P.cart); lift(); step(3); await show("cart", "push"); await wait(1300);
    await press(P.place); lift(); await wait(300);
    thanks(); side(99); setTimeout(alertNew, 1500);
    [].forEach.call(dots.children, function (d) { d.className = "done"; });
    await wait(8600);
    running = false;
    /* then it plays again from the start, as long as the phone is on screen */
    if (seen) play(); else again2 = true;
  }
  var seen = false, again2 = false;

  var loaded = null;
  function load() {
    if (!loaded) loaded = Promise.all(KEYS.map(function (k) { var i = new Image(); i.src = F(k); return i.decode ? i.decode().catch(function () {}) : Promise.resolve(); }));
    return loaded;
  }
  ph.appendChild(scr); scr.appendChild(cam); cam.appendChild(tap);
  pad.appendChild(cap); pad.appendChild(dots);
  cur = el("list"); cam.insertBefore(cur, tap);
  step(0);
  if (!("IntersectionObserver" in window)) return;
  new IntersectionObserver(function (es) { seen = es[0].isIntersecting; if (seen && again2) { again2 = false; play(); } }, { threshold: 0.2 }).observe(ph);
  new IntersectionObserver(function (es, io) { if (es[0].isIntersecting) { io.disconnect(); load(); } }, { rootMargin: "600px 0px" }).observe(ph);
  new IntersectionObserver(function (es, io) {
    if (!es[0].isIntersecting) return;
    io.disconnect(); load().then(function () { setTimeout(play, 300); });
  }, { threshold: 0.45 }).observe(ph);
})();

/* Header menus: a soft pill glides behind the item under the cursor (additions.css .dd__hl). */
(function () {
  [].forEach.call(document.querySelectorAll(".dd__panel"), function (p) {
    var hl = document.createElement("span"); hl.className = "dd__hl"; hl.setAttribute("aria-hidden", "true");
    p.insertBefore(hl, p.firstChild); p.classList.add("has-hl");
    var first = true;
    function to(a) {
      if (first) hl.style.transition = "none";
      hl.style.width = a.offsetWidth + "px"; hl.style.height = a.offsetHeight + "px";
      hl.style.transform = "translate(" + a.offsetLeft + "px," + a.offsetTop + "px)";
      if (first) { void hl.offsetWidth; hl.style.transition = ""; first = false; }
      hl.classList.add("on");
    }
    [].forEach.call(p.querySelectorAll("a"), function (a) {
      a.addEventListener("mouseenter", function () { to(a); });
      a.addEventListener("focus", function () { to(a); });
    });
    p.addEventListener("mouseleave", function () { hl.classList.remove("on"); first = true; });
  });
})();

/* Home «فواتير بهويتك»: EasyUI's PaymentReceiptPrinter as it is (MIT licence, (c) 2026 Suraj Maurya,
   licenses/easyui-LICENSE.txt), rewritten without React: the status card, the POS printer that shakes while its light
   blinks, the receipt sliding out of the slot (2.4 s), and the Replay Print / Copy Order buttons; its paper is dark when the page is (the component's paperTheme). Only the words are the
   Mada store's, in the page's language. It prints once, when the card comes into view. */
(function () {
  var reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  /* builds one receipt printer in box (home's «فواتير بهويتك» tile, and the buying phone's thank-you uses the same) */
  function build(box, ar) {
  var t = ar
    ? { st: "تم الطلب", sub: "صدرت الفاتورة", printing: "طباعة", ready: "جاهزة", idle: "بانتظار", merchant: "اسم متجرك", merchantSub: "فاتورة", no: "رقم الطلب:", date: "التاريخ:", dateV: "5 ديسمبر 2026 · 10:42 ص", pay: "الدفع:", payV: "عند الاستلام", item: "الصنف", price: "السعر", itemN: "طقم بلوزة وتنورة", itemD: "المقاس M", itemP: "20.00 د.أ", subT: "المجموع:", subV: "20.00 د.أ", del: "التوصيل:", delV: "مجاني", tot: "الإجمالي:", totV: "20.00 د.أ", msg: "شكرًا لطلبك!", auth: "AUTH #99824 · DUKKAN", replay: "إعادة الطباعة", copy: "نسخ رقم الطلب", copied: "تم النسخ", dark: "ورق داكن", light: "ورق فاتح" }
    : { st: "Order placed", sub: "Receipt has been issued", printing: "Printing", ready: "Ready", idle: "Idle", merchant: "Your store", merchantSub: "Invoice", no: "ORDER NO:", date: "DATE:", dateV: "Dec 5, 2026 · 10:42 AM", pay: "PAYMENT:", payV: "Cash on delivery", item: "ITEM", price: "PRICE", itemN: "Top and skirt set", itemD: "Size M", itemP: "20.00 JOD", subT: "SUBTOTAL:", subV: "20.00 JOD", del: "DELIVERY:", delV: "Free", tot: "TOTAL:", totV: "20.00 JOD", msg: "Thank you for your order!", auth: "AUTH #99824 · DUKKAN", replay: "Replay Print", copy: "Copy Order", copied: "Copied", dark: "Dark paper", light: "Light paper" };
  var I = function (d, c) { return '<svg class="' + (c || "") + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + "</svg>"; };
  var CHECK = '<path d="M20 6 9 17l-5-5"/>', ROT = '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/>';
  var COPY = '<rect x="8" y="8" width="14" height="14" rx="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/>';
  var MOON = '<path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/>', SUN = '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/>';
  var OK2 = '<circle cx="12" cy="12" r="10"/><path d="m9 12 2 2 4-4"/>';
  var STORE = '<path d="M3 9 4.5 4h15L21 9"/><path d="M4 9v11h16V9"/><path d="M3 9a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0"/><path d="M10 20v-5h4v5"/>';
  var CASH = '<rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="2.5"/><path d="M6 12h.01M18 12h.01"/>';
  var PRN = '<path d="M6 9V2h12v7"/><path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2"/><rect x="6" y="14" width="12" height="8"/>';
  var W = [3, 1.5, 4, 2, 1, 3, 1.5, 5, 2, 1, 4, 2, 1.5, 3, 5, 1.5, 3, 2, 4, 1.5, 3, 1, 4, 2, 3, 1.5, 5, 2, 1, 4, 2, 1.5, 3, 2, 4, 1];
  var X = [0, 5, 9, 15, 19, 22, 27, 31, 38, 42, 45, 51, 55, 58, 63, 70, 73, 78, 82, 88, 92, 97, 100, 106, 110, 115, 118, 125, 129, 132, 138, 142, 145, 150, 154, 159];
  var bars = X.map(function (x, i) { return '<rect x="' + x + '" y="0" width="' + W[i] + '" height="40"/>'; }).join("");
  var row = function (k, v, c) { return '<div class="' + (c || "") + '"><span class="rp-dim">' + k + "</span><span>" + v + "</span></div>"; };
  var TOP = '<svg viewBox="0 0 100 10" preserveAspectRatio="none" fill="currentColor"><polygon points="0,10 5,0 10,10 15,0 20,10 25,0 30,10 35,0 40,10 45,0 50,10 55,0 60,10 65,0 70,10 75,0 80,10 85,0 90,10 95,0 100,10"/></svg>';
  var BOT = '<svg viewBox="0 0 100 10" preserveAspectRatio="none" fill="currentColor"><polygon points="0,0 5,10 10,0 15,10 20,0 25,10 30,0 35,10 40,0 45,10 50,0 55,10 60,0 65,10 70,0 75,10 80,0 85,10 90,0 95,10 100,0"/></svg>';
  box.className = "rp"; box.setAttribute("role", "region"); box.setAttribute("aria-label", ar ? "طابعة الفواتير" : "Payment Receipt Printer");
  box.innerHTML =
    '<div class="rp-status" aria-live="polite"><div class="rp-status__l"><span class="rp-status__ok">' + I(CHECK) + '</span><span class="rp-status__t"><b>' + t.st + "</b><small>" + t.sub + '</small></span></div><div class="rp-status__r"><i class="rp-dot"></i><span class="rp-state"></span></div></div>' +
    '<div class="rp-chassis"><div class="rp-body"><div class="rp-bevel"></div><div class="rp-ctrl"><div class="rp-model"><span>' + I(PRN) + '</span><b>' + (ar ? "طابعة متجرك" : "Your store printer") + '</b></div><div class="rp-led"><i></i><span></span></div></div><div class="rp-slot"><i></i></div></div>' +
    '<div class="rp-out"><div class="rp-paper"><div class="rp-cut rp-cut--top">' + TOP + '</div><i class="rp-notch rp-notch--l"></i><i class="rp-notch rp-notch--r"></i>' +
    '<div class="rp-merchant"><span class="rp-logo">' + I(STORE) + "</span><b>" + t.merchant + "</b><small>" + t.merchantSub + "</small></div>" +
    '<div class="rp-sec rp-meta">' + row(t.no, '<b dir="ltr">#1024</b>') + row(t.date, t.dateV) + row(t.pay, '<span class="rp-pay">' + I(CASH) + t.payV + "</span>") + "</div>" +
    '<div class="rp-sec rp-items"><div class="rp-th"><span>' + t.item + "</span><span>" + t.price + '</span></div><div class="rp-it"><div><span>' + t.itemN + "</span><b>" + t.itemP + "</b></div><p>" + t.itemD + "</p></div></div>" +
    '<div class="rp-sec rp-sum">' + row(t.subT, t.subV) + row(t.del, t.delV) + '<div class="rp-total"><span>' + t.tot + "</span><b>" + t.totV + "</b></div></div>" +
    '<div class="rp-bar"><svg viewBox="0 0 160 40" preserveAspectRatio="none" fill="currentColor">' + bars + '</svg><span dir="ltr">* 1024 *</span></div>' +
    '<div class="rp-msg"><p>' + t.msg + "</p><small>" + t.auth + '</small></div><div class="rp-cut rp-cut--bot">' + BOT + "</div></div></div></div>" +
    '<div class="rp-actions"><button type="button" class="rp-btn rp-replay">' + I(ROT) + "<span>" + t.replay + '</span></button><button type="button" class="rp-btn rp-copy">' + I(COPY) + "<span>" + t.copy + "</span></button></div>";
  var state = box.querySelector(".rp-state"), led = box.querySelector(".rp-led span"), paper = box.querySelector(".rp-paper");
  var replay = box.querySelector(".rp-replay"), copyB = box.querySelector(".rp-copy"), timer = null;
  function set(s) {
    box.classList.toggle("is-printing", s === "printing"); box.classList.toggle("is-done", s === "done");
    state.textContent = s === "printing" ? t.printing : s === "done" ? t.ready : t.idle;
    led.textContent = s === "printing" ? "FEED" : s === "done" ? "ONLINE" : "STANDBY";
    replay.disabled = s === "printing";
  }
  function print() {
    if (reduced) { set("done"); return; }
    set("printing");
    paper.getAnimations().forEach(function (a) { a.cancel(); });
    paper.animate([{ transform: "translateY(-100%)", opacity: 0.4 }, { transform: "translateY(0%)", opacity: 1 }], { duration: 6000, easing: "cubic-bezier(.16,1,.3,1)", fill: "both" });
    clearTimeout(timer); timer = setTimeout(function () { set("done"); }, 6000);
  }
  replay.addEventListener("click", function () { set("idle"); paper.animate([{ transform: "translateY(-100%)", opacity: 0.4 }], { fill: "forwards" }); setTimeout(print, 150); });
  copyB.addEventListener("click", function () {
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText("#1024").catch(function () {});
    copyB.classList.add("is-copied"); copyB.innerHTML = I(OK2) + "<span>" + t.copied + "</span>";
    setTimeout(function () { copyB.classList.remove("is-copied"); copyB.innerHTML = I(COPY) + "<span>" + t.copy + "</span>"; }, 2000);
  });
  return { print: print, set: set, paper: paper };
  }
  window.dkReceipt = build;
  var box = document.querySelector("[data-rp]");
  if (!box) return;
  var rc = build(box, box.getAttribute("data-rp") === "ar"), print = rc.print, set = rc.set, paper = rc.paper;
  if (reduced || !("IntersectionObserver" in window)) { set("done"); box.classList.add("is-in"); return; }
  set("idle"); paper.animate([{ transform: "translateY(-100%)", opacity: 0.4 }], { fill: "forwards" });
  var io = new IntersectionObserver(function (es) { if (es[0].isIntersecting) { io.disconnect(); box.classList.add("is-in"); setTimeout(print, 400); } }, { threshold: 0.35 });
  io.observe(box);
})();

/* Dark mode: the sun / moon button in the header runs the app's own switch (components/Prefs.tsx toggleTheme: key
   seen-theme, html[data-theme]), so the choice is the same on every page of the app. */
(function () {
  var end = document.querySelector(".lp .hdr__end");
  if (!end) return;
  var root = document.documentElement, ar = root.lang === "ar";
  var b = document.createElement("button");
  b.type = "button"; b.className = "theme-tg"; b.setAttribute("data-nav-item", "");
  b.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><g class="theme-tg__sun"><circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2M12 19.5v2M4.6 4.6 6 6M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4 6 18M18 6l1.4-1.4"/></g><path class="theme-tg__moon" d="M20.5 14.2A8.5 8.5 0 0 1 9.8 3.5a8.5 8.5 0 1 0 10.7 10.7Z"/></svg>';
  function label() {
    var dark = root.dataset.theme === "dark";
    b.setAttribute("aria-pressed", String(dark));
    b.setAttribute("aria-label", dark ? (ar ? "الوضع الفاتح" : "Light mode") : (ar ? "الوضع الداكن" : "Dark mode"));
  }
  label();
  var lang = end.querySelector(".lang");
  end.insertBefore(b, lang || end.firstChild);
  b.addEventListener("click", function () { if (window.__lpTheme) window.__lpTheme(); });
  new MutationObserver(label).observe(root, { attributes: true, attributeFilter: ["data-theme"] });
})();

/* «مدفوعات دكان» card: when it comes into view the total counts up and the method bars grow */
(function () {
  var card = document.querySelector(".pdash"); if (!card) return;
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || !("IntersectionObserver" in window)) return;
  var n = card.querySelector("[data-count]"); if (!n) return; var to = parseFloat(n.getAttribute("data-count"));
  card.classList.add("pre"); n.textContent = "0.00";
  var io = new IntersectionObserver(function (es) {
    if (!es[0].isIntersecting) return; io.disconnect();
    requestAnimationFrame(function () { card.classList.remove("pre"); });
    var t0 = performance.now(), D = 1200;
    (function tick(t) {
      var k = Math.min(1, (t - t0) / D), e = 1 - Math.pow(1 - k, 3);
      n.textContent = (to * e).toFixed(2);
      if (k < 1) requestAnimationFrame(tick);
    })(t0);
  }, { threshold: 0.4 });
  io.observe(card);
})();


  /* links to the app: a signed-in merchant goes to his dashboard instead of signing up or in */
  if (opt.signedIn) {
    var dash = root.lang === "ar" ? "لوحة التحكم" : "Dashboard";
    [].forEach.call(document.querySelectorAll('.lp [data-lp-app="start"], .lp [data-lp-app="login"]'), function (a) {
      a.setAttribute("href", "/dashboard");
      if (a.matches(".hdr .login, .sheet .btn--ghost")) a.style.display = "none";
      else if (a.matches(".hdr .btn, .sheet .btn--fill")) a.textContent = dash;
    });
  }
  /* the language link switches in place, with the app's own animation (components/Prefs.tsx setLang) */
  [].forEach.call(document.querySelectorAll(".lp a[data-lp-lang]"), function (a) {
    a.addEventListener("click", function (e) {
      if (e.ctrlKey || e.metaKey || e.shiftKey || e.button !== 0 || !window.__lpLang) return;
      e.preventDefault();
      window.__lpLang(root.lang === "ar" ? "en" : "ar");
    });
  });
};
