(async function () {
  "use strict";
  const $ = (s) => document.querySelector(s);

  const musicFolderEl = $("#music-folder");
  const imageFolderEl = $("#image-folder");
  const downloadFolderEl = $("#download-folder");
  const musicCountEl = $("#music-count");
  const imageCountEl = $("#image-count");
  const intervalSlider = $("#slideshow-interval");
  const intervalValue = $("#interval-value");
  const fontSizeSlider = $("#lyrics-font-size");
  const fontSizeValue = $("#font-size-value");
  const fontSelect = $("#lyrics-font");
  const fontCount = $("#font-count");
  const uiFontSelect = $("#set-ui-font");
  const translationToggle = $("#show-translation");
  const desktopLyricsToggle = $("#desktop-lyrics-toggle");
  const charColorInput = $("#char-color");
  // 桌面歌词设置
  const dlFontSelect = $("#dl-font");
  const dlFontSize = $("#dl-font-size");
  const dlFontSizeValue = $("#dl-font-size-value");
  const dlPlayedColor = $("#dl-played-color");
  const dlUnplayedColor = $("#dl-unplayed-color");
  const dlOpacity = $("#dl-opacity");
  const dlOpacityValue = $("#dl-opacity-value");
  const dlBorder = $("#dl-border");
  const dlOverTaskbar = $("#dl-over-taskbar");
  const dlBold = $("#dl-bold");
  const saveBtn = $("#btn-save");
  const startupToggle = $("#startup-toggle");
  const themeSelect = $("#theme-select");
  // 界面模板切换
  const templateSelect = $("#template-select");
  const btnSwitchTemplate = $("#btn-switch-template");
  const switchOverlay = $("#switch-overlay");
  const switchText = $("#switch-text");

  // 统一账号区（v3.12.0：网易云 / QQ音乐 / 酷狗 / 波点 四平台卡片）
  const accountCardsEl = $("#account-cards");
  const accountNoticeEl = $("#account-notice");
  let accountNoticeTimer = null;
  const btnOpenLogs = $("#btn-open-logs");
  const logPathEl = $("#log-path");

  let settings = await window.electronAPI.settings.get();

  // 回填歌词字体选择（populate 与字体列表加载完成后都要调用）
  // ⚠️ 字体列表是异步加载的，若在加载完成前回填（options 只有"默认"），保存的字体选不上
  function applyFontSelections() {
    if (settings.lyricsFont && [...fontSelect.options].some((o) => o.value === settings.lyricsFont)) {
      fontSelect.value = settings.lyricsFont;
    }
    if (settings.desktopLyricsFont && [...dlFontSelect.options].some((o) => o.value === settings.desktopLyricsFont)) {
      dlFontSelect.value = settings.desktopLyricsFont;
    }
    if (settings.uiFont && uiFontSelect && [...uiFontSelect.options].some((o) => o.value === settings.uiFont)) {
      uiFontSelect.value = settings.uiFont;
    }
  }

  // 加载系统字体列表
  (async function loadFonts() {
    try {
      const fonts = await window.electronAPI.fonts.list();
      fonts.forEach((f) => {
        const opt = document.createElement("option");
        opt.value = f;
        opt.textContent = f;
        fontSelect.appendChild(opt);
        const opt2 = document.createElement("option");
        opt2.value = f;
        opt2.textContent = f;
        dlFontSelect.appendChild(opt2);
        if (uiFontSelect) {
          const opt3 = document.createElement("option");
          opt3.value = f;
          opt3.textContent = f;
          uiFontSelect.appendChild(opt3);
        }
      });
      fontCount.textContent = `${fonts.length} 个可用字体`;
      // ⚠️ 字体列表就绪后再回填保存的字体（否则设置丢失显示"默认"）
      applyFontSelections();
    } catch (e) {
      fontCount.textContent = "字体加载失败";
    }
  })();

  function applyTheme(theme) {
    document.documentElement.dataset.theme = theme || "aurora";
  }

  // 主题切换实时预览
  themeSelect.addEventListener("change", () => {
    applyTheme(themeSelect.value);
  });

  function populate() {
    if (settings.theme) themeSelect.value = settings.theme;
    if (settings.template) templateSelect.value = settings.template;
    applyTheme(settings.theme);
    if (settings.musicFolder) {
      musicFolderEl.value = settings.musicFolder;
      scanCount("music", settings.musicFolder);
    }
    if (settings.imageFolder) {
      imageFolderEl.value = settings.imageFolder;
      scanCount("image", settings.imageFolder);
    }
    if (settings.downloadFolder) {
      downloadFolderEl.value = settings.downloadFolder;
    }
    intervalSlider.value = settings.slideshowInterval || 8;
    intervalValue.textContent = intervalSlider.value + "s";
    fontSizeSlider.value = settings.lyricsFontSize || 22;
    fontSizeValue.textContent = fontSizeSlider.value + "px";
    applyFontSelections();
    translationToggle.checked = !!settings.showTranslation;
    desktopLyricsToggle.checked = !!settings.desktopLyrics;
    if (settings.charColor) charColorInput.value = settings.charColor;
    startupToggle.checked = !!settings.startup;
    // 桌面歌词设置
    document.querySelector(`input[name="dl-lines"][value="${settings.desktopLyricsLines === 2 ? 2 : 1}"]`).checked = true;
    if (settings.desktopLyricsPlayedColor) dlPlayedColor.value = settings.desktopLyricsPlayedColor;
    dlFontSize.value = settings.desktopLyricsFontSize || 36;
    dlFontSizeValue.textContent = dlFontSize.value;
    if (settings.desktopLyricsUnplayedColor) dlUnplayedColor.value = settings.desktopLyricsUnplayedColor;
    dlOpacity.value = settings.desktopLyricsOpacity != null ? settings.desktopLyricsOpacity : 1;
    dlOpacityValue.textContent = Math.round(dlOpacity.value * 100) + "%";
    dlBorder.checked = !!settings.desktopLyricsBorder;
    dlOverTaskbar.checked = settings.desktopLyricsOverTaskbar !== false;
    dlBold.checked = !!settings.desktopLyricsBold;
  }

  async function scanCount(type, folder) {
    if (type === "music") {
      const files = await window.electronAPI.fs.scanFiles(folder, [
        ".mp3", ".wav", ".ogg", ".flac", ".aac", ".m4a", ".wma", ".opus"
      ]);
      musicCountEl.textContent = files.length + " 个音频文件";
    } else {
      const images = await window.electronAPI.fs.scanFiles(folder, [
        ".jpg", ".jpeg", ".png", ".gif", ".webp", ".bmp"
      ]);
      const videos = await window.electronAPI.fs.scanFiles(folder, [
        ".mp4", ".webm", ".mov", ".avi", ".mkv"
      ]);
      imageCountEl.textContent = images.length + " 张图片, " + videos.length + " 个视频";
    }
  }

  $("#btn-music").addEventListener("click", async () => {
    const folder = await window.electronAPI.dialog.selectFolder();
    if (folder) {
      musicFolderEl.value = folder;
      settings.musicFolder = folder;
      scanCount("music", folder);
    }
  });

  $("#btn-image").addEventListener("click", async () => {
    const folder = await window.electronAPI.dialog.selectFolder();
    if (folder) {
      imageFolderEl.value = folder;
      settings.imageFolder = folder;
      scanCount("image", folder);
    }
  });

  $("#btn-download").addEventListener("click", async () => {
    const folder = await window.electronAPI.dialog.selectFolder();
    if (folder) {
      downloadFolderEl.value = folder;
      settings.downloadFolder = folder;
    }
  });

  intervalSlider.addEventListener("input", () => {
    intervalValue.textContent = intervalSlider.value + "s";
  });

  fontSizeSlider.addEventListener("input", () => {
    fontSizeValue.textContent = fontSizeSlider.value + "px";
  });

  dlFontSize.addEventListener("input", () => {
    dlFontSizeValue.textContent = dlFontSize.value;
  });
  dlOpacity.addEventListener("input", () => {
    dlOpacityValue.textContent = Math.round(dlOpacity.value * 100) + "%";
  });

  saveBtn.addEventListener("click", async () => {
    const update = {
      musicFolder: settings.musicFolder || "",
      imageFolder: settings.imageFolder || "",
      downloadFolder: settings.downloadFolder || "",
      slideshowInterval: parseInt(intervalSlider.value),
      lyricsFontSize: parseInt(fontSizeSlider.value),
      lyricsFont: fontSelect.value || "",
      uiFont: uiFontSelect ? uiFontSelect.value || "" : settings.uiFont || "",
      showTranslation: translationToggle.checked,
      desktopLyrics: desktopLyricsToggle.checked,
      charColor: charColorInput.value || "#ff4d4f",
      startup: startupToggle.checked,
      theme: themeSelect.value || "aurora",
      template: templateSelect.value || "classic",
      // 桌面歌词设置
      desktopLyricsLines: parseInt(document.querySelector('input[name="dl-lines"]:checked').value) || 1,
      desktopLyricsFont: dlFontSelect.value || "微软雅黑",
      desktopLyricsFontSize: parseInt(dlFontSize.value) || 36,
      desktopLyricsPlayedColor: dlPlayedColor.value || "#ffffff",
      desktopLyricsUnplayedColor: dlUnplayedColor.value || "#9a9aa8",
      desktopLyricsOpacity: parseFloat(dlOpacity.value) || 1,
      desktopLyricsBorder: dlBorder.checked,
      desktopLyricsOverTaskbar: dlOverTaskbar.checked,
      desktopLyricsBold: dlBold.checked,
    };
    await window.electronAPI.settings.save(update);
    await window.electronAPI.settings.setStartup(startupToggle.checked);
    // 模板变化：走切换流程立即重载主窗口（显示进度遮罩）
    const prevTemplate = settings.template || "classic";
    const nextTemplate = templateSelect.value || "classic";
    if (nextTemplate !== prevTemplate) {
      switchText.textContent = "正在切换模板...";
      switchOverlay.style.display = "flex";
      await window.electronAPI.app.switchTemplate(nextTemplate);
    }
    // 通知桌面歌词窗口立即应用新设置
    if (desktopLyricsToggle.checked) {
      window.electronAPI.desktopLyrics.applySettings();
    }

    saveBtn.textContent = "已保存!";
    saveBtn.style.background = "linear-gradient(135deg, rgba(100,255,100,0.3), rgba(100,200,100,0.3))";
    setTimeout(() => {
      saveBtn.textContent = "保存并应用";
      saveBtn.style.background = "";
    }, 1500);
  });

  // ========== 界面模板切换 ==========
  btnSwitchTemplate.addEventListener("click", async () => {
    switchText.textContent = "正在切换模板...";
    switchOverlay.style.display = "flex";
    try {
      await window.electronAPI.app.switchTemplate(templateSelect.value || "classic");
    } catch (e) {
      switchText.textContent = "切换失败：" + e.message;
      setTimeout(() => { switchOverlay.style.display = "none"; }, 2000);
    }
  });

  window.electronAPI.app.onTemplateSwitch((data) => {
    if (data && data.stage === "done") {
      switchText.textContent = "切换完成";
      setTimeout(() => { switchOverlay.style.display = "none"; }, 700);
    }
  });

  // ========== 统一账号区（v3.12.0） ==========
  // 四个平台一张卡：logo + 名称 + 状态徽标 + 账号/说明 + 登录/退出；扫码二维码就地展开在卡片下方。
  // 登录过期由主进程统一判定并自动退出（广播 { loggedIn:false, expired:true }），这里只负责提示与刷新。
  const PLATFORMS = [
    { id: "netease", name: "网易云音乐", desc: "扫码登录后：逐字歌词 / 歌单 / 每日推荐 / 最近听过", logo: "netease-logo.ico", accent: "#e5484d" },
    { id: "qq", name: "QQ音乐", desc: "登录后：绿钻曲目完整播放 / 歌单 / 每日推荐", logo: "qqmusic-logo.ico", accent: "#31c27c" },
    { id: "kugou", name: "酷狗音乐", desc: "登录后：我的歌单 / 每日推荐", logo: "kugou-logo.png", accent: "#3b8cff" },
    { id: "bodian", name: "波点音乐", desc: "登录后：会员曲目完整播放 / 我的歌单", logo: "", accent: "#ff7a1a", badge: "波" },
  ];
  const acctState = { netease: null, qq: null, kugou: null, bodian: null };
  const acctPoll = { netease: null, qq: null, kugou: null, bodian: null };  // 轮询定时器
  const acctQrUi = { netease: null, qq: null, kugou: null, bodian: null };  // { img, status, hint }
  let neQrListening = false;

  function escapeAcct(t) {
    return String(t == null ? "" : t).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }
  function acctMeta(platform) { return PLATFORMS.find((p) => p.id === platform) || { id: platform, name: platform, logo: "", accent: "#7c8cff" }; }
  function qrPanel(platform) { return document.getElementById("acct-qr-" + platform); }
  function stopAcctPoll(platform) { if (acctPoll[platform]) { clearInterval(acctPoll[platform]); acctPoll[platform] = null; } }
  function stopAllAcctPoll() { Object.keys(acctPoll).forEach(stopAcctPoll); }

  function showNotice(text, kind) {
    if (!accountNoticeEl) return;
    accountNoticeEl.className = "acct-notice " + (kind || "info");
    accountNoticeEl.textContent = text;
    accountNoticeEl.style.display = "";
    if (accountNoticeTimer) clearTimeout(accountNoticeTimer);
    accountNoticeTimer = setTimeout(() => { accountNoticeEl.style.display = "none"; }, 8000);
  }

  function renderQr(platform) {
    const el = qrPanel(platform);
    const ui = acctQrUi[platform];
    if (!el) return;
    if (!ui) { el.style.display = "none"; el.innerHTML = ""; return; }
    el.style.display = "block";
    el.innerHTML =
      '<div class="acct-qr-box">' +
        (ui.img
          ? '<img class="acct-qr-img" src="' + ui.img + '" alt="登录二维码">'
          : '<div class="acct-qr-placeholder">' + escapeAcct(ui.hint || "正在加载二维码…") + "</div>") +
        '<div class="acct-qr-status">' + escapeAcct(ui.status || "") + "</div>" +
        '<div class="acct-qr-btns">' +
          '<button class="browse-btn" data-qr-refresh="' + platform + '">刷新二维码</button>' +
          '<button class="browse-btn" data-qr-cancel="' + platform + '">取消</button>' +
        "</div>" +
      "</div>";
    const rf = el.querySelector("[data-qr-refresh]");
    if (rf) rf.addEventListener("click", () => startAccountLogin(platform));
    const cc = el.querySelector("[data-qr-cancel]");
    if (cc) cc.addEventListener("click", () => cancelAccountLogin(platform));
  }
  function setQr(platform, patch) {
    acctQrUi[platform] = Object.assign({ img: "", status: "", hint: "" }, acctQrUi[platform] || {}, patch || {});
    renderQr(platform);
  }
  function clearQr(platform) { acctQrUi[platform] = null; renderQr(platform); }

  function renderAccountCards() {
    if (!accountCardsEl) return;
    accountCardsEl.innerHTML = PLATFORMS.map((p) => {
      const st = acctState[p.id] || {};
      const logged = !!st.loggedIn;
      const logo = p.logo
        ? '<img class="acct-logo" src="' + p.logo + '" alt="">'
        : '<span class="acct-logo acct-logo-text" style="background:' + p.accent + '">' + (p.badge || "") + "</span>";
      const desc = logged
        ? (st.avatarUrl ? '<img class="acct-avatar" src="' + escapeAcct(String(st.avatarUrl).replace(/^http:/, "https:")) + '" alt="" onerror="this.style.display=\'none\'">' : "") +
          '<span class="acct-nick">' + escapeAcct(st.nickname || p.name) + "</span>"
        : escapeAcct(p.desc);
      return (
        '<div class="acct-card' + (logged ? " is-logged" : "") + '" data-platform="' + p.id + '" style="--acct-accent:' + p.accent + '">' +
          '<div class="acct-main">' + logo +
            '<div class="acct-info">' +
              '<div class="acct-name-row"><span class="acct-name">' + p.name + '</span><span class="acct-pill ' + (logged ? "on" : "off") + '">' + (logged ? "已登录" : "未登录") + "</span></div>" +
              '<div class="acct-desc">' + desc + "</div>" +
            "</div>" +
            '<div class="acct-actions">' +
              (logged
                ? '<button class="browse-btn acct-btn acct-btn-out" data-act="logout" data-platform="' + p.id + '">退出登录</button>'
                : '<button class="save-btn acct-btn acct-btn-in" data-act="login" data-platform="' + p.id + '">扫码登录</button>') +
            "</div>" +
          "</div>" +
          '<div class="acct-qr" id="acct-qr-' + p.id + '" style="display:none"></div>' +
        "</div>"
      );
    }).join("");
    accountCardsEl.querySelectorAll("[data-act='login']").forEach((btn) => btn.addEventListener("click", () => startAccountLogin(btn.dataset.platform)));
    accountCardsEl.querySelectorAll("[data-act='logout']").forEach((btn) => btn.addEventListener("click", () => logoutAccount(btn.dataset.platform)));
    // 状态刷新后把仍在展示的二维码面板恢复出来
    Object.keys(acctQrUi).forEach((pf) => { if (acctQrUi[pf]) renderQr(pf); });
  }

  async function refreshAccounts() {
    if (!window.electronAPI) return;
    const safe = (fn) => { try { return Promise.resolve(fn()).catch(() => null); } catch (e) { return Promise.resolve(null); } };
    const [ne, qq, kg, bd] = await Promise.all([
      safe(() => window.electronAPI.login.status()),
      safe(() => window.electronAPI.qqmusic.loginStatus()),
      safe(() => window.electronAPI.kugou.loginStatus()),
      window.electronAPI.bodian ? safe(() => window.electronAPI.bodian.loginStatus()) : Promise.resolve(null),
    ]);
    acctState.netease = ne ? { loggedIn: !!ne.loggedIn, nickname: ne.nickname || "", avatarUrl: ne.avatarUrl || "" } : { loggedIn: false };
    acctState.qq = qq ? { loggedIn: !!qq.loggedIn, nickname: qq.nickname || "", avatarUrl: qq.avatarUrl || "" } : { loggedIn: false };
    acctState.kugou = kg ? { loggedIn: !!kg.loggedIn, nickname: kg.nickname || "", avatarUrl: kg.avatarUrl || "" } : { loggedIn: false };
    acctState.bodian = bd ? { loggedIn: !!bd.loggedIn, nickname: bd.nickname || "", avatarUrl: bd.avatarUrl || "" } : { loggedIn: false };
    renderAccountCards();
  }

  function finishLogin(platform) {
    stopAcctPoll(platform);
    clearQr(platform);
    showNotice(acctMeta(platform).name + " 登录成功", "ok");
    refreshAccounts();
  }
  function handleExpired(platform, data) {
    stopAcctPoll(platform);
    clearQr(platform);
    if (data && data.expired) {
      showNotice(acctMeta(platform).name + " 登录已过期，已自动退出登录，请重新扫码登录", "warn");
    }
    refreshAccounts();
  }

  function cancelAccountLogin(platform) {
    stopAcctPoll(platform);
    clearQr(platform);
    if (platform === "netease" && window.electronAPI.login && window.electronAPI.login.closeWindow) {
      try { window.electronAPI.login.closeWindow(); } catch (e) {}
    }
  }

  async function startAccountLogin(platform) {
    stopAcctPoll(platform);
    if (platform === "netease") return startNeteaseLogin();
    if (platform === "qq") return startQqLogin();
    if (platform === "kugou") return startKugouLogin();
    if (platform === "bodian") return startBodianLogin();
  }

  // ---- 网易云：后台隐藏窗口打开官方登录页 → 抓 canvas 二维码广播到面板（沿用原方案）----
  if (!neQrListening && window.electronAPI.login && window.electronAPI.login.onQrImage) {
    neQrListening = true;
    window.electronAPI.login.onQrImage((qrDataUrl) => {
      if (!acctQrUi.netease || !qrDataUrl) return;
      setQr("netease", { img: qrDataUrl, status: "请使用网易云音乐 App 扫码登录", hint: "" });
    });
  }
  async function startNeteaseLogin() {
    setQr("netease", { img: "", status: "正在加载登录二维码…", hint: "正在打开网易云官方登录页…" });
    try {
      const r = await window.electronAPI.login.openWindow();
      if (!r || !r.success) throw new Error("打开登录窗口失败");
    } catch (e) {
      setQr("netease", { status: "打开登录窗口失败：" + ((e && e.message) || "未知错误") });
    }
  }

  // ---- QQ音乐：ptlogin2 纯 HTTP 扫码（status：0 成功 / 67 待确认 / 66 等待 / 65 过期 / 98,99 异常）----
  async function startQqLogin() {
    stopAcctPoll("qq");
    setQr("qq", { img: "", status: "正在生成二维码…", hint: "正在获取 QQ 音乐登录二维码…" });
    try {
      const r = await window.electronAPI.qqmusic.qrKey();
      if (!r || !r.success) { setQr("qq", { status: "获取二维码失败：" + ((r && r.message) || "未知错误") }); return; }
      setQr("qq", { img: r.qrDataUrl, status: "请使用 QQ / 手机 QQ 扫码登录" });
      acctPoll.qq = setInterval(async () => {
        if (!acctQrUi.qq) { stopAcctPoll("qq"); return; }
        try {
          const c = await window.electronAPI.qqmusic.qrCheck();
          if (c.status === 0) { finishLogin("qq"); return; }
          if (c.status === 67) { setQr("qq", { status: "已扫码，请在手机上确认登录" }); return; }
          if (c.status === 66) { setQr("qq", { status: "等待扫码…" }); return; }
          if (c.status === 65) { stopAcctPoll("qq"); startQqLogin(); return; }
          if (c.status === 98 || c.status === 99) { stopAcctPoll("qq"); setQr("qq", { status: c.message || "登录异常，请刷新重试" }); return; }
          setQr("qq", { status: c.message || "等待扫码…" });
        } catch (e) { /* 单次失败忽略 */ }
      }, 2000);
    } catch (e) {
      setQr("qq", { status: "获取二维码失败：" + ((e && e.message) || "网络错误") });
    }
  }

  // ---- 酷狗：qrcode 接口（status：4 成功 / 2 待确认 / 0 过期 / 其他 等待）----
  async function startKugouLogin() {
    stopAcctPoll("kugou");
    setQr("kugou", { img: "", status: "正在生成二维码…", hint: "正在获取酷狗登录二维码…" });
    try {
      const r = await window.electronAPI.kugou.qrKey();
      if (!r || !r.success) { setQr("kugou", { status: "获取二维码失败：" + ((r && r.message) || "未知错误") }); return; }
      const key = r.key;
      setQr("kugou", { img: r.qrDataUrl, status: "请使用酷狗音乐 App 扫码登录" });
      acctPoll.kugou = setInterval(async () => {
        if (!acctQrUi.kugou) { stopAcctPoll("kugou"); return; }
        try {
          const c = await window.electronAPI.kugou.qrCheck(key);
          if (c.status === 4) { finishLogin("kugou"); return; }
          if (c.status === 2) { setQr("kugou", { status: "已扫码，请在手机上确认登录" }); return; }
          if (c.status === 0) { stopAcctPoll("kugou"); startKugouLogin(); return; }
          setQr("kugou", { status: "等待扫码…" });
        } catch (e) { /* 单次失败忽略 */ }
      }, 2000);
    } catch (e) {
      setQr("kugou", { status: "获取二维码失败：" + ((e && e.message) || "网络错误") });
    }
  }

  // ---- 波点：官方同款扫码链路（status：1 等待 / 2 已扫待确认 / 3 确认后主进程换会话 → 返回 4 成功 / 0 过期）----
  async function startBodianLogin() {
    stopAcctPoll("bodian");
    setQr("bodian", { img: "", status: "正在生成二维码…", hint: "正在获取波点登录二维码…" });
    try {
      const r = await window.electronAPI.bodian.qrKey();
      if (!r || !r.success) { setQr("bodian", { status: "获取二维码失败：" + ((r && r.message) || "未知错误") }); return; }
      const qrCode = r.qrCode;
      setQr("bodian", { img: r.qrDataUrl, status: "请用波点音乐 App 扫码登录" });
      acctPoll.bodian = setInterval(async () => {
        if (!acctQrUi.bodian) { stopAcctPoll("bodian"); return; }
        try {
          const c = await window.electronAPI.bodian.qrCheck(qrCode);
          if (c.status === 4) { finishLogin("bodian"); return; }
          if (c.status === 2) { setQr("bodian", { status: "已扫码，请在手机上确认登录" }); return; }
          if (c.status === 1) { setQr("bodian", { status: "等待扫码…" }); return; }
          if (c.status === 0 || c.status === undefined) {
            // 区分「二维码过期」与「换取会话失败」
            stopAcctPoll("bodian");
            const msg = c.message || "二维码已过期";
            if (/过期|expired/i.test(msg)) startBodianLogin();
            else setQr("bodian", { status: msg + "（可点刷新二维码重试）" });
            return;
          }
          setQr("bodian", { status: c.message || "等待扫码…" });
        } catch (e) { /* 单次失败忽略 */ }
      }, 2000);
    } catch (e) {
      setQr("bodian", { status: "获取二维码失败：" + ((e && e.message) || "网络错误") });
    }
  }

  async function logoutAccount(platform) {
    const meta = acctMeta(platform);
    let ok = false;
    try {
      ok = await window.electronAPI.dialog.confirm("退出" + meta.name + "登录", "退出后该平台的歌单 / 每日推荐 / 会员曲目将不可用。确定退出吗？");
    } catch (e) { ok = false; }
    if (!ok) return;
    try {
      if (platform === "netease") await window.electronAPI.login.logout();
      else if (platform === "qq") await window.electronAPI.qqmusic.logout();
      else if (platform === "kugou") await window.electronAPI.kugou.logout();
      else if (platform === "bodian") await window.electronAPI.bodian.logout();
    } catch (e) {}
    cancelAccountLogin(platform);
    showNotice(meta.name + " 已退出登录", "info");
    await refreshAccounts();
  }

  // 主进程广播：登录成功 / 手动退出 / 过期自动退出（expired=true）
  if (window.electronAPI.login && window.electronAPI.login.onLoginChanged) {
    window.electronAPI.login.onLoginChanged((data) => {
      if (data && data.loggedIn) finishLogin("netease");
      else handleExpired("netease", data);
    });
  }
  if (window.electronAPI.qqmusic && window.electronAPI.qqmusic.onLoginChanged) {
    window.electronAPI.qqmusic.onLoginChanged((data) => {
      if (data && data.loggedIn) finishLogin("qq");
      else handleExpired("qq", data);
    });
  }
  if (window.electronAPI.kugou && window.electronAPI.kugou.onLoginChanged) {
    window.electronAPI.kugou.onLoginChanged((data) => {
      if (data && data.loggedIn) finishLogin("kugou");
      else handleExpired("kugou", data);
    });
  }
  if (window.electronAPI.bodian && window.electronAPI.bodian.onLoginChanged) {
    window.electronAPI.bodian.onLoginChanged((data) => {
      if (data && data.loggedIn) finishLogin("bodian");
      else handleExpired("bodian", data);
    });
  }

  // 主窗口/主进程请求自动登录 → 打开设置面板并弹出扫码
  window.electronAPI.settings.onAutoLogin(() => {
    openSettingsPanel(true);
  });
  // 主进程请求打开设置面板（open-settings-window IPC 转发）
  window.electronAPI.settings.onOpenPanel(() => {
    openSettingsPanel(false);
  });

  // 诊断日志：显示日志目录 + 一键打开
  if (btnOpenLogs) {
    btnOpenLogs.addEventListener("click", async () => {
      try { await window.electronAPI.app.openLogs(); } catch (e) {}
    });
  }
  if (window.electronAPI.app && window.electronAPI.app.logInfo && logPathEl) {
    window.electronAPI.app.logInfo().then((info) => { if (info && info.dir) logPathEl.value = info.dir; }).catch(() => {});
  }

  // 初始加载账号状态
  refreshAccounts();

  populate();

  // ===== 设置面板开关（居中弹出面板，替代独立设置窗口）=====
  const settingsOverlay = $("#settings-panel-overlay");
  const closeSettingsBtn = $("#btn-close-settings-panel");
  // ⚠️ v3.8.1 修复：这里必须是 let —— 下方 ~485 行要把它包一层（滚动到顶 + 重置左侧导航），
  //  原为 const 会在赋值处抛 TypeError: Assignment to constant variable，
  //  导致「打开面板滚动到顶部 / 重置导航高亮」静默失效（面板本身仍能打开，所以一直没被发现）。
  let openSettingsPanel = (autoLogin, platform) => {
    populate();
    refreshAccounts();
    if (settingsOverlay) settingsOverlay.classList.add("open");
    // autoLogin：自动触发扫码登录（true=网易云；也可传 "bodian"/"qq"/"kugou" 指定平台）
    if (autoLogin) {
      const pf = typeof autoLogin === "string" ? autoLogin : (platform || "netease");
      setTimeout(() => startAccountLogin(pf), 80);
    }
  };
  const closeSettingsPanel = () => {
    if (settingsOverlay) settingsOverlay.classList.remove("open");
    // v3.12.0：关闭面板 → 停掉所有平台扫码轮询并收起二维码
    stopAllAcctPoll();
    ["netease", "qq", "kugou", "bodian"].forEach(clearQr);
    if (window.electronAPI.login && window.electronAPI.login.closeWindow) {
      try { window.electronAPI.login.closeWindow(); } catch (e) {}
    }
  };
  if (closeSettingsBtn) closeSettingsBtn.addEventListener("click", closeSettingsPanel);
  if (settingsOverlay) {
    settingsOverlay.addEventListener("click", (e) => {
      if (e.target === settingsOverlay) closeSettingsPanel();
    });
    // Esc 关闭
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && settingsOverlay.classList.contains("open")) closeSettingsPanel();
    });
  }
  window.openSettingsPanel = openSettingsPanel;
  window.closeSettingsPanel = closeSettingsPanel;

  // ===== 设置面板左侧分区导航（仅主窗口内嵌面板有 #settings-nav）=====
  const settingsNav = $("#settings-nav");
  const settingsWin = document.querySelector(".settings-window");
  if (settingsNav && settingsWin) {
    const navItems = Array.from(settingsNav.querySelectorAll(".settings-nav-item"));
    const setActiveNav = (id) => {
      navItems.forEach((it) => it.classList.toggle("active", it.dataset.target === id));
    };
    // 点击导航 → 平滑滚动到对应分区
    settingsNav.addEventListener("click", (e) => {
      const item = e.target.closest(".settings-nav-item");
      if (!item) return;
      const target = document.getElementById(item.dataset.target);
      if (!target) return;
      const rect = target.getBoundingClientRect();
      const winRect = settingsWin.getBoundingClientRect();
      settingsWin.scrollTo({
        top: settingsWin.scrollTop + (rect.top - winRect.top) - 12,
        behavior: "smooth",
      });
      setActiveNav(item.dataset.target);
    });
    // 滚动监听 → 高亮当前分区
    let scrollSpyTimer = null;
    settingsWin.addEventListener(
      "scroll",
      () => {
        if (scrollSpyTimer) return;
        scrollSpyTimer = setTimeout(() => {
          scrollSpyTimer = null;
          const winRect = settingsWin.getBoundingClientRect();
          let current = navItems.length ? navItems[0].dataset.target : "";
          for (const item of navItems) {
            const sec = document.getElementById(item.dataset.target);
            if (sec && sec.getBoundingClientRect().top - winRect.top <= 72) {
              current = item.dataset.target;
            }
          }
          setActiveNav(current);
        }, 80);
      },
      { passive: true }
    );
    // 打开面板时重置到顶部
    const origOpen = openSettingsPanel;
    openSettingsPanel = (autoLogin, platform) => {
      origOpen(autoLogin, platform);
      settingsWin.scrollTop = 0;
      setActiveNav(navItems.length ? navItems[0].dataset.target : "");
    };
    window.openSettingsPanel = openSettingsPanel;
  }
})();
