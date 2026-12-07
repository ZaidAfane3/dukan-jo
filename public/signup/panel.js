/* The /signup page's dark panel (components/signup/SignupPanel.tsx): three short pages that take turns, each with its
   own little animation. Made from the approved mock-up's auth.js by scratchpad gen-signup-port.py. */
/* The dark panel: three short pages that take turns (getting started, payments, shipping), each playing its own
   little animation; the story bars show which one and how long is left. A bar jumps to its page; after the last page it starts again from the first. */
window.__auPanel = function (panel, T, opts) {
  opts = opts || {}; var off = false;
  var sl = [].slice.call(panel.querySelectorAll(".au__sl")), dots = [].slice.call(panel.querySelectorAll(".au__dots button"));
  var DUR = [10500, 7000, 8200], cur = -1, timer = null, timers = [], left = 0, started = 0;
  var reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var later = function (f, ms) { timers.push(setTimeout(function () { if (!off) f(); }, ms)); };
  function stopAll() { timers.forEach(clearTimeout); timers = []; }
  /* page 1, a race: the store drives to each checkpoint in turn; there it ticks, the count goes up and the card
     under the track shows the next step; past the last one it reaches the chequered flag: a burst, "ready" */
  function page1(s) {
    var race = s.querySelector(".au__race"), tr = s.querySelector(".au__track"), cps = s.querySelectorAll(".au__cp");
    var c = s.querySelector(".au__cnt"), tin = s.querySelector(".au__taskin"), R = T.race;
    var X = [0, .19, .38, .57, .76, .955];  /* four dots, then the shop itself is step 5 */
    var task = function (k, now) {
      var fill = function () {
        if (k < R.length) { tin.querySelector(".au__tkn").textContent = T.stepW + " " + (k + 1); tin.querySelector(".au__tkm span").textContent = R[k][2]; tin.querySelector("b").textContent = R[k][0]; tin.querySelector("p").textContent = R[k][1]; }
        else { tin.querySelector("b").textContent = T.raceDone[0]; tin.querySelector("p").textContent = T.raceDone[1]; }
      };
      if (now) { fill(); return; }
      tin.classList.add("out"); setTimeout(function () { fill(); tin.classList.remove("out"); }, 250);
    };
    var drive = function (a, z, ms, done) {
      tr.classList.add("go"); var t0 = performance.now();
      (function f(t) { var p = Math.min(1, (t - t0) / ms), e = p < .5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
        tr.style.setProperty("--p", (a + (z - a) * e).toFixed(4)); if (p < 1) requestAnimationFrame(f); else { tr.classList.remove("go"); done(); } })(t0);
    };
    tr.style.setProperty("--p", "0"); race.classList.remove("full"); c.textContent = "0";
    [].forEach.call(cps, function (p) { p.classList.remove("on"); });
    task(0, true);
    var at = 1100;
    for (var i = 1; i < X.length; i++) (function (k) {
      later(function () {
        drive(X[k - 1], X[k], k === X.length - 1 ? 600 : 750, function () {
          if (k <= cps.length) { cps[k - 1].classList.add("on"); c.textContent = k; task(k); }
          else { c.textContent = k; task(R.length, true); race.classList.add("full"); }
        });
      }, at);
      at += k === X.length - 1 ? 700 : 1250;
    })(i);
  }
  /* page 2: today's sales count up as each order drops in */
  function page2(s) {
    var m = s.querySelector(".au__money"), amounts = [23, 61, 37, 20], tot = 0;
    m.textContent = "0.00";
    amounts.forEach(function (a, k) {
      later(function () {
        var from = tot; tot += a; var t0 = performance.now(), to = tot;
        (function f(t) { var p = Math.min(1, (t - t0) / 600); m.textContent = (from + (to - from) * p).toFixed(2); if (p < 1) requestAnimationFrame(f); })(t0);
      }, 1000 + k * 1100);
    });
  }
  /* page 3: the route on the map draws itself as the truck follows it (its place is read from the path, mirrored
     in English where the map is flipped); the step bar fills: confirmed, shipped when it leaves, delivered at the house */
  function page3(s) {
    var mp = s.querySelector(".au__mp"), rt = s.querySelector(".au__rt"), van = s.querySelector(".au__mvan"), map = s.querySelector(".au__map");
    var lis = s.querySelectorAll(".au__stp li"), line = s.querySelector(".au__stpline"), eta = s.querySelector(".au__meta span");
    var len = rt.getTotalLength(), vic = van.querySelector("svg");
    /* a real map of Amman (OpenStreetMap), so it is never mirrored; the truck faces the way it drives */
    var at = function (d) { var p = rt.getPointAtLength(d * len); return [p.x / 4, p.y / 1.85]; };
    var put = function (el, xy) { el.style.left = xy[0] + "%"; el.style.top = xy[1] + "%"; };
    put(s.querySelector(".au__mk--shop"), at(0)); put(s.querySelector(".au__mk--home"), at(1)); put(van, at(0)); vic.style.transform = at(.02)[0] < at(0)[0] ? "scaleX(-1)" : "none";
    mp.classList.remove("dlv"); rt.style.strokeDashoffset = 1; eta.textContent = T.eta; line.style.setProperty("--s", 0);
    [].forEach.call(lis, function (l, k) { l.classList.remove("on"); var tm = l.querySelector("time"); if (k === 3) tm.textContent = "—"; });
    later(function () { lis[0].classList.add("on"); }, 900);
    later(function () { lis[1].classList.add("on"); line.style.setProperty("--s", 1 / 3); }, 1500);
    later(function () { lis[2].classList.add("on"); line.style.setProperty("--s", 2 / 3); }, 2100);
    later(function () {
      var t0 = performance.now(), D = 3600;
      (function f(t) {
        var p = Math.min(1, (t - t0) / D), e = p < .5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2, xy = at(e);
        var ah = at(Math.min(1, e + .01)); if (Math.abs(ah[0] - xy[0]) > .02) vic.style.transform = ah[0] < xy[0] ? "scaleX(-1)" : "none";
        put(van, xy); rt.style.strokeDashoffset = 1 - e;
        if (p < 1) requestAnimationFrame(f);
        else { lis[3].classList.add("on"); line.style.setProperty("--s", 1); lis[3].querySelector("time").textContent = lis[3].querySelector("time").getAttribute("data-t"); mp.classList.add("dlv"); eta.textContent = T.delivered; }
      })(t0);
    }, 2300);
  }
  var RUN = [page1, page2, page3];
  function go(i) {
    stopAll(); clearTimeout(timer);
    sl.forEach(function (s, k) { s.classList.toggle("on", k === i); });
    dots.forEach(function (d, k) { d.className = k < i ? "done" : ""; });
    var d = dots[i]; d.style.setProperty("--dur", DUR[i] + "ms"); void d.offsetWidth; d.className = "on";
    /* restart the page's CSS animations */
    var s = sl[i]; s.classList.remove("on"); void s.offsetWidth; s.classList.add("on");
    cur = i; window.__auSlide = i; RUN[i](s);
    if (reduced) return;
    left = DUR[i]; started = Date.now(); timer = setTimeout(next, left);
  }
  /* after a language switch the first panel page skips its own entrance (the switch animates it); later pages animate */
  function free() { panel.classList.remove("au-noslide"); }
  function next() { free(); go((cur + 1) % sl.length); }
  dots.forEach(function (d, k) { d.addEventListener("click", function () { free(); go(k); }); });
  /* the panel only shows on wide screens */
  var mq = window.matchMedia("(min-width: 1024px)");
  var start = Math.min(Math.max(+opts.start || 0, 0), sl.length - 1);
  if (opts.still) panel.classList.add("au-noslide");
  function check() { if (mq.matches && cur < 0) go(start); }
  if (mq.addEventListener) mq.addEventListener("change", check); check();
  /* the page left or was drawn again (a language switch): everything stops */
  return function () { off = true; stopAll(); clearTimeout(timer); if (mq.removeEventListener) mq.removeEventListener("change", check); };
};
