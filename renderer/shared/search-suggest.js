// ============================================================
// 小风音乐 · 搜索框下拉：波点热搜词 + 搜索联想（v3.12.1）
// 用法：XFSearchSuggest.attach(inputEl, { getServer: () => "bodian" })
//   · 焦点 / 输入时：当前渠道为「波点」→ 空输入展示热搜词，有输入展示联想词
//   · 点击词条：写入输入框并派发 Enter（各模板原有搜索入口自动接管）
//   · 非波点渠道不展示；↑↓ 选择、Esc 关闭；热搜缓存 5 分钟
// ============================================================
(function () {
  "use strict";
  const STYLE_ID = "xfs-style";
  function injectStyle() {
    if (document.getElementById(STYLE_ID)) return;
    const st = document.createElement("style");
    st.id = STYLE_ID;
    st.textContent =
      ".xfs-drop{position:absolute;z-index:99999;left:0;right:0;top:calc(100% + 6px);background:rgba(22,24,38,.97);color:#e9ecff;" +
      "border:1px solid rgba(255,255,255,.12);border-radius:12px;box-shadow:0 12px 34px rgba(0,0,0,.45);padding:8px;display:none;font-family:inherit;text-align:left}" +
      ".xfs-drop.open{display:block}" +
      ".xfs-drop.up{top:auto;bottom:calc(100% + 6px)}" +
      ".xfs-title{font-size:12px;color:rgba(233,236,255,.55);padding:4px 8px 6px;display:flex;align-items:center;gap:6px}" +
      ".xfs-title b{color:#ff9a5c;font-weight:600}" +
      ".xfs-list{list-style:none;margin:0;padding:0;max-height:280px;overflow-y:auto}" +
      ".xfs-item{display:flex;align-items:center;gap:8px;padding:7px 8px;border-radius:8px;font-size:13px;cursor:pointer;color:rgba(233,236,255,.92);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}" +
      ".xfs-item:hover,.xfs-item.hl{background:rgba(255,255,255,.1);color:#fff}" +
      ".xfs-idx{flex:0 0 auto;width:16px;text-align:center;font-size:12px;color:#ff9a5c;opacity:.9}" +
      ".xfs-idx.hot1{color:#ff5e5e}.xfs-idx.hot2{color:#ff9a3c}.xfs-idx.hot3{color:#ffd24a}" +
      ".xfs-empty{padding:8px;font-size:12px;color:rgba(233,236,255,.5)}" +
      ".xfs-chips{display:flex;flex-wrap:wrap;gap:6px;padding:2px 6px 4px}" +
      ".xfs-chip{font-size:12px;padding:4px 10px;border-radius:999px;background:rgba(255,255,255,.08);color:rgba(233,236,255,.9);cursor:pointer;max-width:100%;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}" +
      ".xfs-chip:hover{background:rgba(255,154,92,.25);color:#fff}" +
      ".xfs-chip.hl{background:rgba(255,154,92,.35);color:#fff}";
    (document.head || document.documentElement).appendChild(st);
  }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }

  function attach(inputEl, opts) {
    if (!inputEl || inputEl.__xfsAttached) return;
    inputEl.__xfsAttached = true;
    injectStyle();
    const getServer = (opts && opts.getServer) || (() => "bodian");
    const isBodian = () => getServer() === "bodian";

    // 定位宿主：模板的 .online-search / 经典模板的 #search-input-row
    let host = inputEl.parentElement || document.body;
    let hostFound = false;
    while (host && host !== document.body) {
      if (host.classList.contains("online-search") || host.id === "search-input-row") { hostFound = true; break; }
      host = host.parentElement;
    }
    // ⚠️ v3.13.1：模板 3/5 的搜索框在 .panel-footer 里（两个 class/id 都没有），原来一路退到
    //    document.body → absolute + top:100% 挂在 body 高度之外，body 又 overflow:hidden →
    //    下拉永远看不见（"同样的热搜，有的模板显示有的不显示"）。现在退回直接父元素，
    //    若它位于 .panel 内（.panel 是 overflow:hidden）就向上展开。
    if (!hostFound) host = inputEl.parentElement || document.body;
    const openUp = !hostFound && !!(host.closest && host.closest(".panel"));
    if (getComputedStyle(host).position === "static") host.style.position = "relative";
    const drop = document.createElement("div");
    drop.className = "xfs-drop" + (openUp ? " up" : "");
    host.appendChild(drop);
    // 点下拉时不让输入框失焦
    drop.addEventListener("mousedown", (e) => e.preventDefault());

    let items = [];       // 当前可选项文字（热搜 chips / 联想词）
    let hl = -1;
    let seq = 0;
    let timer = null;
    let hotCache = null;
    let hotAt = 0;

    function close() { drop.classList.remove("open"); drop.innerHTML = ""; items = []; hl = -1; }
    function setHl(n) {
      if (!items.length) return;
      hl = (n + items.length) % items.length;
      drop.querySelectorAll(".xfs-item, .xfs-chip").forEach((el, i) => el.classList.toggle("hl", i === hl));
      const cur = drop.querySelector(".hl");
      if (cur && cur.scrollIntoView) { try { cur.scrollIntoView({ block: "nearest" }); } catch (e) {} }
    }
    function pick(word) {
      inputEl.value = word;
      close();
      try {
        inputEl.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", code: "Enter", keyCode: 13, which: 13, bubbles: true, cancelable: true }));
      } catch (e) {}
      try { inputEl.focus(); } catch (e) {}
    }
    function renderHot(topics) {
      items = topics.slice(0, 12).map((t) => t.name);
      hl = -1;
      drop.innerHTML =
        '<div class="xfs-title">🔥 <b>波点热搜</b> · 点击直接搜索</div>' +
        '<div class="xfs-chips">' +
        topics.slice(0, 10).map((t, i) => '<span class="xfs-chip" data-i="' + i + '" title="' + esc(t.description || t.name) + '">' + esc(t.name) + "</span>").join("") +
        "</div>";
      drop.querySelectorAll(".xfs-chip").forEach((el) => el.addEventListener("click", () => pick(items[Number(el.dataset.i)])));
      drop.classList.add("open");
    }
    function renderTips(kw, list) {
      items = list.slice(0, 8);
      hl = -1;
      drop.innerHTML =
        '<div class="xfs-title">搜索联想 · 波点</div>' +
        '<ul class="xfs-list">' +
        items.map((w, i) => '<li class="xfs-item" data-i="' + i + '"><span class="xfs-idx">↗</span><span>' + esc(w) + "</span></li>").join("") +
        "</ul>";
      drop.querySelectorAll(".xfs-item").forEach((el) => el.addEventListener("click", () => pick(items[Number(el.dataset.i)])));
      drop.classList.add("open");
    }
    async function showHot() {
      const my = ++seq;
      if (hotCache && Date.now() - hotAt < 5 * 60 * 1000) { renderHot(hotCache); return; }
      drop.innerHTML = '<div class="xfs-empty">正在加载波点热搜…</div>';
      drop.classList.add("open");
      let topics = [];
      try { topics = (window.XFApi && XFApi.hotTopics) ? await XFApi.hotTopics("bodian") : []; } catch (e) { topics = []; }
      if (my !== seq || !isBodian()) return;
      hotCache = Array.isArray(topics) ? topics : [];
      hotAt = Date.now();
      if (!hotCache.length) { close(); return; }
      renderHot(hotCache);
    }
    async function showTips(kw) {
      const my = ++seq;
      let list = [];
      try { list = (window.XFApi && XFApi.searchTips) ? await XFApi.searchTips(kw, "bodian") : []; } catch (e) { list = []; }
      if (my !== seq || inputEl.value.trim() !== kw || !isBodian()) return;
      if (!list || !list.length) {
        items = []; hl = -1;
        drop.innerHTML = '<div class="xfs-empty">没有联想词，按回车搜索「' + esc(kw) + "」</div>";
        drop.classList.add("open");
        return;
      }
      renderTips(kw, list);
    }

    inputEl.setAttribute("autocomplete", "off");
    inputEl.addEventListener("focus", () => { if (!isBodian()) { close(); return; } if (!inputEl.value.trim()) showHot(); else showTips(inputEl.value.trim()); });
    inputEl.addEventListener("input", () => {
      if (!isBodian()) { close(); return; }
      if (timer) clearTimeout(timer);
      const kw = inputEl.value.trim();
      if (!kw) { showHot(); return; }
      timer = setTimeout(() => showTips(kw), 220);
    });
    // 捕获阶段：↑↓ 选择、选中项 Enter 直接取词（stopImmediatePropagation 阻止模板原有 Enter 用原文搜索）
    inputEl.addEventListener("keydown", (e) => {
      if (!drop.classList.contains("open")) return;
      if (e.key === "ArrowDown") { e.preventDefault(); e.stopImmediatePropagation(); setHl(hl + 1); }
      else if (e.key === "ArrowUp") { e.preventDefault(); e.stopImmediatePropagation(); setHl(hl - 1); }
      else if (e.key === "Enter") {
        if (hl >= 0 && items[hl]) { e.preventDefault(); e.stopImmediatePropagation(); pick(items[hl]); }
        else close();
      } else if (e.key === "Escape") { e.preventDefault(); e.stopImmediatePropagation(); close(); }
    }, true);
    inputEl.addEventListener("blur", () => { setTimeout(() => { if (!drop.matches(":hover")) close(); }, 150); });
    document.addEventListener("mousedown", (e) => { if (e.target !== inputEl && !drop.contains(e.target)) close(); });
  }

  window.XFSearchSuggest = { attach };
})();
