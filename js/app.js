/* Renderer. Reads window.SITE from content/data.js. No dependencies, no build. */
(function () {
  "use strict";
  var S = window.SITE;
  var esc = function (s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  };
  var q = function (k) { return new URLSearchParams(location.search).get(k); };
  var visible = function () { return S.projects.filter(function (p) { return p.visible !== false; }); };
  // Each project has its own page, written out by build.py.
  var projectUrl = function (id) { return "work-" + encodeURIComponent(id) + ".html"; };
  var byId = function (id) { return S.projects.filter(function (p) { return p.id === id; })[0]; };
  var mount = function (id, html) { var el = document.getElementById(id); if (el) el.innerHTML = html; };
  // Placeholder text never reaches a visitor: an empty field, or one still
  // reading "TODO", is treated as absent and its section is left out.
  var real = function (t) { return !!t && !/^\s*TODO\b/.test(t); };
  // a small phone holds less per screen, so long lists are cut into smaller pieces
  var per = function (n) {
    var small = typeof window.innerWidth === "number" && window.innerWidth <= 620 && window.innerHeight <= 830;
    return small ? Math.round(n * 0.72) : n;
  };

  /* What one page sets up on the window and the document ends when the next
     page is shown in its place (see go below), so nothing is wired twice. */
  var life = { signal: undefined, ends: [] };
  var on = function (target, type, fn) { target.addEventListener(type, fn, life.signal ? { signal: life.signal } : false); };
  var onEnd = function (fn) { life.ends.push(fn); };
  function newLife() {
    if (life.ctl) life.ctl.abort();
    life.ends.forEach(function (fn) { try { fn(); } catch (e) {} });
    var ctl = window.AbortController ? new AbortController() : null;
    life = { ctl: ctl, signal: ctl ? ctl.signal : undefined, ends: [] };
  }

  /* Fast images. optimize-images.py writes WebP copies of each original at a
     few widths and lists them in content/images.js; the browser then picks the
     one that suits the screen. data.js always names the original, and an image
     with no copies yet is simply served as it is. width and height carry only
     the proportions, so the page does not jump while pictures arrive. */
  var IMAGES = window.IMAGES || {};
  function imgSrc(src, sizes) {
    var m = src && IMAGES[src];
    if (!m) return 'src="' + esc(src) + '"';
    var stem = "assets/opt/" + src.slice(7).replace(/\.[^.\/]+$/, "");
    var set = m.w.map(function (w) { return encodeURI(stem + "-" + w + ".webp") + " " + w + "w"; }).join(", ");
    var mid = m.w.filter(function (w) { return w <= 1280; }).pop() || m.w[0];
    return 'src="' + esc(encodeURI(stem + "-" + mid + ".webp")) + '" srcset="' + esc(set) +
      '" sizes="' + esc(sizes || "100vw") + '" width="1280" height="' + Math.round(1280 / m.r) + '"';
  }
  // where each kind of picture sits on the page, for the browser's choice of size
  var SZ = {
    plate: "(max-width: 760px) 100vw, 60vw",
    wide: "(max-width: 760px) 100vw, 92vw",
    photo: "(max-width: 760px) 50vw, 33vw",
    portrait: "(max-width: 900px) 100vw, 40vw"
  };

  // Plates hold photographs. Absent one, an honest mist field — no colour panel.
  var plateFig = function (src, alt, ratio, caption, credit, bg, contain, focus) {
    return '<figure><div class="plate' + (bg ? " field" : (contain ? " contain" : "")) + '" style="aspect-ratio:' + ratio +
      (bg ? ";background:" + esc(bg) : "") + '">' +
      (src ? '<img ' + imgSrc(src, SZ.plate) + ' alt="' + esc(alt || "") + '" loading="lazy"' +
        (focus ? ' style="object-position:' + esc(focus) + '"' : "") + ">" : "") + "</div>" +
      (caption ? '<figcaption class="cap">' + esc(caption) + "</figcaption>" : "") +
      (credit ? '<figcaption class="cred">' + esc(credit) + "</figcaption>" : "") + "</figure>";
  };

  /* ---------- screens ----------
     The site moves like a reel: one screen at a time, every swipe lands on the
     next. Text is grouped into screens of about the same length, so no screen
     is a wall and none is a single short line. */
  function chunk(items, size, measure) {
    var total = 0;
    items.forEach(function (it) { total += measure(it); });
    var target = total / Math.max(1, Math.ceil(total / size));
    var out = [], cur = [], n = 0;
    items.forEach(function (it) {
      var l = measure(it);
      if (cur.length && n + l / 2 > target) { out.push(cur); cur = []; n = 0; }
      cur.push(it); n += l;
    });
    if (cur.length) out.push(cur);
    // a light last screen joins the one before it
    if (out.length > 1 && n < target * 0.45) out[out.length - 2] = out[out.length - 2].concat(out.pop());
    return out;
  }
  var slide = function (html, cls) { return '<div class="slide' + (cls ? " " + cls : "") + '">' + html + "</div>"; };

  /* ---------- photographs ---------- */
  function photoTile(item) {
    if (typeof item === "string") item = { src: item };
    var P = S.profile.photographs || {};
    var src = item.src || item.mediaUrl || item.media_url;
    var link = item.link || item.permalink;
    if (!src) return "";
    var img = '<img ' + imgSrc(src, SZ.photo) + ' alt="' + esc(String(item.alt || "").slice(0, 120)) + '" loading="lazy"' + (link ? "" : " data-zoom") + ">";
    return link
      ? '<a class="photo" href="' + esc(link) + '" rel="noopener" target="_blank">' + img + "</a>"
      : '<span class="photo">' + img + "</span>";
  }

  /* Full years from a date (YYYY-MM-DD) to today: a figure that keeps itself
     up to date, as in "{years}+ years as co-founder". */
  function yearsSince(iso) {
    var p = String(iso).split("-").map(Number), now = new Date();
    var y = now.getFullYear() - p[0], m = now.getMonth() + 1;
    if (m < p[1] || (m === p[1] && now.getDate() < p[2])) y--;
    return y;
  }
  // "/Silver/ for Triglav": what sits between slashes is set in the title face, Excon
  function handMarks(text) {
    return esc(text).replace(/\/([^\/]+)\//g, '<span class="fig">$1</span>');
  }
  // {years}, {yearsWord}, {YearsWord}: the years of the partnership, counted today
  var WORDS = ("zero one two three four five six seven eight nine ten eleven twelve thirteen " +
    "fourteen fifteen sixteen seventeen eighteen nineteen twenty").split(" ");
  function counted(text) {
    var n = yearsSince(S.profile.partnerSince), w = WORDS[n] || String(n);
    return String(text || "").replace(/\{years\}/g, n).replace(/\{yearsWord\}/g, w)
      .replace(/\{YearsWord\}/g, w.charAt(0).toUpperCase() + w.slice(1));
  }
  // the last year of a career entry; "now" is still running, so it comes first
  function endOf(x) {
    return x.to === "now" ? 9999 : parseInt(x.to, 10) || parseInt(x.from, 10) || 0;
  }

  /* ---------- contact dialog ---------- */
  function contactDialog() {
    var c = S.profile.contact;
    return '<dialog id="contact-dialog" aria-labelledby="contact-title">' +
      '<form method="dialog" class="cdialog" novalidate>' +
      '<div class="chead">' +
      '<h2 id="contact-title">Get in touch</h2>' +
      '<button type="button" class="cclose" value="cancel">Close</button>' +
      "</div>" +
      '<p class="csub">Or write directly to <a href="mailto:' + esc(c.email) + '">' + esc(c.email) + "</a>.</p>" +
      '<div class="cfields">' +
      '<label class="cfield"><span>Your name</span>' +
      '<input name="name" type="text" autocomplete="name" required></label>' +
      '<label class="cfield"><span>Email</span>' +
      '<input name="email" type="email" autocomplete="email" required></label>' +
      '<label class="cfield"><span>Message</span>' +
      '<textarea name="message" rows="4" required></textarea></label>' +
      "</div>" +
      '<div class="chp" aria-hidden="true"><label>Company' +
      '<input name="company" type="text" tabindex="-1" autocomplete="off"></label></div>' +
      '<label class="cconsent"><span class="cbox"><input name="consent" type="checkbox" required>' +
      '<svg viewBox="0 0 24 24" aria-hidden="true">' +
      '<path class="ring" d="M5.3 4.7c4.5-.6 9.2-.6 13.8-.3.6 4.7.7 9.5.2 14.3-4.6.6-9.3.6-13.9.1-.5-4.7-.6-9.5-.1-14.1z"/>' +
      '<path class="tick" pathLength="1" d="M7.4 12.4c1 .9 2 2.1 2.9 3.3 2.5-4.3 5.5-8.1 9.4-11.5"/>' +
      "</svg></span>" +
      "<span>" + esc(c.consent ||
        "Your name and email are used to know who wrote and to reply. Nothing else, and they are not passed on.") +
      "</span></label>" +
      '<p class="cerror" hidden></p>' +
      '<div class="cactions"><button type="submit" class="csend">Send</button></div>' +
      "</form>" +
      '<div class="cdone" hidden><h2>Thank you.</h2>' +
      '<p>Your mail client should have opened with the message ready to send. ' +
      'If it did not, write to <a href="mailto:' + esc(c.email) + '">' + esc(c.email) + "</a>.</p>" +
      '<button type="button" class="cclose">Close</button></div>' +
      "</dialog>";
  }

  function wireContact() {
    var dlg = document.getElementById("contact-dialog");
    if (!dlg) return;
    var form = dlg.querySelector("form");
    var err = dlg.querySelector(".cerror");
    var done = dlg.querySelector(".cdone");
    var c = S.profile.contact;

    function open(e) {
      if (e) e.preventDefault();
      err.hidden = true; done.hidden = true; form.hidden = false;
      if (typeof dlg.showModal === "function") dlg.showModal(); else dlg.setAttribute("open", "");
      var first = form.querySelector("input");
      if (first) setTimeout(function () { first.focus(); }, 60);
    }
    /* It goes back up into the header before it closes. Closed with the mouse,
       the Contact link it returns to is not left outlined. */
    function close(e) {
      if (!dlg.open || dlg.classList.contains("closing")) return;
      var byPointer = !!(e && e.detail > 0), finished = false, t;
      function finish() {
        if (finished) return;
        finished = true; clearTimeout(t);
        dlg.removeEventListener("animationend", finish);
        dlg.classList.remove("closing");
        form.reset(); if (dlg.close) dlg.close(); else dlg.removeAttribute("open");
        if (byPointer && document.activeElement && document.activeElement.blur) document.activeElement.blur();
      }
      dlg.addEventListener("animationend", finish);
      t = setTimeout(finish, 300);
      dlg.classList.add("closing");
    }

    function showDone(how) {
      var sent = how === "sent";
      done.querySelector("h2").textContent = sent ? "Your message has been sent." : "Thank you for your message.";
      done.querySelector("p").innerHTML = sent
        ? "It is in my inbox. I will come back to you at that address."
        : "Your mail client should have opened with the message ready to send. " +
          'If it did not, write to <a href="mailto:' + esc(c.email) + '">' + esc(c.email) + "</a>.";
      form.hidden = true; done.hidden = false;
    }

    document.querySelectorAll('a[href="#contact"]').forEach(function (a) {
      a.addEventListener("click", open);
    });
    dlg.querySelectorAll(".cclose").forEach(function (b) { b.addEventListener("click", close); });
    // a click outside the panel closes it, and so does Escape, both with the animation
    dlg.addEventListener("click", function (e) { if (e.target === dlg) close(e); });
    dlg.addEventListener("cancel", function (e) { e.preventDefault(); close(); });

    form.addEventListener("submit", function (e) {
      e.preventDefault();
      var d = new FormData(form);
      var name = (d.get("name") || "").trim();
      var email = (d.get("email") || "").trim();
      var message = (d.get("message") || "").trim();
      var consent = !!d.get("consent");

      var problem = !name ? "A name would help."
        : !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) ? "That email address does not look right."
        : !message ? "The message is empty."
        : !consent ? "Tick the box and the message can go."
        : null;
      if (problem) { err.textContent = problem; err.hidden = false; return; }
      err.hidden = true;

      // A bot filled the field no human can see: pretend it went, send nothing.
      if ((d.get("company") || "").trim()) { showDone("sent"); return; }

      if (c.formEndpoint) {
        var payload = {};
        // whatever the provider needs of its own — an access key, a redirect
        Object.keys(c.formFields || {}).forEach(function (k) { payload[k] = c.formFields[k]; });
        payload.name = name;
        payload.email = email;
        payload.message = message;
        // the subject line, and Reply going straight back to the sender
        payload.subject = "Portfolio: message from " + name;
        payload.replyto = email;

        var btn = form.querySelector(".csend");
        var restore = btn ? btn.textContent : "";
        if (btn) { btn.disabled = true; btn.textContent = "Sending…"; }

        fetch(c.formEndpoint, {
          method: "POST",
          headers: { "Accept": "application/json", "Content-Type": "application/json" },
          body: JSON.stringify(payload)
        }).then(function (r) {
          return r.json().catch(function () { return { ok: r.ok }; });
        }).then(function (body) {
          var failed = !body || body.ok === false || body.success === false ||
                       body.success === "false";
          if (failed) throw new Error((body && body.message) || "The service refused the message.");
          showDone("sent");
        }).catch(function (e) {
          // It did not send. Say so plainly, leave everything they wrote in
          // the form so they can try again, and never push them out to a mail
          // program. The service's own reason goes to the console for the
          // owner — e.g. that the address still needs activating.
          if (window.console) console.warn("Contact form not delivered:", e && e.message);
          if (btn) { btn.disabled = false; btn.textContent = restore; }
          err.innerHTML = "That didn’t go through. Please try again in a moment, or write to " +
            '<a href="mailto:' + esc(c.email) + '">' + esc(c.email) + "</a>.";
          err.hidden = false;
        });
        return;
      }

      openMailClient();
      showDone("mail");

      function openMailClient() {
        var body = message + "\n\n--\n" + name + "\n" + email;
        window.location.href = "mailto:" + c.email +
          "?subject=" + encodeURIComponent("Portfolio: message from " + name) +
          "&body=" + encodeURIComponent(body);
      }
    });
  }

  // Search engines cut descriptions around 155 characters. Cut on a word.
  var clamp = function (t, n) {
    t = String(t).replace(/\s+/g, " ").trim();
    if (t.length <= n) return t;
    var cut = t.slice(0, n - 1);
    return cut.slice(0, Math.max(cut.lastIndexOf(" "), 0)).replace(/[\s,;:—-]+$/, "") + "…";
  };

  /* ---------- per-page metadata ----------
     The static <head> carries the defaults every crawler reads. Query-string
     pages (a project, a lens) refine them here, so the tab, the bookmark and
     any crawler that runs JS get the specific page rather than the default.
     Social crawlers do not run JS — a shared project link still previews with
     the site card, which is correct rather than wrong. */
  function meta(o) {
    var abs = function (u) {
      if (!u) return null;
      if (/^https?:/.test(u)) return u;
      return location.origin === "null" ? u : location.origin +
        location.pathname.replace(/[^/]*$/, "") + u;
    };
    var set = function (sel, attr, val) {
      if (!val) return;
      var el = document.head.querySelector(sel);
      if (el) el.setAttribute(attr, val);
    };
    if (o.title) document.title = o.title;
    set('meta[name="description"]', "content", o.description);
    set('link[rel="canonical"]', "href", o.url);
    set('meta[property="og:title"]', "content", o.title);
    set('meta[property="og:description"]', "content", o.description);
    set('meta[property="og:url"]', "content", o.url);
    set('meta[name="twitter:title"]', "content", o.title);
    set('meta[name="twitter:description"]', "content", o.description);
    var img = abs(o.image);
    if (img) {
      set('meta[property="og:image"]', "content", img);
      set('meta[name="twitter:image"]', "content", img);
      set('meta[property="og:image:alt"]', "content", o.imageAlt || o.title);
      set('meta[name="twitter:image:alt"]', "content", o.imageAlt || o.title);
      ["og:image:width", "og:image:height", "og:image:type"].forEach(function (k) {
        var el = document.head.querySelector('meta[property="' + k + '"]');
        if (el) el.remove();          // dimensions of the default card, not this one
      });
    }
    if (o.robots) set('meta[name="robots"]', "content", o.robots);
  }

  /* ---------- chrome ---------- */
  // bare: the home page greets by name in the page itself, so its bar holds
  // only the menu
  function nav(active, bare) {
    var items = [["work.html", "Work"], ["video.html", "Video"], ["profile.html", "Profile"], ["#contact", "Contact"]];
    return '<nav class="nav shell' + (bare ? " nav-bare" : "") + '" aria-label="Primary">' +
      (bare ? "" : '<a class="id" href="index.html">' + esc(S.profile.name) + '<span>' + esc(S.profile.role) + "</span></a>") + "<ul>" +
      '<li class="nav-radio" hidden><button type="button" class="radio-mini"></button></li>' +
      items.map(function (i) {
        var cur = i[0] === active ? ' aria-current="page"' : "";
        return '<li><a href="' + i[0] + '"' + cur + '>' + i[1] + "</a></li>";
      }).join("") + "</ul></nav>";
  }

  function footer() {
    var c = S.profile.contact;
    return '<footer><div class="shell fgrid">' +
      '<div class="fcol">' +
      '<a href="mailto:' + esc(c.email) + '">' + esc(c.email) + "</a>" +
      (c.linkedin ? '<a href="' + esc(c.linkedin) + '" rel="noopener">LinkedIn</a>' : "") +
      (c.instagram ? '<a href="' + esc(c.instagram) + '" rel="noopener">Instagram</a>' : "") +
      '<span class="v">' + esc(c.note) + "</span></div>" +
      "</div></footer>";
  }


  /* ---------- the living thesis ----------
     Two words in the opening line change every few seconds. The heading keeps
     a fixed accessible name, so assistive technology reads one stable sentence
     rather than narrating every swap, and the still version is what ships in
     the HTML for anything that never runs this file. */
  // the headline always turns its line after the comma: "and" starts the second line
  var breakAfterComma = function (t) { return esc(t).replace(/,\s+/, ",<br>"); };
  // tag: h1 on the home page; elsewhere the page has its own h1 and the
  // opening line, in the left third, is set the same but is not a heading
  function thesisHTML(pr, tag) {
    var T = pr.thesisLive;
    tag = tag || "h1";
    if (!T) return "<" + tag + ' class="lede opening">' + breakAfterComma(pr.thesis) + "</" + tag + ">";
    return "<" + tag + ' class="lede opening thesis-live" aria-label="' + esc(pr.thesis) + '">' +
      esc(T.opening) +
      '<span class="swap" data-slot="subject">' + esc(T.subjects[0]) + "</span>" +
      // three lines whatever the size: the subject ends the first
      "<br>" + breakAfterComma(T.middle.replace(/^\s+/, "")) +
      '<span class="swap" data-slot="ending">' + esc(T.endings[0]) + "</span>" +
      esc(T.closing) + "</" + tag + ">";
  }

  function wireThesis() {
    var h = document.querySelector(".thesis-live");
    if (!h) return;
    var T = S.profile.thesisLive;
    var sub = h.querySelector('[data-slot="subject"]');
    var end = h.querySelector('[data-slot="ending"]');
    if (!sub || !end) return;

    // Asked for less motion: the line stays as it was set, at its natural height.
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    var at = { subject: 0, ending: 0 };

    /* The line is set to the width of the paragraph below it, so its depth
       depends on the words in it: ten of the eleven endings set to three or
       four lines, and "take it across the finish line" sets to six. Holding
       the tallest would leave two empty lines under most readings; letting the
       box snap would throw the page around. So the height is measured for the
       words that are about to arrive and moved to on a transition, under the
       cross-fade — the line changes depth as quietly as it changes words. */
    // The measuring copy is a plain div set in the headline's own type — not
    // a clone, which would put a second <h1> on the page.
    var probe = document.createElement("div");
    probe.innerHTML = h.innerHTML;
    probe.setAttribute("aria-hidden", "true");
    var cs = getComputedStyle(h);
    ["fontFamily", "fontSize", "fontWeight", "fontStyle", "fontStretch", "fontFeatureSettings",
     "fontKerning", "lineHeight", "letterSpacing", "wordSpacing", "textTransform", "textWrap",
     "textWrapMode", "textWrapStyle", "hyphens"].forEach(function (k) { if (cs[k]) probe.style[k] = cs[k]; });
    probe.style.position = "absolute"; probe.style.visibility = "hidden";
    probe.style.pointerEvents = "none"; probe.style.left = "0"; probe.style.top = "0";
    probe.style.margin = "0"; probe.style.padding = "0";
    [].forEach.call(probe.querySelectorAll(".swap"), function (e) { e.style.display = "inline-block"; });
    h.parentNode.appendChild(probe);
    var pSub = probe.querySelector('[data-slot="subject"]');
    var pEnd = probe.querySelector('[data-slot="ending"]');

    function heightOf(subjectIndex, endingIndex) {
      probe.style.width = h.getBoundingClientRect().width + "px";
      pSub.textContent = T.subjects[subjectIndex];
      pEnd.textContent = T.endings[endingIndex];
      return Math.ceil(probe.getBoundingClientRect().height);
    }
    function fit() { h.style.minHeight = heightOf(at.subject, at.ending) + "px"; }
    fit();

    var rt;
    on(window, "resize", function () {
      clearTimeout(rt); rt = setTimeout(fit, 180);
    });

    var FADE = 340, STAGGER = 260;
    function pick(n, current) {
      var i = current;
      while (n > 1 && i === current) i = Math.floor(Math.random() * n);
      return i;
    }
    function advance() {
      var next = {
        subject: pick(T.subjects.length, at.subject),
        ending: pick(T.endings.length, at.ending)
      };
      // move to the depth the new words need while the old ones are fading out
      h.style.minHeight = heightOf(next.subject, next.ending) + "px";
      swap(sub, T.subjects[next.subject], 0);
      swap(end, T.endings[next.ending], STAGGER);   // the eye reads left to right
      at = next;
    }
    function swap(el, word, delay) {
      setTimeout(function () {
        el.classList.add("out");
        setTimeout(function () {
          el.textContent = word;
          el.classList.remove("out");
        }, FADE);
      }, delay);
    }

    /* It turns a set number of times and then settles, on the line it opened
       with. Moving text that never stops is hard on anyone trying to read the
       page around it; a few turns make the point. It also holds still while
       the pointer rests on it. turns: 0 in data.js lets it run forever. */
    var turnsLeft = T.turns === 0 ? Infinity : (T.turns || 6);
    var done = false;
    var inner = advance;
    advance = function () {
      turnsLeft -= 1;
      if (turnsLeft <= 0) {
        // the last turn goes home to the opening reading, then stops for good
        h.style.minHeight = heightOf(0, 0) + "px";
        if (at.subject !== 0) swap(sub, T.subjects[0], 0);
        if (at.ending !== 0) swap(end, T.endings[0], STAGGER);
        at = { subject: 0, ending: 0 };
        done = true; stop();
        return;
      }
      inner();
    };

    var timer;
    function start() {
      stop();
      if (done || document.hidden) return;   // finished, or a background tab
      timer = setInterval(advance, T.everyMs || 3000);
    }
    function stop() { if (timer) { clearInterval(timer); timer = null; } }

    on(document, "visibilitychange", function () {
      document.hidden ? stop() : start();
    });
    onEnd(stop);
    h.addEventListener("mouseenter", stop);
    h.addEventListener("mouseleave", start);
    start();
  }

  /* ---------- film facade ----------
     A film shows a still until someone asks for it. YouTube publishes a poster
     at a predictable address; Vimeo's is behind a hashed URL, so those frames
     are saved into assets/ and named in the data. Either way the page holds a
     real frame rather than an empty black box, loads no third-party player
     until it is wanted, and works from disk, where neither service will
     configure a player on an origin-less page. */
  // the play sign: a thin triangle on a small disc of darkened frosted glass
  var PLAY_SIGN = '<svg viewBox="0 0 24 24" aria-hidden="true">' +
    '<path d="M8.6 6.3v11.4c0 .55.6.88 1.06.58l8.7-5.7c.42-.27.42-.89 0-1.16l-8.7-5.7c-.46-.3-1.06.03-1.06.58z"/></svg>';
  function playButton(label) {
    return '<button class="playbtn" type="button" aria-label="' + esc(label) + '">' + PLAY_SIGN + "</button>";
  }

  function filmFacade(v, fallbackTitle) {
    var vimeo = v.provider === "vimeo";
    var name = v.title || fallbackTitle || "Film";
    var watch = vimeo ? "https://vimeo.com/" + encodeURIComponent(v.id)
                      : "https://www.youtube.com/watch?v=" + encodeURIComponent(v.id);
    var poster = v.poster || (vimeo ? "" : "https://i.ytimg.com/vi/" + v.id + "/maxresdefault.jpg");
    // stillZoom: a still with black bars in it (a widescreen film in a 16:9
    // frame) is enlarged just enough to crop them off
    var still = poster
      ? '<img ' + imgSrc(poster, SZ.wide) + ' alt="' + esc(name) + '" loading="lazy"' +
        (v.stillZoom ? ' style="--zoom:' + Number(v.stillZoom) + '"' : "") + ">" : "";

    if (location.protocol === "file:") {
      return '<a class="embed facade" href="' + esc(watch) + '" rel="noopener" target="_blank">' +
        still + '<span class="playbtn" aria-label="Watch on ' + (vimeo ? "Vimeo" : "YouTube") + '">' + PLAY_SIGN + "</span></a>";
    }
    return '<div class="embed facade" data-provider="' + (vimeo ? "vimeo" : "youtube") +
      '" data-id="' + esc(v.id) + '" data-title="' + esc(name) + '"' +
      // end: the second at which a longer YouTube upload stops
      (v.end ? ' data-end="' + Number(v.end) + '"' : "") + ">" + still +
      playButton("Play: " + name) + "</div>";
  }

  /* ---------- radio ----------
     A live stream, so there is nothing to scrub and no length to show: the
     whole control is one word that changes state. The audio element is not
     built until the control is pressed, so the page makes no request to NTS
     unless it is asked to. */
  function radioLine(pr) {
    var R = pr.radio;
    if (!R || !R.url) return "";
    return '<p class="radio"><span class="radio-q">' + esc(R.question || "") + "</span>" +
      '<button class="radio-btn u" type="button" data-state="idle">' +
      "Play " + esc(R.station || "the stream") + "</button>" +
      '<span class="radio-now" hidden></span></p>';
  }

  /* The stream outlives the page: while it plays, links show the next page in
     place of this one (see go below), so the sound runs on. */
  var radio = { audio: null, state: "idle" };
  var radioOn = function () { return !!radio.audio && (radio.state === "playing" || radio.state === "connecting"); };

  function radioLabel(state) {
    radio.state = state;
    var station = (S.profile.radio || {}).station || "the stream";
    var text =
      state === "connecting" ? "Connecting…" :
      state === "playing" ? "Pause " + station :
      state === "error" ? station + " is not answering" :
      "Play " + station;
    var short =
      state === "connecting" ? "Connecting…" :
      state === "playing" ? "Pause" :
      state === "error" ? "Not answering" : "Play";
    document.querySelectorAll(".radio-btn, .radio-mini").forEach(function (b) {
      b.dataset.state = state;
      if (b.classList.contains("radio-mini")) {
        // the bar has less room on a narrow phone: there it shows the short form
        b.innerHTML = '<span class="rfull">' + esc(text) + '</span><span class="rshort">' + esc(short) + "</span>";
        b.setAttribute("aria-label", text);
      } else b.textContent = text;
    });
    // the bar carries the control on every page but the one with the radio on it
    var li = document.querySelector(".nav-radio"), box = document.querySelector(".radio-btn");
    if (li) li.hidden = !radio.audio || !!(box && box.offsetParent);
  }

  function radioToggle() {
    var R = S.profile.radio;
    if (radio.audio && !radio.audio.paused) { radio.audio.pause(); radioLabel("idle"); return; }
    if (!radio.audio) {
      var au = radio.audio = new Audio();
      au.preload = "none";
      au.addEventListener("playing", function () { radioLabel("playing"); });
      au.addEventListener("waiting", function () { radioLabel("connecting"); });
      au.addEventListener("error", function () { radioLabel("error"); radio.audio = null; });
      au.addEventListener("stalled", function () { radioLabel("error"); });
    }
    radioLabel("connecting");
    // a live stream has no position to resume from: ask for it fresh each time
    radio.audio.src = R.url + (R.url.indexOf("?") > -1 ? "&" : "?") + "t=" + Date.now();
    var p = radio.audio.play();
    if (p && p.catch) p.catch(function () { radioLabel("error"); });
  }

  function wireRadio() {
    var R = S.profile.radio;
    if (!R || !R.url) return;
    document.querySelectorAll(".radio-btn, .radio-mini").forEach(function (b) { b.addEventListener("click", radioToggle); });
    radioLabel(radio.state);
    var box = document.querySelector(".radio-btn");
    if (!box || !box.offsetParent) return;      // no box on this page, or not on this screen

    /* What is actually on air, read straight from NTS. It is one small public
       request and it fails quietly: if it does not answer, the line never
       appears and the control behaves exactly as before. Show titles are other
       people's words, so they go in as text, never as markup. */
    var nowEl = document.querySelector(".radio-now");
    var again = null;
    onEnd(function () { clearTimeout(again); });
    function loadListing() {
      if (!R.apiUrl || !nowEl) return;
      fetch(R.apiUrl).then(function (r) {
        if (!r.ok) throw new Error();
        return r.json();
      }).then(function (d) {
        var ch = (d.results || []).filter(function (c) {
          return String(c.channel_name) === String(R.channel || "1");
        })[0];
        var now = ch && ch.now;
        if (!now) return;
        var det = (now.embeds && now.embeds.details) || {};
        var show = det.name || now.broadcast_title;
        if (!show) return;
        try {
          sessionStorage.setItem("nts-now", JSON.stringify({ show: show, loc: det.location_long || "", ends: Date.parse(now.end_timestamp) || 0 }));
        } catch (e) {}
        put(show, det.location_long);
        // look again when this show ends, and not more than once an hour
        var ends = Date.parse(now.end_timestamp);
        if (ends) again = setTimeout(loadListing,
          Math.min(Math.max(ends - Date.now() + 5000, 60000), 3600000));
      }).catch(function () { /* no listing, no line */ });
    }
    // show and place on their own lines
    function put(show, loc) {
        nowEl.textContent = "";
        var a = document.createElement("span");
        a.className = "radio-show";
        a.textContent = show;
        nowEl.appendChild(a);
        if (loc) {
          var b = document.createElement("span");
          b.className = "radio-loc";
          b.textContent = loc;
          nowEl.appendChild(b);
        }
        nowEl.hidden = false;
    }
    // the last reading, while its show is still on air, so the line is there from the start
    try {
      var last = JSON.parse(sessionStorage.getItem("nts-now") || "null");
      if (last && last.show && last.ends > Date.now() && nowEl) put(last.show, last.loc);
    } catch (e) {}
    loadListing();
  }

  /* ---------- the left third ----------
     What the home page opens with, on every page and always the same: the
     greeting, the opening line, the statement and the radio. It holds still
     while each page builds in the two thirds beside it. Away from home the
     greeting is the way back. */
  function hero(isHome) {
    var pr = S.profile, H = pr.home || {};
    var hello = H.greeting ? (isHome ? esc(H.greeting) : '<a href="index.html">' + esc(H.greeting) + "</a>") : "";
    return '<header class="hero">' + (hello ? '<p class="hello">' + hello + "</p>" : "") +
      thesisHTML(pr, isHome ? "h1" : "div") +
      '<p class="sp-statement">' + esc(counted(H.statement)) + "</p>" + radioLine(pr) + "</header>";
  }

  /* ---------- home ---------- */
  function careerBrief(n) {
    return S.career.slice().sort(function (a, b) {
      return endOf(b) - endOf(a) || (parseInt(b.from, 10) || 0) - (parseInt(a.from, 10) || 0);
    }).slice(0, n).map(function (c) {
      var span = (c.from || "") + (c.to ? "–" + c.to : "");
      return '<li><span class="yr">' + esc(span || "") + "</span><div>" +
        '<span class="org">' + esc(c.org) + "</span> " +
        '<span class="rl">' + esc(c.role) + "</span></div></li>";
    }).join("");
  }

  /* ---------- the spread ----------
     Pages that introduce something are set as two halves: who or what it is
     stays in view on the left while the work scrolls past on the right. On a
     narrow screen the halves stack, left first. */
  function spread(left, right, cls, tag) {
    tag = tag || "main";
    var open = tag === "main" ? '<main id="main" class="shell spread ' + cls + '">'
      : '<main id="main"><' + tag + ' class="shell spread ' + cls + '">';
    var close = tag === "main" ? "</main>" : "</" + tag + "></main>";
    return open + '<div class="sp-l"><div class="sp-stick">' + left + "</div></div>" +
      '<div class="sp-r">' + right + "</div>" + close;
  }

  // Home plates are cropped, so a project may nominate a different image for
  // the home page — a key image composed to be fitted rarely survives a crop.
  function homePlate(p) {
    var src = p.homeImage || ((p.images && p.images.length) ? p.images[0] : null);
    return '<a href="' + projectUrl(p.id) + '">' +
      plateFig(src, p.title, "3 / 2", (p.headline || p.title) + (p.year ? ", " + p.year : ""),
        p.byline || p.clientEn || p.client, null, false, p.homeFocus) + "</a>";
  }

  function home() {
    var pr = S.profile, H = pr.home || {};
    var feat = visible().filter(function (p) { return p.home; }).slice(0, 4);
    if (feat.length < 4) feat = feat.concat(visible().filter(function (p) { return !p.home; })).slice(0, 4);
    var recent = visible().slice().sort(function (a, b) {
      return (parseInt(b.year, 10) || 0) - (parseInt(a.year, 10) || 0);
    }).slice(0, 4);

    var left = hero(true);

    var right =
      // in pairs: on a phone each pair shares one screen (see .hwpair)
      '<section class="sp-plates">' + feat.map(function (p, i) {
        var one = slide((i ? "" : "<h2>Highlighted Works</h2>") + homePlate(p), "hw");
        return (i % 2 === 0 ? '<div class="hwpair">' : "") + one +
          (i % 2 === 1 || i === feat.length - 1 ? "</div>" : "");
      }).join("") + "</section>" +

      ((H.results || []).length ? '<section class="slide"><h2>Results</h2><div class="results">' +
        H.results.map(function (r) {
          var inner = '<span class="rf">' + esc(r.figure) + '</span><span class="rt">' + esc(r.text) + "</span>";
          return r.project && byId(r.project)
            ? '<a class="result" href="' + projectUrl(r.project) + '">' + inner + "</a>"
            : '<div class="result">' + inner + "</div>";
        }).join("") + "</div></section>" : "") +

      '<section class="slide"><h2>More Projects</h2><div class="worklist">' + recent.map(workEntry).join("") + "</div></section>" +

      '<section class="slide"><h2>Career Path</h2><ul class="tl brief">' + careerBrief(S.career.length) + "</ul></section>";

    return nav("index.html", true) + spread(left, right, "sp-home") + footer();
  }

  /* ---------- work ---------- */
  function workEntry(p) {
    return '<a class="wentry" data-sectors="' + esc((p.sectors || []).join(" ")) + '"' +
      ' href="' + projectUrl(p.id) + '">' +
      '<span class="wt"><span class="u">' + esc(p.headline || p.title) + "</span>" +
      (p.byline ? '<span class="wb">' + esc(p.byline) + "</span>" : "") + "</span>" +
      '<span class="wd">' + esc(p.premise || "") + "</span>" +
      '<span class="wy">' + esc(p.years || p.year || "") + "</span></a>";
  }

  // On Work each project is a screen of its own: its picture, then what it was.
  function workSlide(p) {
    var src = p.homeImage || ((p.images && p.images.length) ? p.images[0] : null);
    return '<a class="wentry wslide slide" data-sectors="' + esc((p.sectors || []).join(" ")) + '"' +
      ' href="' + projectUrl(p.id) + '">' +
      (src ? plateFig(src, p.title, "3 / 2", "", "", null, false, p.homeFocus) : "") +
      '<span class="wt"><span class="u">' + esc(p.headline || p.title) + "</span>" +
      (p.byline ? '<span class="wb">' + esc(p.byline) + "</span>" : "") + "</span>" +
      '<span class="wd">' + esc(p.premise || "") + "</span>" +
      '<span class="wy">' + esc(p.years || p.year || "") + "</span></a>";
  }

  // The title opens the first project's screen (.wfirst), so no screen holds
  // a title alone; the projects and the record follow.
  function work() {
    var list = visible().slice().sort(function (a, b) {
      return (parseInt(b.year, 10) || 0) - (parseInt(a.year, 10) || 0);
    });
    var left = hero(false);
    var right = '<div class="worklist">' + list.map(function (p, i) {
      return i ? workSlide(p) : '<div class="wfirst"><h1 class="pagehead wtitle">Selected work</h1>' + workSlide(p) + "</div>";
    }).join("") + "</div>" + record();
    return nav("work.html") + spread(left, right, "sp-work") + footer();
  }

  /* ---------- the record ----------
     Everything the selection leaves out, at the foot of the same page. The
     selection is what to look at; this is proof of scale. Separating them onto
     two pages only made the second one easy to miss. */
  function recMeasure(g) { return 160 + g.items.join(", ").length; }
  function recScreens(parts) {
    return parts.map(function (part) {
      return '<div class="slide agroups">' + part.map(function (g) {
        return '<div class="agroup"><h3>' + esc(g.name) + '</h3><div class="alist">' +
          g.items.map(function (i) { return "<span>" + esc(i) + "</span>"; }).join("") + "</div></div>";
      }).join("") + "</div>";
    }).join("");
  }
  function record() {
    // as many categories as fill a screen; on a phone fitRecord() then settles
    // the fewest screens that hold them, so none is left half empty
    var size = window.innerWidth <= 620 ? 1200 : per(900);
    return '<section class="band record" id="archive"><div class="slide">' +
      "<h2>The full record</h2>" +
      '<p class="lede">' + esc(S.archive.note) + "</p>" +
      '<p class="serif-note">Listed as clients of the studio, or as ventures of my own. ' +
      "Individual project credits vary; the selected work is above.</p>" +
      '<div class="filters" style="padding-top:14px"><input id="asearch" type="search" ' +
      'aria-label="Search the record" placeholder="Search clients" class="asearch"></div>' +
      '<p class="rnone" hidden>No client by that name.</p></div>' +
      recScreens(chunk(S.archive.groups, size, recMeasure)) + "</section>";
  }
  /* On a phone: each category is measured as set, then they are shared out,
     in order, over the fewest screens that hold them, as evenly as can be, so
     no screen is left half empty and none runs over. */
  function fitRecord() {
    var rec = document.querySelector(".record");
    if (!rec || window.innerWidth > 620) return;
    var G = S.archive.groups;
    Array.prototype.forEach.call(rec.querySelectorAll(".agroups"), function (el) { el.remove(); });
    rec.insertAdjacentHTML("beforeend", recScreens([G]));
    var one = rec.querySelector(".agroups"), cs = getComputedStyle(one);
    var room = (parseFloat(cs.minHeight) || 0) - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
    var hs = Array.prototype.map.call(one.querySelectorAll(".agroup"), function (g) {
      var c = getComputedStyle(g);
      return g.getBoundingClientRect().height + parseFloat(c.marginTop) + parseFloat(c.marginBottom);
    });
    // best[i]: the best way to set the first i categories (fewest screens, then
    // the lightest fullest screen)
    var best = [{ n: 0, max: 0, from: -1 }];
    for (var i = 1; i <= G.length; i++) {
      var load = 0, pick = null;
      for (var j = i - 1; j >= 0; j--) {
        load += hs[j];
        if (load > room && j < i - 1) break;
        var c2 = { n: best[j].n + 1, max: Math.max(best[j].max, load), from: j };
        if (!pick || c2.n < pick.n || (c2.n === pick.n && c2.max < pick.max)) pick = c2;
      }
      best.push(pick);
    }
    var parts = [];
    for (var k = G.length; k > 0; k = best[k].from) parts.unshift(G.slice(best[k].from, k));
    one.remove();
    rec.insertAdjacentHTML("beforeend", recScreens(parts));
    var as = document.getElementById("asearch");
    if (as && as.value) as.dispatchEvent(new Event("input"));
  }
  function wireRecordFit() {
    if (!document.querySelector(".record")) return;
    fitRecord();
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitRecord);
    var t;
    on(window, "resize", function () { clearTimeout(t); t = setTimeout(fitRecord, 200); });
  }

  /* ---------- a project: the case file ----------
     The left half is the file card: what it is, for whom, my role, and an
     index of the case that follows the reading. The right half is the case in
     order: the work itself, context, approach, the rest of the material, the
     outcome and the credits. */

  // The order a visitor moves through the work: the curated order of data.js.
  function caseSteps(p) {
    var list = visible(), i = list.indexOf(p), n = list.length;
    return { i: i, n: n, prev: list[(i - 1 + n) % n], next: list[(i + 1) % n] };
  }

  // A figure from the home page's results that belongs to this project.
  function caseResult(p) {
    return ((S.profile.home || {}).results || []).filter(function (r) { return r.project === p.id; })[0] || null;
  }

  // Every film and picture of the case: films first, then the pictures, with a
  // single film after the lead picture, then the captioned pictures.
  function caseMedia(p) {
    var m = [];
    (p.videos || []).forEach(function (v) { m.push({ kind: "film", v: v, caption: v.caption || v.title || "" }); });
    var imgs = (p.images || []).map(function (src, i) {
      return { kind: "img", src: src, caption: "", lead: i === 0 && !(p.videos || []).length };
    });
    if (p.video) imgs.splice(Math.min(1, imgs.length), 0, { kind: "yt", id: p.video, caption: "" });
    m = m.concat(imgs);
    (p.gallery || []).forEach(function (g) { m.push({ kind: "img", src: g.src, caption: g.caption || "" }); });
    return m;
  }

  function mediaHTML(p, m, sizes, eager) {
    var cap = m.caption ? '<figcaption class="cap">' + esc(m.caption) + "</figcaption>" : "";
    if (m.kind === "film") return '<figure class="cm cm-film">' + filmFacade(m.v, p.title) + cap + "</figure>";
    if (m.kind === "yt") {
      var poster = p.poster || (p.images && p.images[0]) || ("https://i.ytimg.com/vi/" + m.id + "/maxresdefault.jpg");
      return '<figure class="cm cm-film"><div class="embed facade" data-yt="' + esc(m.id) + '" data-title="' + esc(p.title) + '">' +
        '<img ' + imgSrc(poster, sizes) + ' alt="' + esc(p.title) + '" loading="lazy">' +
        playButton("Play film: " + p.title) + "</div>" + cap + "</figure>";
    }
    // a key image composed on a colour field keeps its field
    var field = m.lead && p.plateBg;
    return '<figure class="cm cm-img' + (field ? " field" : "") + '"' +
      (field ? ' style="--field:' + esc(p.plateBg) + '"' : "") + '>' +
      '<div class="cm-frame"><img ' + imgSrc(m.src, sizes) + ' alt="' + esc(m.caption || p.title) + '"' +
      (eager ? ' fetchpriority="high"' : ' loading="lazy"') + " data-zoom></div>" + cap + "</figure>";
  }

  function caseFacts(p) {
    return '<dl class="cfacts">' +
      (p.byline ? "" : "<dt>Client</dt><dd>" + esc(p.clientEn || p.client) + "</dd>") +
      (p.byline && p.category ? "<dt>Work</dt><dd>" + esc(p.category) + "</dd>" : "") +
      (p.years || p.year ? "<dt>Year</dt><dd>" + esc(p.years || p.year) + "</dd>" : "") +
      "<dt>My role</dt><dd>" + esc(p.role) + "</dd></dl>";
  }

  // The outcome: the home page's figure where there is one, then each result
  // as a sentence of its own.
  // The outcome as screens: the figure with the first results, the rest three to a screen.
  function caseOutcome(p) {
    var outs = (p.outcome || []).filter(real), r = caseResult(p);
    if (!outs.length && !r) return [];
    var fig = r ? '<div class="result cfig"><span class="rf">' + esc(r.figure) + '</span><span class="rt">' + esc(r.text) + "</span></div>" : "";
    var one = function () { return 1; }, groups;
    if ((r ? 2 : 0) + outs.length <= 5) groups = [outs];
    else if (r) groups = [outs.slice(0, 2)].concat(chunk(outs.slice(2), 5, one));
    else groups = chunk(outs, 5, one);
    return groups.map(function (g, j) {
      return (j ? "" : fig) + (g.length ? '<ul class="couts">' + g.map(function (o) { return "<li>" + esc(o) + "</li>"; }).join("") + "</ul>" : "");
    });
  }

  function project() {
    var p = byId(document.body.dataset.project || q("p")) || visible()[0];
    if (!p) return nav("work.html") + '<main class="shell band"><h2>Not found</h2></main>' + footer();
    // The share image and its size are written into this page's head by
    // build.py; setting them again here would only make Google and the link
    // previews disagree.
    meta({
      title: (p.pageTitle || p.title) + " | " + S.profile.name,
      description: p.pageDescription || p.premise || (p.role + ", " + p.client + ", " + p.year + "."),
      url: location.href.split("#")[0].split("?")[0]
    });

    var media = caseMedia(p), films = media.filter(function (m) { return m.kind === "film"; });
    var lead = films.length ? films : media.slice(0, 1);
    var rest = media.slice(lead.length);
    var steps = (p.approach || []).filter(real);
    var secs = [];
    var add = function (id, title, slides) {
      slides = (slides || []).filter(Boolean);
      if (slides.length) secs.push({ id: id, title: title, slides: slides });
    };
    var para = function (t) { return "<p>" + esc(t) + "</p>"; };
    var len = function (t) { return String(t).length; };
    add("c-work", films.length ? (films.length > 1 ? "Films" : "Film") : "Picture",
      lead.map(function (m, i) { return mediaHTML(p, m, SZ.plate, i === 0); }));
    var mine = p.roleDetail ? '<p class="cmine">My role: ' + esc(p.roleDetail) + "</p>" : "";
    // a short context is set large, as a statement, rather than left alone on an empty screen
    var ctx = real(p.context) ? (p.context.length < 220 ? '<p class="cbig">' + esc(p.context) + "</p>" : para(p.context)) : "";
    var together = ctx && mine && p.context.length + p.roleDetail.length < 700;
    add("c-context", "Context", ctx ? [ctx + (together ? mine : "")] : []);
    if (mine && !together) add("c-role", "My role", ['<p class="cmid">' + esc(p.roleDetail) + "</p>"]);
    add("c-approach", "Approach", chunk(steps, per(950), len).map(function (g) { return g.map(para).join(""); }));
    add("c-material", "Material", rest.map(function (m) { return mediaHTML(p, m, SZ.plate); }));
    var credits = (p.credits || []).length ? '<dl class="cfacts ccred">' + p.credits.map(function (c) {
      return "<dt>" + esc(c[0]) + "</dt><dd>" + esc(c[1]) + "</dd>";
    }).join("") + "</dl>" : "";
    // The credits close the last screen of words: the outcome where there is one
    // and it leaves room, otherwise the approach. Only a long list gets a screen.
    var outs = caseOutcome(p), withC = '<div class="cwith"><h3>Credits</h3>' + credits + "</div>";
    var lastOut = outs.length ? (outs[outs.length - 1].match(/<li>/g) || []).length : 0;
    var textSec = secs.filter(function (x) { return /c-(approach|context|role)/.test(x.id); }).pop();
    if (credits && outs.length && lastOut <= 3 && p.credits.length <= 4) { outs[outs.length - 1] += withC; credits = ""; }
    add("c-outcome", "Outcome", outs);
    if (credits && !outs.length && textSec && p.credits.length <= 4) { textSec.slides[textSec.slides.length - 1] += withC; credits = ""; }
    add("c-credits", "Credits", [credits]);

    var s = caseSteps(p);
    // The opening screen of the two thirds: the title across both columns;
    // under it the premise in the first, the facts and the index in the
    // second. The pictures and the case follow, a screen at a time.
    var card =
      '<div class="slide ccover"><div class="cintro">' +
      '<h1 class="display">' + esc(p.headline || p.title) + "</h1>" +
      '<div class="ccard">' +
      '<p class="cby">' + esc(p.byline || p.category) + "</p>" +
      '<p class="premise">' + esc(p.premise) + "</p>" +
      ((p.links || []).length ? '<p class="plinks">' + p.links.map(function (l) {
        return '<a class="go" href="' + esc(l[1]) + '" rel="noopener">' + esc(l[0]) + "</a>";
      }).join("") + "</p>" : "") + "</div>" +
      '<div class="cside">' + caseFacts(p) +
      '<div class="cfoot"><nav class="cindex" aria-label="On this page">' +
      secs.map(function (x, i) {
        return '<a href="#' + x.id + '"' + (i === 0 ? ' aria-current="true"' : "") + ">" + x.title + "</a>";
      }).join("") + "</nav>" +
      // Previous · 3 / 11 · Next — the arrow keys do the same
      '<p class="cstep"><a href="' + projectUrl(s.prev.id) + '" data-case-prev title="Previous project (left arrow key)">Previous</a>' +
      "<span>" + (s.i + 1) + " / " + s.n + "</span>" +
      '<a href="' + projectUrl(s.next.id) + '" data-case-next title="Next project (right arrow key)">Next</a></p></div></div></div></div>';

    var right = card + secs.map(function (x, i) {
      return '<section id="' + x.id + '" class="csec">' + x.slides.map(function (h, j) {
        // a case that opens with words instead of a picture keeps its title
        return slide(((i || x.id !== "c-work") && !j ? "<h2>" + x.title + "</h2>" : "") + h);
      }).join("") + "</section>";
    }).join("");

    return nav("work.html") + spread(hero(false), right, "sp-project case", "article") + footer();
  }

  /* Click a picture to see it large, on paper, as it sits on the page. The
     arrow keys move through the case's pictures; Esc or a click closes. */
  function wireZoom() {
    var all = [].slice.call(document.querySelectorAll("img[data-zoom]"));
    if (!all.length) return;
    var box = document.createElement("div");
    box.className = "zoom"; box.hidden = true;
    box.setAttribute("role", "dialog"); box.setAttribute("aria-modal", "true"); box.setAttribute("aria-label", "Picture");
    box.innerHTML = '<figure><img alt=""><figcaption class="cap"></figcaption></figure>' +
      '<p class="zbar"><button type="button" class="zp">Previous</button><span class="zn"></span>' +
      '<button type="button" class="zx">Next</button><button type="button" class="zc">Close</button></p>';
    document.body.appendChild(box);
    onEnd(function () { box.remove(); document.documentElement.classList.remove("zoomed"); });
    var big = box.querySelector("img"), cap = box.querySelector("figcaption"), num = box.querySelector(".zn");
    var list = [], at = 0, back = null;
    function largest(im) {
      var set = (im.getAttribute("srcset") || "").split(",").map(function (x) { return x.trim().split(" ")[0]; }).filter(Boolean);
      return set.length ? set[set.length - 1] : im.currentSrc || im.src;
    }
    function show(i) {
      at = (i + list.length) % list.length;
      var im = list[at], fig = im.closest("figure"), c = fig && fig.querySelector("figcaption");
      big.src = largest(im); big.alt = im.alt;
      cap.textContent = c ? c.textContent : "";
      num.textContent = (at + 1) + " / " + list.length;
      box.querySelector(".zp").hidden = box.querySelector(".zx").hidden = list.length < 2;
    }
    function open(im) {
      list = all.filter(function (x) { return x.getClientRects().length; });
      if (list.indexOf(im) < 0) list = [im];
      back = document.activeElement;
      show(list.indexOf(im)); box.hidden = false;
      document.documentElement.classList.add("zoomed");
      box.querySelector(".zc").focus();
    }
    function close() {
      box.hidden = true; document.documentElement.classList.remove("zoomed");
      if (back && back.focus) back.focus();
    }
    all.forEach(function (im) { im.addEventListener("click", function () { open(im); }); });
    box.querySelector(".zp").addEventListener("click", function (e) { e.stopPropagation(); show(at - 1); });
    box.querySelector(".zx").addEventListener("click", function (e) { e.stopPropagation(); show(at + 1); });
    box.querySelector(".zc").addEventListener("click", close);
    box.addEventListener("click", function (e) { if (e.target === box || e.target === big.parentNode) close(); });
    on(document, "keydown", function (e) {
      if (box.hidden) return;
      if (e.key === "Escape") { e.preventDefault(); close(); }
      else if (e.key === "ArrowLeft") { e.preventDefault(); show(at - 1); }
      else if (e.key === "ArrowRight") { e.preventDefault(); show(at + 1); }
    });
  }

  function wireCase() {
    // any page with pictures marked to open large gets the viewer
    if (!document.querySelector(".case")) { if (document.querySelector("img[data-zoom]")) wireZoom(); return; }
    wireZoom();

    // the arrow keys move between projects, unless a picture is open or someone is typing
    var nx = document.querySelector("[data-case-next]"), pv = document.querySelector("[data-case-prev]");
    // Previous and Next turn the page sideways (see the head of each page)
    if (nx) on(nx, "click", function () { setTurn("next"); });
    if (pv) on(pv, "click", function () { setTurn("prev"); });
    on(document, "keydown", function (e) {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return;
      if (document.documentElement.classList.contains("zoomed") || document.querySelector("dialog[open]")) return;
      var t = e.target;
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      if (e.key === "ArrowRight" && nx) { setTurn("next"); follow(nx.getAttribute("href")); }
      else if (e.key === "ArrowLeft" && pv) { setTurn("prev"); follow(pv.getAttribute("href")); }
    });

    // the index follows the reading: the section at the reading line is current
    var links = [].slice.call(document.querySelectorAll(".cindex a"));
    if (!links.length || !window.IntersectionObserver) return;
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        if (!e.isIntersecting) return;
        links.forEach(function (a) {
          if (a.getAttribute("href") === "#" + e.target.id) a.setAttribute("aria-current", "true");
          else a.removeAttribute("aria-current");
        });
      });
    }, { rootMargin: "-42% 0px -52% 0px" });
    [].forEach.call(document.querySelectorAll(".csec"), function (sec) { io.observe(sec); });
    onEnd(function () { io.disconnect(); });
  }

  /* ---------- video production ---------- */
  function videoPage() {
    var V = S.video || {};
    var films = (V.films || []).filter(function (f) { return f.visible !== false; });
    var todo = document.body.dataset.todo === "on";

    var head = '<header class="vhead"><h1 class="lede">' + esc(V.title || "Video Production") + "</h1></header>";
    var list = films.map(function (f, i) {
      var meta = [f.client, f.year, f.duration, f.language].filter(Boolean).join(", ");
      var missing = /^TODO/.test(f.description || "");
      return '<article class="vfilm slide' + (i ? "" : " vfirst") + '">' + (i ? "" : head) + filmFacade(f, f.title) +
        '<div class="vmeta"><div>' +
        '<h2 class="vtitle">' + esc(f.title) + "</h2>" +
        '<p class="vclient">' + esc(meta) + "</p></div>" +
        '<div><p class="vdesc' + (missing ? " todo-row" : "") + '">' +
        (missing && todo ? '<span class="todo">needs your line</span> ' : "") +
        esc(f.description || "") + "</p></div>" +
        "</div></article>";
    }).join("");

    return nav("video.html") + spread(hero(false),
      '<section class="band vlist">' + list + "</section>" +
      (V.note && todo ? '<p class="small todo-row" style="margin-top:var(--space-8)">' +
        '<span class="todo">still needed</span> ' + esc(V.note) + "</p>" : ""),
      "sp-video reel") + footer();
  }

  /* ---------- profile ----------
     The same frame as a project. The left card is what a recruiter came for:
     who, what, where, which languages, the CV and the ways to get in touch,
     with an index of the page at its foot. The right half runs the record
     first — career, education, awards — and the person after it. */
  /* Four screens, as drawn: the portrait with about and highlights; career
     and education; how I work and background; the photographs. */
  function profile() {
    var pr = S.profile, c = pr.contact || {};
    var row = function (yr, head, sub) {
      return '<li><span class="yr">' + esc(yr || "") + "</span><div>" +
        '<div class="org">' + esc(head) + "</div>" +
        (sub ? '<div class="rl">' + esc(sub) + "</div>" : "") + "</div></li>";
    };
    var para = function (t) { return "<p>" + esc(t) + "</p>"; };
    var col = function (cls, html) { return '<div class="pcol' + (cls ? " " + cls : "") + '">' + html + "</div>"; };
    var screen = function (id, cls, label, html) {
      return '<section class="slide pscreen ' + cls + '"' + (id ? ' id="' + id + '"' : "") +
        (label ? ' aria-label="' + esc(label) + '"' : "") + ">" + html + "</section>";
    };

    // 1: portrait, about, highlights
    var s1 = screen("", "p1 psplit", pr.name,
      col("pc-photo", pr.portrait ? '<figure class="pp-portrait"><img ' + imgSrc(pr.portrait, SZ.portrait) +
        ' alt="Portrait of ' + esc(pr.name) + '" fetchpriority="high" data-zoom>' +
        (pr.portraitCredit ? '<figcaption class="pp-credit">' + esc(pr.portraitCredit) + "</figcaption>" : "") + "</figure>" : "") +
      col("pc-about",
        '<h1 class="pp-h1"><span class="pp-name">' + esc(pr.name) + ", </span>" + esc(pr.role) + "</h1>" +
        (pr.positioning ? '<p class="pp-about">' + esc(counted(pr.positioning)) + "</p>" : "") +
        ((pr.achievements || []).length ? '<h2 class="pp-sub">Highlights</h2><ul class="pp-list">' +
          pr.achievements.map(function (t) { return "<li>" + handMarks(counted(t)) + "</li>"; }).join("") + "</ul>" : "") +
        '<p class="plinks">' +
        (pr.cv ? '<a class="go" href="' + esc(pr.cv) + '" download>Download CV (PDF)</a>' : "") + "</p>"));

    // 2: career path and education, by name and role only
    var career = S.career.slice().sort(function (a, b) {
      return endOf(b) - endOf(a) || (parseInt(b.from, 10) || 0) - (parseInt(a.from, 10) || 0);
    }).map(function (x) {
      return row((x.from || "") + (x.to ? "–" + x.to : ""), x.org, x.role);
    });
    var edu = (S.education || []).map(function (e) {
      return row(e.year, e.award, e.org + (e.exchange ? ", exchange at " + e.exchange : ""));
    }).join("");
    var s2 = screen("p-career", "p2 psplit", "",
      col("pc-a", "<h2>Career path</h2><ul class=\"tl ptl\">" + career.join("") + "</ul>") +
      col("pc-rest", '<ul class="tl ptl pc-b"></ul>' +
        (edu ? '<div class="pc-c"><h2>Education</h2><ul class="tl ptl">' + edu + "</ul></div>" : "")));

    // 3: how I work and background
    var s3 = screen("p-work", "p3 psplit", "",
      col("", "<h2>How I work</h2>" + (pr.howIWork || []).map(para).join("")) +
      col("", "<h2>Background</h2>" + (pr.background || []).map(para).join("")));

    // 4: the photographs, as one grid across the two thirds and nothing else;
    // the title only names the screen for a screen reader
    var P = pr.photographs;
    var posts = P ? (P.posts || []).slice(0, P.limit || 9) : [];
    var s4 = posts.length ? screen("p-photos", "p4", P.title || "Photographs",
      col("pgrid", posts.map(function (x) {
        x = typeof x === "string" ? { src: x } : x;
        return '<figure class="pg"><img ' + imgSrc(x.src, SZ.plate) + ' alt="' + esc(x.alt || "") + '" loading="lazy" data-zoom></figure>';
      }).join(""))) : "";

    return nav("profile.html") + spread(hero(false), s1 + s2 + s3 + s4, "sp-profile") + footer();
  }

  /* ---------- lens ---------- */
  function lens() {
    var id = q("lens");
    var L = (S.lenses || []).filter(function (l) { return l.id === id; })[0];
    // a mistyped or retired link: point home, and do not advertise the mechanism
    if (!L) return nav("") + '<main id="main" class="shell"><header class="hero">' +
      '<h1 class="lede">There is nothing at this address.</h1><p class="lede lensintro">' +
      'The portfolio is at <a href="index.html">' + esc(location.host || "the home page") + "</a>.</p>" +
      "</header></main>" + footer();
    meta({
      title: S.profile.name + " | " + L.label,
      description: L.intro ? clamp(L.intro, 155) : null,
      url: location.href.split("#")[0],
      robots: "noindex, nofollow"      // a lens is sent to one employer, never published
    });
    var picks = L.projects.map(byId).filter(Boolean);
    return nav("") + spread(hero(false),
      '<header class="lenshead slide">' +
      '<h1 class="display">' + esc(S.profile.name) + "</h1>" +
      '<p class="lede">' + esc(L.intro) + "</p></header>" +
      '<section class="reel">' + picks.map(function (p) { return slide(homePlate(p)); }).join("") + "</section>" +
      (L.showArchive ? '<section class="band slide"><div><p>' +
        esc(S.archive.note) + '</p><a class="go" href="work.html#archive">The full record</a></div></div></section>' : ""),
      "sp-lens") + footer();
  }


  /* When a film ends, its own still comes back in place of the player's end
     screen with other people's videos. Both players report the end by message. */
  function whenEnded(frame, vimeo, done) {
    var over = false;
    function say(m) { if (frame.contentWindow) frame.contentWindow.postMessage(JSON.stringify(m), "*"); }
    function ask() {
      if (vimeo) return say({ method: "addEventListener", value: "ended" });
      say({ event: "listening", id: 1, channel: "widget" });
      say({ event: "command", func: "addEventListener", args: ["onStateChange"], id: 1, channel: "widget" });
    }
    frame.addEventListener("load", ask);
    on(window, "message", function (e) {
      if (over || !frame.contentWindow || e.source !== frame.contentWindow) return;
      var d = e.data;
      if (typeof d === "string") { try { d = JSON.parse(d); } catch (x) { return; } }
      if (!d) return;
      if (d.event === "ready" || d.event === "onReady") ask();
      // Vimeo answers "ended" with its older name for it, "finish"
      if (vimeo ? d.event === "ended" || d.event === "finish"
                : (d.event === "onStateChange" && d.info === 0) || (d.info && d.info.playerState === 0)) {
        over = true; done();
      }
    });
  }

  /* ---------- behaviour ---------- */
  function wire() {
    document.querySelectorAll(".facade").forEach(function (fa) {
      var id = fa.dataset.id || fa.dataset.yt;
      var vimeo = fa.dataset.provider === "vimeo";
      var btn = fa.querySelector(".playbtn");
      if (!btn || !id) return;

      // maxresdefault does not exist for every YouTube upload; hqdefault always does
      var img = fa.querySelector("img");
      if (img) img.addEventListener("error", function () {
        if (img.src.indexOf("maxresdefault") > -1) {
          img.src = "https://i.ytimg.com/vi/" + id + "/hqdefault.jpg";
        } else {
          img.remove();      // no frame to show: leave the plate, not a broken icon
        }
      });

      btn.addEventListener("click", function () {
        // A page opened from disk has no origin, and neither service will
        // configure a player on one. Open the film on its own site instead.
        if (location.protocol === "file:") {
          window.open(vimeo ? "https://vimeo.com/" + id
                            : "https://www.youtube.com/watch?v=" + id, "_blank", "noopener");
          return;
        }
        if (radioOn()) { radio.audio.pause(); radioLabel("idle"); }
        var src = vimeo
          ? "https://player.vimeo.com/video/" + id + "?autoplay=1&badge=0&autopause=0&player_id=0&app_id=58479"
          : "https://www.youtube-nocookie.com/embed/" + id + "?autoplay=1&rel=0&enablejsapi=1&origin=" +
            encodeURIComponent(location.origin) + (fa.dataset.end ? "&end=" + fa.dataset.end : "");
        fa.classList.remove("facade");
        var kept = [].slice.call(fa.childNodes);
        fa.innerHTML = '<iframe src="' + src + '" title="' + (fa.dataset.title || "Film") +
          '" frameborder="0" allow="autoplay; fullscreen; picture-in-picture; encrypted-media" ' +
          'referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe>';
        whenEnded(fa.firstChild, vimeo, function () {
          fa.textContent = "";
          kept.forEach(function (n) { fa.appendChild(n); });
          fa.classList.add("facade");
        });
      });
      // the whole picture starts the film, not only the sign
      fa.addEventListener("click", function (e) {
        if (fa.classList.contains("facade") && !e.target.closest(".playbtn")) btn.click();
      });
    });
    document.querySelectorAll(".plate img, .plateFull img, .gallery img, .photo img").forEach(function (im) {
      im.addEventListener("error", function () {
        var tile = im.closest(".photo");
        if (tile) { tile.remove(); return; }
        var box = im.closest(".plate") || im.closest(".plateFull");
        if (box) box.innerHTML = "";
      });
    });
    var as = document.getElementById("asearch");
    if (as) as.addEventListener("input", function () {
      var v = as.value.trim().toLowerCase();
      var any = 0;
      document.querySelectorAll(".record .agroups").forEach(function (sl) {
        var shown = 0;
        sl.querySelectorAll(".agroup").forEach(function (g) {
          var hits = 0;
          g.querySelectorAll(".alist span").forEach(function (s) {
            var m = !v || s.textContent.toLowerCase().indexOf(v) > -1;
            s.style.display = m ? "" : "none"; if (m) hits++;
          });
          g.style.display = hits ? "" : "none";
          if (hits) shown++;
        });
        sl.style.display = shown ? "" : "none";
        any += shown;
      });
      var none = document.querySelector(".record .rnone");
      if (none) none.hidden = !!any;
    });

  }

  var views = { home: home, work: work, project: project, profile: profile, video: videoPage, lens: lens };
  // build.py calls this to write each page's HTML into its file.
  window.SiteRender = function (view) { return (views[view] || home)() + contactDialog(); };
  /* On a phone the career list is its own screen. If the screen is too short
     to hold all of it, the oldest roles move on to the next screen, the one
     with education; on a screen that holds it, it stays whole. */
  function fitCareer() {
    var a = document.querySelector(".p2 .pc-a"), b = document.querySelector(".p2 .pc-b");
    if (!a || !b || window.innerWidth > 1000) return;
    var list = a.querySelector("ul"), limit = parseFloat(getComputedStyle(a).minHeight) || 0;
    while (b.firstElementChild) list.appendChild(b.firstElementChild);   // start whole
    while (limit && a.getBoundingClientRect().height > limit + 1 && list.children.length > 2) {
      b.insertBefore(list.lastElementChild, b.firstChild);
    }
  }
  /* The home page shows the whole career path when its screen can hold it;
     where it can't (a short phone) it keeps the most recent roles that fit,
     never fewer than four; the profile has the rest. */
  function fitHomeCareer() {
    var list = document.querySelector(".tl.brief"), screen = list && list.closest(".slide");
    if (!screen) return;
    if (!list._all) list._all = Array.prototype.slice.call(list.children);
    list._all.forEach(function (li) { list.appendChild(li); });          // start whole
    var limit = parseFloat(getComputedStyle(screen).minHeight) || 0;
    while (limit && screen.getBoundingClientRect().height > limit + 1 && list.children.length > 4) {
      list.removeChild(list.lastElementChild);
    }
  }
  function wireCareerFit() {
    fitHomeCareer();
    var h = document.querySelector(".tl.brief"), t;
    if (h) {
      if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitHomeCareer);
      on(window, "resize", function () { clearTimeout(t); t = setTimeout(fitHomeCareer, 200); });
    }
    if (!document.querySelector(".p2 .pc-a")) return;
    // measured again once the type has arrived, and when the phone turns
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitCareer);
    var t;
    on(window, "resize", function () { clearTimeout(t); t = setTimeout(fitCareer, 200); });
  }

  function render(y) {
    newLife();
    var v = document.body.dataset.view;
    mount("app", (views[v] || home)() + contactDialog());
    wire();
    wireContact();
    wireThesis();
    wireRadio();
    wireCase();
    fitCareer();
    wireCareerFit();
    wireRecordFit();
    // The page is rendered after the browser has already handled the URL hash,
    // so an anchor arriving with the request has nothing to scroll to yet.
    var target = location.hash.length > 1 && document.getElementById(location.hash.slice(1));
    if (target) target.scrollIntoView({ block: "start", behavior: "instant" });
    else if (y != null) window.scrollTo({ top: y, behavior: "instant" });
  }

  /* While the radio plays, a link on the site does not load a new page: the
     next page's file is read and shown in place of this one, so the stream is
     never cut. With the radio off, links behave as they always have. */
  var shown = location.pathname + location.search;
  var HEAD = ['meta[name="description"]', 'link[rel="canonical"]', 'meta[name="robots"]',
    'meta[property="og:title"]', 'meta[property="og:description"]', 'meta[property="og:url"]',
    'meta[property="og:image"]', 'meta[property="og:image:alt"]',
    'meta[name="twitter:title"]', 'meta[name="twitter:description"]',
    'meta[name="twitter:image"]', 'meta[name="twitter:image:alt"]'];
  function setTurn(d) { try { sessionStorage.setItem("turn", d); } catch (e) {} }
  function go(href, push, y) {
    if (push) history.replaceState({ soft: 1, y: window.scrollY }, "");
    fetch(href).then(function (r) {
      if (!r.ok) throw new Error();
      return r.text();
    }).then(function (html) {
      var doc = new DOMParser().parseFromString(html, "text/html");
      if (!doc.body || !doc.body.dataset.view) throw new Error();
      if ("scrollRestoration" in history) history.scrollRestoration = "manual";
      var from = location.pathname;
      if (push) history.pushState({ soft: 1, y: 0 }, "", href);
      shown = location.pathname + location.search;
      document.title = doc.title;
      HEAD.forEach(function (sel) {
        var a = document.head.querySelector(sel), b = doc.head.querySelector(sel);
        if (a && b) a.replaceWith(b);
        else if (a) a.remove();
        else if (b) document.head.appendChild(b);
      });
      var swap = function () {
        Object.keys(document.body.dataset).forEach(function (k) { delete document.body.dataset[k]; });
        Object.keys(doc.body.dataset).forEach(function (k) { document.body.dataset[k] = doc.body.dataset[k]; });
        render(y || 0);
      };
      // the same page turn as between whole pages: the first third holds, the two thirds move
      var t = null;
      try {
        t = sessionStorage.getItem("turn"); sessionStorage.removeItem("turn");
        sessionStorage.setItem("at", location.pathname);
      } catch (e) {}
      if (!t && window.pageTurn) t = window.pageTurn(from, location.pathname);
      if (!document.startViewTransition || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return swap();
      var c = document.documentElement.classList, k = "vt-" + (t || "up"), done = function () { c.remove(k); };
      c.add(k);
      document.startViewTransition(swap).finished.then(done, done);
    }).catch(function () { location.href = href; });
  }
  function follow(href) {
    var url = new URL(href, location.href);
    if (radioOn() && url.origin === location.origin) go(url.href, true);
    else location.href = href;
  }

  document.addEventListener("DOMContentLoaded", function () {
    document.body.classList.add("js");
    render(null);

    document.addEventListener("click", function (e) {
      if (!radioOn() || e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      var a = e.target.closest && e.target.closest("a[href]");
      if (!a || a.target || a.hasAttribute("download")) return;
      var url = new URL(a.href, location.href);
      if (url.origin !== location.origin || !/(\/|\.html)$/.test(url.pathname)) return;
      if (url.pathname + url.search === shown) return;      // a place on this page
      e.preventDefault();
      go(url.href, true);
    });
    window.addEventListener("popstate", function (e) {
      if (location.pathname + location.search === shown) return;
      go(location.href, false, e.state && e.state.y);
    });
  });
})();
