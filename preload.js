const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("electronAPI", {
  window: {
    close: () => ipcRenderer.invoke("window:close"),
    minimize: () => ipcRenderer.invoke("window:minimize"),
  },
  mouse: {
    setIgnore: (ignore) => ipcRenderer.invoke("set-ignore-mouse", ignore),
  },
  dialog: {
    selectFolder: () => ipcRenderer.invoke("dialog:selectFolder"),
    confirm: (title, message) => ipcRenderer.invoke("dialog:confirm", title, message),
  },
  fs: {
    scanFiles: (folderPath, extensions, recursive) =>
      ipcRenderer.invoke("fs:scanFiles", folderPath, extensions, recursive),
    readFile: (filePath) => ipcRenderer.invoke("fs:readFile", filePath),
    getFileName: (filePath) => ipcRenderer.invoke("fs:getFileName", filePath),
    findCover: (folderPath, trackFileName) => ipcRenderer.invoke("fs:findCover", folderPath, trackFileName),
  },
  path: {
    join: (...args) => ipcRenderer.invoke("path:join", ...args),
  },
  settings: {
    get: () => ipcRenderer.invoke("get-settings"),
    save: (settings) => ipcRenderer.invoke("save-settings", settings),
    openWindow: (autoLogin) => ipcRenderer.invoke("open-settings-window", !!autoLogin),
    setStartup: (enable) => ipcRenderer.invoke("set-startup", enable),
    onChanged: (callback) => {
      ipcRenderer.on("settings-changed", (_event, settings) => callback(settings));
    },
    onAutoLogin: (callback) => {
      ipcRenderer.on("settings:auto-login", () => callback());
    },
    onOpenPanel: (callback) => {
      ipcRenderer.on("settings:open-panel", () => callback());
    },
  },
  screen: {
    getSize: () => ipcRenderer.invoke("get-screen-size"),
  },
  fonts: {
    list: () => ipcRenderer.invoke("fonts:list"),
  },
  music: {
    search: (keyword, server) => ipcRenderer.invoke("music:search", keyword, server),
    gqhSearch: (keyword) => ipcRenderer.invoke("music:gqhSearch", keyword),
    // v3.12.0：波点搜索联想 / 热搜词
    searchTips: (keyword, server) => ipcRenderer.invoke("music:searchTips", keyword, server || "bodian"),
    hotTopics: (server) => ipcRenderer.invoke("music:hotTopics", server || "bodian"),
    gqbSearch: (keyword) => ipcRenderer.invoke("music:gqbSearch", keyword),
    songDetail: (id, server) => ipcRenderer.invoke("music:songDetail", id, server),
    // ⚠️ v3.6.0：name/artist 用于主进程跨源按名匹配（QQ/网易云 VIP 歌靠它找可播源）
    // v3.12.0：freeSign 逐曲贯穿（波点播放权限/取址依赖）；歌词带歌名/歌手提高命中
    url: (id, server, name, artist, freeSign) => ipcRenderer.invoke("music:url", id, server, name || "", artist || "", freeSign || ""),
    // v3.13.1：filePath 仅本地歌用（桌面歌词窗口靠它读同目录同名 .lrc）
    lyric: (id, server, name, artist, filePath) => ipcRenderer.invoke("music:lyric", id, server, name || "", artist || "", filePath || ""),
    pic: (id, server, picId) => ipcRenderer.invoke("music:pic", id, server, picId),
    // v3.10.2：批量补封面（网易云老队列歌曲没有 pic，一次性按 id 换回 picUrl）
    picBatch: (ids, server) => ipcRenderer.invoke("music:picBatch", ids, server),
    // v3.10.2：批量补歌曲信息（QQ 老队列缺歌手/封面，按 mid 拉详情）
    infoBatch: (ids, server) => ipcRenderer.invoke("music:infoBatch", ids, server),
    // ⚠️ v3.7.0：MV 地址解析（三源 + 跨源按名兜底）；返回 {ok,url,source,sourceName,qualities,quality,...}
    // ⚠️ v3.11.0：mv 接口随模板四（MV 台）下线
    playlist: (id, server) => ipcRenderer.invoke("music:playlist", id, server),
    importPlaylist: (url) => ipcRenderer.invoke("music:importPlaylist", url),
    download: (id, server, name, artist, pic, freeSign) => ipcRenderer.invoke("music:download", id, server, name, artist, pic || "", freeSign || ""),
    onDownloadProgress: (callback) => {
      ipcRenderer.on("download:progress", (_event, info) => callback(info));
    },
  },
  shell: {
    showItemInFolder: (filePath) => ipcRenderer.invoke("shell:showItemInFolder", filePath),
  },
  // ⚠️ v3.6.0：跨域文本抓取（主进程代取，取代渲染层裸 fetch —— webSecurity 已恢复 true）
  net: {
    getText: (url, referer) => ipcRenderer.invoke("net:getText", url, referer),
  },
  playlists: {
    list: () => ipcRenderer.invoke("playlists:list"),
    add: (name, songs) => ipcRenderer.invoke("playlists:add", name, songs),
    remove: (index) => ipcRenderer.invoke("playlists:remove", index),
    addSongs: (playlistIndex, songs) => ipcRenderer.invoke("playlists:addSongsToPlaylist", playlistIndex, songs),
    saveImport: (name, songs, importUrl) => ipcRenderer.invoke("playlists:saveImport", name, songs, importUrl),
    removeSong: (playlistIndex, songIndex) => ipcRenderer.invoke("playlists:removeSong", playlistIndex, songIndex),
    rename: (playlistIndex, newName) => ipcRenderer.invoke("playlists:rename", playlistIndex, newName),
  },
  // ⚠️ v3.5.5 本地"最近听过"：应用内播放历史
  history: {
    add: (song) => ipcRenderer.invoke("history:add", song),
    list: () => ipcRenderer.invoke("history:list"),
  },
  desktopLyrics: {
    toggle: (enabled) => ipcRenderer.invoke("desktop-lyrics:toggle", enabled),
    close: () => ipcRenderer.invoke("desktop-lyrics:close"),
    forward: (data) => ipcRenderer.invoke("desktop-lyrics:forward", data),
    control: (action) => ipcRenderer.invoke("desktop-lyrics:control", action),
    applySettings: () => ipcRenderer.invoke("desktop-lyrics:apply-settings"),
    onData: (callback) => {
      ipcRenderer.on("desktop-lyrics:data", (_event, data) => callback(data));
    },
    onControl: (callback) => {
      // 主窗口收到桌面歌词控制栏的播放控制
      ipcRenderer.on("desktop-lyrics-control", (_event, action) => callback(action));
    },
    onSettings: (callback) => {
      ipcRenderer.on("desktop-lyrics:settings", (_event, settings) => callback(settings));
    },
    // 桌面歌词窗口就绪 → 主窗口推送当前播放状态（新窗口收不到已发生的 trackchange）
    onReady: (callback) => {
      ipcRenderer.on("desktop-lyrics-ready", () => callback());
    },
  },
  login: {
    qrcode: () => ipcRenderer.invoke("login:qrcode"),
    poll: (unikey) => ipcRenderer.invoke("login:poll", unikey),
    openWindow: () => ipcRenderer.invoke("login:openWindow"),
    closeWindow: () => ipcRenderer.invoke("login:closeWindow"),
    status: () => ipcRenderer.invoke("login:status"),
    logout: () => ipcRenderer.invoke("login:logout"),
    onLoginChanged: (callback) => {
      ipcRenderer.on("netease-login-changed", (_event, data) => callback(data));
    },
    // v3.4.x：隐藏登录窗口抓到的二维码 base64（主窗口面板显示）
    onQrImage: (callback) => {
      ipcRenderer.on("netease-qr-image", (_event, qrDataUrl) => callback(qrDataUrl));
    },
  },
  netease: {
    // 登录后接口（②④⑤⑥⑪⑫）
    loginStatus: () => ipcRenderer.invoke("netease:login-status"),
    userPlaylists: () => ipcRenderer.invoke("netease:user-playlists"),
    likedSongs: () => ipcRenderer.invoke("netease:liked-songs"),
    dailySongs: () => ipcRenderer.invoke("netease:daily-songs"),
    dailyPlaylists: () => ipcRenderer.invoke("netease:daily-playlists"),
    listenRecord: (type) => ipcRenderer.invoke("netease:listen-record", type),
    scrobble: (songId, timeSeconds) => ipcRenderer.invoke("netease:scrobble", songId, timeSeconds),
  },
  qqmusic: {
    login: () => ipcRenderer.invoke("qqmusic:login"),
    loginStatus: () => ipcRenderer.invoke("qqmusic:loginStatus"),
    logout: () => ipcRenderer.invoke("qqmusic:logout"),
    refresh: () => ipcRenderer.invoke("qqmusic:refresh"),
    userInfo: () => ipcRenderer.invoke("qqmusic:user-info"),
    userPlaylists: () => ipcRenderer.invoke("qqmusic:user-playlists"),
    collectPlaylists: () => ipcRenderer.invoke("qqmusic:collect-playlists"),
    likedSongs: () => ipcRenderer.invoke("qqmusic:liked-songs"),
    daily: () => ipcRenderer.invoke("qqmusic:daily"),
    // 内嵌扫码登录（v3.4.x 新增，ptlogin2 纯 HTTP 链路）
    qrKey: () => ipcRenderer.invoke("qqmusic:qrKey"),
    qrCheck: () => ipcRenderer.invoke("qqmusic:qrCheck"),
    onLoginChanged: (callback) => {
      ipcRenderer.on("qqmusic-login-changed", (_event, data) => callback(data));
    },
  },
  kugou: {
    // 酷狗二维码登录（v3.3.0 新增，无风控）+ 登录后接口
    qrKey: () => ipcRenderer.invoke("kugou:qrKey"),
    qrCheck: (key) => ipcRenderer.invoke("kugou:qrCheck", key),
    loginStatus: () => ipcRenderer.invoke("kugou:loginStatus"),
    logout: () => ipcRenderer.invoke("kugou:logout"),
    userPlaylists: () => ipcRenderer.invoke("kugou:playlists"),
    daily: () => ipcRenderer.invoke("kugou:daily"),
    onLoginChanged: (callback) => {
      ipcRenderer.on("kugou-login-changed", (_event, data) => callback(data));
    },
  },
  bodian: {
    // 波点音乐扫码登录（v3.12.0）：qrKey 拿二维码 → qrCheck 轮询（status 1 等待 / 2 已扫待确认 / 4 已登录）
    qrKey: () => ipcRenderer.invoke("bodian:qrKey"),
    qrCheck: (qrCode) => ipcRenderer.invoke("bodian:qrCheck", qrCode),
    loginStatus: () => ipcRenderer.invoke("bodian:loginStatus"),
    logout: () => ipcRenderer.invoke("bodian:logout"),
    userPlaylists: () => ipcRenderer.invoke("bodian:user-playlists"),
    playlistSongs: (id, source) => ipcRenderer.invoke("bodian:playlist-songs", id, source),
    onLoginChanged: (callback) => {
      ipcRenderer.on("bodian-login-changed", (_event, data) => callback(data));
    },
  },
  app: {
    // v3.12.0：诊断日志目录（设置页「打开日志文件夹」）
    openLogs: () => ipcRenderer.invoke("app:open-logs"),
    logInfo: () => ipcRenderer.invoke("app:log-info"),
    // 启动自检：检测已保存的网易云/QQ 登录态是否过期（不做登出，只报告）
    startupCheck: () => ipcRenderer.invoke("app:startup-check"),
    // 界面模板切换（classic/new）：保存设置并重载主窗口，进度通过 onTemplateSwitch 回调
    switchTemplate: (template) => ipcRenderer.invoke("app:switch-template", template),
    onTemplateSwitch: (callback) => {
      ipcRenderer.on("template-switch", (_event, data) => callback(data));
    },
  },
});
