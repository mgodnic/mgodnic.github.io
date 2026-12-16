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
    var out = [], cur = [], n = 0;
    items.forEach(function (it) {
      var l = measure(it);
      if (cur.length && n + l > size) { out.push(cur); cur = []; n = 0; }
      cur.push(it); n += l;
    });
    if (cur.length) out.push(cur);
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
      '<label class="cconsent"><input name="consent" type="checkbox" required>' +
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
    function close() { form.reset(); if (dlg.close) dlg.close(); else dlg.removeAttribute("open"); }

    function showDone(how) {
      var sent = how === "sent";
      done.querySelector("h2").textContent = sent ? "Sent." : "Thank you.";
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
    // clicking the veil closes it
    dlg.addEventListener("click", function (e) { if (e.target === dlg) close(); });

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
  function nav(active) {
    var items = [["work.html", "Work"], ["video.html", "Video"], ["profile.html", "Profile"], ["#contact", "Contact"]];
    return '<nav class="nav shell" aria-label="Primary">' +
      '<a class="id" href="index.html">' + esc(S.profile.name) + '<span>' + esc(S.profile.role) + '</span></a><ul>' +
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
  function thesisHTML(pr) {
    var T = pr.thesisLive;
    if (!T) return '<h1 class="lede">' + esc(pr.thesis) + "</h1>";
    return '<h1 class="lede thesis-live" aria-label="' + esc(pr.thesis) + '">' +
      esc(T.opening) +
      '<span class="swap" data-slot="subject">' + esc(T.subjects[0]) + "</span>" +
      esc(T.middle) +
      '<span class="swap" data-slot="ending">' + esc(T.endings[0]) + "</span>" +
      esc(T.closing) + "</h1>";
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
    window.addEventListener("resize", function () {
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

    document.addEventListener("visibilitychange", function () {
      document.hidden ? stop() : start();
    });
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
  function filmFacade(v, fallbackTitle) {
    var vimeo = v.provider === "vimeo";
    var name = v.title || fallbackTitle || "Film";
    var watch = vimeo ? "https://vimeo.com/" + encodeURIComponent(v.id)
                      : "https://www.youtube.com/watch?v=" + encodeURIComponent(v.id);
    var poster = v.poster || (vimeo ? "" : "https://i.ytimg.com/vi/" + v.id + "/maxresdefault.jpg");
    var still = poster
      ? '<img ' + imgSrc(poster, SZ.wide) + ' alt="' + esc(name) + '" loading="lazy">' : "";

    if (location.protocol === "file:") {
      return '<a class="embed facade" href="' + esc(watch) + '" rel="noopener" target="_blank">' +
        still + '<span class="playbtn">Watch on ' + (vimeo ? "Vimeo" : "YouTube") + "</span></a>";
    }
    return '<div class="embed facade" data-provider="' + (vimeo ? "vimeo" : "youtube") +
      '" data-id="' + esc(v.id) + '" data-title="' + esc(name) + '">' + still +
      '<button class="playbtn" type="button" aria-label="Play: ' + esc(name) + '">Play</button></div>';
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

  function wireRadio() {
    var btn = document.querySelector(".radio-btn");
    if (!btn) return;
    var R = S.profile.radio;
    var audio = null;
    var station = R.station || "the stream";

    function label(state) {
      btn.dataset.state = state;
      btn.textContent =
        state === "connecting" ? "Connecting…" :
        state === "playing" ? "Pause " + station :
        state === "error" ? station + " is not answering" :
        "Play " + station;
    }

    /* What is actually on air, read straight from NTS. It is one small public
       request and it fails quietly: if it does not answer, the line never
       appears and the control behaves exactly as before. Show titles are other
       people's words, so they go in as text, never as markup. */
    var nowEl = document.querySelector(".radio-now");
    function loadListing() {
      if (!R.apiUrl || !nowEl) return;
      fetch(R.apiUrl).then(function (r) {
        if (!r.ok) throw new Error();
        return r.json();
      }).then(function (d) {
        var ch = (d.results || []).filter(function (c) {
          return String(c.channel_name) === String(R.channel || "1");
        })[0];
        var on = ch && ch.now;
        if (!on) return;
        var det = (on.embeds && on.embeds.details) || {};
        var show = det.name || on.broadcast_title;
        if (!show) return;
        // show and place on their own lines: a mid-dot at the end of a wrapped
        // line reads as a mistake, and show titles are long more often than not
        nowEl.textContent = "";
        var a = document.createElement("span");
        a.className = "radio-show";
        a.textContent = show;
        nowEl.appendChild(a);
        if (det.location_long) {
          var b = document.createElement("span");
          b.className = "radio-loc";
          b.textContent = det.location_long;
          nowEl.appendChild(b);
        }
        nowEl.hidden = false;
        // look again when this show ends, and not more than once an hour
        var ends = Date.parse(on.end_timestamp);
        if (ends) setTimeout(loadListing,
          Math.min(Math.max(ends - Date.now() + 5000, 60000), 3600000));
      }).catch(function () { /* no listing, no line */ });
    }
    loadListing();

    btn.addEventListener("click", function () {
      if (audio && !audio.paused) { audio.pause(); label("idle"); return; }

      if (!audio) {
        audio = new Audio();
        audio.preload = "none";
        audio.addEventListener("playing", function () { label("playing"); });
        audio.addEventListener("waiting", function () { label("connecting"); });
        audio.addEventListener("error", function () { label("error"); audio = null; });
        audio.addEventListener("stalled", function () { label("error"); });
      }
      label("connecting");
      // a live stream has no position to resume from: ask for it fresh each time
      audio.src = R.url + (R.url.indexOf("?") > -1 ? "&" : "?") + "t=" + Date.now();
      var p = audio.play();
      if (p && p.catch) p.catch(function () { label("error"); });
    });
  }

  /* ---------- home ---------- */
  function careerBrief(n) {
    var endOf = function (c) { return parseInt(c.to, 10) || parseInt(c.from, 10) || 0; };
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
    return '<a href="' + projectUrl(p.id) + '" class="rise">' +
      plateFig(src, p.title, "3 / 2", (p.headline || p.title) + (p.year ? ", " + p.year : ""),
        p.byline || p.clientEn || p.client, p.plateBg, p.fit === "contain", p.homeFocus) + "</a>";
  }

  function home() {
    var pr = S.profile, H = pr.home || {};
    var feat = visible().filter(function (p) { return p.home; }).slice(0, 4);
    if (feat.length < 4) feat = feat.concat(visible().filter(function (p) { return !p.home; })).slice(0, 4);
    var recent = visible().slice().sort(function (a, b) {
      return (parseInt(b.year, 10) || 0) - (parseInt(a.year, 10) || 0);
    }).slice(0, 4);

    var aside = '<div class="aside">' +
      "<span>" + esc(pr.role) + "</span>" +
      "<span>" + esc(pr.contact.note) + "</span>" +
      '<span class="gap">' + esc((H.capabilities || []).map(function (c) { return c.title; }).join(", ")) +
      ": brand systems, campaigns, film, production</span></div>";

    var left = '<header class="hero">' + thesisHTML(pr) +
      '<p class="sp-statement">' + esc(H.statement || "") + "</p>" +
      aside + radioLine(pr) + "</header>";

    var right =
      '<section class="sp-plates">' + feat.map(function (p, i) {
        return slide((i ? "" : "<h2>Highlighted Works</h2>") + homePlate(p));
      }).join("") + "</section>" +

      ((H.results || []).length ? '<section class="slide"><h2>Results</h2><div class="results">' +
        H.results.map(function (r) {
          var inner = '<span class="rf">' + esc(r.figure) + '</span><span class="rt">' + esc(r.text) + "</span>";
          return r.project && byId(r.project)
            ? '<a class="result rise" href="' + projectUrl(r.project) + '">' + inner + "</a>"
            : '<div class="result rise">' + inner + "</div>";
        }).join("") + "</div></section>" : "") +

      '<section class="slide"><h2>More Projects</h2><div class="worklist">' + recent.map(workEntry).join("") + "</div></section>" +

      '<section class="slide"><h2>Career Path</h2><ul class="tl brief">' + careerBrief(4) + "</ul>" +
      '<span class="go-wrap"><a class="go" href="profile.html">Full profile</a></span></section>' +

      ((H.clientGroups || []).length ? '<section class="sp-clients">' +
        (function (gs) {
          var half = Math.ceil(gs.length / 2);
          return [gs.slice(0, half), gs.slice(half)].filter(function (x) { return x.length; }).map(function (part, j, all) {
            return slide((j ? "" : "<h2>Clients by industry</h2>") + part.map(function (g) {
              return '<div class="agroup"><h3>' + esc(g.sector) + '</h3><div class="alist">' +
                g.names.map(function (c) { return "<span>" + esc(c) + "</span>"; }).join("") + "</div></div>";
            }).join("") +
            (j === all.length - 1 ? '<span class="go-wrap"><a class="go" href="work.html#archive">The full record</a></span>' : ""));
          }).join("");
        })(H.clientGroups) + "</section>"
      : (H.clients || []).length ? '<section><h2>Selected clients</h2>' +
        '<div class="clientline">' + H.clients.map(function (c) { return "<span>" + esc(c) + "</span>"; }).join("") + "</div>" +
        '<span class="go-wrap"><a class="go" href="work.html#archive">The full record</a></span></section>' : "");

    return nav("index.html") + spread(left, right, "sp-home") + footer();
  }

  /* ---------- work ---------- */
  function facets(list) {
    var set = {};
    list.forEach(function (p) { (p.sectors || []).forEach(function (s) { set[s] = 1; }); });
    return Object.keys(set).sort();
  }

  function workEntry(p) {
    return '<a class="wentry rise" data-sectors="' + esc((p.sectors || []).join(" ")) + '"' +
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
      (src ? plateFig(src, p.title, "3 / 2", "", "", p.plateBg, p.fit === "contain", p.homeFocus) : "") +
      '<span class="wt"><span class="u">' + esc(p.headline || p.title) + "</span>" +
      (p.byline ? '<span class="wb">' + esc(p.byline) + "</span>" : "") + "</span>" +
      '<span class="wd">' + esc(p.premise || "") + "</span>" +
      '<span class="wy">' + esc(p.years || p.year || "") + "</span></a>";
  }

  // The filters stay on the left with the title; the list and the record scroll.
  function work() {
    var list = visible().slice().sort(function (a, b) {
      return (parseInt(b.year, 10) || 0) - (parseInt(a.year, 10) || 0);
    });
    var left = '<h1 class="pagehead">Selected work</h1>' +
      '<div class="filters vert" role="group" aria-label="Filter by sector">' +
      '<button aria-pressed="true" data-f="all">All</button>' +
      facets(list).map(function (f) { return '<button aria-pressed="false" data-f="' + esc(f) + '">' + esc(f) + "</button>"; }).join("") +
      "</div>";
    var right = '<div class="worklist">' + list.map(workSlide).join("") + "</div>" + record();
    return nav("work.html") + spread(left, right, "sp-work") + footer();
  }

  /* ---------- the record ----------
     Everything the selection leaves out, at the foot of the same page. The
     selection is what to look at; this is proof of scale. Separating them onto
     two pages only made the second one easy to miss. */
  function record() {
    var parts = chunk(S.archive.groups, 900, function (g) { return 160 + g.items.join(" · ").length; });
    return '<section class="band record" id="archive"><div class="slide">' +
      "<h2>The full record</h2>" +
      '<p class="lede">' + esc(S.archive.note) + "</p>" +
      '<p class="serif-note">Listed as clients of the studio, or as ventures of my own. ' +
      "Individual project credits vary; the selected work is above.</p>" +
      '<div class="filters" style="padding-top:14px"><input id="asearch" type="search" ' +
      'aria-label="Search the record" placeholder="Search clients" class="asearch"></div>' +
      '<p class="rnone" hidden>No client by that name.</p></div>' +
      parts.map(function (part) {
        return '<div class="slide agroups">' + part.map(function (g) {
          return '<div class="agroup"><h3>' + esc(g.name) + '</h3><div class="alist">' +
            g.items.map(function (i) { return "<span>" + esc(i) + "</span>"; }).join("") + "</div></div>";
        }).join("") + "</div>";
      }).join("") + "</section>";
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
    (p.videos || []).forEach(function (v) { m.push({ kind: "film", v: v, caption: v.title || "" }); });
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
        '<button class="playbtn" type="button" aria-label="Play film: ' + esc(p.title) + '">Play film</button></div>' + cap + "</figure>";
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
      "<dt>Client</dt><dd>" + esc(p.clientEn || p.client) +
      (p.clientNote ? '<span class="cn">' + esc(p.clientNote) + "</span>" : "") + "</dd>" +
      (p.byline && p.category ? "<dt>Work</dt><dd>" + esc(p.category) + "</dd>" : "") +
      (p.titleOriginal ? "<dt>Known as</dt><dd>" + esc(p.titleOriginal) + "</dd>" : "") +
      (p.years || p.year ? "<dt>Year</dt><dd>" + esc(p.years || p.year) + "</dd>" : "") +
      "<dt>My role</dt><dd>" + esc(p.role) +
      (p.roleDetail ? '<span class="cn">' + esc(p.roleDetail) + "</span>" : "") + "</dd></dl>";
  }

  // The outcome: the home page's figure where there is one, then each result
  // as a sentence of its own.
  // The outcome as screens: the figure with the first results, the rest three to a screen.
  function caseOutcome(p) {
    var outs = (p.outcome || []).filter(real), r = caseResult(p);
    if (!outs.length && !r) return [];
    var fig = r ? '<div class="result cfig"><span class="rf">' + esc(r.figure) + '</span><span class="rt">' + esc(r.text) + "</span></div>" : "";
    var groups = [];
    for (var i = 0, n = r ? 2 : 3; i < outs.length; i += n, n = 3) groups.push(outs.slice(i, i + n));
    if (!groups.length) groups.push([]);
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
      title: (p.pageTitle || p.title) + " · " + S.profile.name,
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
    add("c-context", "Context", real(p.context) ? [para(p.context)] : []);
    add("c-approach", "Approach", chunk(steps, 650, len).map(function (g) { return g.map(para).join(""); }));
    add("c-material", "Material", rest.map(function (m) { return mediaHTML(p, m, SZ.plate); }));
    add("c-outcome", "Outcome", caseOutcome(p));
    add("c-credits", "Credits", [(p.credits || []).length ? '<dl class="cfacts ccred">' + p.credits.map(function (c) {
      return "<dt>" + esc(c[0]) + "</dt><dd>" + esc(c[1]) + "</dd>";
    }).join("") + "</dl>" : ""]);

    var s = caseSteps(p);
    var left =
      '<div class="ccard">' +
      '<p class="eyebrow">' + esc(p.byline || p.category) + "</p>" +
      '<h1 class="display">' + esc(p.headline || p.title) + "</h1>" +
      '<p class="premise">' + esc(p.premise) + "</p>" + caseFacts(p) +
      ((p.links || []).length ? '<p class="plinks">' + p.links.map(function (l) {
        return '<a class="go" href="' + esc(l[1]) + '" rel="noopener">' + esc(l[0]) + "</a>";
      }).join("") + "</p>" : "") + "</div>" +
      '<div class="cfoot"><nav class="cindex" aria-label="On this page">' +
      secs.map(function (x, i) {
        return '<a href="#' + x.id + '"' + (i === 0 ? ' aria-current="true"' : "") + ">" + x.title + "</a>";
      }).join("") + "</nav>" +
      // Previous · 3 / 11 · Next — the arrow keys do the same
      '<p class="cstep"><a href="' + projectUrl(s.prev.id) + '" data-case-prev title="Previous project (left arrow key)">Previous</a>' +
      "<span>" + (s.i + 1) + " / " + s.n + "</span>" +
      '<a href="' + projectUrl(s.next.id) + '" data-case-next title="Next project (right arrow key)">Next</a></p></div>';

    var right = secs.map(function (x, i) {
      return '<section id="' + x.id + '" class="csec">' + x.slides.map(function (h, j) {
        return slide((i && !j ? "<h2>" + x.title + "</h2>" : "") + h);
      }).join("") + "</section>";
    }).join("");

    return nav("work.html") + spread(left, right, "sp-project case", "article") + footer();
  }

  /* Click a picture to see it large, on paper, as it sits on the page. ← → move
     through the case's pictures; Esc or a click closes. */
  function wireZoom() {
    var all = [].slice.call(document.querySelectorAll("img[data-zoom]"));
    if (!all.length) return;
    var box = document.createElement("div");
    box.className = "zoom"; box.hidden = true;
    box.setAttribute("role", "dialog"); box.setAttribute("aria-modal", "true"); box.setAttribute("aria-label", "Picture");
    box.innerHTML = '<figure><img alt=""><figcaption class="cap"></figcaption></figure>' +
      '<p class="zbar"><button type="button" class="zp">← Previous</button><span class="zn"></span>' +
      '<button type="button" class="zx">Next →</button><button type="button" class="zc">Close</button></p>';
    document.body.appendChild(box);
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
    document.addEventListener("keydown", function (e) {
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

    // ← → move between projects, unless a picture is open or someone is typing
    var nx = document.querySelector("[data-case-next]"), pv = document.querySelector("[data-case-prev]");
    document.addEventListener("keydown", function (e) {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return;
      if (document.documentElement.classList.contains("zoomed") || document.querySelector("dialog[open]")) return;
      var t = e.target;
      if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      if (e.key === "ArrowRight" && nx) location.href = nx.getAttribute("href");
      else if (e.key === "ArrowLeft" && pv) location.href = pv.getAttribute("href");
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
  }

  /* ---------- video production ---------- */
  function videoPage() {
    var V = S.video || {};
    var films = (V.films || []).filter(function (f) { return f.visible !== false; });
    var todo = document.body.dataset.todo === "on";

    var head = '<header class="vhead"><h1 class="lede">' + esc(V.title || "Video Production") + "</h1>" +
      (V.intro ? '<p class="lede vintro">' + esc(V.intro) + "</p>" : "") + "</header>";
    var list = films.map(function (f, i) {
      var meta = [f.client, f.year, f.duration, f.language].filter(Boolean).join(" · ");
      var missing = /^TODO/.test(f.description || "");
      return '<article class="vfilm slide' + (i ? "" : " vfirst") + '">' + (i ? "" : head) + filmFacade(f, f.title) +
        '<div class="vmeta"><div>' +
        '<h2 class="vtitle">' + esc(f.title) + "</h2>" +
        (f.titleOriginal ? '<p class="vorig">' + esc(f.titleOriginal) + "</p>" : "") +
        '<p class="vclient">' + esc(meta) + "</p></div>" +
        '<div><p class="vdesc' + (missing ? " todo-row" : "") + '">' +
        (missing && todo ? '<span class="todo">needs your line</span> ' : "") +
        esc(f.description || "") + "</p></div>" +
        "</div></article>";
    }).join("");

    return nav("video.html") + '<main id="main" class="shell reel">' +
      '<section class="band vlist">' + list + "</section>" +
      (V.note && todo ? '<p class="small todo-row" style="margin-top:var(--space-8)">' +
        '<span class="todo">still needed</span> ' + esc(V.note) + "</p>" : "") +
      "</main>" + footer();
  }

  /* ---------- profile: three directions to choose from ----------
     Reached only as profile.html?layout=a|b|c — never linked, never indexed.
     When one is chosen it becomes profile() and these go. Every word comes from
     data.js; only the arrangement differs. */
  function pfParts() {
    var pr = S.profile, c = pr.contact || {};
    var endOf = function (x) { return parseInt(x.to, 10) || parseInt(x.from, 10) || 0; };
    // a paragraph's first sentence, and the rest of it
    var first = function (t) {
      var m = String(t || "").match(/^(.+?[.!?])\s+([\s\S]+)$/);
      return m ? [m[1], m[2]] : [String(t || ""), ""];
    };
    var row = function (yr, head, sub, note) {
      return '<li><span class="yr">' + esc(yr || "") + "</span><div>" +
        '<div class="org">' + esc(head) + "</div>" +
        (sub ? '<div class="rl">' + esc(sub) + "</div>" : "") +
        (note ? '<div class="nt">' + esc(note) + "</div>" : "") + "</div></li>";
    };
    var career = S.career.slice().sort(function (a, b) {
      return endOf(b) - endOf(a) || (parseInt(b.from, 10) || 0) - (parseInt(a.from, 10) || 0);
    });
    var photos = (((pr.photographs || {}).posts) || []).map(function (x) { return typeof x === "string" ? { src: x, alt: "" } : x; });
    var langs = (pr.languages || []).map(function (l) {
      return esc(l.name) + (l.level ? " (" + esc(l.level.toLowerCase()) + ")" : "");
    }).join(", ");
    var links = '<p class="pf-links">' +
      (pr.cv ? '<a class="go" href="' + esc(pr.cv) + '" download>Download CV (PDF)</a>' : "") +
      '<a class="go" href="#contact">Get in touch</a>' +
      (c.linkedin ? '<a class="go" href="' + esc(c.linkedin) + '" rel="noopener">LinkedIn</a>' : "") + "</p>";
    var cv = function () {
      return '<div class="pf-cv"><div class="pf-cv-main"><h3>Career</h3><ul class="tl">' +
        career.map(function (x) {
          return row((x.from || "") + (x.to ? "–" + x.to : ""), x.org, x.role + (x.place ? " · " + x.place : ""), x.note);
        }).join("") + "</ul></div>" +
        '<div class="pf-cv-side"><h3>Education</h3><ul class="tl">' +
        (S.education || []).map(function (e) { return row(e.year, e.award, e.org, e.note); }).join("") + "</ul>" +
        ((S.recognition || []).length ? "<h3>Awards</h3><ul class=\"tl\">" +
          S.recognition.map(function (r) { return row(r.year, r.what, r.forWhat); }).join("") + "</ul>" : "") +
        (langs ? "<h3>Languages</h3><p>" + langs + "</p>" : "") +
        "<h3>Contact</h3>" + links + "</div></div>";
    };
    var fig = function (src, alt, sizes, cls, caption) {
      if (!src) return "";
      return '<figure class="pf-fig ' + (cls || "") + '"><img ' + imgSrc(src, sizes) + ' alt="' + esc(alt || "") +
        '" loading="lazy" data-zoom>' + (caption ? '<figcaption class="cap">' + esc(caption) + "</figcaption>" : "") + "</figure>";
    };
    var paras = function (list) { return (list || []).map(function (t) { return "<p>" + esc(t) + "</p>"; }).join(""); };
    return { pr: pr, c: c, m: pr.method || {}, first: first, photos: photos, langs: langs, links: links, cv: cv, fig: fig, paras: paras };
  }

  /* A · Catalogue — an artist's monograph: the name set as a title, a statement
     beside the portrait, the text as an essay, the photographs as plates, and
     the CV at the back in columns. */
  function profileA() {
    var P = pfParts(), pr = P.pr, m = P.m;
    return '<main id="main" class="pf pa">' +
      '<header class="shell pa-open"><h1 class="pa-name">' + esc(pr.name) + "</h1>" +
      '<p class="pa-role">' + [pr.role, pr.based, P.c.note].filter(Boolean).map(esc).join(" · ") + "</p></header>" +
      '<section class="shell pa-lead">' +
      P.fig(pr.portrait, "Portrait of " + pr.name, "(max-width: 900px) 100vw, 45vw", "pa-portrait") +
      '<div class="pa-statement"><p class="pa-pos">' + esc(pr.positioning) + "</p>" +
      (pr.now ? '<p class="pa-now">' + esc(pr.now) + "</p>" : "") + P.links + "</div></section>" +
      '<section class="shell pa-essay"><h2 class="pf-h">About</h2><div class="pa-text">' +
      P.paras(pr.intro) + P.paras(pr.origin) + "</div></section>" +
      '<section class="shell pa-platewrap"><h2 class="pf-h">' + esc((pr.photographs || {}).title || "Photographs") + "</h2>" +
      '<div class="pa-plates">' + P.photos.map(function (x, i) {
        return P.fig(x.src, x.alt, "(max-width: 760px) 100vw, 55vw", "pa-p" + (i % 6 + 1), x.alt);
      }).join("") + "</div></section>" +
      '<section class="shell pa-notes"><div><h2 class="pf-h">How I work</h2>' +
      (m.fast ? "<p><strong>Fast at.</strong> " + esc(m.fast) + "</p>" : "") +
      (m.slow ? "<p><strong>No patience for.</strong> " + esc(m.slow) + (m.wants ? " What I want instead: " + esc(m.wants).toLowerCase() : "") + "</p>" : "") +
      (m.best ? "<p><strong>The best part.</strong> " + esc(m.best) + "</p>" : "") +
      (pr.leading ? "<p><strong>Leading.</strong> " + esc(pr.leading) + "</p>" : "") + "</div>" +
      '<div><h2 class="pf-h">Outside work</h2><ul class="pa-list">' +
      (pr.taste || []).map(function (t) { return "<li>" + esc(t) + "</li>"; }).join("") + "</ul></div></section>" +
      '<section class="shell pa-cvwrap"><h2 class="pa-big">CV</h2>' + P.cv() + "</section></main>";
  }

  /* B · Studio wall — the photographs and the words pinned up together, a
     picture and a thought to each row, never in the same place twice. The CV
     sits under the wall. */
  function profileB() {
    var P = pfParts(), pr = P.pr, m = P.m, it = [];
    var pic = function (x, alt) { if (x) it.push(P.fig(x.src || x, alt || x.alt, "(max-width: 760px) 100vw, 45vw", "pb-it pb-img")); };
    var txt = function (label, html, big) {
      it.push('<div class="pb-it pb-txt' + (big ? " pb-big" : "") + '">' +
        (label ? '<p class="pf-h">' + esc(label) + "</p>" : "") + html + "</div>");
    };
    var o = pr.origin || [], ph = P.photos;
    pic(pr.portrait, "Portrait of " + pr.name);
    txt("", "<p>" + esc(o[2]) + "</p>", true);
    pic(ph[0]); txt("Background", "<p>" + esc((pr.intro || [])[0]) + "</p>");
    pic(ph[1]); txt("Fast at", "<p>" + esc(m.fast) + "</p>");
    pic(ph[2]); txt("Where I'm from", "<p>" + esc(o[0]) + "</p>");
    pic(ph[3]); txt("No patience for", "<p>" + esc(m.slow) + (m.wants ? " What I want instead: " + esc(m.wants).toLowerCase() : "") + "</p>");
    pic(ph[4]); txt("Looking at", '<ul class="pb-list">' + (pr.taste || []).map(function (t) { return "<li>" + esc(t) + "</li>"; }).join("") + "</ul>");
    pic(ph[5]); txt("", "<p>" + esc(o[1]) + "</p>");
    pic(ph[6]); txt("The best part", "<p>" + esc(m.best) + "</p>", true);
    pic(ph[7]); txt("How I work", "<p>" + esc((pr.intro || [])[1]) + "</p>");
    pic(ph[8]); txt("Leading", "<p>" + esc(pr.leading) + "</p>");
    return '<main id="main" class="pf pb">' +
      '<header class="shell pb-head"><div><p class="pf-h">' + esc(pr.role) + '</p><h1 class="pb-name">' + esc(pr.name) + "</h1></div>" +
      '<div class="pb-intro"><p class="pb-pos">' + esc(pr.positioning) + "</p>" +
      (pr.now ? '<p class="pb-now">' + esc(pr.now) + "</p>" : "") + P.links + "</div></header>" +
      '<section class="shell pb-wall">' + it.join("") + "</section>" +
      '<section class="shell pb-cvwrap"><h2 class="pb-cvh">Curriculum</h2>' + P.cv() + "</section></main>";
  }

  /* C · Posters — the page as a run of typographic posters, one idea to a
     screen: a sentence set huge, the rest of the thought small beside it, a
     photograph placed against it. Then the photographs together, then the CV. */
  function profileC() {
    var P = pfParts(), pr = P.pr, m = P.m, ph = P.photos, f = P.first, intro = pr.intro || [], o = pr.origin || [];
    var poster = function (cls, big, small, pic, label) {
      return '<section class="pc-poster slide ' + cls + '"><div class="shell pc-in">' +
        (label ? '<p class="pf-h pc-label">' + esc(label) + "</p>" : "") +
        '<p class="pc-big">' + esc(big) + "</p>" +
        (small ? '<div class="pc-small">' + small + "</div>" : "") +
        (pic ? P.fig(pic.src, pic.alt, "(max-width: 760px) 100vw, 34vw", "pc-pic") : "") + "</div></section>";
    };
    var lines = function (label, items) {
      return '<section class="pc-poster slide pc-lines"><div class="shell pc-in"><p class="pf-h pc-label">' + esc(label) + "</p>" +
        '<ul class="pc-list">' + items.map(function (t) {
          var s = f(t); return '<li><span class="pc-l">' + esc(s[0]) + "</span>" + (s[1] ? '<span class="pc-r">' + esc(s[1]) + "</span>" : "") + "</li>";
        }).join("") + "</ul></div></section>";
    };
    var i0 = f(intro[0]), i1 = f(intro[1]), o0 = f(o[0]), o2 = f(o[2]);
    return '<main id="main" class="pf pc">' +
      '<section class="pc-poster slide pc-title"><div class="shell pc-in"><h1 class="pc-name">' + esc(pr.name) + "</h1>" +
      '<div class="pc-meta"><p class="pc-role">' + esc(pr.role) + "</p>" +
      '<p class="pc-pos">' + esc(pr.positioning) + "</p>" + P.links + "</div>" +
      P.fig(pr.portrait, "Portrait of " + pr.name, "(max-width: 760px) 100vw, 26vw", "pc-portrait") + "</div></section>" +
      poster("pc-a", i0[0], "<p>" + esc(i0[1]) + "</p>", ph[1]) +
      poster("pc-b", i1[0], "<p>" + esc(i1[1]) + "</p>", ph[4]) +
      poster("pc-c", o0[0], "<p>" + esc(o0[1]) + "</p><p>" + esc(o[1]) + "</p>", ph[7], "Where I'm from") +
      poster("pc-d", o2[0], "<p>" + esc(o2[1]) + "</p>", ph[0]) +
      lines("How I work", [
        "Fast at " + String(m.fast || "").charAt(0).toLowerCase() + String(m.fast || "").slice(1),
        m.slow + (m.wants ? " What I want instead: " + m.wants.toLowerCase() : ""),
        m.best, pr.leading].filter(Boolean)) +
      lines("Outside work", pr.taste || []) +
      '<section class="pc-poster slide pc-photos"><div class="shell"><p class="pf-h pc-label">' + esc((pr.photographs || {}).title || "Photographs") + "</p>" +
      '<div class="pc-grid">' + ph.map(function (x) { return P.fig(x.src, x.alt, "(max-width: 760px) 100vw, 33vw", "pc-ph"); }).join("") + "</div></div></section>" +
      '<section class="shell pc-cvwrap slide"><p class="pf-h pc-label">Curriculum</p>' + P.cv() + "</section></main>";
  }

  // the switch between the directions, bottom right, above the footer
  function profileOption(lay) {
    meta({ title: "Profile · " + S.profile.name, robots: "noindex, nofollow" });
    var opts = [["a", "A · Catalogue"], ["b", "B · Studio wall"], ["c", "C · Posters"], ["", "Current"]];
    var body = { a: profileA, b: profileB, c: profileC }[lay]();
    return nav("profile.html") + body +
      '<nav class="pf-switch" aria-label="Profile options"><span>Profile options</span>' +
      opts.map(function (o) {
        return '<a href="profile.html' + (o[0] ? "?layout=" + o[0] : "") + '"' + (o[0] === lay ? ' aria-current="page"' : "") + ">" + o[1] + "</a>";
      }).join("") + "</nav>" + footer();
  }

  /* ---------- profile ----------
     The same frame as a project. The left card is what a recruiter came for:
     who, what, where, which languages, the CV and the ways to get in touch,
     with an index of the page at its foot. The right half runs the record
     first — career, education, awards — and the person after it. */
  function profile() {
    var lay = q("layout");
    if (lay === "a" || lay === "b" || lay === "c") return profileOption(lay);
    var pr = S.profile, c = pr.contact || {};
    var endOf = function (x) { return parseInt(x.to, 10) || parseInt(x.from, 10) || 0; };
    var row = function (yr, head, sub, note) {
      return '<li><span class="yr">' + esc(yr || "") + "</span><div>" +
        '<div class="org">' + esc(head) + "</div>" +
        (sub ? '<div class="rl">' + esc(sub) + "</div>" : "") +
        (note ? '<div class="nt">' + esc(note) + "</div>" : "") + "</div></li>";
    };
    var list = function (rows) { return rows.length ? '<ul class="tl">' + rows.join("") + "</ul>" : ""; };

    var secs = [];
    var add = function (id, title, slides) {
      slides = (slides || []).filter(Boolean);
      if (slides.length) secs.push({ id: id, title: title, slides: slides });
    };
    var para = function (t) { return "<p>" + esc(t) + "</p>"; };
    var len = function (t) { return String(t).length; };
    var careerRows = S.career.slice().sort(function (a, b) {
      return endOf(b) - endOf(a) || (parseInt(b.from, 10) || 0) - (parseInt(a.from, 10) || 0);
    });
    var langs = (pr.languages || []).map(function (l) {
      return esc(l.name) + (l.level ? " (" + esc(l.level.toLowerCase()) + ")" : "");
    }).join(", ");
    add("p-about", "About", [(pr.intro || []).map(para).join("") +
      '<dl class="cfacts">' +
      (pr.now ? "<dt>Now</dt><dd>" + esc(pr.now) + "</dd>" : "") +
      (pr.based ? "<dt>Based</dt><dd>" + esc(pr.based) + (c.note ? '<span class="cn">' + esc(c.note) + "</span>" : "") + "</dd>" : "") +
      (langs ? "<dt>Languages</dt><dd>" + langs + "</dd>" : "") + "</dl>"]);
    add("p-career", "Career", chunk(careerRows, 420, function (x) { return 120 + len(x.note || ""); }).map(function (g) {
      return list(g.map(function (x) {
        return row((x.from || "") + (x.to ? "–" + x.to : ""), x.org, x.role + (x.place ? " · " + x.place : ""), x.note);
      }));
    }));
    add("p-education", "Education", [list((S.education || []).map(function (e) { return row(e.year, e.award, e.org, e.note); }))]);
    add("p-awards", "Awards", [list((S.recognition || []).map(function (r) { return row(r.year, r.what, r.forWhat); }))]);
    var m = pr.method || {};
    add("p-method", "How I work", [
      (m.fast ? "<p><strong>Fast at.</strong> " + esc(m.fast) + "</p>" : "") +
      (m.slow ? "<p><strong>No patience for.</strong> " + esc(m.slow) +
        (m.wants ? " What I want instead: " + esc(m.wants).toLowerCase() : "") + "</p>" : "") +
      (m.best ? "<p><strong>The best part.</strong> " + esc(m.best) + "</p>" : ""),
      pr.leading ? "<p><strong>Leading.</strong> " + esc(pr.leading) + "</p>" : ""]);
    add("p-background", "Background", chunk(pr.origin || [], 700, len).map(function (g) { return g.map(para).join(""); })
      .concat((pr.taste || []).length ? ["<h3>Outside work</h3><ul class=\"plain\">" +
        pr.taste.map(function (t) { return "<li>" + esc(t) + "</li>"; }).join("") + "</ul>"] : []));
    var P = pr.photographs;
    add("p-photos", (P && P.title) || "Photographs", P ? (P.posts || []).slice(0, P.limit || 9).map(function (x) {
      x = typeof x === "string" ? { src: x } : x;
      return '<figure class="cm cm-img"><div class="cm-frame"><img ' + imgSrc(x.src, SZ.plate) + ' alt="' + esc(x.alt || "") +
        '" loading="lazy" data-zoom></div></figure>';
    }) : []);
    var photoNote = P && P.note ? '<p class="small">' + esc(P.note) + "</p>" : "";

    // The first screen, as drawn: the portrait on the left; on the right the
    // positioning, then the title and field of work, then achievements and skills.
    var hero = '<section class="slide phero" aria-label="' + esc(pr.name) + '">' +
      '<div class="pp-a">' +
      (pr.portrait ? '<figure class="pp-portrait"><img ' + imgSrc(pr.portrait, SZ.portrait) +
        ' alt="Portrait of ' + esc(pr.name) + '" fetchpriority="high" data-zoom></figure>' : "") +
      '<div class="pp-title"><h1 class="pp-h1"><span class="pp-name">' + esc(pr.name) + ", </span>" + esc(pr.role) + "</h1>" +
      (pr.field ? '<p class="pp-field">' + esc(pr.field) + "</p>" : "") +
      '<p class="plinks">' +
      (pr.cv ? '<a class="go" href="' + esc(pr.cv) + '" download>Download CV (PDF)</a>' : "") +
      '<a class="go" href="#contact">Get in touch</a>' +
      (c.linkedin ? '<a class="go" href="' + esc(c.linkedin) + '" rel="noopener">LinkedIn</a>' : "") + "</p></div></div>" +
      '<div class="pp-b">' +
      (pr.positioning ? '<p class="pp-intro">' + esc(pr.positioning) + "</p>" : "") +
      '<div class="pp-ach">' +
      ((pr.achievements || []).length ? '<h2 class="pp-label">Achievements</h2><ul class="pp-list">' +
        pr.achievements.map(function (t) { return "<li>" + esc(t) + "</li>"; }).join("") + "</ul>" : "") +
      ((pr.skills || []).length ? '<h2 class="pp-label">Skills</h2><p class="pp-skills">' +
        pr.skills.map(function (t) { return "<span>" + esc(t) + "</span>"; }).join("") + "</p>" : "") +
      "</div></div></section>";

    var rest = secs.map(function (x) {
      return '<section id="' + x.id + '">' + x.slides.map(function (h, j) {
        return '<div class="slide pslide"><div class="ps-l"><h2>' + esc(x.title) + "</h2>" +
          (x.id === "p-photos" && !j ? photoNote : "") + '</div><div class="ps-r">' + h + "</div></div>";
      }).join("") + "</section>";
    }).join("");

    return nav("profile.html") + '<main id="main" class="shell sp-profile">' + hero + rest + "</main>" + footer();
  }

  /* ---------- lens ---------- */
  function lens() {
    var id = q("lens");
    var L = (S.lenses || []).filter(function (l) { return l.id === id; })[0];
    // a mistyped or retired link: point home, and do not advertise the mechanism
    if (!L) return nav("") + '<main id="main" class="shell"><header class="hero">' +
      '<h1 class="lede">Nothing here.</h1><p class="lede lensintro">' +
      'The portfolio is at <a href="index.html">' + esc(location.host || "the home page") + "</a>.</p>" +
      "</header></main>" + footer();
    meta({
      title: S.profile.name + " · " + L.label,
      description: L.intro ? clamp(L.intro, 155) : null,
      url: location.href.split("#")[0],
      robots: "noindex, nofollow"      // a lens is sent to one employer, never published
    });
    var picks = L.projects.map(byId).filter(Boolean);
    return nav("") + '<main id="main" class="shell">' +
      '<header class="hero lenshead slide">' +
      '<h1 class="display" style="font-size:clamp(34px,6vw,72px)">' + esc(S.profile.name) + "</h1>" +
      '<p class="role">' + esc(S.profile.role) + "</p>" +
      '<p class="lede">' + esc(L.intro) + "</p></header>" +
      '<section class="reel">' + picks.map(function (p) { return slide(homePlate(p)); }).join("") + "</section>" +
      (L.showArchive ? '<section class="band slide"><div class="cols"><p class="eyebrow">Scale</p><div><p>' +
        esc(S.archive.note) + '</p><a class="go" href="work.html#archive">The full record</a></div></div></section>' : "") +
      "</main>" + footer();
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
        var src = vimeo
          ? "https://player.vimeo.com/video/" + id + "?autoplay=1&badge=0&autopause=0&player_id=0&app_id=58479"
          : "https://www.youtube-nocookie.com/embed/" + id + "?autoplay=1&rel=0";
        fa.classList.remove("facade");
        fa.innerHTML = '<iframe src="' + src + '" title="' + (fa.dataset.title || "Film") +
          '" frameborder="0" allow="autoplay; fullscreen; picture-in-picture; encrypted-media" ' +
          'referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe>';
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
    var fbtns = document.querySelectorAll(".filters button[data-f]");
    fbtns.forEach(function (btn) {
    btn.addEventListener("click", function () {
        var f = btn.dataset.f;
        fbtns.forEach(function (o) { o.setAttribute("aria-pressed", o === btn ? "true" : "false"); });
        document.querySelectorAll(".wentry").forEach(function (it) {
          var hit = f === "all" || (it.dataset.sectors || "").split(" ").indexOf(f) > -1;
          it.style.display = hit ? "" : "none";
        });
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

    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches && "IntersectionObserver" in window) {
      var io = new IntersectionObserver(function (es) {
        es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } });
      }, { rootMargin: "0px 0px -8% 0px" });
      document.querySelectorAll(".rise").forEach(function (el) { io.observe(el); });
    } else {
      document.querySelectorAll(".rise").forEach(function (el) { el.classList.add("in"); });
    }
  }

  var views = { home: home, work: work, project: project, profile: profile, video: videoPage, lens: lens };
  // build.py calls this to write each page's HTML into its file.
  window.SiteRender = function (view) { return (views[view] || home)() + contactDialog(); };
  document.addEventListener("DOMContentLoaded", function () {
    document.body.classList.add("js");
    var v = document.body.dataset.view;
    mount("app", (views[v] || home)() + contactDialog());
    wire();
    wireContact();
    wireThesis();
    wireRadio();
    wireCase();
    // The page is rendered after the browser has already handled the URL hash,
    // so an anchor arriving with the request has nothing to scroll to yet.
    if (location.hash.length > 1) {
      var target = document.getElementById(location.hash.slice(1));
      if (target) target.scrollIntoView({ block: "start" });
    }
  });
})();
