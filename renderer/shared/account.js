// ============================================================
// 小风音乐 · 共享账号层（renderer/shared/account.js）
// 网易云 / QQ 音乐 / 酷狗 登录后数据（我的歌单/红心/每日推荐/最近听过）
// 仅桌面版可用（需主进程 weapi/QRC/KG 通道）；浏览器预览返回 null
// ============================================================
(function () {
  "use strict";

  const isElectron = !!(window.electronAPI && window.electronAPI.netease && window.electronAPI.qqmusic && window.electronAPI.kugou);

  // ---------- 登录状态 ----------
  async function neteaseStatus() {
    if (!isElectron) return { loggedIn: false, electron: false };
    try {
      const r = await window.electronAPI.netease.loginStatus();
      return { loggedIn: !!(r && r.code === 200 && r.loggedIn), profile: (r && r.profile) || null, code: r && r.code };
    } catch (e) { return { loggedIn: false, error: e.message }; }
  }

  async function qqStatus() {
    if (!isElectron) return { loggedIn: false, electron: false };
    try {
      // ⚠️ 用纯本地的 loginStatus（读 cookie 文件，不联网）——与经典模板一致。
      //    之前用 user-info（联网调 c.y.qq.com 验证），SSL 抖动时会误判"未登录"，
      //    导致新模板永远显示未登录（经典模板读本地一直正常）。
      const r = await window.electronAPI.qqmusic.loginStatus();
      return {
        loggedIn: !!(r && r.loggedIn),
        user: (r && r.loggedIn) ? { nick: r.nickname || "", avatar: r.avatarUrl || "" } : null,
        code: (r && r.loggedIn) ? 200 : 301,
      };
    } catch (e) { return { loggedIn: false, error: e.message }; }
  }

  // ---------- 网易云 ----------
  // 我的歌单 → [{ id, name, trackCount, heart }]
  async function neteasePlaylists() {
    if (!isElectron) return null;
    try {
      const r = await window.electronAPI.netease.userPlaylists();
      if (!r || r.code !== 200 || !r.playlists) return [];
      return r.playlists
        .slice()
        .sort((a, b) => (b.specialType === 5 ? 1 : 0) - (a.specialType === 5 ? 1 : 0))
        .map((p) => ({ id: p.id, name: p.name, trackCount: p.trackCount || 0, heart: p.specialType === 5, creator: p.creator || "" }));
    } catch (e) { return []; }
  }

  // 红心歌曲 → 统一歌曲列表
  async function neteaseLiked() {
    if (!isElectron) return null;
    try {
      const r = await window.electronAPI.netease.likedSongs();
      return mapNeteaseSongs(r);
    } catch (e) { return []; }
  }

  // 每日推荐 → { songs: [...], playlists: [...] }
  async function neteaseDaily() {
    if (!isElectron) return null;
    try {
      const [songsR, plsR] = await Promise.all([
        window.electronAPI.netease.dailySongs(),
        window.electronAPI.netease.dailyPlaylists(),
      ]);
      return {
        songs: (songsR && songsR.code === 200 && songsR.songs) ? mapNeteaseSongs({ songs: songsR.songs }) : [],
        playlists: (plsR && plsR.code === 200 && plsR.playlists) ? plsR.playlists.map((p) => ({ id: p.id, name: p.name, trackCount: p.trackCount || 0, pic: (p.coverImgUrl || p.picUrl || p.cover) || "" })) : [],
      };
    } catch (e) { return { songs: [], playlists: [] }; }
  }

  // 最近听过 type=1 周 / 0 全部
  async function neteaseRecord(type) {
    if (!isElectron) return null;
    try {
      const r = await window.electronAPI.netease.listenRecord(type);
      return mapNeteaseSongs(r);
    } catch (e) { return []; }
  }

  // 网易云歌曲统一结构（红心/每日/记录共用）
  function mapNeteaseSongs(r) {
    const list = (r && r.songs) || (r && r.list) || [];
    if (!Array.isArray(list)) return [];
    return list.map((s) => ({
      id: String(s.id || ""),
      server: "netease",
      name: s.name || s.title || "",
      artist: Array.isArray(s.ar) ? s.ar.map((a) => a.name).join(" / ") : (s.artists ? s.artists.map((a) => a.name).join(" / ") : (s.artist || "")),
      album: (s.al && s.al.name) || s.album || "",
      pic: (s.al && s.al.picUrl) || s.picUrl || (s.album && s.album.picUrl) || "",
      url: "",
      lrcUrl: "",
    }));
  }

  // ---------- QQ 音乐 ----------
  async function qqPlaylists() {
    if (!isElectron) return null;
    try {
      const r = await window.electronAPI.qqmusic.userPlaylists();
      if (!r || r.code !== 200 || !r.playlists) return [];
      // ⚠️ 主进程 map 输出字段是 trackCount（song_cnt 转换而来），前端直接读它
      return r.playlists.map((p) => ({ id: p.id || p.tid || p.dirid, name: p.name || p.dirname || "", trackCount: p.trackCount || 0, creator: "", cover: p.cover || "" }));
    } catch (e) { return []; }
  }

  async function qqCollectPlaylists() {
    if (!isElectron) return null;
    try {
      const r = await window.electronAPI.qqmusic.collectPlaylists();
      if (!r || r.code !== 200 || !r.playlists) return [];
      return r.playlists.map((p) => ({ id: p.id || p.tid || p.dirid, name: p.name || p.dirname || "", trackCount: p.trackCount || 0, creator: "", cover: p.cover || "" }));
    } catch (e) { return []; }
  }

  async function qqLiked() {
    if (!isElectron) return null;
    try {
      const r = await window.electronAPI.qqmusic.likedSongs();
      return mapQqSongs(r);
    } catch (e) { return []; }
  }

  async function qqDaily() {
    if (!isElectron) return null;
    try {
      const r = await window.electronAPI.qqmusic.daily();
      return {
        songs: (r && r.code === 200 && r.songs) ? mapQqSongs({ songs: r.songs }) : [],
        // ⚠️ v3.5.2 修复：主进程返回字段是 trackCount（get_hot_recommend 补数实测 511）+ cover，
        //    之前读 p.songnum/p.picUrl（不存在）→ 歌单恒 0 首 + 无封面（与 v3.4.0 修的 QQ 歌单同病，漏了这里）
        playlists: (r && r.code === 200 && r.playlists) ? r.playlists.map((p) => ({ id: p.id, name: p.name, trackCount: p.trackCount || 0, pic: p.cover || p.picUrl || "" })) : [],
      };
    } catch (e) { return { songs: [], playlists: [] }; }
  }

  function mapQqSongs(r) {
    const list = (r && r.songs) || (r && r.list) || [];
    if (!Array.isArray(list)) return [];
    return list.map((s) => ({
      id: String(s.id || s.songmid || s.mid || ""),
      server: "qq",
      name: s.name || s.title || "",
      // ⚠️ v3.5.2 修复：主进程歌单/每日推荐/红心输出的 singer 是**已 join 的字符串**
      //    （如 "Alan Walker / Sabrina Carpenter"），不是数组——之前兜底只读 s.artist（搜索字段），
      //    导致 QQ 每日推荐/红心歌单列表歌手空白；搜索的 artist 字符串仍走 s.artist 兜底
      artist: Array.isArray(s.singer) ? s.singer.map((x) => x.name).join(" / ") : (s.singer || s.artist || ""),
      album: (s.album && s.album.name) || s.albumName || (typeof s.album === "string" ? s.album : "") || "",
      // ⚠️ 主进程返回字段是 pic（playlistDetail 已用 album.mid 构造完整封面 URL）；picUrl 仅 Meting/兼容
      pic: s.pic || s.picUrl || (s.album && s.album.mid ? "https://y.gtimg.cn/music/photo_new/T002R300x300M000" + s.album.mid + ".jpg" : ""),
      url: "",
      lrcUrl: "",
    }));
  }

  // ---------- 酷狗音乐 ----------
  async function kugouStatus() {
    if (!isElectron) return { loggedIn: false, electron: false };
    try {
      const r = await window.electronAPI.kugou.loginStatus();
      return {
        loggedIn: !!(r && r.loggedIn),
        user: (r && r.loggedIn) ? { nick: r.nickname || "", avatar: r.avatarUrl || "" } : null,
        code: (r && r.loggedIn) ? 200 : 301,
      };
    } catch (e) { return { loggedIn: false, error: e.message }; }
  }

  async function kugouPlaylists() {
    if (!isElectron) return null;
    try {
      const r = await window.electronAPI.kugou.userPlaylists();
      if (!r || r.code !== 200 || !r.playlists) return [];
      // 歌单带内嵌歌曲（get_all_list 直接返回 musiclist）
      return r.playlists.map((p) => ({
        id: p.id,
        name: p.name || "",
        trackCount: p.trackCount || (p.songs ? p.songs.length : 0) || 0,
        creator: "",
        songs: p.songs || [],
      }));
    } catch (e) { return []; }
  }

  async function kugouDaily() {
    if (!isElectron) return null;
    try {
      const r = await window.electronAPI.kugou.daily();
      return {
        songs: (r && r.code === 200 && r.songs) ? r.songs : [],
        playlists: [],
      };
    } catch (e) { return { songs: [], playlists: [] }; }
  }

  function mapKugouSongs(r) {
    const list = (r && r.songs) || (r && r.list) || [];
    if (!Array.isArray(list)) return [];
    return list.map((s) => ({
      id: String(s.hash || s.song_hash || s.id || ""),
      server: "kugou",
      name: s.songname || s.name || "",
      artist: (s.singername || (Array.isArray(s.singer) ? s.singer.map((x) => x.name).join(" / ") : "") || s.artist || "").replace(/<[^>]*>/g, ""),
      album: s.album_name || s.albumname || "",
      pic: (s.img || s.album_img || "").replace(/\{size\}/g, "480"),
      url: "",
      lrcUrl: "",
    }));
  }

  // ---------- 波点音乐（v3.12.0，扫码登录后：我的歌单）----------
  async function bodianStatus() {
    if (!isElectron || !window.electronAPI.bodian) return { loggedIn: false, electron: false };
    try {
      const r = await window.electronAPI.bodian.loginStatus();
      return {
        loggedIn: !!(r && r.loggedIn),
        user: (r && r.loggedIn) ? { nick: r.nickname || "", avatar: r.avatarUrl || "", vipType: r.vipType || 0 } : null,
        code: (r && r.loggedIn) ? 200 : 301,
      };
    } catch (e) { return { loggedIn: false, error: e.message }; }
  }

  async function bodianPlaylists() {
    if (!isElectron || !window.electronAPI.bodian) return null;
    try {
      const r = await window.electronAPI.bodian.userPlaylists();
      if (!r || r.code !== 200 || !r.playlists) return [];
      return r.playlists.map((p) => ({
        id: p.id,
        name: p.name || "",
        trackCount: p.trackCount || 0,
        cover: p.pic || "",
        sourceType: p.sourceType || 5,
        heart: !!p.heart,
        creator: p.creator || "",
      }));
    } catch (e) { return []; }
  }

  async function bodianPlaylistSongs(id, source) {
    if (!isElectron || !window.electronAPI.bodian) return [];
    try {
      const r = await window.electronAPI.bodian.playlistSongs(id, source || 5);
      if (!r || r.code !== 200 || !Array.isArray(r.songs)) return [];
      return r.songs.map((s) => ({
        id: String(s.id || ""),
        server: "bodian",
        name: s.name || "",
        artist: s.artist || "",
        album: s.album || "",
        pic: s.pic || "",
        freeSign: s.freeSign || "",
      }));
    } catch (e) { return []; }
  }

  window.XFAccount = {
    isElectron,
    bodianStatus,
    bodianPlaylists,
    bodianPlaylistSongs,
    neteaseStatus,
    qqStatus,
    kugouStatus,
    neteasePlaylists,
    neteaseLiked,
    neteaseDaily,
    neteaseRecord,
    qqPlaylists,
    qqCollectPlaylists,
    qqLiked,
    qqDaily,
    kugouPlaylists,
    kugouDaily,
    mapKugouSongs,
  };
})();
