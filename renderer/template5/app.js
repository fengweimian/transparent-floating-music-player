// 小风音乐 · 歌词 MV 舞台（模板五）
// 全屏沉浸式歌词演出：居中三行舞台 + 逐字扫光 + Canvas 光效（模式 A「流光」）
// 纯时间驱动（V1），不建 Web Audio 图 —— 避免与 shared/audio-fx.js 的
// createMediaElementSource（每元素仅可调用一次）冲突，双声道音效不受影响
(function () {
  "use strict";

  // 工具函数下沉共享层 XFUtils（两模板统一实现）
  const escapeHtml = XFUtils.escapeHtml;
  const fmtTime = XFUtils.fmtTime;

  // ============ 常量 ============
  const METING = "https://api.i-meto.com/meting/api"; // Meting 公共代理
  const LS_SETTINGS = "xf-settings";
  const LS_PLAYLISTS = "xf-playlists";

  // ============ DOM（模板五：歌词 MV 舞台）============
  const $ = (id) => document.getElementById(id);
  const cover = $("cover");
  const coverImg = $("cover-img");
  const stageBgImg = $("stage-bg-img");   // 封面模糊氛围层
  const ttName = $("tt-name");
  const ttArtist = $("tt-artist");
  const folderInput = $("folder-input");
  const btnPlay = $("btn-play");
  const iconPlay = $("icon-play");
  const iconPause = $("icon-pause");
  const btnPrev = $("btn-prev");
  const btnNext = $("btn-next");
  const btnMode = $("btn-mode");
  const btnMore = $("btn-more");
  const moreMenu = $("more-menu");
  const progressEl = $("tbar");
  const progressFill = $("tfill");
  const timeCurrent = $("t-cur");
  const timeTotal = $("t-total");
  // 舞台三行（上一行 / 当前行 / 下一行）+ Canvas 光效层
  const stage = $("stage");
  const stPrev = $("st-prev");
  const stCur = $("st-cur");
  const stNext = $("st-next");
  const stageFx = $("stage-fx");
  const bg = $("bg");
  const searchInput = $("search-input");
  const searchChannels = $("search-channels");
  const searchPanel = $("search-panel");
  const searchResults = $("search-results");
  const searchStatus = $("search-status");
  const queuePanel = $("queue-panel");
  const queueList = $("queue-list");
  const queueCount = $("queue-count");
  const playlistsPanel = $("playlists-panel");
  const playlistsList = $("playlists-list");
  const plCount = $("pl-count");
  const settingsPanel = $("settings-panel");
  // 右上角登录入口（未登录→登录按钮；已登录→头像+昵称徽标）
  const loginEntry = $("login-entry");
  const btnLoginEntry = $("btn-login-entry");
  const loginSummary = $("login-summary");
  const loginAvatars = $("login-avatars");
  const loginSummaryText = $("login-summary-text");

  // ============ 设置（localStorage 持久化）============
  const defaultSettings = {
    theme: "aurora",
    template: "stage",
    slideInterval: 8,
    uiFont: "",
    lyricsSize: 36,
    lyricsFont: "",
    scanColor: "#ffffff",
    showTranslation: true,
    showScan: true,
    stageFx: true,   // 舞台光效（扫描光晕 + 漂浮粒子）
    slideEnabled: true,
    quoteEnabled: true,
    desktopLyrics: false,
    desktopLyricsLines: 1,
    desktopLyricsFont: "微软雅黑",
    desktopLyricsFontSize: 36,
    desktopLyricsPlayedColor: "#ffffff",
    desktopLyricsUnplayedColor: "#9a9aa8",
    desktopLyricsOpacity: 1,
    desktopLyricsBorder: false,
    desktopLyricsOverTaskbar: true,
    desktopLyricsBold: false,
    startup: false,
    downloadFolder: "",
  };
  let settings = Object.assign({}, defaultSettings, loadJSON(LS_SETTINGS, {}));

  function loadJSON(key, def) {
    try { const v = JSON.parse(localStorage.getItem(key)); return v == null ? def : v; }
    catch (e) { return def; }
  }
  // 保存：同步写 localStorage（浏览器预览一致）+ 桌面版同步到主进程（两模板数据统一）
  function saveSettings() {
    localStorage.setItem(LS_SETTINGS, JSON.stringify(settings));
    if (XFStore.isElectron) {
      XFStore.saveSettings({
        theme: settings.theme || "aurora",
        template: settings.template || "classic",
        slideshowInterval: settings.slideInterval || 8,
        uiFont: settings.uiFont || "",
        lyricsFontSize: settings.lyricsSize || 36,
        lyricsFont: settings.lyricsFont || "",
        showTranslation: !!settings.showTranslation,
        charColor: settings.scanColor || "#ffffff",
        desktopLyrics: !!settings.desktopLyrics,
        desktopLyricsLines: settings.desktopLyricsLines === 2 ? 2 : 1,
        desktopLyricsFont: settings.desktopLyricsFont || "微软雅黑",
        desktopLyricsFontSize: settings.desktopLyricsFontSize || 36,
        desktopLyricsPlayedColor: settings.desktopLyricsPlayedColor || "#ffffff",
        desktopLyricsUnplayedColor: settings.desktopLyricsUnplayedColor || "#9a9aa8",
        desktopLyricsOpacity: settings.desktopLyricsOpacity != null ? settings.desktopLyricsOpacity : 1,
        desktopLyricsBorder: !!settings.desktopLyricsBorder,
        desktopLyricsOverTaskbar: settings.desktopLyricsOverTaskbar !== false,
        desktopLyricsBold: !!settings.desktopLyricsBold,
        startup: !!settings.startup,
        downloadFolder: settings.downloadFolder || "",
        // ⚠️ 文件夹字段仅在本地有值时同步（未选过时为 undefined，避免空串覆盖主进程已有值）
        ...(settings.musicFolder ? { musicFolder: settings.musicFolder } : {}),
        ...(settings.imageFolder ? { imageFolder: settings.imageFolder } : {}),
      }).catch(() => {});
    }
  }
  // 桌面版：以主进程设置为权威数据合并（双模板共享同一份设置）
  (async () => {
    try {
      const main = await XFStore.getSettings();
      if (main && Object.keys(main).length) {
        const merged = Object.assign({}, settings, {
          theme: main.theme || settings.theme || "aurora",
          template: main.template || settings.template || "classic",
          slideInterval: main.slideshowInterval || settings.slideInterval,
          uiFont: main.uiFont || settings.uiFont || "",
          lyricsSize: main.lyricsFontSize || settings.lyricsSize,
          lyricsFont: main.lyricsFont || settings.lyricsFont || "",
          showTranslation: main.showTranslation !== undefined ? !!main.showTranslation : settings.showTranslation,
          scanColor: main.charColor || settings.scanColor,
          desktopLyrics: main.desktopLyrics !== undefined ? !!main.desktopLyrics : settings.desktopLyrics,
          desktopLyricsLines: main.desktopLyricsLines !== undefined ? main.desktopLyricsLines : settings.desktopLyricsLines,
          desktopLyricsFont: main.desktopLyricsFont || settings.desktopLyricsFont || "微软雅黑",
          desktopLyricsFontSize: main.desktopLyricsFontSize || settings.desktopLyricsFontSize || 36,
          desktopLyricsPlayedColor: main.desktopLyricsPlayedColor || settings.desktopLyricsPlayedColor || "#ffffff",
          desktopLyricsUnplayedColor: main.desktopLyricsUnplayedColor || settings.desktopLyricsUnplayedColor || "#9a9aa8",
          desktopLyricsOpacity: main.desktopLyricsOpacity != null ? main.desktopLyricsOpacity : (settings.desktopLyricsOpacity != null ? settings.desktopLyricsOpacity : 1),
          desktopLyricsBorder: main.desktopLyricsBorder !== undefined ? !!main.desktopLyricsBorder : !!settings.desktopLyricsBorder,
          desktopLyricsOverTaskbar: main.desktopLyricsOverTaskbar !== undefined ? main.desktopLyricsOverTaskbar : (settings.desktopLyricsOverTaskbar !== false),
          desktopLyricsBold: main.desktopLyricsBold !== undefined ? !!main.desktopLyricsBold : !!settings.desktopLyricsBold,
          startup: main.startup !== undefined ? !!main.startup : !!settings.startup,
          downloadFolder: main.downloadFolder || settings.downloadFolder || "",
          musicFolder: main.musicFolder || settings.musicFolder || "",
          imageFolder: main.imageFolder || settings.imageFolder || "",
        });
        settings = merged;
        localStorage.setItem(LS_SETTINGS, JSON.stringify(settings));
        applyAllSettings();
        populateSettings();
      }
    } catch (e) { /* 主进程不可用时保持 localStorage 设置 */ }
  })();

  // 听歌打卡：网易云歌曲播放够久后上报（每首歌只报一次）
  let lastScrobbleId = null;
  let scrobbleLoggedIn = false;

  // 应用主题
  function applyTheme() {
    const t = settings.theme || "aurora";
    // 主题色变量（与桌面版一致）
    const themes = {
      aurora: { a1: "100,140,255", a2: "120,100,255", panel: "20,22,36" },
      ocean:  { a1: "0,180,220",    a2: "0,120,220",    panel: "14,28,42" },
      sunset: { a1: "255,140,80",   a2: "255,90,150",   panel: "42,24,30" },
      forest: { a1: "60,190,140",   a2: "40,160,200",   panel: "16,32,26" },
    };
    const c = themes[t] || themes.aurora;
    const root = document.documentElement.style;
    root.setProperty("--a1", c.a1);
    root.setProperty("--a2", c.a2);
    root.setProperty("--panel", c.panel);
  }

  // ============ 播放器核心（本地+在线统一队列）============
  const audio = new Audio();
  // ⚠️ v3.6.0：同 template2 —— 声明 CORS 匿名，跨域音频才不被 tainted（主进程已对 media 注入 ACAO）
  audio.crossOrigin = "anonymous";
  let queue = [];          // 播放队列：{type:'local'|'online', ...}
  let currentIdx = -1;
  let _errSong = null;   // v3.11.0：从 error 监听区上移，避免 playAt 早于声明执行时的 TDZ
  let playing = false;
  let modeIdx = 0;         // 0=列表循环 1=随机 2=单曲
  const modeOrder = ["repeat", "shuffle", "repeatOne"];
  const modeNames = { repeat: "列表循环", shuffle: "随机播放", repeatOne: "单曲循环" };
  const modeIcons = { repeat: $("mode-repeat"), shuffle: $("mode-shuffle"), repeatOne: $("mode-repeat-one") };

  // ============ 播放状态持久化（与经典模板共享 localStorage 的 music-player-state）============
  // 经典模板 player.js 用同一 key + 同结构：{ playlist, currentIndex, currentTime, volume, mode }
  // → 切换模板后队列/进度/音量/播放模式无缝延续
  const STATE_KEY = "music-player-state";
  let _restoreTime = 0;    // 恢复的播放进度（秒）
  let _lastStateSave = 0;

  // 模式映射：经典(sequential/random/single) ↔ 新(repeat/shuffle/repeatOne)
  const MODE_TO_CLASSIC = { repeat: "sequential", shuffle: "random", repeatOne: "single" };
  const MODE_FROM_CLASSIC = { sequential: "repeat", random: "shuffle", single: "repeatOne" };

  // 歌曲 → 可持久化元数据（剥离 blob/有时效的 URL；本地歌存绝对路径，恢复时 file:// 直播）
  function persistSong(s) {
    if (s.type === "online") {
      return {
        type: "online", id: s.id || "", server: s.server || "netease",
        name: s.name || "", artist: s.artist || "", pic: s.cover || "",
        source: s.source || "在线",
      };
    }
    const file = s.fileName || s.name || "";
    return {
      type: "local", id: s.id || file, name: file,            // name 用文件名（经典模板拼路径用）
      title: s.name || "", artist: s.artist || "",            // title 存显示名（经典模板忽略该字段）
      folder: s.folder || "", file: file,
      lrc: s.lrc || "",
    };
  }

  function savePlayerState() {
    try {
      localStorage.setItem(STATE_KEY, JSON.stringify({
        playlist: queue.map(persistSong),
        currentIndex: currentIdx,
        currentTime: currentIdx >= 0 ? (audio.currentTime || 0) : 0,
        volume: audio.volume !== undefined ? audio.volume : 0.8,
        mode: MODE_TO_CLASSIC[modeOrder[modeIdx]] || "sequential",
        // v3.5.2：记录是否在播放 → 切换模板后自动续播
        playing: playing,
      }));
    } catch (e) {}
  }
  let _stateTimer = null;
  function scheduleSaveState() {
    clearTimeout(_stateTimer);
    _stateTimer = setTimeout(savePlayerState, 400);
  }

  // 恢复：读经典模板同 key 数据（切模板后无缝延续队列/进度/音量/模式）
  function restorePlayerState() {
    let s = null;
    try { s = JSON.parse(localStorage.getItem(STATE_KEY)); } catch (e) {}
    if (!s || !Array.isArray(s.playlist) || !s.playlist.length) return;
    queue = s.playlist.map((t) => {
      if (t.type === "online") {
        return {
          type: "online", id: String(t.id || ""), server: t.server || "netease",
          name: t.name || "未知歌曲", artist: t.artist || "",
          cover: t.pic || "", url: "", lrcUrl: "", lrc: null,
          source: t.source || "在线",
        };
      }
      // 本地歌：folder+file → file:// URL（桌面版直播；浏览器预览 file 受限则置空）
      const folder = t.folder || "";
      const file = t.file || t.name || "";
      return {
        type: "local", id: t.id || file,
        name: t.title || t.name || file.replace(/\.[^.]+$/, ""),
        artist: t.artist || "", folder, fileName: file,
        url: folder ? "file:///" + folder.replace(/\\/g, "/") + "/" + encodeURI(file) : "",
        cover: "", lrc: t.lrc || null, source: "本地音乐",
      };
    });
    if (typeof s.currentIndex === "number" && s.currentIndex >= 0 && s.currentIndex < queue.length) {
      currentIdx = s.currentIndex;
      _restoreTime = s.currentTime || 0;
      if (typeof s.volume === "number") audio.volume = Math.max(0, Math.min(1, s.volume));
      syncVolumeUI();
      const mi = MODE_FROM_CLASSIC[s.mode] ? modeOrder.indexOf(MODE_FROM_CLASSIC[s.mode]) : -1;
      if (mi >= 0) { modeIdx = mi; updateModeIcon(); }
      // 恢复歌词行（local 存了 lrc 文本；online 播放时 fetchOnlineLrc 重拉）
      const song = queue[currentIdx];
      if (song && song.lrc) { song._lines = XFLyrics.parseLrc(song.lrc); }
      // 恢复 UI：标题/封面/进度/队列
      updateNowPlaying();
      renderQueue();
      if (song && song.url) {
        // v3.5.6：预设 src 仅供暂停态恢复；播放态由 startPlay 统一处理（避免双重 load 打断 play()）
        if (!s.playing) audio.src = song.url;
        const applyT = () => {
          try { audio.currentTime = Math.min(_restoreTime, audio.duration || 0); } catch (e) {}
          clearRestoreSeekListener();
        };
        _restoreSeekHandler = applyT;
        if (!s.playing) audio.addEventListener("loadedmetadata", applyT);
        const d = audio.duration || 0;
        const pct = d ? (_restoreTime / d) * 100 : 0;
        progressFill.style.width = pct + "%";
        timeCurrent.textContent = fmtTime(_restoreTime);
        timeTotal.textContent = fmtTime(d);
      }
      // v3.5.2 自动续播：保存时正在播放 → 恢复后自动继续（桌面版已放宽 autoplay 策略）
      //    online 歌 url 为空 → 先拉播放地址再播；local 歌 restore 已设 src（applyT 处理 seek）
      if (s.playing && song) {
        const resume = () => {
          initSpectrum();
          if (song.type === "online" && !song.url && song.id && song.server) {
            XFApi.urlInfo(song.id, song.server, song.name, song.artist, song.freeSign || "").then((r) => {
              if (r.url) {
                song.url = r.url;
                song.preview = r.preview || null;
                if (curSong() === song) {
                  // ⚠️ v3.13.1：自动续播不走 playAt → 这里补发 trackchange。
                  //   原来整条 resume 路径不转发，桌面歌词窗口就绪时只能拿到 trackchange:null。
                  forwardDl({ type: "trackchange", track: dlTrack(song) });
                  startPlay(song);
                  applyRestoreSeek();
                }
              }
            }).catch(() => {});
          } else if (song.url) {
            // ⚠️ v3.13.1：续播补发 trackchange（同 online 分支）
            forwardDl({ type: "trackchange", track: dlTrack(song) });
            startPlay(song);
            // 播放态恢复统一用 applyRestoreSeek seek 到上次进度（restore 不再预设 src/applyT）
            applyRestoreSeek();
          }
          if (song.type === "online" && (song.lrcUrl || (song.id && song.server))) fetchOnlineLrc(song);
          scheduleSaveState();
        };
        resume();
      }
    }
  }

  // v3.5.2：自动续播用——把 _restoreTime 应用到 audio（online 歌 startPlay 后调用）
  function applyRestoreSeek() {
    const t = _restoreTime;
    if (!(t > 0)) return;
    _restoreTime = 0;
    const doSeek = () => {
      try { audio.currentTime = Math.min(t, audio.duration || 0); } catch (e) {}
      audio.removeEventListener("loadedmetadata", doSeek);
    };
    if (audio.readyState >= 1 && audio.duration) doSeek();
    else audio.addEventListener("loadedmetadata", doSeek);
  }

  // 模式图标显示（切换/恢复时调用）
  function updateModeIcon() {
    const key = modeOrder[modeIdx];
    for (const [k, v] of Object.entries(modeIcons)) v.style.display = k === key ? "" : "none";
  }

  // 当前歌曲（统一访问器）
  function curSong() { return queue[currentIdx] || null; }

  // ============ 窗口控制（仅桌面版 Electron；浏览器预览自动隐藏）============
  const winMin = $("win-min");
  const winClose = $("win-close");
  const winControls = $("window-controls");
  if (window.electronAPI && window.electronAPI.window) {
    if (winMin) winMin.addEventListener("click", () => window.electronAPI.window.minimize());
    if (winClose) winClose.addEventListener("click", () => window.electronAPI.window.close());
  } else if (winControls) {
    winControls.style.display = "none";
  }

  // ============ 播放控制 ============
  // 桌面歌词转发（仅桌面版开启时）
  function dlTrack(song) {
    return {
      id: song.id || "",
      server: song.server || (song.type === "local" ? "local" : "netease"),
      name: song.name || "",
      artist: song.artist || "",
      // v3.13.1：本地歌的歌词是音频同目录同名 .lrc，桌面歌词窗口靠这两项找回它
      folder: song.folder || "",
      fileName: song.fileName || (song.type === "local" ? song.name || "" : ""),
    };
  }
  function forwardDl(data) {
    if (window.electronAPI && window.electronAPI.desktopLyrics && settings.desktopLyrics) {
      window.electronAPI.desktopLyrics.forward(data);
    }
  }
  // 恢复流程注册的 loadedmetadata seek 监听（startPlay 重设 src 前移除，避免叠加残留）
  let _restoreSeekHandler = null;
  function clearRestoreSeekListener() {
    if (_restoreSeekHandler) {
      audio.removeEventListener("loadedmetadata", _restoreSeekHandler);
      _restoreSeekHandler = null;
    }
  }
  function startPlay(song) {
    // 防重赋值：src 已指向同一地址时不再赋值，避免二次 load 中断 play() promise
    //（"The play() request was interrupted by a new load request" 的根因）
    const cur = (audio.src || "").replace(/\/$/, "");
    const target = song.url.replace(/\/$/, "");
    if (cur !== target && cur !== encodeURI(target)) {
      clearRestoreSeekListener();
      audio.src = song.url;
    }
    audio.play().then(() => {
      playing = true; updatePlayIcon();
      forwardDl({ type: "playstate", playing: true });
    }).catch((e) => {
      // AbortError：play() 被新加载请求打断 → canplay 后重试一次
      if (e && e.name === "AbortError") {
        const retry = () => {
          audio.removeEventListener("canplay", retry);
          audio.play().then(() => {
            playing = true; updatePlayIcon();
            forwardDl({ type: "playstate", playing: true });
          }).catch(() => {});
        };
        if (audio.readyState >= 3) { retry(); }
        else audio.addEventListener("canplay", retry);
        return;
      }
      // ⚠️ v3.10.3：直链有时效（网易云约 20 分钟），失效后 play() 抛 NotSupportedError，
      //   e.message 是英文原文（"Failed to load because no supported source was found"）。
      //   原来一句中文不带原因、1.8 秒就消失 → 用户只觉得"点了没反应"。
      //   现在清掉缓存 + 常驻中文原因，再点播放会自动重新取址。
      failPlay(song, "音频加载失败（地址可能已失效），点播放重新获取");
    });
  }
  // ⚠️ v3.10.3：静默停掉上一首（切歌 / 取址失败都走这里）
  //   根因：playAt 是先更新 UI、后异步取址；取址期间（实测 2~15s）和失败后都没人停 audio，
  //   于是 src 仍是上一首 → 眼见新歌、耳听旧歌。顺带清 src，否则进度条还按上一首的时长走。
  function stopAudioQuietly() {
    try {
      audio.pause();
      audio.removeAttribute("src");
      audio.load();
    } catch (e) {}
    playing = false;
    updatePlayIcon();
    try {
      progressFill.style.width = "0%";
      timeCurrent.textContent = "00:00";
      timeTotal.textContent = "00:00";
    } catch (e) {}
    forwardDl({ type: "timeupdate", currentTime: 0, duration: 0 });
  }
  // ⚠️ v3.10.3：取址失败 → 停住、清空 url（下次点播放会重新走完整取址）、常驻显示原因
  function failPlay(song, message) {
    if (song) { song.url = ""; song._urlRetried = false; }
    stopAudioQuietly();
    showFeedback(message || "这首歌拿不到音频地址，点播放可重试", true, 10000);
    forwardDl({ type: "playstate", playing: false });
    scheduleSaveState();
  }

  function playAt(idx) {
    if (idx < 0 || idx >= queue.length) return;
    currentIdx = idx;
    _errSong = null;   // v3.11.0：换歌即清空"已兜底过"的记录，同一首再次失效仍能兜底
    const song = queue[idx];
    // ⚠️ v3.5.5 本地"最近听过"：播放时记录（在线/本地都记）
    if (song && song.name) {
      try {
        window.electronAPI.history.add({
          id: song.id || "",
          name: song.name || "",
          artist: song.artist || "",
          server: song.type === "local" ? "local" : (song.server || "netease"),
        });
      } catch (e) {}
    }
    initSpectrum();
    lastLyricIdx = -1;
    updateNowPlaying();
    renderQueue();
    renderPlaylistsIfOpen();
    renderSearchHighlight();
    // 桌面歌词：切歌
    forwardDl({ type: "trackchange", track: dlTrack(song) });
    // 在线歌曲：主进程搜索返回的 url 为空 → 先拉取音频地址再播放
    // ⚠️ v3.10.3：这段原来是「先切 UI、再异步取址、失败只弹一句」。三个后果：
    //   ① 取址 2~15s 期间旧歌还在响；② 失败后旧歌永远在响（UI/音频不一致）；
    //   ③ 全程没有任何"正在加载"的痕迹 → 被当成"点播放没反应"。
    //   现在：取址前先静音旧歌 + 常驻"正在获取地址"，失败则停住并常驻原因（点播放即重试）
    const needFetch = song.type === "online" && !song.url && song.id && song.server;
    if (needFetch) {
      stopAudioQuietly();
      showFeedback("正在获取音频地址…", true);
      XFApi.urlInfo(song.id, song.server, song.name, song.artist, song.freeSign || "").then((r) => {
        if (curSong() !== song) return;   // 已切走：丢弃过期结果，别覆盖当前歌
        if (r.url) {
          song.url = r.url;
          // v3.13.0：记录试听区间（波点 VIP 30s）并在起播时提示
          song.preview = r.preview || null;
          if (r.preview) XFToast.show({ title: "试听片段", message: "《" + (song.name || "当前歌曲") + "》仅可试听 30 秒，登录波点账号后可完整播放", type: "info" });
          hideFeedback();
          startPlay(song);
        } else {
          // ⚠️ v3.6.0：展示主进程给出的具体原因（VIP/需登录/网络/代理故障），不再一律"换一首试试"
          failPlay(song, r.message || "获取音频失败，请换一首试试");
        }
      }).catch(() => {
        if (curSong() !== song) return;
        failPlay(song, "获取音频失败，请检查网络后重试");
      });
    } else {
      startPlay(song);
    }
    // 在线歌曲：异步拉取歌词（桌面版主进程含逐字 yrc/qrc；浏览器回退 lrcUrl）
    if (song.type === "online" && (song.lrcUrl || (song.id && song.server))) fetchOnlineLrc(song);
    scheduleSaveState();
  }

  function playSong(song) {
    queue.push(song);
    playAt(queue.length - 1);
  }

  function updatePlayIcon() {
    iconPlay.style.display = playing ? "none" : "";
    iconPause.style.display = playing ? "" : "none";
    // 模板三：body.playing/paused 驱动唱片旋转 + 唱臂起落 + 波形
    document.body.classList.toggle("playing", !!curSong() && playing);
    document.body.classList.toggle("paused", !playing);
  }

  btnPlay.addEventListener("click", () => {
    if (currentIdx < 0) { showFeedback("请先搜索歌曲或选择音乐文件夹"); return; }
    const song = curSong();
    if (!song) return;
    // 音频未就绪（url 缺失）→ 重新走 playAt 完整流程（含拉取音频地址）
    if (!song.url || !audio.src) {
      playAt(currentIdx);
      return;
    }
    if (audio.paused) {
      audio.play().then(() => { playing = true; updatePlayIcon(); forwardDl({ type: "playstate", playing: true }); savePlayerState(); }).catch((err) => {
        // ⚠️ v3.10.3：直链有有效期（网易云约 20 分钟），过期后 play() 抛 NotSupportedError。
        //   原来一律提示"浏览器阻止了自动播放"（误导），现在清掉缓存重新取址一次。
        const nm = (err && err.name) || "";
        if (nm === "NotSupportedError") {
          song.url = "";
          playAt(currentIdx);
          return;
        }
        if (nm === "NotAllowedError") {
          // 真正的自动播放策略拦截：需用户手势
          showFeedback("浏览器阻止了自动播放，请再点一次播放");
          return;
        }
        failPlay(song, "播放失败：" + ((err && err.message) || "音频地址可能已失效，点播放重试"));
      });
    } else {
      audio.pause(); playing = false; updatePlayIcon();
      forwardDl({ type: "playstate", playing: false });
      savePlayerState();
    }
  });

  // 全局手势解锁（保留：规避浏览器自动播放策略）
  document.addEventListener("pointerdown", () => {}, { passive: true });

  btnPrev.addEventListener("click", () => {
    if (!queue.length) return;
    if (audio.currentTime > 3) { audio.currentTime = 0; return; }
    let idx;
    if (modeIdx === 1 && queue.length > 1) { do { idx = Math.floor(Math.random() * queue.length); } while (idx === currentIdx); }
    else idx = (currentIdx - 1 + queue.length) % queue.length;
    playAt(idx);
  });

  btnNext.addEventListener("click", () => {
    if (!queue.length) return;
    let idx;
    if (modeIdx === 1 && queue.length > 1) { do { idx = Math.floor(Math.random() * queue.length); } while (idx === currentIdx); }
    else idx = (currentIdx + 1) % queue.length;
    playAt(idx);
  });

  // ⚠️ v3.10.3：直链有时效（网易云 ~20 分钟，酷狗/歌曲宝同理），放着不动久了再点播放会 404。
  //   以前表现是"点了没反应"，现在统一兜：清缓存 + 常驻提示，点播放即重新取址。

  audio.addEventListener("error", () => {
    const song = curSong();
    if (!song || song.type !== "online") return;
    const src = audio.getAttribute("src");
    if (!src) return;   // stopAudioQuietly 主动清源导致的不算
    // ⚠️ v3.11.0：确认这个 error 来自「当前歌的地址」——
    //   切换 src 后旧资源若延迟上报 error，curSong() 已是新歌，会把好歌误判成失效并停掉
    if (!song.url) return;
    if (!song.url || (src !== song.url && src !== encodeURI(song.url))) return;
    // v3.13.0：直链过期先自动重新取址一次（对齐经典模板），拿到新地址继续播；仍失败才停
    if (_errSong === song) { failPlay(song, "音频地址已失效（直链有时效），点播放重新获取"); return; }
    _errSong = song;
    if (song.id && song.server && !song._urlRetried) {
      song._urlRetried = true;
      showFeedback("音频地址可能已失效，正在重新获取…", true);
      XFApi.urlInfo(song.id, song.server, song.name, song.artist, song.freeSign || "").then((r) => {
        if (curSong() !== song) return;
        if (r && r.url) {
          song.url = r.url;
          song.preview = r.preview || null;
          hideFeedback();
          startPlay(song);
        } else {
          failPlay(song, (r && r.message) || "音频地址已失效（直链有时效），点播放重新获取");
        }
      }).catch(() => { if (curSong() === song) failPlay(song, "音频地址已失效（直链有时效），点播放重新获取"); });
      return;
    }
    failPlay(song, "音频地址已失效（直链有时效），点播放重新获取");
  });

  audio.addEventListener("ended", () => {
    if (modeIdx === 2) { audio.currentTime = 0; audio.play().catch(() => {}); return; }
    btnNext.click();
    scheduleSaveState();
  });

  // 播放模式
  btnMode.addEventListener("click", () => {
    modeIdx = (modeIdx + 1) % modeOrder.length;
    const key = modeOrder[modeIdx];
    for (const [k, v] of Object.entries(modeIcons)) v.style.display = k === key ? "" : "none";
    btnMode.title = "播放模式：" + modeNames[key];
    savePlayerState();
  });

  // 音效按钮：8D 环绕 / 左右交替（v3.8.0）
  // ⚠️ 同一 audio 只能 createMediaElementSource 一次，统一交给音效引擎
  if (window.XFAudioFx) {
    XFAudioFx.attach(audio);
    XFAudioFx.bindButton($("btn-fx"), {
      onTip: (t) => XFToast.show({ title: "音效", message: t, type: "info" }),
    });
  }

  // 进度条
  progressEl.addEventListener("mousedown", (e) => {
    seekFromEvent(e);
    const move = (ev) => seekFromEvent(ev);
    const up = () => { window.removeEventListener("mousemove", move); window.removeEventListener("mouseup", up); };
    window.addEventListener("mousemove", move);
    window.addEventListener("mouseup", up);
  });
  function seekFromEvent(e) {
    if (!audio.duration) return;
    const rect = progressEl.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    audio.currentTime = ratio * audio.duration;
    progressFill.style.width = (ratio * 100) + "%";
  }

  // 进度 + 时间
  let lastDlTime = 0;
  audio.addEventListener("timeupdate", () => {
    // v3.13.0：试听片段到点自动停（进度钉在 endTime 并提示）
    const _pv = curSong() && curSong().preview;
    if (_pv && _pv.endTime && audio.currentTime >= _pv.endTime) {
      try { audio.pause(); audio.currentTime = _pv.endTime; } catch (e) {}
      if (typeof playing !== "undefined") playing = false;
      if (typeof updatePlayIcon === "function") updatePlayIcon();
      XFToast.show({ title: "试听结束", message: "登录波点账号可播放完整版", type: "info" });
      return;
    }
    const t = audio.currentTime, d = audio.duration || 0;
    const pct = d ? (t / d) * 100 : 0;
    progressFill.style.width = pct + "%";
    timeCurrent.textContent = fmtTime(t);
    timeTotal.textContent = fmtTime(d);
    // 桌面歌词：低频转发（~250ms）
    const now = Date.now();
    if (now - lastDlTime > 250) {
      lastDlTime = now;
      forwardDl({ type: "timeupdate", currentTime: t, duration: d });
    }
    // 听歌打卡：网易云歌曲播放够久 → 上报到网易云"最近听过"
    // 阈值 = min(60s, 时长一半)（网易云规则：播放超过 1 分钟或一半才算一次听歌）
    if (d > 0) {
      const sc = curSong();
      if (sc && sc.server === "netease" && scrobbleLoggedIn && lastScrobbleId !== String(sc.id)) {
        const threshold = Math.min(60, d / 2);
        if (t >= threshold) {
          lastScrobbleId = String(sc.id);
          if (window.electronAPI && window.electronAPI.netease) {
            window.electronAPI.netease.scrobble(sc.id, Math.floor(t)).catch(() => {});
          }
        }
      }
    }
    // 播放状态持久化：3 秒节流（切模板后无缝恢复进度）
    if (now - _lastStateSave > 3000) {
      _lastStateSave = now;
      savePlayerState();
    }
  });

  function updateNowPlaying() {
    const song = curSong();
    if (!song) return;
    ttName.textContent = song.name || "未知歌曲";
    ttArtist.textContent = song.artist || "未知歌手";
    if (song.cover) {
      coverImg.src = song.cover;
      coverImg.classList.add("show");
      setStageBgCover(song.cover);
    } else {
      // 搜索/歌单未带封面（酷狗/歌曲宝）→ 调 music.pic 兜底
      if (song.type === "online" && song.id && XFStore.isElectron) {
        XFApi.pic(song.id, song.server, song.picId || "").then((u) => {
          if (u && curSong() === song) {
            song.cover = u;
            coverImg.src = u;
            coverImg.classList.add("show");
            setStageBgCover(u);
          }
        }).catch(() => {});
      }
      coverImg.classList.remove("show");
      setStageBgCover("");
    }
    // 歌词预解析（⚠️ 已有解析结果时不覆盖：QQ 音乐 lyric 字段是 QRC 格式，parseLrc 解析为空，
    // 若在此覆盖会丢掉 fetchOnlineLrc 已解析好的逐字行 → 切回已播过的歌显示"暂无歌词"）
    if (!song._lines || !song._lines.length) {
      const lines = song.lrc ? XFLyrics.parseLrc(song.lrc) : [];
      song._lines = lines;
      if (!lines.length) {
        lastLyricIdx = -1;
        renderStage(null, -1);
      }
    }
  }

  // 封面模糊氛围层（同一地址不重复赋值，避免过渡闪烁）
  let _stageBgSrc = null;
  function setStageBgCover(url) {
    if (!stageBgImg) return;
    const u = url || "";
    if (u === _stageBgSrc) return;
    _stageBgSrc = u;
    if (!u) {
      stageBgImg.classList.remove("show");
      stageBgImg.removeAttribute("src");
      return;
    }
    stageBgImg.src = u;
    stageBgImg.classList.add("show");
  }

  // ============ 歌词行渲染（模板五：居中三行舞台）============
  // 单行内容：.lyric-main 承载逐字扫光渐变 + 可选翻译
  function setLine(el, line, showTrans) {
    if (!line) { el.innerHTML = ""; return; }
    el.innerHTML = "";
    const main = document.createElement("span");
    main.className = "lyric-main";
    main.textContent = line.text;
    el.appendChild(main);
    // ⚠️ v3.11.0：翻译有两个来源 —— ① LRC 行内括号翻译（line.trans）
    //   ② 接口的 tlyric（song._tLines，按时间最近匹配）。原来只看 ①，所以②一直没显示
    const transText = line.trans || XFLyrics.pickTranslation((curSong() || {})._tLines, line.time);
    if (showTrans && transText && settings.showTranslation) {
      const trans = document.createElement("span");
      trans.className = "lrc-trans";
      trans.textContent = transText;
      el.appendChild(trans);
    }
  }

  // 渲染三行舞台（上一行 / 当前行 / 下一行）
  function renderStage(lines, cur) {
    [[stPrev, -1], [stCur, 0], [stNext, 1]].forEach(([el, off]) => {
      const idx = cur + off;
      setLine(el, lines && idx >= 0 && idx < lines.length ? lines[idx] : null, off === 0);
    });
    // 降级链最末两级：无歌词 → 提示（曲目信息在左上角、封面在底部，始终有内容）
    if (!lines || !lines.length) {
      stCur.innerHTML = '<span class="stage-hint">暂无歌词 · 点击右上角 ⋯ 搜索歌曲</span>';
    }
  }

  // 换行缓冲动画（淡出→换字→淡入），与 CSS .swapping/.entering 过渡时长一致
  const SWAP_OUT = 300, SWAP_IN = 520;
  let _swapTm1 = null, _swapTm2 = null, _lrcBusy = false;
  function swapStage(lines, cur) {
    clearTimeout(_swapTm1); clearTimeout(_swapTm2);
    stage.classList.remove("entering");
    stage.classList.add("swapping");
    _swapTm1 = setTimeout(() => {
      renderStage(lines, cur);
      stage.classList.remove("swapping");
      void stage.offsetWidth;
      stage.classList.add("entering");
      _swapTm2 = setTimeout(() => {
        stage.classList.remove("entering");
        _lrcBusy = false;
      }, SWAP_IN);
    }, SWAP_OUT);
  }

  // ============ 舞台光效（Canvas 2D）：扫描前沿光晕 + 漂浮粒子 ============
  // 纯时间驱动（V1）——不接 Web Audio，故与共享层的双声道音效零冲突
  const PARTICLE_MAX = 38;
  const fx = {
    ctx: null, w: 0, h: 0, dpr: 1, parts: [],
    scanX: 0, scanW: 0, scanY: 0, scanPct: 1,
    rgb: "100, 140, 255",
  };

  function resizeStageFx() {
    if (!fx.ctx || !stageFx) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    fx.dpr = dpr;
    fx.w = window.innerWidth;
    fx.h = window.innerHeight;
    stageFx.width = Math.floor(fx.w * dpr);
    stageFx.height = Math.floor(fx.h * dpr);
    stageFx.style.width = fx.w + "px";
    stageFx.style.height = fx.h + "px";
    fx.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function initStageFx() {
    if (!stageFx) return;
    const ctx = stageFx.getContext("2d");
    if (!ctx) return;
    fx.ctx = ctx;
    resizeStageFx();
    window.addEventListener("resize", resizeStageFx);
  }

  function ensureParticles() {
    if (fx.parts.length) return;
    for (let i = 0; i < PARTICLE_MAX; i++) {
      fx.parts.push({
        x: Math.random(), y: Math.random(),
        r: 0.6 + Math.random() * 1.9,
        vx: (Math.random() - 0.5) * 0.00016,
        vy: -0.00008 - Math.random() * 0.00022,
        a: 0.12 + Math.random() * 0.3,
        ph: Math.random() * Math.PI * 2,
      });
    }
  }

  // 测量当前行文字范围与扫描前沿（供 Canvas 光晕定位）
  function measureStageFront(pct) {
    if (!fx.ctx) return;
    const first = stCur.firstElementChild;
    const el = (first && first.classList && first.classList.contains("lyric-main")) ? first : stCur;
    const r = el.getBoundingClientRect();
    if (!r.width) return;
    fx.scanX = r.left;
    fx.scanW = r.width;
    fx.scanY = r.top + r.height / 2;
    fx.scanPct = pct;
  }

  function drawStageFx(now, playingNow) {
    if (!fx.ctx) return;
    const c = fx.ctx;
    c.clearRect(0, 0, fx.w, fx.h);
    if (!settings.stageFx) return;   // 光效关闭 → 只清屏，不做任何绘制

    // ---- 1) 扫描前沿光晕（跟随当前行点亮的水平位置）----
    if (settings.showScan && playingNow && fx.scanW > 0) {
      const gx = fx.scanX + fx.scanW * Math.max(0, Math.min(1, fx.scanPct));
      const gy = fx.scanY;
      const gr = Math.max(fx.w * 0.085, 88);
      c.globalCompositeOperation = "lighter";
      const g = c.createRadialGradient(gx, gy, 0, gx, gy, gr);
      g.addColorStop(0, "rgba(" + fx.rgb + ",0.42)");
      g.addColorStop(0.45, "rgba(" + fx.rgb + ",0.14)");
      g.addColorStop(1, "rgba(" + fx.rgb + ",0)");
      c.fillStyle = g;
      c.beginPath();
      c.arc(gx, gy, gr, 0, Math.PI * 2);
      c.fill();
      // 竖向光柱
      const lh = Math.max(fx.h * 0.46, 240);
      const lg = c.createLinearGradient(0, gy - lh / 2, 0, gy + lh / 2);
      lg.addColorStop(0, "rgba(" + fx.rgb + ",0)");
      lg.addColorStop(0.5, "rgba(" + fx.rgb + ",0.22)");
      lg.addColorStop(1, "rgba(" + fx.rgb + ",0)");
      c.fillStyle = lg;
      c.fillRect(gx - 1.5, gy - lh / 2, 3, lh);
      c.globalCompositeOperation = "source-over";
    }

    // ---- 2) 漂浮微光粒子 ----
    ensureParticles();
    const t = now / 1000;
    for (const p of fx.parts) {
      p.x += p.vx;
      p.y += p.vy;
      if (p.y < -0.05) { p.y = 1.05; p.x = Math.random(); }
      if (p.x < -0.05) p.x = 1.05;
      if (p.x > 1.05) p.x = -0.05;
      const tw = 0.55 + 0.45 * Math.sin(t * 1.3 + p.ph);
      c.beginPath();
      c.arc(p.x * fx.w, p.y * fx.h, p.r, 0, Math.PI * 2);
      c.fillStyle = "rgba(" + fx.rgb + "," + (p.a * tw * (playingNow ? 1 : 0.45)).toFixed(3) + ")";
      c.fill();
    }
  }

  // 扫光 + 行切换 + Canvas 光效统一 rAF 驱动
  let lastLyricIdx = -1;
  function scanLoop(now) {
    requestAnimationFrame(scanLoop);
    const t0 = typeof now === "number" ? now : performance.now();
    const song = curSong();
    if (!song || !song._lines || !song._lines.length) {
      drawStageFx(t0, false);
      return;
    }
    const lines = song._lines;
    const ms = audio.currentTime * 1000;
    let cur = -1;
    for (let i = 0; i < lines.length; i++) {
      if (lines[i].time <= ms) cur = i;
      else break;
    }
    if (cur === -1) cur = 0;
    if (cur !== lastLyricIdx) {
      const prev = lastLyricIdx;
      lastLyricIdx = cur;
      // 首次渲染/切歌：直接铺开不动画；正常推进：带缓冲动画（动画期间跳过的行直接落位）
      if (prev === -1 || Math.abs(cur - prev) > 1 || _lrcBusy) {
        clearTimeout(_swapTm1); clearTimeout(_swapTm2);
        stage.classList.remove("swapping", "entering");
        renderStage(lines, cur);
        _lrcBusy = false;
      } else {
        _lrcBusy = true;
        swapStage(lines, cur);
      }
    }
    let pct = 1;
    if (settings.showScan) {
      const curLine = lines[cur];
      // 逐字数据：整行渐变连续前沿——前沿 = (字索引 + 字内进度) / 总字数
      if (curLine.chars && curLine.chars.length) {
        const chars = curLine.chars;
        const t = ms / 1000;
        let i = 0;
        while (i < chars.length - 1 && t >= chars[i + 1].start) i++;
        const segEnd = i < chars.length - 1 ? chars[i + 1].start : chars[i].start + (chars[i].dur || 0.2);
        const segDur = Math.max(0.001, segEnd - chars[i].start);
        const inner = Math.max(0, Math.min(1, (t - chars[i].start) / segDur));
        pct = (i + inner) / chars.length;
        stCur.style.setProperty("--scan-p", (pct * 100).toFixed(2) + "%");
      } else {
        // 整行比例（无逐字数据 → 行级匀速兜底）
        const start = lines[cur].time;
        const end = cur + 1 < lines.length ? lines[cur + 1].time : start + 6000;
        pct = Math.max(0, Math.min(1, (ms - start) / (end - start)));
        stCur.style.setProperty("--scan-p", (pct * 100).toFixed(1) + "%");
      }
    } else {
      stCur.style.setProperty("--scan-p", "100%");
    }
    measureStageFront(pct);
    drawStageFx(t0, !audio.paused);
  }
  scanLoop();

  // 扫光颜色（CSS 变量）
  function applyScanColor() {
    const root = document.documentElement.style;
    const hex = settings.scanColor || "#ffffff";
    root.setProperty("--scan-color", hex);
    const r = parseInt(hex.slice(1, 3), 16), g = parseInt(hex.slice(3, 5), 16), b = parseInt(hex.slice(5, 7), 16);
    if (!isNaN(r) && !isNaN(g) && !isNaN(b)) {
      root.setProperty("--scan-rgb", r + "," + g + "," + b);
      fx.rgb = r + "," + g + "," + b;   // 同步给 Canvas 光晕
    }
  }

  // ============ 频谱（模板五不建 Web Audio 图：保留空实现兼容调用点）============
  // ⚠️ 刻意不接 Web Audio：audio-fx.js 已用掉 createMediaElementSource 的唯一名额，
  //    舞台光效改由 Canvas 纯时间驱动，双声道音效因此完全不受影响
  function initSpectrum() {}

  // ============ 反馈提示 ============
  let tipTimer;
  function showFeedback(text, sticky, ms) {
    const tip = $("feedback-tip");
    tip.textContent = text;
    tip.style.opacity = "1";
    clearTimeout(tipTimer);
    // v3.10.3：sticky=true 时常驻（取址中 / 失败原因要一直看得到），等下次提示或 hideFeedback 覆盖
    // v3.11.1：sticky 可带时长 ms —— 失败原因传 10000，到点自动淡出。
    //   ⚠️ 原来 sticky 没有任何退出口：只有在「取址成功」那一行才会 hideFeedback，
    //   而重播/点队列里播过的歌/本地音乐都走 startPlay()，不经过那里 →
    //   一次失败留下的提示会永久压在底部，直到碰巧再有一次取址成功。
    if (sticky === true && !(ms > 0)) return;
    tipTimer = setTimeout(() => { tip.style.opacity = "0"; }, ms > 0 ? ms : 1800);
  }
  function hideFeedback() {
    clearTimeout(tipTimer);
    const tip = $("feedback-tip");
    if (tip) tip.style.opacity = "0";
  }

  // ============ 更多菜单 / 面板开关 ============
  btnMore.addEventListener("click", (e) => {
    e.stopPropagation();
    const open = moreMenu.classList.toggle("open");
    if (open) { closeAllPanels(); }
  });

  // ============ 音量控制（点击音量图标弹出滑杆）============
  const btnVolume = $("btn-volume");
  const volumePop = $("volume-pop");
  const volumeSlider = $("volume-slider");
  const volumePct = $("volume-pct");
  const iconVolOn = $("icon-vol-on");
  const iconVolMute = $("icon-vol-mute");
  let _lastVolume = 0.8;   // 记住非零音量（静音后恢复用）

  function updateVolumeIcon() {
    const muted = audio.muted || audio.volume === 0;
    iconVolOn.style.display = muted ? "none" : "";
    iconVolMute.style.display = muted ? "" : "none";
    btnVolume.title = muted ? "音量：静音" : "音量：" + Math.round(audio.volume * 100) + "%";
  }
  function syncVolumeUI() {
    volumeSlider.value = Math.round(audio.volume * 100);
    volumePct.textContent = Math.round(audio.volume * 100) + "%";
    updateVolumeIcon();
  }
  function openVolumePop() {
    const r = btnVolume.getBoundingClientRect();
    volumePop.style.left = (r.left + r.width / 2) + "px";
    volumePop.style.bottom = (window.innerHeight - r.top + 12) + "px";
    volumePop.style.display = "flex";
    syncVolumeUI();
  }
  btnVolume.addEventListener("click", (e) => {
    e.stopPropagation();
    if (volumePop.style.display === "flex") volumePop.style.display = "none";
    else { closeAllPanels(); moreMenu.classList.remove("open"); openVolumePop(); }
  });
  volumeSlider.addEventListener("input", () => {
    const v = parseInt(volumeSlider.value) / 100;
    audio.volume = v;
    if (v > 0) _lastVolume = v;
    volumePct.textContent = Math.round(v * 100) + "%";
    updateVolumeIcon();
    scheduleSaveState();   // 音量持久化（跨模板延续）
  });
  volumeSlider.addEventListener("dblclick", () => {
    // 双击滑杆：静音/恢复
    if (audio.volume > 0) { _lastVolume = audio.volume; audio.volume = 0; }
    else audio.volume = _lastVolume > 0 ? _lastVolume : 0.8;
    syncVolumeUI();
    savePlayerState();
  });
  document.addEventListener("click", () => {
    volumePop.style.display = "none";
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") volumePop.style.display = "none";
  });

  document.addEventListener("click", () => {
    moreMenu.classList.remove("open");
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") { moreMenu.classList.remove("open"); closeAllPanels(); }
  });

  // ============ 右上角登录入口（未登录→登录按钮；已登录→头像叠加+昵称徽标）============
  async function updateLoginEntry() {
    if (!loginEntry) return;
    // 浏览器预览：登录不可用，直接隐藏（window-controls 本身也会隐藏，双保险）
    if (!XFAccount.isElectron) { loginEntry.style.display = "none"; return; }
    try {
      const [ns, qs, ks, bs] = await Promise.all([XFAccount.neteaseStatus(), XFAccount.qqStatus(), XFAccount.kugouStatus(), XFAccount.bodianStatus ? XFAccount.bodianStatus() : Promise.resolve({ loggedIn: false })]);
      const neLogged = !!(ns && ns.loggedIn);
      const qqLogged = !!(qs && qs.loggedIn);
      const kgLogged = !!(ks && ks.loggedIn);
      const boLogged = !!(bs && bs.loggedIn);
      if (neLogged || qqLogged || kgLogged || boLogged) {
        btnLoginEntry.style.display = "none";
        loginSummary.style.display = "flex";
        loginAvatars.innerHTML = "";
        const addAvatar = (url, ch) => {
          if (url) {
            const img = document.createElement("img");
            img.src = url.replace(/^http:/, "https:");
            img.alt = "";
            img.onerror = () => { img.style.display = "none"; };
            loginAvatars.appendChild(img);
          } else {
            const ph = document.createElement("div");
            ph.className = "login-avatar-placeholder";
            ph.textContent = ch === "netease" ? "云" : (ch === "qq" ? "Q" : (ch === "bodian" ? "波" : "狗"));
            loginAvatars.appendChild(ph);
          }
        };
        if (neLogged) addAvatar(ns.profile && ns.profile.avatarUrl, "netease");
        if (qqLogged) addAvatar(qs.user && qs.user.avatar, "qq");
        if (kgLogged) addAvatar(ks.user && ks.user.avatar, "kugou");
        if (boLogged) addAvatar(bs.user && bs.user.avatar, "bodian");
        const names = [];
        if (neLogged) names.push((ns.profile && ns.profile.nickname) || "网易云");
        if (qqLogged) names.push((qs.user && qs.user.nick) || "QQ");
        if (kgLogged) names.push((ks.user && ks.user.nick) || "酷狗");
        if (boLogged) names.push((bs.user && bs.user.nick) || "波点");
        loginSummaryText.textContent = names.join(" · ") || "已登录";
      } else {
        loginSummary.style.display = "none";
        btnLoginEntry.style.display = "flex";
      }
    } catch (e) { /* 忽略 */ }
  }

  function openAccountTab(tab) {
    accountTab = tab;
    document.querySelectorAll(".acct-tab").forEach((b) => b.classList.toggle("active", b.dataset.atab === tab));
    closeAllPanels();
    accountPanel.classList.add("open");
    renderAccount();
  }

  function closeAllPanels() {
    document.querySelectorAll(".panel.open").forEach((p) => p.classList.remove("open"));
    stopKgQrPoll();   // 关闭面板时停止酷狗二维码轮询
    stopQqQrPoll();   // 关闭面板时停止 QQ 二维码轮询
    stopBodianQrPoll();   // v3.13.0：关闭面板时停止波点二维码轮询
    // 关闭面板时若网易云未登录 → 关闭隐藏登录窗口（避免后台残留）
    if (window.electronAPI.login && window.electronAPI.login.closeWindow) {
      window.electronAPI.login.closeWindow();
    }
  }
  document.querySelectorAll(".panel-close").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      $(btn.dataset.close).classList.remove("open");
    });
  });

  // 菜单项
  $("menu-local").addEventListener("click", (e) => { e.stopPropagation(); moreMenu.classList.remove("open"); openLocalPicker(); });
  $("menu-queue").addEventListener("click", (e) => { e.stopPropagation(); moreMenu.classList.remove("open"); closeAllPanels(); queuePanel.classList.add("open"); renderQueue(); });
  $("menu-playlists").addEventListener("click", (e) => { e.stopPropagation(); moreMenu.classList.remove("open"); closeAllPanels(); playlistsPanel.classList.add("open"); renderPlaylists(); });
  $("menu-settings").addEventListener("click", (e) => { e.stopPropagation(); moreMenu.classList.remove("open"); closeAllPanels(); settingsPanel.classList.add("open"); populateSettings(); });
  $("menu-import").addEventListener("click", (e) => { e.stopPropagation(); moreMenu.classList.remove("open"); openImportDialog(); });
  $("menu-search").addEventListener("click", (e) => { e.stopPropagation(); moreMenu.classList.remove("open"); openSearchPanel(); });

  // ============ 我的音乐（登录后功能：网易云/QQ 歌单·红心·每日推荐·最近听过）============
  const accountPanel = $("account-panel");
  const accountContent = $("account-content");
  const accountStatus = $("account-status");
  let accountTab = "netease";

  // 右上角登录入口点击 → 打开"我的音乐"面板（未登录可在此登录，已登录可管理账号/退出）
  const openAccountPanel = (e) => {
    e.stopPropagation();
    moreMenu.classList.remove("open");
    closeAllPanels();
    accountPanel.classList.add("open");
    renderAccount();
  };
  if (btnLoginEntry) btnLoginEntry.addEventListener("click", openAccountPanel);
  if (loginSummary) loginSummary.addEventListener("click", openAccountPanel);
  updateLoginEntry();   // 初始状态（右上角徽标/登录按钮）

  $("menu-account").addEventListener("click", (e) => {
    e.stopPropagation();
    moreMenu.classList.remove("open");
    closeAllPanels();
    accountPanel.classList.add("open");
    renderAccount();
  });

  document.querySelectorAll(".acct-tab").forEach((btn) => {
    btn.addEventListener("click", () => {
      // 离开网易云 tab → 关闭隐藏登录窗口（避免后台残留）
      // ⚠️ v3.5.4：浏览器预览无 electronAPI → 需空值守卫（否则切 tab 脚本中断）
      if (accountTab === "netease" && btn.dataset.atab !== "netease" && window.electronAPI && window.electronAPI.login) {
        window.electronAPI.login.closeWindow();
      }
      accountTab = btn.dataset.atab;
      document.querySelectorAll(".acct-tab").forEach((b) => b.classList.toggle("active", b === btn));
      renderAccount();
    });
  });

  // 通用：歌单卡片（点击播放）
  function acctPlCardHtml(p) {
    return '<div class="acct-pl-card" data-plid="' + p.id + '" data-server="' + (p.server || "netease") + '">' +
      '<div class="acct-pl-name">' + escapeHtml(p.name) + (p.heart ? ' <span class="acct-heart">♥</span>' : "") + '</div>' +
      '<div class="acct-pl-meta">' + (p.trackCount || 0) + ' 首</div></div>';
  }

  // 通用：歌曲行（播放/加入队列）
  function acctSongRowHtml(s) {
    return '<div class="song-row" data-sid="' + escapeAttr(s.id) + '">' +
      '<div class="song-thumb">' + (s.pic ? '<img src="' + escapeAttr(s.pic) + '" onerror="this.parentNode.textContent=\'♪\';this.remove()">' : "♪") + '</div>' +
      '<div class="song-info"><div class="song-name"></div><div class="song-artist"></div></div>' +
      '<div class="song-actions">' +
      '<button class="act-btn play-btn" data-sact="play">播放</button>' +
      '<button class="act-btn" data-sact="queue">加入队列</button>' +
      '</div></div>';
  }

  function bindAcctSongRows(container, songs) {
    container.querySelectorAll(".song-row").forEach((row, i) => {
      row.querySelector(".song-name").textContent = songs[i].name;
      row.querySelector(".song-artist").textContent = songs[i].artist || "";
      row.addEventListener("click", (e) => {
        const act = e.target.closest("[data-sact]");
        const song = buildOnlineSong(songs[i]);
        if (act && act.dataset.sact === "queue") {
          queue.push(song); renderQueue(); showFeedback("已加入队列");
        } else {
          playSong(song); closeAllPanels();
        }
      });
    });
  }

  // 歌单 → 播放队列
  async function playAccountPlaylist(id, server) {
    try {
      const songs = await XFApi.playlist(id, server);
      if (!songs || !songs.length) { showFeedback("歌单为空或加载失败"); return; }
      queue.push(...songs.map((s) => buildOnlineSong(s)));
      renderQueue();
      playAt(queue.length - songs.length);
      closeAllPanels();
      showFeedback("已载入歌单播放");
    } catch (e) {
      showFeedback("歌单加载失败：" + e.message);
    }
  }

  function loginTipHtml(platform, onLogin) {
    const tip = document.createElement("div");
    tip.className = "acct-login-tip";
    tip.innerHTML =
      '<div>未登录' + platform + '</div>' +
      '<div class="acct-login-btns"><button class="acct-login-btn" id="btn-acct-login">登录 ' + platform + '</button></div>';
    tip.querySelector("#btn-acct-login").addEventListener("click", onLogin);
    return tip;
  }

  function userLineHtml(name, avatar) {
    return '<div class="acct-user-line">' +
      (avatar ? '<img class="acct-user-avatar" src="' + escapeAttr(avatar) + '" onerror="this.style.display=\'none\'">' : '<span class="acct-user-avatar" style="display:inline-flex;align-items:center;justify-content:center;font-size:16px">♪</span>') +
      '<span class="acct-user-name">' + escapeHtml(name) + '</span></div>';
  }

  // ⚠️ v3.5.4：渲染请求序号——快速切 tab 时丢弃过期渲染（防慢请求覆盖新面板内容）
  let _accountRenderSeq = 0;
  async function renderAccount() {
    const seq = ++_accountRenderSeq;
    const tab = accountTab;
    accountContent.innerHTML = '<div class="empty-tip">加载中...</div>';
    accountStatus.textContent = "";
    if (!XFAccount.isElectron) {
      accountContent.innerHTML = '<div class="empty-tip">登录功能需桌面版（浏览器预览不可用）</div>';
      return;
    }
    if (accountTab === "netease") {
      const st = await XFAccount.neteaseStatus();
      if (seq !== _accountRenderSeq) return;
      if (!st.loggedIn) {
        accountStatus.textContent = "未登录";
        accountContent.innerHTML = "";
        renderNeteaseLogin();
        return;
      }
      accountStatus.textContent = st.profile ? st.profile.nickname : "已登录";
      await renderNeteaseAccount(st.profile);
      if (seq !== _accountRenderSeq) return;
    } else if (accountTab === "qq") {
      const st = await XFAccount.qqStatus();
      if (seq !== _accountRenderSeq) return;
      if (!st.loggedIn) {
        accountStatus.textContent = "未登录";
        accountContent.innerHTML = "";
        renderQqLogin();
        return;
      }
      accountStatus.textContent = st.user ? st.user.nick : "已登录";
      await renderQqAccount(st.user);
      if (seq !== _accountRenderSeq) return;
    } else if (accountTab === "bodian") {
      // 波点（v3.13.0）：扫码登录 / 我的歌单
      const st = XFAccount.bodianStatus ? await XFAccount.bodianStatus() : { loggedIn: false };
      if (seq !== _accountRenderSeq) return;
      if (!st.loggedIn) {
        accountStatus.textContent = "未登录";
        accountContent.innerHTML = "";
        renderBodianLogin();
        return;
      }
      accountStatus.textContent = st.user ? st.user.nick : "已登录";
      await renderBodianAccount(st.user);
      if (seq !== _accountRenderSeq) return;
    } else {
      // 酷狗：二维码扫码登录（无风控，二维码 base64 直接显示）
      const st = await XFAccount.kugouStatus();
      if (seq !== _accountRenderSeq) return;
      if (!st.loggedIn) {
        accountStatus.textContent = "未登录";
        accountContent.innerHTML = "";
        renderKugouLogin();
        return;
      }
      accountStatus.textContent = st.user ? st.user.nick : "已登录";
      await renderKugouAccount(st.user);
      if (seq !== _accountRenderSeq) return;
    }
  }

  // ---- 网易云：内嵌二维码登录（v3.4.x，后台隐藏窗口抓官方页 canvas 二维码）----
  let neQrListenerAttached = false;
  let neQrWrap = null;   // 当前活动的二维码容器（切 tab 重建后回调仍能定位）
  async function renderNeteaseLogin() {
    const wrap = document.createElement("div");
    wrap.className = "kg-qr-wrap";
    wrap.innerHTML =
      '<div class="kg-qr-img" id="ne-qr-img"><div class="empty-tip" style="padding:60px 0">正在打开官方登录页...</div></div>' +
      '<div class="kg-qr-status" id="ne-qr-status">正在加载登录二维码...</div>' +
      '<button class="kg-qr-refresh" id="ne-qr-refresh">重新加载</button>';
    accountContent.appendChild(wrap);
    neQrWrap = wrap;
    const imgBox = wrap.querySelector("#ne-qr-img");
    const statusEl = wrap.querySelector("#ne-qr-status");
    const refreshBtn = wrap.querySelector("#ne-qr-refresh");

    const openWindow = () => {
      imgBox.innerHTML = '<div class="empty-tip" style="padding:60px 0">正在打开官方登录页...</div>';
      statusEl.textContent = "正在加载登录二维码...";
      window.electronAPI.login.openWindow();
    };
    refreshBtn.addEventListener("click", () => {
      window.electronAPI.login.closeWindow();
      setTimeout(openWindow, 300);
    });
    // 只注册一次二维码监听（回调通过 neQrWrap 定位当前容器）
    if (!neQrListenerAttached) {
      neQrListenerAttached = true;
      window.electronAPI.login.onQrImage((qrDataUrl) => {
        const w = neQrWrap;
        if (!w || !document.body.contains(w)) return;
        const ib = w.querySelector("#ne-qr-img");
        const st = w.querySelector("#ne-qr-status");
        if (!ib) return;
        ib.innerHTML = '<img src="' + qrDataUrl + '" alt="网易云登录二维码">';
        st.textContent = "请使用网易云 App 扫码登录";
      });
    }
    openWindow();
  }

  // ---- QQ音乐：内嵌二维码登录（v3.4.x，ptlogin2 纯 HTTP，无窗口）----
  let qqQrTimer = null;
  function stopQqQrPoll() {
    if (qqQrTimer) { clearInterval(qqQrTimer); qqQrTimer = null; }
  }
  async function renderQqLogin() {
    stopQqQrPoll();
    const wrap = document.createElement("div");
    wrap.className = "kg-qr-wrap";
    wrap.innerHTML =
      '<div class="kg-qr-img" id="qq-qr-img"><div class="empty-tip" style="padding:60px 0">二维码加载中...</div></div>' +
      '<div class="kg-qr-status" id="qq-qr-status">正在生成二维码...</div>' +
      '<button class="kg-qr-refresh" id="qq-qr-refresh">刷新二维码</button>';
    accountContent.appendChild(wrap);
    const imgBox = wrap.querySelector("#qq-qr-img");
    const statusEl = wrap.querySelector("#qq-qr-status");
    const refreshBtn = wrap.querySelector("#qq-qr-refresh");
    refreshBtn.addEventListener("click", () => {
      stopQqQrPoll();
      statusEl.textContent = "正在生成二维码...";
      startQqQr();
    });
    const startQqQr = async () => {
      try {
        const r = await window.electronAPI.qqmusic.qrKey();
        if (!r || !r.success) {
          imgBox.innerHTML = '<div class="empty-tip" style="padding:60px 0">二维码获取失败</div>';
          statusEl.textContent = (r && r.message) || "获取失败";
          return;
        }
        imgBox.innerHTML = '<img src="' + r.qrDataUrl + '" alt="QQ音乐登录二维码">';
        statusEl.textContent = "请使用 QQ / 手机QQ 扫码登录";
        stopQqQrPoll();
        qqQrTimer = setInterval(async () => {
          // ⚠️ v3.5.4：面板已关闭 → 停止轮询（防 timer 泄漏：关面板后 qrKey await 期间仍 setInterval 持续请求）
          if (!document.body.contains(wrap)) { stopQqQrPoll(); return; }
          try {
            const c = await window.electronAPI.qqmusic.qrCheck();
            if (c.status === 0) {
              stopQqQrPoll();
              statusEl.textContent = "登录成功！";
              XFToast.show({ title: "✓ 登录成功", message: "QQ 音乐", type: "success" });
              updateLoginEntry();
              renderAccount();
              return;
            }
            if (c.status === 67) { statusEl.textContent = "请在手机上确认登录"; return; }
            if (c.status === 66) { statusEl.textContent = "等待扫码..."; return; }
            if (c.status === 65) {
              stopQqQrPoll();
              statusEl.textContent = "二维码已过期，正在刷新...";
              startQqQr();
              return;
            }
            if (c.status === 98 || c.status === 99) {
              stopQqQrPoll();
              statusEl.textContent = c.message || "登录异常，请刷新重试";
              return;
            }
            statusEl.textContent = c.message || "等待扫码...";
          } catch (e) { /* 单次轮询失败忽略 */ }
        }, 2000);
      } catch (e) {
        imgBox.innerHTML = '<div class="empty-tip" style="padding:60px 0">二维码获取失败</div>';
        statusEl.textContent = e.message || "网络错误";
      }
    };
    startQqQr();
  }

  // ---- 酷狗：二维码登录（生成 → 轮询 2s → status=4 成功）----
  let kgQrTimer = null;
  let kgQrKey = "";
  function stopKgQrPoll() {
    if (kgQrTimer) { clearInterval(kgQrTimer); kgQrTimer = null; }
  }
  async function renderKugouLogin() {
    stopKgQrPoll();
    const wrap = document.createElement("div");
    wrap.className = "kg-qr-wrap";
    wrap.innerHTML =
      '<div class="kg-qr-img" id="kg-qr-img"><div class="empty-tip" style="padding:60px 0">二维码加载中...</div></div>' +
      '<div class="kg-qr-status" id="kg-qr-status">正在生成二维码...</div>' +
      '<button class="kg-qr-refresh" id="kg-qr-refresh">刷新二维码</button>';
    accountContent.appendChild(wrap);
    const imgBox = wrap.querySelector("#kg-qr-img");
    const statusEl = wrap.querySelector("#kg-qr-status");
    const refreshBtn = wrap.querySelector("#kg-qr-refresh");
    refreshBtn.addEventListener("click", () => {
      stopKgQrPoll();
      statusEl.textContent = "正在生成二维码...";
      startKgQr();
    });
    // 生成二维码
    const startKgQr = async () => {
      try {
        const r = await window.electronAPI.kugou.qrKey();
        if (!r || !r.success) {
          imgBox.innerHTML = '<div class="empty-tip" style="padding:60px 0">二维码获取失败</div>';
          statusEl.textContent = (r && r.message) || "获取失败";
          return;
        }
        kgQrKey = r.key;
        imgBox.innerHTML = '<img src="' + r.qrDataUrl + '" alt="酷狗登录二维码">';
        statusEl.textContent = "请使用酷狗 App 扫码登录";
        // 轮询（2s）
        stopKgQrPoll();
        kgQrTimer = setInterval(async () => {
          // ⚠️ v3.5.4：面板已关闭 → 停止轮询（防 timer 泄漏）
          if (!document.body.contains(wrap)) { stopKgQrPoll(); return; }
          try {
            const c = await window.electronAPI.kugou.qrCheck(kgQrKey);
            if (c.status === 4) {
              stopKgQrPoll();
              statusEl.textContent = "登录成功！";
              XFToast.show({ title: "✓ 登录成功", message: "酷狗音乐", type: "success" });
              updateLoginEntry();
              renderAccount();
              return;
            }
            if (c.status === 2) { statusEl.textContent = "请在手机上确认登录"; return; }
            if (c.status === 0) {
              // 二维码过期 → 自动刷新
              stopKgQrPoll();
              statusEl.textContent = "二维码已过期，正在刷新...";
              startKgQr();
              return;
            }
            statusEl.textContent = "等待扫码...";
          } catch (e) { /* 单次轮询失败忽略 */ }
        }, 2000);
      } catch (e) {
        imgBox.innerHTML = '<div class="empty-tip" style="padding:60px 0">二维码获取失败</div>';
        statusEl.textContent = e.message || "网络错误";
      }
    };
    startKgQr();
  }

  // ---- 波点（v3.13.0）：扫码登录（qrKey → qrCheck：1 等待 / 2 已扫待确认 / 4 成功 / 0 过期）----
  let bodianQrTimer = null;
  function stopBodianQrPoll() { if (bodianQrTimer) { clearInterval(bodianQrTimer); bodianQrTimer = null; } }
  async function renderBodianLogin() {
    stopBodianQrPoll();
    const wrap = document.createElement("div");
    wrap.className = "kg-qr-wrap";
    wrap.innerHTML =
      '<div class="kg-qr-img" id="bd-qr-img"><div class="empty-tip" style="padding:60px 0">二维码加载中...</div></div>' +
      '<div class="kg-qr-status" id="bd-qr-status">正在生成二维码...</div>' +
      '<button class="kg-qr-refresh" id="bd-qr-refresh">刷新二维码</button>';
    accountContent.appendChild(wrap);
    const imgBox = wrap.querySelector("#bd-qr-img");
    const statusEl = wrap.querySelector("#bd-qr-status");
    const refreshBtn = wrap.querySelector("#bd-qr-refresh");
    refreshBtn.addEventListener("click", () => { stopBodianQrPoll(); statusEl.textContent = "正在生成二维码..."; startBdQr(); });
    const startBdQr = async () => {
      try {
        const r = await window.electronAPI.bodian.qrKey();
        if (!r || !r.success) {
          imgBox.innerHTML = '<div class="empty-tip" style="padding:60px 0">二维码获取失败</div>';
          statusEl.textContent = (r && r.message) || "获取失败";
          return;
        }
        const qrCode = r.qrCode;
        imgBox.innerHTML = '<img src="' + r.qrDataUrl + '" alt="波点音乐登录二维码">';
        statusEl.textContent = "请使用波点音乐 App 扫码登录";
        stopBodianQrPoll();
        bodianQrTimer = setInterval(async () => {
          if (!document.body.contains(wrap)) { stopBodianQrPoll(); return; }
          try {
            const c = await window.electronAPI.bodian.qrCheck(qrCode);
            if (c.status === 4) {
              stopBodianQrPoll();
              statusEl.textContent = "登录成功！";
              XFToast.show({ title: "✓ 登录成功", message: "波点音乐", type: "success" });
              updateLoginEntry();
              renderAccount();
              return;
            }
            if (c.status === 3) { statusEl.textContent = "已确认，正在登录..."; return; }
            if (c.status === 2) { statusEl.textContent = "已扫码，请在手机上确认登录"; return; }
            if (c.status === 1) { statusEl.textContent = "等待扫码..."; return; }
            if (c.status === 0) {
              stopBodianQrPoll();
              const msg = c.message || "";
              if (/过期|expired/i.test(msg)) { statusEl.textContent = "二维码已过期，正在刷新..."; startBdQr(); }
              else { statusEl.textContent = msg || "登录失败，请刷新重试"; }
              return;
            }
            statusEl.textContent = c.message || "等待扫码...";
          } catch (e) { /* 单次轮询失败忽略 */ }
        }, 2000);
      } catch (e) {
        imgBox.innerHTML = '<div class="empty-tip" style="padding:60px 0">二维码获取失败</div>';
        statusEl.textContent = e.message || "网络错误";
      }
    };
    startBdQr();
  }

  // ---- 波点：登录后（用户信息 + 我的歌单）----
  async function renderBodianAccount(user) {
    const wrap = document.createElement("div");
    wrap.innerHTML = userLineHtml(user.nick || "波点用户", user.avatar || "");
    const logoutBtn = document.createElement("button");
    logoutBtn.className = "acct-logout-btn";
    logoutBtn.textContent = "退出登录";
    logoutBtn.addEventListener("click", async () => {
      if (!window.confirm("确定要退出波点登录吗？")) return;
      try { await window.electronAPI.bodian.logout(); } catch (e) {}
      showFeedback("已退出波点");
      stopBodianQrPoll();
      updateLoginEntry();
      renderAccount();
    });
    wrap.appendChild(logoutBtn);

    const pls = (XFAccount.bodianPlaylists ? await XFAccount.bodianPlaylists() : []) || [];
    if (pls.length) {
      const sec = document.createElement("div");
      sec.innerHTML = '<div class="acct-section-title">我的歌单（' + pls.length + '）</div>' +
        '<div class="acct-pl-grid">' + pls.map((p) => acctPlCardHtml(Object.assign({ server: "bodian" }, p))).join("") + '</div>';
      sec.querySelectorAll(".acct-pl-card").forEach((card) => {
        card.addEventListener("click", () => playBodianPlaylist(card.dataset.plid));
      });
      wrap.appendChild(sec);
    }
    if (!wrap.querySelector(".acct-pl-grid")) wrap.innerHTML += '<div class="empty-tip">暂无可用数据</div>';
    accountContent.innerHTML = "";
    accountContent.appendChild(wrap);
  }

  // 播放波点歌单：歌单歌曲需按歌单再拉一次（红心/自建/收藏对应各自 sourceType）
  async function playBodianPlaylist(id) {
    try {
      const pls = (XFAccount.bodianPlaylists ? await XFAccount.bodianPlaylists() : []) || [];
      const pl = pls.find((p) => String(p.id) === String(id));
      if (!pl) { showFeedback("歌单不存在"); return; }
      showFeedback("正在加载波点歌单...");
      const songs = await XFAccount.bodianPlaylistSongs(pl.id, pl.sourceType || 5);
      if (!songs || !songs.length) { showFeedback("歌单为空或加载失败"); return; }
      queue.push(...songs.map((s) => buildOnlineSong(s)));
      renderQueue();
      playAt(queue.length - songs.length);
      closeAllPanels();
      showFeedback("已载入歌单播放");
    } catch (e) {
      showFeedback("歌单加载失败：" + (e.message || ""));
    }
  }

  // ---- 酷狗：登录后（用户信息 + 我的歌单 + 每日推荐）----
  async function renderKugouAccount(user) {
    const wrap = document.createElement("div");
    wrap.innerHTML = userLineHtml(user.nick || "酷狗用户", user.avatar || "");

    // 退出登录
    const logoutBtn = document.createElement("button");
    logoutBtn.className = "acct-logout-btn";
    logoutBtn.textContent = "退出登录";
    logoutBtn.addEventListener("click", async () => {
      if (!window.confirm("确定要退出酷狗登录吗？")) return;
      try { await window.electronAPI.kugou.logout(); } catch (e) {}
      showFeedback("已退出酷狗");
      stopKgQrPoll();
      updateLoginEntry();
      renderAccount();
    });
    wrap.appendChild(logoutBtn);

    // 我的歌单（get_all_list 内嵌歌曲，直接播放）
    const pls = await XFAccount.kugouPlaylists();
    if (pls.length) {
      const sec = document.createElement("div");
      sec.innerHTML = '<div class="acct-section-title">我的歌单（' + pls.length + '）</div>' +
        '<div class="acct-pl-grid">' + pls.map((p) => acctPlCardHtml(Object.assign({ server: "kugou" }, p))).join("") + '</div>';
      sec.querySelectorAll(".acct-pl-card").forEach((card) => {
        card.addEventListener("click", () => playKugouPlaylist(card.dataset.plid));
      });
      wrap.appendChild(sec);
    }

    // 每日推荐
    const daily = await XFAccount.kugouDaily();
    if (daily.songs.length) {
      const sec = document.createElement("div");
      sec.innerHTML = '<div class="acct-section-title">每日推荐（' + daily.songs.length + '）</div>';
      const list = document.createElement("div");
      list.innerHTML = daily.songs.slice(0, 100).map((s) => acctSongRowHtml(s)).join("");
      bindAcctSongRows(list, daily.songs.slice(0, 100));
      sec.appendChild(list);
      wrap.appendChild(sec);
    }

    if (!wrap.querySelector(".acct-pl-grid") && !wrap.querySelector(".song-row")) {
      wrap.innerHTML += '<div class="empty-tip">暂无可用数据</div>';
    }
    accountContent.innerHTML = "";
    accountContent.appendChild(wrap);
  }

  // 酷狗歌单 → 播放队列（歌单数据已内嵌，无需额外接口）
  async function playKugouPlaylist(id) {
    try {
      const pls = await XFAccount.kugouPlaylists();
      const pl = pls.find((p) => String(p.id) === String(id));
      if (!pl || !pl.songs || !pl.songs.length) { showFeedback("歌单为空或加载失败"); return; }
      queue.push(...pl.songs.map((s) => buildOnlineSong(s)));
      renderQueue();
      playAt(queue.length - pl.songs.length);
      closeAllPanels();
      showFeedback("已载入歌单播放");
    } catch (e) {
      showFeedback("歌单加载失败：" + e.message);
    }
  }

  // ---- 网易云 ----
  async function renderNeteaseAccount(profile) {
    const wrap = document.createElement("div");
    wrap.innerHTML = userLineHtml(profile.nickname || "网易云用户", profile.avatarUrl || "");

    // 退出登录（右上角账号管理入口复用本面板）
    const logoutBtn = document.createElement("button");
    logoutBtn.className = "acct-logout-btn";
    logoutBtn.textContent = "退出登录";
    logoutBtn.addEventListener("click", async () => {
      if (!window.confirm("确定要退出网易云登录吗？")) return;
      try { await window.electronAPI.login.logout(); } catch (e) {}
      showFeedback("已退出网易云");
      updateLoginEntry();
      renderAccount();
    });
    wrap.appendChild(logoutBtn);

    // 我的歌单
    const pls = await XFAccount.neteasePlaylists();
    if (pls.length) {
      const sec = document.createElement("div");
      sec.innerHTML = '<div class="acct-section-title">我的歌单（' + pls.length + '）</div>' +
        '<div class="acct-pl-grid">' + pls.map((p) => acctPlCardHtml(Object.assign({ server: "netease" }, p))).join("") + '</div>';
      sec.querySelectorAll(".acct-pl-card").forEach((card) => {
        card.addEventListener("click", () => playAccountPlaylist(card.dataset.plid, "netease"));
      });
      wrap.appendChild(sec);
    }

    // 红心
    const liked = await XFAccount.neteaseLiked();
    if (liked.length) {
      const sec = document.createElement("div");
      sec.innerHTML = '<div class="acct-section-title">红心歌曲（' + liked.length + '）</div>';
      const list = document.createElement("div");
      list.innerHTML = liked.slice(0, 100).map((s) => acctSongRowHtml(s)).join("");
      bindAcctSongRows(list, liked.slice(0, 100));
      sec.appendChild(list);
      wrap.appendChild(sec);
    }

    // 每日推荐
    const daily = await XFAccount.neteaseDaily();
    if (daily.songs.length) {
      const sec = document.createElement("div");
      sec.innerHTML = '<div class="acct-section-title">每日推荐歌曲（' + daily.songs.length + '）</div>';
      const list = document.createElement("div");
      list.innerHTML = daily.songs.map((s) => acctSongRowHtml(s)).join("");
      bindAcctSongRows(list, daily.songs);
      sec.appendChild(list);
      wrap.appendChild(sec);
    }

    // 最近听过 —— ⚠️ v3.5.5 改为本地播放历史（应用内所有平台歌曲，不依赖网易云登录）
    //    过滤 server=local（本地文件在新模板无 file:// 播放入口，仅在线歌可点播）
    try {
      const all = await window.electronAPI.history.list();
      const localRecord = (Array.isArray(all) ? all : []).filter((h) => h.server !== "local");
      if (localRecord.length) {
        const sec = document.createElement("div");
        sec.innerHTML = '<div class="acct-section-title">最近听过（本地，' + localRecord.length + '）</div>';
        const top = localRecord.slice(0, 50);
        const list = document.createElement("div");
        list.innerHTML = top.map((s) => acctSongRowHtml({
          id: s.id || "",
          server: s.server || "netease",
          name: s.name || "",
          artist: s.artist || "",
        })).join("");
        bindAcctSongRows(list, top);
        sec.appendChild(list);
        wrap.appendChild(sec);
      }
    } catch (e) {}

    if (!wrap.querySelector(".acct-pl-grid") && !wrap.querySelector(".song-row")) {
      wrap.innerHTML += '<div class="empty-tip">暂无可用数据</div>';
    }
    accountContent.innerHTML = "";
    accountContent.appendChild(wrap);
  }

  // ---- QQ 音乐 ----
  async function renderQqAccount(user) {
    const wrap = document.createElement("div");
    wrap.innerHTML = userLineHtml(user.nick || "QQ音乐用户", user.avatar || "");

    // 退出登录（右上角账号管理入口复用本面板）
    const logoutBtn = document.createElement("button");
    logoutBtn.className = "acct-logout-btn";
    logoutBtn.textContent = "退出登录";
    logoutBtn.addEventListener("click", async () => {
      if (!window.confirm("确定要退出QQ音乐登录吗？")) return;
      try { await window.electronAPI.qqmusic.logout(); } catch (e) {}
      showFeedback("已退出QQ音乐");
      updateLoginEntry();
      renderAccount();
    });
    wrap.appendChild(logoutBtn);

    const pls = await XFAccount.qqPlaylists();
    if (pls.length) {
      const sec = document.createElement("div");
      sec.innerHTML = '<div class="acct-section-title">我的歌单（' + pls.length + '）</div>' +
        '<div class="acct-pl-grid">' + pls.map((p) => acctPlCardHtml(Object.assign({ server: "qq" }, p))).join("") + '</div>';
      sec.querySelectorAll(".acct-pl-card").forEach((card) => {
        card.addEventListener("click", () => playAccountPlaylist(card.dataset.plid, "qq"));
      });
      wrap.appendChild(sec);
    }

    const collect = await XFAccount.qqCollectPlaylists();
    if (collect.length) {
      const sec = document.createElement("div");
      sec.innerHTML = '<div class="acct-section-title">收藏的歌单（' + collect.length + '）</div>' +
        '<div class="acct-pl-grid">' + collect.map((p) => acctPlCardHtml(Object.assign({ server: "qq" }, p))).join("") + '</div>';
      sec.querySelectorAll(".acct-pl-card").forEach((card) => {
        card.addEventListener("click", () => playAccountPlaylist(card.dataset.plid, "qq"));
      });
      wrap.appendChild(sec);
    }

    const liked = await XFAccount.qqLiked();
    if (liked.length) {
      const sec = document.createElement("div");
      sec.innerHTML = '<div class="acct-section-title">红心歌曲（' + liked.length + '）</div>';
      const list = document.createElement("div");
      list.innerHTML = liked.slice(0, 100).map((s) => acctSongRowHtml(s)).join("");
      bindAcctSongRows(list, liked.slice(0, 100));
      sec.appendChild(list);
      wrap.appendChild(sec);
    }

    const daily = await XFAccount.qqDaily();
    if (daily.songs.length) {
      const sec = document.createElement("div");
      sec.innerHTML = '<div class="acct-section-title">每日推荐（' + daily.songs.length + '）</div>';
      const list = document.createElement("div");
      list.innerHTML = daily.songs.map((s) => acctSongRowHtml(s)).join("");
      bindAcctSongRows(list, daily.songs);
      sec.appendChild(list);
      wrap.appendChild(sec);
    }

    if (!wrap.querySelector(".acct-pl-grid") && !wrap.querySelector(".song-row")) {
      wrap.innerHTML += '<div class="empty-tip">暂无可用数据</div>';
    }
    accountContent.innerHTML = "";
    accountContent.appendChild(wrap);
  }

  // ============ 本地音乐文件夹 ============
  function openLocalPicker() {
    folderInput.value = "";
    folderInput.click();
  }
  folderInput.addEventListener("change", async (e) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    await loadLocalFolder(files);
  });

  async function loadLocalFolder(files) {
    const byDir = {};
    const audioFiles = [];
    for (const f of files) {
      const rel = f.webkitRelativePath || f.name;
      const parts = rel.split("/");
      const dir = parts.slice(0, -1).join("/");
      const name = parts[parts.length - 1];
      if (!byDir[dir]) byDir[dir] = { imgs: [], lrcs: [] };
      const ext = (name.match(/\.([^.]+)$/) || [])[1] || "";
      if (["jpg","jpeg","png","webp","bmp"].includes(ext.toLowerCase())) byDir[dir].imgs.push({ name, file: f });
      else if (ext.toLowerCase() === "lrc") byDir[dir].lrcs.push({ name, file: f });
      else if (["mp3","flac","wav","ogg","m4a","aac","wma","opus"].includes(ext.toLowerCase())) audioFiles.push(f);
    }

    const loaded = [];
    for (const f of audioFiles) {
      const rel = f.webkitRelativePath || f.name;
      const parts = rel.split("/");
      const dir = parts.slice(0, -1).join("/");
      const name = parts[parts.length - 1];
      const base = name.replace(/\.[^.]+$/, "");
      const bucket = byDir[dir] || { imgs: [], lrcs: [] };

      let tag = { title: "", artist: "", cover: null };
      try { tag = parseAudioTags(new Uint8Array(await f.arrayBuffer())); } catch (err) {}

      const nameParts = parseFileName(base);

      let coverUrl = null;
      if (!tag.cover) {
        const imgCandidates = [
          ...bucket.imgs.filter((i) => i.name.replace(/\.[^.]+$/, "").toLowerCase() === base.toLowerCase()),
          ...bucket.imgs.filter((i) => ["cover","folder","album","front","artwork","albumart"].includes(i.name.replace(/\.[^.]+$/, "").toLowerCase())),
          ...bucket.imgs,
        ];
        if (imgCandidates.length) coverUrl = URL.createObjectURL(imgCandidates[0].file);
      } else {
        coverUrl = URL.createObjectURL(new Blob([tag.cover], { type: "image/jpeg" }));
      }

      let lrcText = null;
      const lrcFile = bucket.lrcs.find((l) => l.name.replace(/\.[^.]+$/, "").toLowerCase() === base.toLowerCase()) || bucket.lrcs[0];
      if (lrcFile) lrcText = await lrcFile.file.text();

      loaded.push({
        type: "local",
        name: tag.title || nameParts.title || base,
        artist: tag.artist || nameParts.artist || "未知歌手",
        url: URL.createObjectURL(f),
        cover: coverUrl,
        lrc: lrcText,
        source: "本地音乐",
        // ⚠️ 持久化用：绝对目录 + 文件名（blob URL reload 即失效，恢复时用 file:// 直播）
        folder: f.path ? f.path.replace(/[\\/][^\\/]+$/, "") : "",
        fileName: f.name || name,
      });
    }
    if (!loaded.length) { showFeedback("未找到音频文件"); return; }
    // ⚠️ 记住选择的根目录 → 写入主进程 musicFolder（跨模板共享：经典模板/下次启动自动加载）
    if (XFStore.isElectron && audioFiles.length) {
      const f0 = audioFiles[0];
      const abs = f0.path || "";
      const rel = (f0.webkitRelativePath || "").split("/").join("\\");
      let root = "";
      if (abs && rel && abs.endsWith(rel)) root = abs.slice(0, abs.length - rel.length);
      else if (abs) root = abs.replace(/[\\/][^\\/]*$/, "");
      if (root) {
        settings.musicFolder = root;
        XFStore.saveSettings({ musicFolder: root }).catch(() => {});
      }
    }
    // 本地歌曲加入队列
    queue.push(...loaded);
    renderQueue();
    scheduleSaveState();
    showFeedback("已加载 " + loaded.length + " 首本地音乐");
    if (currentIdx < 0) playAt(0);
    else showFeedback("已加入队列 " + loaded.length + " 首本地音乐");
    const label = $("menu-local").querySelector("span");
    if (label) label.textContent = "重新选择文件夹";
  }

  // 文件名解析：`歌手 - 歌名`
  function parseFileName(base) {
    const idx = base.indexOf(" - ");
    if (idx > 0) {
      const artist = base.slice(0, idx).trim();
      const title = base.slice(idx + 3).trim();
      if (artist && title) return { artist, title };
    }
    return { artist: "", title: base.trim() };
  }

  // 音频标签解析（ID3v2 / FLAC）
  function parseAudioTags(buf) {
    const out = { title: "", artist: "", cover: null };
    const isMp3 = buf[0] === 0x49 && buf[1] === 0x44 && buf[2] === 0x33;
    const isFlac = buf[0] === 0x66 && buf[1] === 0x4c && buf[2] === 0x61 && buf[3] === 0x43;
    if (isMp3) parseId3(buf, out);
    else if (isFlac) parseFlac(buf, out);
    return out;
  }

  function readSyncsafe(buf, off, len) {
    let v = 0;
    for (let i = 0; i < len; i++) v = (v << 7) | (buf[off + i] & 0x7f);
    return v;
  }
  function decodeText(buf, off, sz) {
    try {
      const enc = buf[off];
      let p = off + 1;
      if (enc === 1 || enc === 2) {
        let bytes = buf.slice(p, off + sz);
        while (bytes.length && bytes[bytes.length - 1] === 0) bytes = bytes.subarray(0, bytes.length - 1);
        return new TextDecoder("utf-16le").decode(bytes).replace(/\0/g, "").trim();
      }
      if (enc === 3) return new TextDecoder("utf-8").decode(buf.slice(p, off + sz)).replace(/\0/g, "").trim();
      return new TextDecoder("iso-8859-1").decode(buf.slice(p, off + sz)).replace(/\0/g, "").trim();
    } catch (e) { return ""; }
  }
  function parseId3(buf, out) {
    if (buf.length < 10) return;
    const ver = buf[3];
    const size = readSyncsafe(buf, 6, 4);
    let off = 10;
    const end = Math.min(buf.length, 10 + size);
    if (ver === 2) {
      while (off + 6 <= end) {
        const id = String.fromCharCode(buf[off], buf[off+1], buf[off+2]);
        const sz = (buf[off+3] << 16) | (buf[off+4] << 8) | buf[off+5];
        const d = off + 6;
        if (sz <= 0 || d + sz > buf.length) break;
        if (id === "TT2") out.title = decodeText(buf, d, sz);
        else if (id === "TP1") out.artist = decodeText(buf, d, sz);
        else if (id === "PIC") out.cover = parseApic(buf, d, sz, true);
        off = d + sz;
      }
    } else {
      while (off + 10 <= end) {
        const id = String.fromCharCode(buf[off], buf[off+1], buf[off+2], buf[off+3]);
        const sz = ver === 4 ? readSyncsafe(buf, off + 4, 4) : buf.readUInt32BE(off + 4);
        const d = off + 10;
        if (sz <= 0 || d + sz > buf.length) break;
        if (id === "TIT2") out.title = decodeText(buf, d, sz);
        else if (id === "TPE1") out.artist = decodeText(buf, d, sz);
        else if (id === "APIC") out.cover = parseApic(buf, d, sz, false);
        off = d + sz;
      }
    }
  }
  function parseApic(buf, off, sz, v22) {
    try {
      let p = off + 1;
      let mime;
      if (v22) { p += 3; } else {
        let e = p;
        while (e < off + sz && buf[e] !== 0) e++;
        p = e + 1;
      }
      p += 1;
      while (p < off + sz && buf[p] !== 0) p++;
      p += 1;
      if (buf[p] === 0) p += 1;
      const data = buf.slice(p, off + sz);
      if (data.length > 0) return data;
    } catch (e) {}
    return null;
  }
  function parseFlac(buf, out) {
    let off = 4, last = false;
    while (off + 4 <= buf.length && !last) {
      const header = buf.readUInt32BE(off);
      last = (header & 0x80000000) !== 0;
      const type = (header >> 24) & 0x7f;
      const size = header & 0x00ffffff;
      off += 4;
      if (off + size > buf.length) break;
      if (type === 6) {
        try {
          let p = off + 4;
          const mimeLen = buf.readUInt32BE(p); p += 4 + mimeLen;
          const descLen = buf.readUInt32BE(p); p += 4 + descLen;
          p += 16;
          const dataLen = buf.readUInt32BE(p); p += 4;
          if (dataLen > 0 && p + dataLen <= buf.length) out.cover = buf.slice(p, p + dataLen);
        } catch (e) {}
      } else if (type === 4) {
        try {
          let p = off + 4;
          const vendorLen = buf.readUInt32LE(p); p += 4 + vendorLen;
          const count = buf.readUInt32LE(p); p += 4;
          for (let i = 0; i < Math.min(count, 50); i++) {
            const clen = buf.readUInt32LE(p); p += 4;
            const s = new TextDecoder("utf-8").decode(buf.slice(p, p + clen));
            p += clen;
            const eq = s.indexOf("=");
            if (eq > 0) {
              const k = s.slice(0, eq).toUpperCase(), v = s.slice(eq + 1);
              if (k === "TITLE" && !out.title) out.title = v;
              else if (k === "ARTIST" && !out.artist) out.artist = v;
            }
          }
        } catch (e) {}
      }
      off += size;
    }
  }

  // ============ 队列渲染 ============
  // 把队列中某首歌设为"下一曲播放"（插入到当前播放之后）
  function moveToNext(idx) {
    if (idx < 0 || idx >= queue.length) return;
    if (idx === currentIdx) { showFeedback("当前播放的歌曲不能设为下一曲"); return; }
    const [song] = queue.splice(idx, 1);
    if (idx < currentIdx) currentIdx--;   // 从前面移除 → 当前索引前移
    let target = Math.max(0, Math.min(currentIdx + 1, queue.length));
    queue.splice(target, 0, song);
    renderQueue();
    scheduleSaveState();
    XFToast.show({ title: "⏭ 已设为下一曲", message: song.name || "", type: "info" });
  }

  // v3.10.2：老队列元数据自愈（只跑一次）
  //   ① 网易云歌：当时「歌单取歌」只拿到 pic_id、没有 pic → 队列整列 ♪
  //   ② QQ 歌：歌单只给 singer、artist 没落库 → 模板五标题显示「未知歌手」
  let _metaHealed = false;
  async function healQueueMeta() {
    if (_metaHealed) return;
    if (!XFStore.isElectron || !window.XFApi) return;
    _metaHealed = true;
    let hit = 0;
    // 网易云：真封面文件名是 18 位 picId（1099511...）；老版本把「歌曲 id」拼在末尾 → 实测 404，也要重取
    const badNePic = (u) => {
      if (!u) return true;
      const m = /(\d{5,})\.(?:jpg|jpeg|png|webp)/i.exec(u);
      return !!(m && String(m[1]).length < 15);
    };
    const ne = queue.filter((s) => s.type === "online" && s.server === "netease"
      && /^\d+$/.test(String(s.id || "")) && badNePic(s.cover));
    if (ne.length && typeof XFApi.picBatch === "function") {
      try {
        const map = await XFApi.picBatch(ne.map((s) => s.id), "netease");
        ne.forEach((s) => { const u = map[String(s.id)]; if (u) { s.cover = u; hit++; } });
      } catch (e) { /* 补封面失败不影响播放 */ }
    }
    // QQ：老版本把「歌曲 mid」当专辑 mid 拼封面 CDN → 实测 404，也算坏封面
    const badQqPic = (s) => !s.cover || String(s.cover).includes(String(s.id));
    const qq = queue.filter((s) => s.type === "online" && (s.server === "qq" || s.server === "tencent")
      && /^[0-9A-Za-z]{10,20}$/.test(String(s.id || "")) && (!s.artist || badQqPic(s)));
    if (qq.length && typeof XFApi.infoBatch === "function") {
      try {
        const map = await XFApi.infoBatch(qq.map((s) => s.id), "qq");
        qq.forEach((s) => {
          const m = map[String(s.id)];
          if (!m) return;
          if (!s.artist && m.artist) { s.artist = m.artist; hit++; }
          if (m.pic && badQqPic(s)) { s.cover = m.pic; hit++; }
        });
      } catch (e) { /* 同上 */ }
    }
    if (hit) { renderQueue(); updateNowPlaying(); scheduleSaveState(); }
  }

  function renderQueue() {
    queueCount.textContent = queue.length + " 首";
    queueList.innerHTML = "";
    if (!queue.length) {
      queueList.innerHTML = '<div class="empty-tip">队列为空 · 搜索歌曲或选择音乐文件夹</div>';
      return;
    }
    healQueueMeta();
    queue.forEach((s, i) => {
      const row = document.createElement("div");
      row.className = "song-row" + (i === currentIdx ? " playing" : "");
      const thumb = s.cover ? '<img src="' + escapeAttr(s.cover) + '" onerror="this.parentNode.textContent=\'♪\';this.remove()">' : "♪";
      const dlBtn = s.type === "online" && s.id ? '<button class="act-btn" data-dl="' + i + '">下载</button>' : "";
      row.innerHTML =
        '<div class="song-thumb">' + thumb + '</div>' +
        '<div class="song-info"><div class="song-name"></div><div class="song-artist"></div></div>' +
        '<div class="song-actions"><button class="act-btn play-btn" data-idx="' + i + '">播放</button>' +
        '<button class="act-btn" data-next="' + i + '" title="设为下一曲播放">下一曲</button>' +
        dlBtn +
        '<button class="act-btn" data-rm="' + i + '">移除</button></div>';
      row.querySelector(".song-name").textContent = s.name;
      row.querySelector(".song-artist").textContent = (s.artist || "") + (s.source ? " · " + s.source : "");
      row.addEventListener("click", (e) => {
        if (e.target.closest("[data-dl]")) {
          const idx = parseInt(e.target.closest("[data-dl]").dataset.dl);
          downloadOnlineSong(queue[idx]);
          return;
        }
        if (e.target.closest("[data-next]")) {
          moveToNext(parseInt(e.target.closest("[data-next]").dataset.next));
          return;
        }
        if (e.target.closest("[data-rm]")) {
          const idx = parseInt(e.target.closest("[data-rm]").dataset.rm);
          queue.splice(idx, 1);
          if (idx === currentIdx) {
            // ⚠️ v3.11.0：队列里还有歌时别直接置 -1 —— 原来点播放会提示"请先搜索歌曲"
            //   现在指向被删位置上的那首（删末尾则指上一首），只换 UI 不自动播放
            currentIdx = queue.length ? Math.min(idx, queue.length - 1) : -1;
            playing = false;
            try { audio.pause(); audio.removeAttribute("src"); audio.load(); } catch (e) {}
            updatePlayIcon();
            if (currentIdx >= 0) { updateNowPlaying(); renderQueue(); }
            else resetNowPlayingUI();
          }
          else if (idx < currentIdx) currentIdx--;
          renderQueue();
          scheduleSaveState();
          return;
        }
        if (e.target.closest("[data-idx]")) playAt(parseInt(e.target.closest("[data-idx]").dataset.idx));
        else playAt(i);
      });
      queueList.appendChild(row);
    });
  }
  // 清空"正在播放"的 UI 状态（队列清空 / 当前曲被移除时调用）
  function resetNowPlayingUI() {
    coverImg.src = "";
    coverImg.classList.remove("show");
    setStageBgCover("");
    document.body.classList.remove("playing");
    document.body.classList.add("paused");
    ttName.textContent = "小风音乐";
    ttArtist.textContent = "此刻聆听";
    lastLyricIdx = -1;
    stCur.style.removeProperty("--scan-p");
    clearTimeout(_swapTm1); clearTimeout(_swapTm2);
    stage.classList.remove("swapping", "entering");
    renderStage(null, -1);
    progressFill.style.width = "0%";
    timeCurrent.textContent = "0:00";
    timeTotal.textContent = "0:00";
    // 桌面歌词：清空 + 停止
    forwardDl({ type: "trackchange", track: null });
    forwardDl({ type: "playstate", playing: false });
    forwardDl({ type: "timeupdate", currentTime: 0, duration: 0 });
  }

  $("btn-clear-queue").addEventListener("click", () => {
    queue = [];
    currentIdx = -1;
    playing = false;
    audio.pause();
    audio.src = "";
    updatePlayIcon();
    resetNowPlayingUI();
    renderQueue();
    savePlayerState();
  });

  function escapeAttr(s) { return String(s || "").replace(/["'<>]/g, (c) => ({'"':"&quot;","'":"&#39;","<":"&lt;",">":"&gt;"}[c])); }

  // 搜索面板高亮当前播放
  function renderSearchHighlight() {
    // 搜索结果行的高亮由 renderSearch 内部维护（通过 dataset）
    document.querySelectorAll("#search-results .song-row").forEach((row) => {
      const id = row.dataset.sid;
      row.classList.toggle("playing", curSong() && String(curSong().id) === String(id));
    });
  }

  // ============ 在线搜索（XFApi：桌面版主进程 / 浏览器 Meting）============
  let searchResultsData = [];
  // 当前搜索关键词 + 当前渠道（切换渠道 tab 自动用关键词重新搜索）
  let lastKeyword = "";
  let lastServer = localStorage.getItem("xf-search-server") || "netease";
  // v3.4.0 移除全民K歌：本地残留的旧渠道值（gqh/tencent）回退到有效渠道
  if (window.XFSearch && !XFSearch.CHANNELS.some((c) => c.id === lastServer)) {
    lastServer = lastServer === "tencent" ? "qq" : "netease";
    localStorage.setItem("xf-search-server", lastServer);
  }

  // 渠道栏：共享模块渲染（网易云/QQ/酷狗/歌曲宝，v3.4.0 移除全民K歌）
  function renderChannels() {
    if (!searchChannels) return;
    if (window.XFSearch) {
      XFSearch.populateTabs(searchChannels, lastServer);
    }
    searchChannels.querySelectorAll(".ch-tab").forEach((t) => {
      t.classList.toggle("active", t.dataset.server === lastServer);
    });
  }
  if (searchChannels) {
    searchChannels.addEventListener("click", (e) => {
      const tab = e.target.closest(".ch-tab");
      if (!tab) return;
      const server = tab.dataset.server;
      if (server === lastServer) return;
      lastServer = server;
      localStorage.setItem("xf-search-server", server);
      renderChannels();
      // 切换渠道：用当前关键词自动重新搜索
      if (lastKeyword) performSearch(lastKeyword);
    });
  }

  // ⚠️ v3.5.4：搜索请求序号——快速切渠道/改关键词时丢弃过期响应（旧结果不覆盖新结果）
  let _searchSeq = 0;
  async function performSearch(kw) {
    const seq = ++_searchSeq;
    const server = lastServer;
    searchResults.innerHTML = '<div class="empty-tip">搜索中...</div>';
    searchStatus.textContent = "正在搜索";
    try {
      const data = await XFApi.search(kw, server);
      if (seq !== _searchSeq) return; // 已被更新的搜索取代
      if (!Array.isArray(data) || !data.length) {
        searchResults.innerHTML = '<div class="empty-tip">没有找到相关歌曲</div>';
        searchStatus.textContent = "0 结果";
        searchResultsData = [];
        return;
      }
      searchResultsData = data;
      searchStatus.textContent = data.length + " 结果";
      renderSearch(data);
    } catch (e) {
      if (seq !== _searchSeq) return;
      searchResults.innerHTML = '<div class="empty-tip">' + escapeHtml(e.message) + '</div>';
      searchStatus.textContent = "失败";
    }
  }

  function renderSearch(data) {
    searchResults.innerHTML = "";
    data.forEach((s, i) => {
      const row = document.createElement("div");
      row.className = "song-row";
      row.dataset.sid = s.id || ""; // ⚠️ v3.5.4：高亮比对用歌曲 id（原来存 url/pic，与 curSong().id 永不相等 → 播放中无高亮）
      row.innerHTML =
        '<div class="song-thumb">' +
        (s.pic ? '<img src="' + escapeAttr(s.pic) + '" onerror="this.parentNode.textContent=\'♪\';this.remove()">' : "♪") +
        '</div>' +
        '<div class="song-info"><div class="song-name"></div><div class="song-artist"></div></div>' +
        '<div class="song-actions">' +
        '<button class="act-btn play-btn" data-act="play">播放</button>' +
        '<button class="act-btn" data-act="queue">加入队列</button>' +
        '<button class="act-btn" data-act="download">下载</button>' +
        '</div>';
      row.querySelector(".song-name").textContent = s.name || s.title || "";
      row.querySelector(".song-artist").textContent = s.artist || s.author || "";
      row.addEventListener("click", (e) => {
        const act = e.target.closest("[data-act]");
        const song = buildOnlineSong(s);
        if (act) {
          if (act.dataset.act === "play") { playSong(song); closeAllPanels(); }
          else if (act.dataset.act === "queue") { queue.push(song); renderQueue(); showFeedback("已加入队列"); }
          else if (act.dataset.act === "download") downloadOnlineSong(s);
        } else {
          playSong(song);
          closeAllPanels();
        }
      });
      searchResults.appendChild(row);
    });
  }

  // 在线歌曲对象（统一结构：id/server 供歌词与下载使用）
  function buildOnlineSong(s) {
    return {
      type: "online",
      id: s.id || s.url || "",
      server: s.server || lastServer,
      name: s.name || s.title || "未知歌曲",
      // v3.10.2：QQ 歌单的歌手字段叫 singer（字符串/数组），原来只读 artist → 「未知歌手」
      artist: s.artist || s.author || (Array.isArray(s.singer)
        ? s.singer.map((x) => (x && x.name) || x || "").filter(Boolean).join(" / ")
        : (s.singer || "")),
      url: s.url || "",
      // v3.13.0：freeSign 随歌曲进入队列（波点取址依赖）
      freeSign: s.freeSign || "",
      cover: s.pic || "",
      lrcUrl: s.lrcUrl || s.lrc || "",
      lrc: null,  // 需要时单独拉取
      source: sourceName(s.server || lastServer),
    };
  }

  function sourceName(server) {
    return window.XFSearch ? XFSearch.channelName(server) : server;
  }

  // 在线歌词拉取（桌面版主进程含逐字 yrc/qrc；浏览器回退 lrcUrl 签名地址）
  async function fetchOnlineLrc(song) {
    if (song._lrcFetched) return;
    song._lrcFetched = true;
    try {
      let text = "";
      if (XFStore.isElectron && song.id && song.server) {
        const r = await XFApi.lyric(song.id, song.server, song.name, song.artist);
        if (r && r.lyric) {
          text = r.lyric;
          song.tlyric = r.tlyric || "";
          song.yrc = r.qrc || r.yrc || "";
        }
      }
      if (!text && song.lrcUrl) {
        // ⚠️ v3.6.0：webSecurity 已恢复 true，渲染层裸 fetch 跨域会被 CORS 拦 → 走主进程代取
        if (XFStore.isElectron && window.electronAPI && window.electronAPI.net) {
          text = (await window.electronAPI.net.getText(song.lrcUrl)) || "";
        } else {
          const res = await fetch(song.lrcUrl);
          text = await res.text();
        }
      }
      if (!text) { song._lines = []; return; }
      song.lrc = text;
      // ⚠️ v3.6.0：LRC + 逐字（QRC/YRC）合并逻辑统一走 XFLyrics.buildLines（三模板共用唯一真源）
      song._lines = XFLyrics.buildLines(text, song.yrc, { timeUnit: "ms" });
      // ⚠️ v3.11.0：翻译单独存一条时间轴 —— 之前 tlyric 只存进 song.tlyric 却没人读，
      //   开关打开也没效果。翻译行数是原文子集，必须按时间匹配（不能按下标对齐）。
      song._tLines = XFLyrics.parseTranslation(song.tlyric);
      // 若当前正在播放这首，刷新歌词显示
      if (curSong() === song) {
        lastLyricIdx = -1;
        if (!song._lines.length) {
          renderStage(null, -1);
        }
      }
    } catch (e) { /* 歌词获取失败忽略 */ }
  }

  // 在线下载（桌面版主进程落盘 + 进度；浏览器 a 标签）
  function downloadOnlineSong(s) {
    const name = s.name || s.title || "song";
    const artist = s.artist || s.author || "";
    if (XFStore.isElectron && s.id) {
      XFApi.download(s.id, s.server || lastServer, name, artist, s.pic || s.cover || "");
      showFeedback("开始下载：" + name);
      return;
    }
    if (s.url) {
      const a = document.createElement("a");
      a.href = s.url;
      a.download = (artist ? artist + " - " : "") + name + ".mp3";
      a.rel = "noopener";
      document.body.appendChild(a);
      a.click();
      a.remove();
      showFeedback("开始下载：" + name);
    } else {
      showFeedback("该歌曲无可用下载地址");
    }
  }

  // ============ 在线搜索入口（面板内输入，回车搜索）============
  function openSearchPanel() {
    closeAllPanels();
    moreMenu.classList.remove("open");
    searchPanel.classList.add("open");
    renderChannels();
    searchInput.focus();
    // 面板已有关键词结果时保持显示
    if (searchResultsData.length) renderSearch(searchResultsData);
  }
  searchInput.addEventListener("keydown", (e) => {
    if (e.key !== "Enter") return;
    const kw = searchInput.value.trim();
    if (!kw) { showFeedback("请输入歌名"); searchInput.focus(); return; }
    lastKeyword = kw;
    renderChannels();
    performSearch(kw);
  });

  // ============ 歌单管理（XFStore：桌面版主进程 / 浏览器 localStorage）============
  let playlistsCache = [];
  // 桌面版歌单列表首项为"本地音乐"（虚拟歌单）时，真实歌单下标需要 +1 偏移
  function getPlaylistOffset() {
    return (playlistsCache[0] && playlistsCache[0].source === "local") ? 1 : 0;
  }
  async function refreshPlaylists() {
    try {
      const list = await XFStore.getPlaylists();
      playlistsCache = Array.isArray(list) ? list : [];
      renderPlaylists();
      return playlistsCache;
    } catch (e) {
      playlistsCache = [];
      renderPlaylists();
      return playlistsCache;
    }
  }

  function renderPlaylists() {
    const list = playlistsCache;
    plCount.textContent = list.length + " 个";
    playlistsList.innerHTML = "";
    if (!list.length) {
      playlistsList.innerHTML = '<div class="empty-tip">还没有歌单 · 下方输入名称新建，或菜单「导入歌单」</div>';
      return;
    }
    list.forEach((pl, pi) => {
      const card = document.createElement("div");
      card.className = "pl-card";
      const isLocalPl = pl.source === "local";
      const head = document.createElement("div");
      head.className = "pl-card-head";
      head.innerHTML =
        '<span class="pl-card-name"></span>' +
        '<span class="pl-card-count">' + (pl.songs ? pl.songs.length : 0) + ' 首</span>' +
        '<div class="pl-card-actions">' +
        '<button class="act-btn play-btn" data-pl-act="play">播放</button>' +
        (isLocalPl ? "" :
        '<button class="act-btn" data-pl-act="rename">重命名</button>' +
        '<button class="act-btn" data-pl-act="del">删除</button>') +
        '</div>';
      head.querySelector(".pl-card-name").textContent = pl.name;
      head.addEventListener("click", (e) => {
        const btn = e.target.closest("[data-pl-act]");
        if (!btn) { card.classList.toggle("open"); return; }
        const act = btn.dataset.plAct;
        const offset = getPlaylistOffset();
        if (act === "play") {
          queue.push(...(pl.songs || []).map((s) => Object.assign({}, s)));
          renderQueue();
          playAt(queue.length - (pl.songs ? pl.songs.length : 0));
          showFeedback("已载入歌单「" + pl.name + "」");
        } else if (act === "rename") {
          // ⚠️ v3.11.0：Electron 不支持 window.prompt（直接 throw），改用页面内输入弹层
          XFDialog.input({ title: "重命名歌单", value: pl.name, okText: "重命名" }).then((nn) => {
            if (nn && nn.trim()) {
              XFStore.renamePlaylist(pi - offset, nn.trim()).then(refreshPlaylists);
            }
          });
        } else if (act === "del") {
          if (confirm("删除歌单「" + pl.name + "」？")) {
            XFStore.removePlaylist(pi - offset).then(refreshPlaylists);
          }
        }
      });
      // 歌曲子列表
      const body = document.createElement("div");
      body.className = "pl-card-body";
      pl.songs.forEach((s, si) => {
        const row = document.createElement("div");
        row.className = "song-row";
        const dlBtn = s.type === "online" && s.id ? '<button class="act-btn" data-dlpl="' + si + '">下载</button>' : "";
        row.innerHTML =
          '<div class="song-thumb">' + (s.cover ? '<img src="' + escapeAttr(s.cover) + '" onerror="this.parentNode.textContent=\'♪\';this.remove()">' : "♪") + '</div>' +
          '<div class="song-info"><div class="song-name"></div><div class="song-artist"></div></div>' +
          '<div class="song-actions">' + dlBtn +
          '<button class="act-btn" data-rm="' + si + '">移除</button></div>';
        row.querySelector(".song-name").textContent = s.name;
        row.querySelector(".song-artist").textContent = s.artist || "";
        row.addEventListener("click", (e) => {
          if (e.target.closest("[data-dlpl]")) {
            const si2 = parseInt(e.target.closest("[data-dlpl]").dataset.dlpl);
            downloadOnlineSong(pl.songs[si2]);
            return;
          }
          if (e.target.closest("[data-rm]")) {
            const si = parseInt(e.target.closest("[data-rm]").dataset.rm);
            const offset = getPlaylistOffset();
            XFStore.removeSong(pi - offset, si).then(refreshPlaylists);
            return;
          }
          playSong(Object.assign({}, s));
        });
        body.appendChild(row);
      });
      if (!pl.songs.length) body.innerHTML = '<div class="empty-tip" style="padding:14px">空歌单</div>';
      card.appendChild(head);
      card.appendChild(body);
      playlistsList.appendChild(card);
    });
  }

  $("btn-new-playlist").addEventListener("click", async () => {
    const name = $("new-pl-name").value.trim();
    if (!name) { showFeedback("请输入歌单名称"); return; }
    await XFStore.addPlaylist(name, []);
    $("new-pl-name").value = "";
    refreshPlaylists();
    showFeedback("已创建歌单「" + name + "」");
  });

  function renderPlaylistsIfOpen() {
    if (playlistsPanel.classList.contains("open")) renderPlaylists();
  }

  // ============ 导入歌单（XFApi：桌面版主进程支持 QQ 短链 / 浏览器 Meting）============
  function openImportDialog() {
    // ⚠️ v3.11.0：原来用 prompt，Electron 直接 throw → 点「导入歌单」毫无反应
    XFDialog.input({
      title: "导入歌单",
      message: "粘贴网易云 / QQ 音乐歌单链接或歌单 ID\n示例：\n网易云 https://music.163.com/playlist?id=123\nQQ https://y.qq.com/n/ryqq/playlist/123",
      placeholder: "https://music.163.com/playlist?id=...",
      okText: "解析",
    }).then((url) => {
      if (!url || !url.trim()) return;
      importPlaylist(url.trim());
    });
  }

  async function importPlaylist(input) {
    const s = String(input).trim();
    showFeedback("正在解析歌单...");
    try {
      const result = await XFApi.importPlaylist(s);
      if (!result || !result.songs || !result.songs.length) {
        showFeedback("歌单为空或无法解析（QQ分享短链需桌面版）");
        return;
      }
      const name = (await XFDialog.input({
        title: "歌单名称",
        message: "默认取歌单标题，留空则用「导入歌单」",
        value: result.name || "导入歌单",
      })) || "导入歌单";
      const songs = result.songs.map((x) => ({
        type: "online",
        name: x.name || "",
        artist: x.artist || "",
        id: x.id || "",
        server: x.server || result.server || "netease",
        url: x.url || "",
        cover: x.pic || "",
        lrcUrl: x.lrcUrl || "",
        lrc: null,
        source: (result.server === "tencent" || x.server === "qq") ? "QQ音乐" : "网易云",
      }));
      await XFStore.addPlaylist(name, songs);
      refreshPlaylists();
      showFeedback("已导入 " + songs.length + " 首到歌单「" + name + "」");
    } catch (e) {
      showFeedback("导入失败：" + e.message);
    }
  }

  // ============ 幻灯片背景（图片 + 视频混合，双视频交叉淡入淡出）============
  let slides = [];
  let slideIdx = -1;
  let slideTimer = null;
  let slideLoading = false;
  let slideUsingImgFront = false;   // 当前显示的图片层
  let slideActiveVideo = null;      // 当前播放的视频
  let slideVideoEndBound = null;
  let slideVideoFallback = null;
  const slideImgBack = $("slide-img-back");
  const slideImgFront = $("slide-img-front");
  const slideVideoBack = $("slide-video-back");
  const slideVideoFront = $("slide-video-front");

  // 导入背景后进入 B 状态布局（模板三：仅淡出默认渐变层，无布局变换）
  function slideSetBgMode(on) {
    document.body.classList.toggle("bg-imported", on);
  }

  function slideHideLayer(el) { if (el) el.classList.remove("on"); }

  function slidePauseVideos() {
    slideVideoFront.pause();
    slideVideoBack.pause();
  }
  function slideClearVideoWatch() {
    if (slideVideoEndBound && slideActiveVideo) {
      slideActiveVideo.removeEventListener("ended", slideVideoEndBound);
    }
    slideVideoEndBound = null;
    if (slideVideoFallback) { clearTimeout(slideVideoFallback); slideVideoFallback = null; }
  }

  // 播放视频：ended 驱动切下一张（30s 兜底防卡死）
  function slidePlayVideo(el) {
    slideActiveVideo = el;
    el.classList.add("on");
    el.currentTime = 0;
    el.play().catch(() => {});
    slideVideoEndBound = () => { slideVideoEndBound = null; slideNext(); };
    el.addEventListener("ended", slideVideoEndBound, { once: true });
    slideVideoFallback = setTimeout(() => {
      if (slideVideoEndBound) {
        el.removeEventListener("ended", slideVideoEndBound);
        slideVideoEndBound = null;
      }
      slideNext();
    }, 30000);
  }

  function slideNext() {
    if (!slides.length || slideLoading) return;
    slideIdx = (slideIdx + 1) % slides.length;
    slideShow(slideIdx);
  }

  function slideShow(i) {
    const s = slides[i];
    if (!s) return;
    slideClearVideoWatch();
    if (s.type === "video") {
      // 视频：双缓冲交叉淡入淡出（视频由 ended 驱动，图片定时器暂停）
      if (slideTimer) { clearInterval(slideTimer); slideTimer = null; }
      const newV = slideActiveVideo === slideVideoFront ? slideVideoBack : slideVideoFront;
      if (slideActiveVideo) slideHideLayer(slideActiveVideo);
      slideHideLayer(slideImgFront);
      slideHideLayer(slideImgBack);
      newV.src = s.url;
      slideLoading = true;
      const onReady = () => {
        newV.removeEventListener("loadeddata", onReady);
        newV.removeEventListener("error", onFail);
        slideLoading = false;
        slidePlayVideo(newV);
      };
      // ⚠️ v3.5.4：视频加载失败（损坏/格式不支持）→ 复位 slideLoading 并跳到下一张，避免轮播永久卡死
      const onFail = () => {
        newV.removeEventListener("loadeddata", onReady);
        newV.removeEventListener("error", onFail);
        slideLoading = false;
        slideHideLayer(newV);
        slideNext();
      };
      newV.addEventListener("loadeddata", onReady, { once: true });
      newV.addEventListener("error", onFail, { once: true });
      newV.load();
    } else {
      // 图片：切回图片双缓冲 + 定时轮换
      if (slideActiveVideo) { slideHideLayer(slideActiveVideo); slideActiveVideo.pause(); }
      slideActiveVideo = null;
      const target = slideUsingImgFront ? slideImgBack : slideImgFront;
      slideHideLayer(slideUsingImgFront ? slideImgFront : slideImgBack);
      target.src = s.url;
      target.classList.add("on");
      slideUsingImgFront = !slideUsingImgFront;
      if (!slideTimer) {
        slideTimer = setInterval(() => slideNext(), (settings.slideInterval || 8) * 1000);
      }
    }
  }

  function startSlideshow() {
    stopSlideshow();
    if (!settings.slideEnabled || !slides.length) return;
    slideIdx = 0;
    slideShow(0);
    slideSetBgMode(true);   // 进入 B 状态布局（唱片左/歌词右/控件缩左上 + 搜索框自动隐藏）
  }

  function stopSlideshow() {
    if (slideTimer) { clearInterval(slideTimer); slideTimer = null; }
    slideClearVideoWatch();
    slidePauseVideos();
    slideHideLayer(slideImgFront);
    slideHideLayer(slideImgBack);
    slideHideLayer(slideVideoFront);
    slideHideLayer(slideVideoBack);
    slideActiveVideo = null;
    slideSetBgMode(false);  // 回到 A 状态布局
  }

  $("btn-pick-slide").addEventListener("click", () => $("slide-folder").click());
  $("slide-folder").addEventListener("change", async (e) => {
    const files = Array.from(e.target.files || []).filter((f) =>
      /\.(jpg|jpeg|png|webp|bmp|mp4|webm|mov|avi|mkv)$/i.test(f.name));
    slides = files.map((f) => ({
      type: /\.(mp4|webm|mov|avi|mkv)$/i.test(f.name) ? "video" : "image",
      url: URL.createObjectURL(f),
    }));
    const imgN = slides.filter((s) => s.type === "image").length;
    const vidN = slides.length - imgN;
    $("slide-count").textContent = slides.length + " 个（图片 " + imgN + " / 视频 " + vidN + "）";
    // ⚠️ 记住选择的根目录 → 写入主进程 imageFolder（跨模板共享 + 下次启动自动加载）
    if (XFStore.isElectron && files.length) {
      const f0 = files[0];
      const abs = f0.path || "";
      const rel = (f0.webkitRelativePath || "").split("/").join("\\");
      let root = "";
      if (abs && rel && abs.endsWith(rel)) root = abs.slice(0, abs.length - rel.length);
      else if (abs) root = abs.replace(/[\\/][^\\/]*$/, "");
      if (root) {
        settings.imageFolder = root;
        XFStore.saveSettings({ imageFolder: root }).catch(() => {});
        $("slide-count").textContent = root + " · " + slides.length + " 个（图片 " + imgN + " / 视频 " + vidN + "）";
      }
    }
    showFeedback("已加载 " + slides.length + " 个幻灯片背景");
    startSlideshow();
  });

  // 启动自动加载主进程 imageFolder（跨模板共享：经典模板设置的背景文件夹这里也能用，重启不丢）
  async function autoLoadImageFolder() {
    try {
      if (!XFStore.isElectron || !window.electronAPI.fs) return;
      let folder = "";
      try { const s = await XFStore.getSettings(); folder = s.imageFolder || ""; } catch (e) {}
      if (!folder) return;
      const exts = [".jpg", ".jpeg", ".png", ".webp", ".bmp", ".mp4", ".webm", ".mov", ".avi", ".mkv"];
      const files = await window.electronAPI.fs.scanFiles(folder, exts, true);
      if (!files || !files.length) return;
      slides = files.map((f) => {
        const rel = f.replace(/\\/g, "/");
        return {
          type: /\.(mp4|webm|mov|avi|mkv)$/i.test(f) ? "video" : "image",
          // file:// 直链（分段 encodeURIComponent 处理空格/中文路径）
          url: "file:///" + folder.replace(/\\/g, "/") + "/" + rel.split("/").map(encodeURIComponent).join("/"),
          name: f,
        };
      });
      const imgN = slides.filter((s) => s.type === "image").length;
      $("slide-count").textContent = folder + " · " + slides.length + " 个（图片 " + imgN + " / 视频 " + (slides.length - imgN) + "）";
      startSlideshow();
    } catch (e) { /* 目录不可用则保持默认深色渐变 */ }
  }

  // ============ 设置面板 ============
  // 回填歌词字体选择（populate 与字体列表加载完成后都要调用）
  function applyLyricsFontSelection() {
    const sel = $("set-lyrics-font");
    if (!sel || !settings.lyricsFont) return;
    if ([...sel.options].some((o) => o.value === settings.lyricsFont)) {
      sel.value = settings.lyricsFont;
    }
  }
  // 回填桌面歌词字体选择（同样要等字体列表加载完）
  function applyDlFontSelection() {
    const sel = $("set-dl-font");
    if (!sel) return;
    const font = settings.desktopLyricsFont || "微软雅黑";
    if ([...sel.options].some((o) => o.value === font)) {
      sel.value = font;
    }
  }
  // 回填程序界面字体选择（三模板共享设置）
  function applyUiFontSelection() {
    const sel = $("set-ui-font");
    if (!sel || !settings.uiFont) return;
    if ([...sel.options].some((o) => o.value === settings.uiFont)) {
      sel.value = settings.uiFont;
    }
  }

  // 加载系统字体列表（异步；⚠️ 字体列表就绪后再回填保存的字体，否则选项不存在显示"默认"）
  (async function loadLyricsFonts() {
    try {
      if (!window.electronAPI || !window.electronAPI.fonts) return;
      const fonts = await window.electronAPI.fonts.list();
      const sel = $("set-lyrics-font");
      if (sel) {
        fonts.forEach((f) => {
          const opt = document.createElement("option");
          opt.value = f;
          opt.textContent = f;
          sel.appendChild(opt);
        });
      }
      const dlSel = $("set-dl-font");
      if (dlSel) {
        fonts.forEach((f) => {
          const opt = document.createElement("option");
          opt.value = f;
          opt.textContent = f;
          dlSel.appendChild(opt);
        });
      }
      const uiSel = $("set-ui-font");
      if (uiSel) {
        fonts.forEach((f) => {
          const opt = document.createElement("option");
          opt.value = f;
          opt.textContent = f;
          uiSel.appendChild(opt);
        });
      }
      applyLyricsFontSelection();
      applyDlFontSelection();
      applyUiFontSelection();
    } catch (e) { /* 字体加载失败，仅"默认"选项 */ }
  })();

  function populateSettings() {
    $("set-theme").value = settings.theme;
    if ($("set-template")) $("set-template").value = settings.template || "classic";
    $("set-slide-interval").value = settings.slideInterval;
    $("slide-interval-val").textContent = settings.slideInterval + "s";
    $("set-lyrics-size").value = settings.lyricsSize;
    $("lyrics-size-val").textContent = settings.lyricsSize + "px";
    $("set-scan-color").value = settings.scanColor;
    $("set-show-trans").checked = settings.showTranslation;
    $("set-show-scan").checked = settings.showScan;
    if ($("set-stage-fx")) $("set-stage-fx").checked = settings.stageFx !== false;
    $("set-slide-on").checked = settings.slideEnabled;
    if ($("set-quote-on")) $("set-quote-on").checked = settings.quoteEnabled;
    applyLyricsFontSelection();
    // 桌面歌词
    if ($("set-dl-on")) {
      $("set-dl-on").checked = !!settings.desktopLyrics;
      $("set-dl-lines").value = settings.desktopLyricsLines === 2 ? "2" : "1";
      $("set-dl-size").value = settings.desktopLyricsFontSize || 36;
      $("dl-size-val").textContent = $("set-dl-size").value + "px";
      $("set-dl-played").value = settings.desktopLyricsPlayedColor || "#ffffff";
      $("set-dl-unplayed").value = settings.desktopLyricsUnplayedColor || "#9a9aa8";
      $("set-dl-opacity").value = Math.round((settings.desktopLyricsOpacity != null ? settings.desktopLyricsOpacity : 1) * 100);
      $("dl-opacity-val").textContent = $("set-dl-opacity").value + "%";
      $("set-dl-border").checked = !!settings.desktopLyricsBorder;
      $("set-dl-taskbar").checked = settings.desktopLyricsOverTaskbar !== false;
      $("set-dl-bold").checked = !!settings.desktopLyricsBold;
      applyDlFontSelection();
    }
    // 常规
    if ($("set-startup")) {
      $("set-startup").checked = !!settings.startup;
      $("download-folder-name").textContent = settings.downloadFolder || "未设置";
      $("download-folder-name").title = settings.downloadFolder || "";
    }
    // 打开时重置导航到顶部 + 高亮第一项（v3.4.0 分区导航）
    const navWin = $("settings-window");
    if (navWin) navWin.scrollTop = 0;
    const navBar = $("settings-nav");
    if (navBar) {
      const first = navBar.querySelector(".settings-nav-item");
      if (first) {
        navBar.querySelectorAll(".settings-nav-item").forEach((it) => it.classList.toggle("active", it === first));
      }
    }
  }

  $("set-slide-interval").addEventListener("input", () => {
    $("slide-interval-val").textContent = $("set-slide-interval").value + "s";
  });
  $("set-lyrics-size").addEventListener("input", () => {
    $("lyrics-size-val").textContent = $("set-lyrics-size").value + "px";
    // 实时预览字号（未保存不持久化，保存按钮才写入 settings）
    const px = parseInt($("set-lyrics-size").value) || 36;
    const root = document.documentElement.style;
    root.setProperty("--lrc-cur", px + "px");
    root.setProperty("--lrc-adj", Math.round(px * 0.72) + "px");
    root.setProperty("--lrc-far", Math.round(px * 0.56) + "px");
  });
  $("set-dl-size").addEventListener("input", () => {
    $("dl-size-val").textContent = $("set-dl-size").value + "px";
  });
  $("set-dl-opacity").addEventListener("input", () => {
    $("dl-opacity-val").textContent = $("set-dl-opacity").value + "%";
  });
  $("btn-pick-download").addEventListener("click", async () => {
    if (!XFStore.isElectron || !window.electronAPI.dialog) { showFeedback("请使用桌面版设置下载目录"); return; }
    const folder = await window.electronAPI.dialog.selectFolder();
    if (folder) {
      settings.downloadFolder = folder;
      $("download-folder-name").textContent = folder;
      $("download-folder-name").title = folder;
      // 立即持久化（不必等保存按钮，下载立即可用）
      localStorage.setItem(LS_SETTINGS, JSON.stringify(settings));
      XFStore.saveSettings({ downloadFolder: folder }).catch(() => {});
      showFeedback("下载目录已设置");
    }
  });

  $("btn-save-settings").addEventListener("click", async () => {
    const prevDlOn = !!settings.desktopLyrics;
    settings.theme = $("set-theme").value;
    settings.slideInterval = parseInt($("set-slide-interval").value) || 8;
    settings.uiFont = $("set-ui-font") ? $("set-ui-font").value || "" : settings.uiFont;
    settings.lyricsSize = parseInt($("set-lyrics-size").value) || 36;
    settings.lyricsFont = $("set-lyrics-font") ? $("set-lyrics-font").value || "" : "";
    settings.scanColor = $("set-scan-color").value || "#ffffff";
    settings.showTranslation = $("set-show-trans").checked;
    lastLyricIdx = -1;   // v3.11.0：切换翻译开关后立即重绘当前行，否则要等下一句才生效
    settings.showScan = $("set-show-scan").checked;
    settings.stageFx = $("set-stage-fx") ? $("set-stage-fx").checked : settings.stageFx;
    settings.slideEnabled = $("set-slide-on").checked;
    settings.quoteEnabled = $("set-quote-on") ? $("set-quote-on").checked : settings.quoteEnabled;
    // 桌面歌词
    settings.desktopLyrics = $("set-dl-on") ? $("set-dl-on").checked : settings.desktopLyrics;
    settings.desktopLyricsLines = parseInt(($("set-dl-lines") || {}).value) || 1;
    settings.desktopLyricsFont = $("set-dl-font") ? $("set-dl-font").value || "微软雅黑" : settings.desktopLyricsFont;
    settings.desktopLyricsFontSize = parseInt($("set-dl-size").value) || 36;
    settings.desktopLyricsPlayedColor = $("set-dl-played").value || "#ffffff";
    settings.desktopLyricsUnplayedColor = $("set-dl-unplayed").value || "#9a9aa8";
    settings.desktopLyricsOpacity = (parseInt($("set-dl-opacity").value) || 100) / 100;
    settings.desktopLyricsBorder = $("set-dl-border").checked;
    settings.desktopLyricsOverTaskbar = $("set-dl-taskbar").checked;
    settings.desktopLyricsBold = $("set-dl-bold").checked;
    // 常规
    const prevStartup = !!settings.startup;
    settings.startup = $("set-startup") ? $("set-startup").checked : settings.startup;
    settings.downloadFolder = settings.downloadFolder || "";
    // 界面模板切换（桌面版：保存后主窗口重载应用新模板）
    const nextTemplate = $("set-template") ? $("set-template").value : "classic";
    const prevTemplate = settings.template || "classic";
    settings.template = nextTemplate;
    saveSettings();
    applyAllSettings();
    // 桌面歌词：开关变化 → 打开/关闭窗口；开启中改设置 → 立即应用
    if (XFStore.isElectron && window.electronAPI.desktopLyrics) {
      if (prevDlOn !== settings.desktopLyrics) {
        window.electronAPI.desktopLyrics.toggle(settings.desktopLyrics);
      } else if (settings.desktopLyrics) {
        window.electronAPI.desktopLyrics.applySettings();
      }
    }
    // 开机自启：变化时立即写入系统登录项
    if (XFStore.isElectron && prevStartup !== settings.startup && window.electronAPI.settings && window.electronAPI.settings.setStartup) {
      window.electronAPI.settings.setStartup(settings.startup).catch(() => {});
    }
    if (XFStore.isElectron && nextTemplate !== prevTemplate) {
      showFeedback("正在切换界面模板...");
      await window.electronAPI.app.switchTemplate(nextTemplate);
      // 主窗口已重载，本页面即将销毁
      return;
    }
    showFeedback("设置已保存");
  });

  function applyAllSettings() {
    applyTheme();
    applyScanColor();
    // 程序界面字体（留空回退默认字体栈）
    const root = document.documentElement.style;
    if (settings.uiFont) {
      root.setProperty("--ui-font", settings.uiFont + ', "Microsoft YaHei", "PingFang SC", sans-serif');
    } else {
      root.removeProperty("--ui-font");
    }
    // 歌词字号（模板五：当前行 / 相邻行两档，与 --lrc-cur / --lrc-adj 对应）
    const base = settings.lyricsSize || 36;
    root.setProperty("--lrc-cur", base + "px");
    root.setProperty("--lrc-adj", Math.round(base * 0.72) + "px");
    root.setProperty("--lrc-far", Math.round(base * 0.56) + "px");
    // 歌词字体（留空回退默认字体栈）
    if (settings.lyricsFont) {
      root.setProperty("--lrc-font", settings.lyricsFont + ', "Microsoft YaHei", "PingFang SC", sans-serif');
    } else {
      root.removeProperty("--lrc-font");
    }
    // 舞台光效（Canvas 尺寸随窗口；关闭时 drawStageFx 只清屏）
    resizeStageFx();
    // 幻灯片
    startSlideshow();
  }

  // ============ 初始化 ============
  // 自动加载经典模板设置的本地音乐文件夹（跨模板共享：队列空时自动扫描，含子目录）
  async function autoLoadMusicFolder() {
    if (!XFStore.isElectron || !window.electronAPI.fs) return;
    if (queue.length > 0) return;   // 已有队列（播放状态已恢复）不重复加载
    let folder = "";
    try { const s = await XFStore.getSettings(); folder = s.musicFolder || ""; } catch (e) {}
    if (!folder) return;
    let files = [];
    try {
      files = await window.electronAPI.fs.scanFiles(folder, [".mp3",".wav",".ogg",".flac",".aac",".m4a",".wma",".opus"], true) || [];
    } catch (e) { return; }
    if (!files.length) return;
    const loaded = [];
    for (const rel of files) {
      const fileName = rel.split("/").pop();
      const base = fileName.replace(/\.[^.]+$/, "");
      const parts = parseFileName(base);
      const song = {
        type: "local", name: parts.title || base, artist: parts.artist || "未知歌手",
        url: "file:///" + folder.replace(/\\/g, "/") + "/" + rel.split("/").map(encodeURIComponent).join("/"),
        folder, fileName, cover: "", lrc: null, source: "本地音乐",
      };
      // 尝试读同名 .lrc（主进程接口，utf8）
      if (window.electronAPI.fs.readFile) {
        const lrcPath = folder + "\\" + rel.replace(/\//g, "\\").replace(/\.[^.]+$/, "") + ".lrc";
        try {
          const t = await window.electronAPI.fs.readFile(lrcPath);
          if (t) { song.lrc = t; song._lines = XFLyrics.parseLrc(t); }
        } catch (e) {}
      }
      loaded.push(song);
    }
    queue.push(...loaded);
    renderQueue();
    if (currentIdx < 0) { currentIdx = 0; updateNowPlaying(); }
    showFeedback("已加载本地音乐 " + loaded.length + " 首");
    scheduleSaveState();
  }

  applyAllSettings();
  initStageFx();
  refreshPlaylists();
  // 恢复上次播放状态（经典模板共享 music-player-state，切换模板后无缝延续队列/进度）
  restorePlayerState();
  syncVolumeUI();   // 初始音量 UI（默认 0.8）
  autoLoadMusicFolder();  // 队列为空时自动加载主进程 musicFolder（跨模板共享）
  autoLoadImageFolder();  // 自动加载主进程 imageFolder（背景文件夹持久化，重启/切模板不丢）
  // 切模板/关闭前兜底保存最新进度（reload 前确保数据最新）
  window.addEventListener("beforeunload", () => savePlayerState());

  // 桌面版：桌面歌词（开关 / 就绪推送 / 控制栏按钮）
  if (XFStore.isElectron && window.electronAPI.desktopLyrics) {
    // 窗口就绪：推送当前播放状态（新窗口收不到已发生的 trackchange）
    // ⚠️ v3.13.1：不再以 playing 为闸门 —— 自动续播时 urlInfo 往返 0.5~8s，
    //   就绪事件先到、playing 还是 false → 原来会把桌面歌词清成 trackchange:null，整首空白。
    window.electronAPI.desktopLyrics.onReady(() => {
      const s = curSong();
      if (s) {
        forwardDl({ type: "trackchange", track: dlTrack(s) });
        forwardDl({ type: "playstate", playing: !!playing });
        forwardDl({ type: "timeupdate", currentTime: audio.currentTime || 0, duration: audio.duration || 0 });
      } else {
        forwardDl({ type: "trackchange", track: null });
        forwardDl({ type: "playstate", playing: false });
      }
    });
    // 设置开启 → 打开桌面歌词窗口（必须在 onReady 注册之后：窗口已存在时主进程会补发 ready）
    if (settings.desktopLyrics) window.electronAPI.desktopLyrics.toggle(true);
    // 桌面歌词窗口控制栏 → 主播放器
    window.electronAPI.desktopLyrics.onControl((action) => {
      if (action === "prev") btnPrev.click();
      else if (action === "play") btnPlay.click();
      else if (action === "next") btnNext.click();
    });
  }

  // 桌面版：登录状态变化实时刷新（QQ / 网易云）
  if (XFAccount.isElectron) {
    const onLoginChanged = (data) => {
      // 听歌打卡：网易云登录态同步（登录 → 播放网易云歌曲自动上报"最近听过"）
      if (data && typeof data.loggedIn === "boolean") scrobbleLoggedIn = data.loggedIn;
      updateLoginEntry();
      // 我的音乐面板开着时也刷新
      if (accountPanel.classList.contains("open")) renderAccount();
      if (data && data.loggedIn) {
        XFToast.show({ title: "✓ 登录成功", message: "欢迎 " + (data.nickname || "网易云用户"), type: "success" });
      } else if (data && data.expired) {
        // v3.12.0：登录过期 → 主进程已自动退出登录，这里只提示用户重新登录
        XFToast.show({ title: "登录已过期", message: "已自动退出登录，请重新登录", type: "info" });
      } else if (data && data.loggedIn === false) {
        showFeedback("已退出登录");
      }
    };
    if (window.electronAPI.qqmusic && window.electronAPI.qqmusic.onLoginChanged) {
      window.electronAPI.qqmusic.onLoginChanged(onLoginChanged);
    }
    if (window.electronAPI.login && window.electronAPI.login.onLoginChanged) {
      window.electronAPI.login.onLoginChanged(onLoginChanged);
    }
    // 波点登录变化（v3.12.0）：刷新徽标 + 过期提示
    if (window.electronAPI.bodian && window.electronAPI.bodian.onLoginChanged) {
      window.electronAPI.bodian.onLoginChanged((data) => {
        updateLoginEntry();
        if (data && data.loggedIn) {
          XFToast.show({ title: "✓ 登录成功", message: "欢迎 " + (data.nickname || "波点用户"), type: "success" });
        } else if (data && data.expired) {
          XFToast.show({ title: "波点登录已过期", message: "已自动退出登录，请重新登录", type: "info" });
        }
      });
    }
    // 酷狗登录变化：只刷新 UI（不影响网易云听歌打卡状态）
    if (window.electronAPI.kugou && window.electronAPI.kugou.onLoginChanged) {
      window.electronAPI.kugou.onLoginChanged((data) => {
        updateLoginEntry();
        if (accountPanel.classList.contains("open")) renderAccount();
        if (data && data.loggedIn) {
          XFToast.show({ title: "✓ 登录成功", message: "欢迎 " + (data.nickname || "酷狗用户"), type: "success" });
        } else if (data && data.expired) {
          XFToast.show({ title: "酷狗登录已过期", message: "已自动退出登录，请重新登录", type: "info" });
        } else if (data && data.loggedIn === false) {
          showFeedback("已退出酷狗");
        }
      });
    }
    // 初始网易云登录状态（听歌打卡用）
    XFAccount.neteaseStatus().then((ns) => { scrobbleLoggedIn = !!(ns && ns.loggedIn); }).catch(() => {});
  }

  // 桌面版：启动自检（登录态过期提示）
  if (XFStore.isElectron && window.electronAPI.app && window.electronAPI.app.startupCheck) {
    setTimeout(async () => {
      try {
        // v3.12.0：过期由主进程自动退出并广播 expired 事件（onLoginChanged 里 toast），这里只触发巡检
        await window.electronAPI.app.startupCheck();
      } catch (e) { /* 忽略 */ }
    }, 3000);
  }

  // 桌面版：下载进度提示（主进程 music.download 落盘时）
  if (XFStore.isElectron && window.electronAPI.music.onDownloadProgress) {
    window.electronAPI.music.onDownloadProgress((info) => {
      if (info.status === "downloading") {
        searchStatus.textContent = "⬇ 正在下载: " + (info.file || "");
        XFToast.show({ title: "正在下载", message: info.file || "", type: "info" });
      } else if (info.status === "done") {
        searchStatus.textContent = "✅ 下载完成: " + (info.file || "");
        // ⚠️ v3.11.0：对齐经典模板 —— 完成卡片可点击，直接在资源管理器里定位文件
        XFToast.show({
          title: "✅ 下载完成（" + (info.size || "") + "）",
          message: (info.file || "") + "\n" + (info.path || ""),
          type: "success",
          onClick: info.path ? function () { window.electronAPI.shell.showItemInFolder(info.path); } : null,
        });
      } else if (info.status === "error") {
        searchStatus.textContent = "下载失败: " + (info.error || "");
        XFToast.show({ title: "❌ 下载失败", message: info.error || "未知错误", type: "error" });
      }
    });
  }

  // 设置面板分区导航（v3.4.0，复刻经典模板：点击滚动 + 滚动监听高亮）
  const settingsNav = $("settings-nav");
  const settingsWin = $("settings-window");
  if (settingsNav && settingsWin) {
    const navItems = Array.from(settingsNav.querySelectorAll(".settings-nav-item"));
    const setActiveNav = (id) => {
      navItems.forEach((it) => it.classList.toggle("active", it.dataset.target === id));
    };
    settingsNav.addEventListener("click", (e) => {
      const item = e.target.closest(".settings-nav-item");
      if (!item) return;
      const target = document.getElementById(item.dataset.target);
      if (!target) return;
      const rect = target.getBoundingClientRect();
      const winRect = settingsWin.getBoundingClientRect();
      settingsWin.scrollTo({ top: settingsWin.scrollTop + (rect.top - winRect.top) - 10, behavior: "smooth" });
      setActiveNav(item.dataset.target);
    });
    let navScrollTimer = null;
    settingsWin.addEventListener("scroll", () => {
      if (navScrollTimer) return;
      navScrollTimer = setTimeout(() => {
        navScrollTimer = null;
        const winRect = settingsWin.getBoundingClientRect();
        let current = navItems.length ? navItems[0].dataset.target : "";
        for (const item of navItems) {
          const sec = document.getElementById(item.dataset.target);
          if (sec && sec.getBoundingClientRect().top - winRect.top <= 64) current = item.dataset.target;
        }
        setActiveNav(current);
      }, 80);
    }, { passive: true });
  }

  // 暴露调试接口
  window.__player = { playAt, playSong, get queue() { return queue; }, get currentIdx() { return currentIdx; }, get curSong() { return curSong(); }, get volume() { return audio.volume; }, _restore: restorePlayerState, _save: savePlayerState, get fx() { return fx; } };

  // v3.13.0：搜索框下拉（波点热搜词 / 搜索联想）
  if (window.XFSearchSuggest) {
    XFSearchSuggest.attach(searchInput, {
      getServer: () => (typeof lastServer !== "undefined" ? lastServer : "netease"),
    });
  }
})();
