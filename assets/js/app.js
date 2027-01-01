/* ==========================================================
   His Friends Vocal Group — app features
   Install button, "What's new", app notifications, email sign-up.
   Settings (oneSignalAppId, newsSignup) are in data.js.
   ========================================================== */
(function () {
  "use strict";
  if (window.HF_PREVIEW || !window.HF) return;
  const { icon, t } = HF, LANGS = ["en", "de", "fr", "it"];
  const base = new URL("./", document.baseURI), isLocal = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
  const appId = SITE.oneSignalAppId || "", hasPush = !!appId || isLocal;
  const hasNews = !!(SITE.newsSignup && SITE.formEndpoint), hasEmail = hasNews || isLocal;
  const ios = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const inApp = () => navigator.standalone === true || matchMedia("(display-mode: standalone)").matches;
  const store = {
    get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  };
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
  const pick = (o) => { const l = [HF.lang(), "en", "de", "fr", "it"].find((x) => o && o[x]); return l ? o[l] : ""; };
  const safeLink = (u) => (/^(https:\/\/|[\w-]+\.html(#[\w-]+)?$)/i.test(u || "") ? u : "");
  const day = (iso) => new Date(iso).toLocaleDateString(HF.locale(), { day: "numeric", month: "long", year: "numeric" });

  /* ---------- Offline copy ---------- */
  if ("serviceWorker" in navigator && window.isSecureContext) navigator.serviceWorker.register(new URL("sw.js", base)).catch(() => {});

  /* ---------- What's new ---------- */
  let updates = ((store.get("hf-updates") || {}).list) || [];
  // Announcements: NEWS in data.js, plus messages sent from the Google Sheet. Newest first.
  const announcements = () => [...(window.NEWS || []).filter((n) => n.id).map((n) => ({ ...n, id: "n:" + n.id, date: n.date ? n.date + "T12:00:00" : "" })), ...updates]
    .sort((a, b) => String(b.date).localeCompare(String(a.date)))
    .map((u) => ({ id: u.id, tag: u.date ? day(u.date) : "", title: pick(u.title), text: pick(u.text), link: safeLink(u.link) }));
  const items = () => [
    ...announcements(),
    ...HF.upcoming().map((c) => ({ id: "c:" + c.date + c.venue, tag: t("app.concert"), title: pick(c.title), text: `${day(c.date + "T12:00:00")} · ${c.time}\n${c.venue}`, link: "news.html" }))
  ];
  const unseen = () => { const seen = store.get("hf-seen") || []; return items().filter((i) => !seen.includes(i.id)).map((i) => i.id); };
  async function loadUpdates(wanted) {
    if (!hasNews) return;
    const old = store.get("hf-updates");
    if (old && Date.now() - old.at < 600000 && (!wanted || /^[cn]:/.test(wanted) || updates.some((u) => u.id === wanted))) return;
    try {
      const j = await (await fetch(SITE.formEndpoint + "?updates=1")).json();
      if (!Array.isArray(j.updates)) return;
      updates = j.updates; store.set("hf-updates", { at: Date.now(), list: updates });
    } catch (e) { /* offline: keep the saved list */ }
  }
  function fillList(box, list, fresh) {
    box.replaceChildren(...list.map((i) => {
      const a = el("article", "wn-item"); a.dataset.id = i.id;
      const tags = el("p", "wn-tags"); tags.append(el("span", "tag", i.tag));
      if (fresh.includes(i.id)) tags.append(el("span", "tag wn-new", t("app.new")));
      a.append(tags, el("h3", "", i.title), el("p", "wn-text", i.text));
      if (i.link) { const l = el("a", "", t("news.more")); l.href = i.link; if (/^https/.test(i.link)) { l.target = "_blank"; l.rel = "noopener"; } a.append(l); }
      return a;
    }));
    if (!list.length) box.append(el("p", "wn-text", t("app.nothing")));
  }
  function paintPage() {
    document.querySelectorAll("[data-updates]").forEach((box) => { const list = announcements(); box.replaceChildren(); if (list.length) fillList(box, list, []); });
    const n = unseen().length; bell.classList.toggle("has-new", n > 0);
    bell.setAttribute("aria-label", t("app.whatsnew") + (n ? ` (${n})` : ""));
  }

  /* ---------- Bell + window ---------- */
  const bell = el("button", "bell"); bell.type = "button"; bell.innerHTML = icon("bell");
  const dlg = el("dialog", "app-dlg"); dlg.setAttribute("aria-labelledby", "app-dlg-title");
  let fresh = [], focusId = "", welcome = 0, plan = [], thanks = null, getting = false;   // welcome: 1 = name and email, 2 = notifications, 0 = What's new
  const head = (title) => `<div class="app-dlg__head"><h2 id="app-dlg-title" tabindex="-1">${title}</h2>
        <button type="button" class="app-dlg__close" data-close aria-label="${t("app.close")}">${icon("close")}</button></div>`;
  const memberForm = () => `<form data-member novalidate>
            <div class="field"><label for="m-name">${t("app.name")}</label><input id="m-name" name="name" autocomplete="name" maxlength="80" required aria-describedby="m-name-e"><span class="err" id="m-name-e">${t("form.invalid")}</span></div>
            <div class="field"><label for="m-email">${t("form.email")}</label><input id="m-email" name="email" type="email" autocomplete="email" maxlength="160" required aria-describedby="m-email-e"><span class="err" id="m-email-e">${t("form.invalid")}</span></div>
            <input class="hp" name="_honey" tabindex="-1" autocomplete="off" aria-hidden="true">
            <small>${t("app.privacy")}</small>
            <button type="submit" class="btn btn-dark">${t("app.signup")}</button>
          </form>
          <p class="form-status" role="status" data-member-status></p>`;
  const row = (ic, title, text, rest) => `<div class="stay-row">${icon(ic)}<div><strong>${title}</strong><p>${text}</p>${rest}</div></div>`;
  const pushRow = () => row("bell", t("app.push"), t("app.push.p"), `<button type="button" class="btn btn-outline" data-push></button>
          <p class="form-status" role="status" data-push-status></p>`);

  /* First opening of the installed app: 1. name and email, 2. notifications */
  const steps = () => [hasEmail && !store.get("hf-member") && 1, hasPush && pushWorks() && Notification.permission !== "denied" && !pushOn() && 2].filter(Boolean);
  function paintWelcome() {
    if (thanks) return paintThanks();
    const all = plan, last = welcome === all[all.length - 1];
    dlg.innerHTML = head(t("app.welcome")) + `
      <section class="hello">
        ${all.length > 1 ? `<p class="hello-step">${t("app.step").replace("{n}", all.indexOf(welcome) + 1).replace("{all}", all.length)}</p>` : ""}
        ${welcome === 1 ? `<h3>${t("app.hello.email")}</h3><p>${t("app.email.p")}</p>${memberForm()}`
          : `<h3>${t("app.hello.push")}</h3><p>${t("app.push.p")}</p><button type="button" class="btn btn-dark" data-push></button>
             <p class="form-status" role="status" data-push-status></p>`}
        <button type="button" class="hello-skip" data-next>${t("app.skip")}</button>
      </section>`;
    dlg.querySelector("[data-next]").dataset.done = t(last ? "app.done" : "app.next");
    paintPush();
  }
  /* After signing up: a screen of its own. Name and address are put in as plain text, never as HTML. */
  function paintThanks() {
    dlg.innerHTML = head("") + `
      <section class="hello hello--thanks">
        <span class="hello-icon">${icon("mail")}</span>
        <h3>${t("app.thanks")}</h3>
        <p>${t("app.thanks.sent")}<br><strong data-to></strong></p>
        <p>${t("app.thanks.p")}</p>
        <button type="button" class="btn btn-dark" data-next>${t(plan[plan.length - 1] === 1 ? "app.done" : "app.next")}</button>
        <button type="button" class="hello-skip" data-retry>${t("app.thanks.wrong")}</button>
        <small>${t("app.thanks.already")}</small>
      </section>`;
    dlg.querySelector("h2").textContent = t("app.thanks.title").replace("{name}", () => thanks.name);
    dlg.querySelector("[data-to]").textContent = thanks.email;
  }
  function showTop() { paintDialog(); dlg.scrollTop = 0; dlg.querySelector("h2").focus({ preventScroll: true }); }
  /* A step is finished: "Not now" becomes "Continue" or "Done" */
  function stepDone() {
    const n = welcome && dlg.querySelector("[data-next]"); if (!n) return;
    n.textContent = n.dataset.done; n.className = "btn btn-dark hello-next"; n.focus();
  }
  function nextStep() {
    thanks = null; welcome = plan[plan.indexOf(welcome) + 1] || 0;
    if (!welcome) { store.set("hf-hello", true); paintMode(); fresh = unseen(); store.set("hf-seen", items().map((i) => i.id)); paintPage(); }
    showTop();
  }

  /* "Get the app": one button where the browser can install by itself, otherwise only the steps
     for this browser. Steps for other devices are behind a link. */
  const DEVICES = { ios: "iPhone / iPad", android: "Android", mac: "Mac", windows: "Windows" };
  const ua = navigator.userAgent, own = ios ? "ios" : /Android/i.test(ua) ? "android" : /Mac/i.test(ua) ? "mac" : "windows";
  const isSafari = /Version\/[\d.]+.*Safari\//.test(ua) && !/Chrome|CriOS|FxiOS|EdgiOS|Android/.test(ua), isChrome = /Chrome\/|CriOS/.test(ua) && !/; wv\)|SamsungBrowser/.test(ua);
  let device = "";
  const STEPS = (d) => [1, 2, 3, 4].map((n) => `${d}.${n}`);
  function ownSteps() {
    if (own === "mac" && isChrome) return ["windows.2", "windows.3", "mac.open"];
    const right = own === "ios" || own === "mac" ? isSafari : isChrome;   // already in the right browser: no need to say so
    return STEPS(own).slice(right ? 1 : 0);
  }
  const svg = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
  const SIGN = {   // what the button looks like on that device
    "ios.2": svg('<path d="M12 15V3M8 7l4-4 4 4"/><path d="M7 11H5v10h14V11h-2"/>'),
    "ios.3": svg('<rect x="4" y="4" width="16" height="16" rx="4"/><path d="M12 8v8M8 12h8"/>'),
    "android.2": svg('<path d="M12 5h.01M12 12h.01M12 19h.01" stroke-width="3.4"/>'),
    "windows.2": svg('<path d="M12 4H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-2M8 21h8M17 3v7M14 7.5l3 3 3-3"/>')
  };
  const stepList = (keys) => `<ol class="get-steps">${keys.map((k) => `<li><span>${t("app." + k)}</span>${SIGN[k] || ""}</li>`).join("")}</ol>`;
  const more = (key, title, body, open) => `<details class="stay-more" data-more="${key}"${open.includes(key) ? " open" : ""}><summary>${title}</summary>${body}</details>`;
  function paintGet() {
    const open = [...dlg.querySelectorAll("[data-more][open]")].map((d) => d.dataset.more), others = Object.keys(DEVICES).filter((d) => d !== own);
    if (!device) device = others[0];
    dlg.innerHTML = head(t("app.card.title")) + `
      <section class="get">
        ${installed() ? `<p class="stay-ok" role="status">${t("app.installed")}</p>`
          : prompt ? `<p>${t("app.get.quick")}</p><button type="button" class="btn btn-dark" data-install>${t("app.install.now")}</button>
            ${more("own", t("app.get.trouble"), stepList(ownSteps()), open)}`
          : `<p>${t("app.get.choose")}</p><div data-steps>${stepList(ownSteps())}</div>`}
        ${installed() ? "" : more("other", t("app.get.other"), `<div class="get-tabs">${others.map((d) => `<button type="button" data-device="${d}">${DEVICES[d]}</button>`).join("")}</div><div data-other aria-live="polite"></div>`, open)}
        ${hasEmail ? more("mail", t("app.noapp"), `<p>${t("app.email.p")}</p>${memberForm()}`, open) : ""}
      </section>`;
    paintOther();
  }
  function paintOther() {
    const box = dlg.querySelector("[data-other]"); if (!box) return;
    dlg.querySelectorAll("[data-device]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.device === device)));
    box.innerHTML = stepList(STEPS(device)) + (device === "mac" ? `<p class="get-note">${t("app.mac.note")}</p>` : "");
  }

  function paintDialog() {
    if (welcome) return paintWelcome();
    if (getting) return paintGet();
    // On the website: only the app, with email for people who do not want it. In the app: the settings.
    const mail = inApp() && !store.get("hf-member")
      ? row("mail", t("app.email"), t("app.email.p"), memberForm())
      : `<details class="stay-more"><summary>${t(inApp() ? "app.email.again" : "app.noapp")}</summary><p>${t("app.email.p")}</p>${memberForm()}</details>`;
    dlg.innerHTML = head(t("app.whatsnew")) + `
      <div class="wn-list" data-list></div>
      <section class="stay" id="stay"${inApp() && !hasPush && !hasEmail ? " hidden" : ""}>
        <h3>${t("app.stay")}</h3>
        ${inApp() ? "" : installed() ? row("phoneapp", t("app.get"), t("app.installed"), "") : row("phoneapp", t("app.get"), t("app.get.p"), `<button type="button" class="btn btn-dark" data-get-app>${t("app.install")}</button>`)}
        ${hasPush && (inApp() || pushOn()) ? pushRow() : ""}
        ${hasEmail ? mail : ""}
      </section>`;
    fillList(dlg.querySelector("[data-list]"), items(), fresh);
    paintPush();
  }
  function showItem() {
    const n = focusId && [...dlg.querySelectorAll(".wn-item")].find((x) => x.dataset.id === focusId);
    if (n) { n.classList.add("is-target"); n.scrollIntoView({ block: "start" }); }
  }
  function openDialog(part) {
    if (document.querySelector("dialog[open]") && !dlg.open) return;
    if (part === "welcome") {
      plan = steps(); if (!plan.length) return openDialog("stay");
      welcome = plan[0]; paintDialog();
      if (!dlg.open) dlg.showModal();
      return dlg.querySelector("h2").focus({ preventScroll: true });
    }
    getting = part === "get";
    if (getting) { device = ""; if (!dlg.open) dlg.showModal(); return showTop(); }
    fresh = unseen(); paintDialog();
    if (!dlg.open) dlg.showModal();
    dlg.querySelector("h2").focus({ preventScroll: true });
    if (part) dlg.querySelector("#stay").scrollIntoView({ block: "start" }); else showItem();
    store.set("hf-seen", items().map((i) => i.id)); paintPage();
  }
  const say = (sel, key, ok) => { const s = dlg.querySelector(sel); if (!s) return; s.textContent = key ? t(key) : ""; s.className = "form-status" + (key ? (ok ? " ok" : " bad") : ""); };

  dlg.addEventListener("click", (e) => {
    if (e.target === dlg || e.target.closest("[data-close]")) return dlg.close();
    if (e.target.closest("[data-install]")) install();
    if (e.target.closest("[data-get-app]")) openDialog("get");
    const d = e.target.closest("[data-device]"); if (d) { device = d.dataset.device; paintOther(); }
    if (e.target.closest("[data-push]")) togglePush();
    if (e.target.closest("[data-next]")) nextStep();
    if (e.target.closest("[data-retry]")) {
      const was = thanks; thanks = null; store.set("hf-member", false); showTop();
      dlg.querySelector("#m-name").value = was.name; const m = dlg.querySelector("#m-email"); m.value = was.email; m.focus();
    }
  });
  dlg.addEventListener("close", () => { // Closed on the thank-you screen (to read the email): the question about notifications comes at the next opening
    if (welcome) { if (!thanks || plan[plan.length - 1] === 1) store.set("hf-hello", true); welcome = 0; thanks = null; } getting = false; paintMode(); });

  /* ---------- Install ---------- */
  let prompt = null;
  // This event only comes while the app is not installed, so it also tells us when somebody removed it
  addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); prompt = e; if (!inApp()) store.set("hf-installed", false); paintMode(); if (getting && !dlg.contains(document.activeElement?.closest("form"))) paintGet(); });
  addEventListener("appinstalled", () => {
    prompt = null; store.set("hf-installed", true); paintMode();
    if (dlg.open && !inApp()) paintDialog();
  });
  const getApp = () => openDialog(inApp() ? "welcome" : "get");
  // Only where the browser can install by itself (Chrome, Edge, Samsung Internet); everybody else follows the steps
  async function install() { if (prompt) { const p = prompt; prompt = null; await p.prompt(); if (getting) paintGet(); } }

  /* What to offer: "offer" the app, nothing once it is "installed", and inside the app
     the set-up as long as something is still "todo", then nothing ("done"). See style.css. */
  const installed = () => inApp() || store.get("hf-installed") === true;
  function paintMode() {
    if (inApp()) store.set("hf-installed", true);
    const mode = inApp() ? (steps().length ? "todo" : "done") : installed() ? "installed" : "offer";
    document.documentElement.dataset.app = mode;
    if (mode !== "offer") hideInvite();
  }
  function start() {
    paintMode();
    if (!focusId && inApp() && steps().length && !store.get("hf-hello")) { if (dlg.open) dlg.close(); openDialog("welcome"); return true; }
  }
  // Right after installing, Chrome turns the open page into the app window without loading it again
  const standalone = matchMedia("(display-mode: standalone)");
  if (standalone.addEventListener) standalone.addEventListener("change", () => { focusId = ""; if (!start() && dlg.open) paintDialog(); });

  /* ---------- Invitation at the bottom of the home page ---------- */
  let invite = null;
  function hideInvite() { if (invite) { invite.remove(); invite = null; } }
  function showInvite() {
    const card = document.querySelector("[data-app-card]"), later = store.get("hf-later") || 0;
    if (!card || document.documentElement.dataset.app !== "offer" || Date.now() - later < 14 * 864e5) return;
    invite = el("aside", "app-invite"); invite.setAttribute("aria-labelledby", "app-invite-title");
    invite.innerHTML = `<img src="assets/img/app/icon-192.png" alt="" width="56" height="56">
      <div><h2 id="app-invite-title" data-i18n="app.card.title">${t("app.card.title")}</h2><p data-i18n="app.card.p">${t("app.card.p")}</p></div>
      <div class="app-invite__btns"><button type="button" class="btn btn-primary" data-get data-i18n="app.install">${t("app.install")}</button>
        <button type="button" class="app-invite__later" data-later data-i18n="app.skip">${t("app.skip")}</button></div>`;
    invite.addEventListener("click", (e) => {
      if (e.target.closest("[data-get]")) { hideInvite(); getApp(); }
      if (e.target.closest("[data-later]")) { store.set("hf-later", Date.now()); hideInvite(); }
    });
    document.body.append(invite);
    // The same offer is in the page below: do not show both at once
    if ("IntersectionObserver" in window) {
      const o = new IntersectionObserver((x) => { if (!invite) return o.disconnect(); invite.classList.toggle("is-away", x[0].isIntersecting); });
      o.observe(card);
    }
  }

  /* ---------- App notifications (OneSignal is only loaded for people who turn them on) ---------- */
  const pushWorks = () => "Notification" in window && "PushManager" in window && "serviceWorker" in navigator;
  const pushOn = () => store.get("hf-push") === true && pushWorks() && Notification.permission === "granted";
  let sdk = null;
  function loadPush() {
    return sdk || (sdk = new Promise((ok, no) => {
      (window.OneSignalDeferred = window.OneSignalDeferred || []).push(async (OneSignal) => {
        try {
          const dir = new URL("push/", base).pathname;
          await OneSignal.init({ appId, serviceWorkerPath: dir.slice(1) + "OneSignalSDKWorker.js", serviceWorkerParam: { scope: dir }, welcomeNotification: { disable: true } });
          ok(OneSignal);
        } catch (e) { no(e); }
      });
      const s = el("script"); s.src = "https://cdn.onesignal.com/sdks/web/v16/OneSignalSDK.page.js"; s.onerror = no; document.head.append(s);
    }).catch((e) => { sdk = null; throw e; }));
  }
  function paintPush() {
    const b = dlg.querySelector("[data-push]"); if (b) b.textContent = t(pushOn() ? "app.push.off" : "app.push.on");
  }
  async function togglePush() {
    const b = dlg.querySelector("[data-push]"); say("[data-push-status]");
    if (ios && !inApp()) return say("[data-push-status]", "app.push.ios");
    if (!pushWorks()) return say("[data-push-status]", "app.push.no");
    if (!appId || isLocal) { say("[data-push-status]", "app.preview", true); return stepDone(); }
    b.disabled = true;
    try {
      if (pushOn()) {
        await (await loadPush()).User.PushSubscription.optOut();
        store.set("hf-push", false); say("[data-push-status]", "app.push.isoff", true);
      } else {
        // Ask straight away: iPhones only allow the question directly after a tap
        if (await Notification.requestPermission() !== "granted") return say("[data-push-status]", "app.push.denied");
        const O = await loadPush(), sub = O.User.PushSubscription;
        await O.User.setLanguage(HF.lang());
        await sub.optIn();
        for (let i = 0; i < 30 && !(sub.id && sub.token && sub.optedIn); i++) await new Promise((r) => setTimeout(r, 500));
        if (!(sub.id && sub.token && sub.optedIn)) throw new Error("no subscription");
        store.set("hf-push", true); say("[data-push-status]", "app.push.ison", true); stepDone(); paintMode();
      }
    } catch (e) { console.warn("notifications", e); say("[data-push-status]", "app.push.error"); }
    finally { b.disabled = false; paintPush(); }
  }

  /* ---------- Email sign-up ---------- */
  dlg.addEventListener("submit", async (e) => {
    const f = e.target.closest("[data-member]"); if (!f) return;
    e.preventDefault(); say("[data-member-status]");
    const bad = [...f.querySelectorAll("input[required]")].filter((i) => {
      const ok = i.checkValidity() && i.value.trim() !== "";
      i.closest(".field").classList.toggle("invalid", !ok); i.setAttribute("aria-invalid", String(!ok)); return !ok;
    });
    if (bad.length) return bad[0].focus();
    if (!hasNews) return say("[data-member-status]", "app.preview", true);
    const b = f.querySelector("button"); b.disabled = true; b.textContent = t("form.sending");
    try {
      const data = new URLSearchParams(new FormData(f)); data.set("action", "subscribe"); data.set("lang", HF.lang());
      const j = await (await fetch(SITE.formEndpoint, { method: "POST", body: data })).json();
      if (!j.success) throw new Error(j.message);
      store.set("hf-member", true); paintMode();
      if (welcome) { thanks = { name: data.get("name").trim(), email: data.get("email").trim() }; return showTop(); }
      f.hidden = true; say("[data-member-status]", "app.email.check", true);
    } catch (err) { say("[data-member-status]", "app.email.error"); }
    finally { b.disabled = false; b.textContent = t("app.signup"); }
  });

  /* ---------- Start ---------- */
  document.addEventListener("DOMContentLoaded", async () => {
    document.querySelector(".lang").before(bell); document.body.append(dlg);
    bell.addEventListener("click", () => openDialog());
    document.querySelectorAll("[data-app-open]").forEach((b) => b.addEventListener("click", getApp));
    document.addEventListener("hf:lang", () => {
      paintPage();
      if (dlg.open) { const typed = [...dlg.querySelectorAll("form input")].map((i) => i.value); paintDialog(); dlg.querySelectorAll("form input").forEach((i, n) => { i.value = typed[n] || ""; }); }
      if (sdk) sdk.then((O) => O.User.setLanguage(HF.lang())).catch(() => {});
    });
    paintPage();
    if (appId && pushOn()) loadPush().catch(() => {});

    // Links in emails and notifications look like news.html?update=…
    focusId = new URLSearchParams(location.search).get("update") || "";
    if (focusId) { history.replaceState(null, "", location.pathname); openDialog(); }
    // A tapped message comes first; then the welcome waits for the next opening
    start();
    if (!dlg.open) setTimeout(showInvite, 1200);
    const before = unseen().length;
    await loadUpdates(focusId);
    paintPage();
    if (welcome) { /* the news follows after the welcome steps */ }
    else if (dlg.open) {
      // News that arrived while the window was open: show it as new, and count it as seen
      fresh = fresh.concat(unseen());
      fillList(dlg.querySelector("[data-list]"), items(), fresh);
      if (focusId && !/INPUT|BUTTON/.test(document.activeElement.tagName)) showItem();
      store.set("hf-seen", items().map((i) => i.id)); paintPage();
    } else if (inApp() && unseen().length && (unseen().length > before || !sessionStorage.getItem("hf-opened"))) openDialog();
    try { sessionStorage.setItem("hf-opened", "1"); } catch (e) {}
  });
})();
