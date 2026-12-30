// ============================================================
// 小风音乐 · 波点音乐业务层（lib/bodian/client.js）
// 端点映射参考 MIT 许可的 MoeclubM/PyBodian；具体字段以实测响应为准
// v3.12.0：对齐官方 PC 客户端（1.1.7）行为 —— ogg/192k 默认档、歌词带歌名歌手、
//          扫码登录（qrCode/qrCodeStatus/users:login authType=10）、我的歌单、热搜/联想
// ============================================================
"use strict";

const { createBodianClient, BodianError } = require("./http");
const { decodeLyrics } = require("./lyrics");

// 音质档位（hires 当前平台回退 lossless）
const QUALITIES = {
  standard: { format: "mp3", br: "128kmp3" },
  // ⚠️ 官方 PC 客户端免费播放实际取的就是 ogg/192k（日志实测 audioUrl format=ogg&br=192kogg）
  //    实测 320kogg 会静默回退 128k mp3，不要用；192kogg 正常返回 O6000... ogg
  ogg: { format: "ogg", br: "192kogg" },
  high: { format: "mp3", br: "320kmp3" },
  lossless: { format: "flac", br: "2000kflac" },
};

function pickString(...values) {
  for (const v of values) {
    if (v === undefined || v === null) continue;
    const s = String(v);
    if (s) return s;
  }
  return "";
}

function mediaId(value) {
  let id = String(value === undefined || value === null ? "" : value).trim();
  // 目录接口有时返回 "MUSIC_1234567" / "MUSIC_1234567_2" 形式
  const m = id.match(/^MUSIC_(\d+)/i);
  if (m) id = m[1];
  if (!/^\d+$/.test(id)) throw new BodianError("invalid-response", `非法波点歌曲 ID：${value}`);
  return id;
}

// 分页游标：⚠️ 必须用 nextOffset 续页，不能用 list.length 推算偏移
// firstPage=0 的接口（搜索/推荐）页号从 0 开始，firstPage=1 的接口（歌单/专辑/歌手）页号从 1 开始
function makePagination(params = {}, firstPage = 0) {
  const limit = Math.min(Math.max(Number(params.limit) || 20, 1), 100);
  const offset = Math.max(Number(params.offset) || 0, 0);
  const page = firstPage === 1 ? Math.floor(offset / limit) + 1 : offset;
  return { pn: String(page), rn: String(limit), offset, limit };
}

function slicePage(data, candidates, p) {
  let raw = [];
  for (const key of candidates) {
    if (Array.isArray(data && data[key])) { raw = data[key]; break; }
  }
  const hasMore = raw.length >= p.limit;
  return {
    list: raw,
    pagination: { nextOffset: p.offset + raw.length, hasMore },
  };
}

// ---------- 歌曲字段归一化 ----------
// ⚠️ 波点字段名不保证与文档一致，此处多路兜底；实测后按真实字段收敛（见 scripts/bodian-probe.cjs 输出）
function normalizeSong(raw) {
  if (!raw || typeof raw !== "object") return null;

  const prefixed = String(pickString(raw.id, raw.musicId, raw.rid, raw.musicrid, raw.songId, raw.audioId)).match(/^MUSIC_(\d+)/i);
  const id = prefixed ? prefixed[1] : pickString(raw.id, raw.musicId, raw.rid, raw.musicrid, raw.songId, raw.audioId);

  const artistRaw = raw.artist !== undefined ? raw.artist
    : raw.artistName !== undefined ? raw.artistName
    : raw.singer !== undefined ? raw.singer
    : raw.author;
  let artist = "";
  if (Array.isArray(artistRaw)) {
    artist = artistRaw.map((a) => (a && (a.name || a)) || "").filter(Boolean).join(" / ");
  } else if (artistRaw && typeof artistRaw === "object") {
    artist = String(artistRaw.name || "");
  } else {
    artist = String(artistRaw || "");
  }

  // 封面：可能是完整 URL、裸 hash，或相对路径
  let pic = pickString(raw.pic, raw.cover, raw.albumPic, raw.img);
  if (pic && !/^https?:/i.test(pic)) {
    if (/^[0-9a-f]{32}$/i.test(pic)) pic = `https://img1.kuwo.cn/star/albumcover/${pic}`;
    else if (pic.startsWith("/")) pic = `https://img1.kuwo.cn${pic}`;
    else pic = "";
  }

  const albumRaw = raw.album;
  const album = albumRaw && typeof albumRaw === "object"
    ? String(albumRaw.name || "")
    : pickString(albumRaw, raw.albumName);

  return {
    id,
    name: pickString(raw.name, raw.songName, raw.title),
    artist,
    album,
    pic,
    duration: Number(raw.duration || raw.songDuration || 0) || 0,
    // ⚠️ freeSign 是逐曲字段，播放权限与取址都依赖它——必须随歌曲一起保存
    freeSign: pickString(raw.freeSign, raw.fsig),
    raw,
  };
}

function createBodianApi({ deviceId, getSession = () => null, now = Date.now } = {}) {
  const client = createBodianClient({ deviceId, getSession, now });
  const call = async (path, opts) => (await client.call(`/api/${path}`, opts)).data;

  // ---------- 目录 ----------
  async function search(keyword, params = {}) {
    const kw = String(keyword || "").trim();
    if (!kw) throw new BodianError("invalid-response", "搜索关键词为空");
    const p = makePagination(params, 0);
    const data = await call("search/music/list", {
      params: { keyword: kw, correct: 1, pn: p.pn, rn: p.rn },
    });
    const page = slicePage(data, ["resultList", "list", "musicList"], p);
    return { songs: page.list.map(normalizeSong).filter(Boolean), pagination: page.pagination };
  }

  async function songDetail(id) {
    const data = await call("service/music/info", { params: { musicId: mediaId(id) } });
    return normalizeSong(data);
  }

  // ---------- 播放 ----------
  async function checkRight(id, freeSign = "") {
    const mid = mediaId(id);
    const sign = String(freeSign || "");
    const body = { musicId: Number(mid), freeSign: sign };
    const data = await call("play/music/v2/checkRight", {
      params: { musicId: mid, freeSign: sign },
      body,
      signed: true,
    });
    const status = Number(data && data.status);
    const audition = data && data.audition;
    return {
      status,
      preview: status === 3 && audition
        ? { start: Number(audition.start), end: Number(audition.end), url: String(audition.https || audition.url || "") }
        : null,
      raw: data,
    };
  }

  async function audioUrl(id, quality = "ogg", freeSign = "") {
    const mid = mediaId(id);
    const key = quality === "hires" ? "lossless" : quality;
    const fmt = QUALITIES[key];
    if (!fmt) throw new BodianError("unsupported", `不支持的波点音质：${quality}`);
    const sign = String(freeSign || "");
    // ⚠️ devId 必须进 body（协议要求），且 GET 请求要带精确 JSON body + 签名
    const body = { devId: deviceId, musicId: Number(mid), format: fmt.format, br: fmt.br, freeSign: sign };
    const data = await call("play/music/v2/audioUrl", {
      params: { devId: deviceId, musicId: mid, format: fmt.format, br: fmt.br, freeSign: sign },
      body,
      signed: true,
    });
    const url = pickString(data && data.audioHttpsUrl, data && data.audioUrl);
    if (!/^https?:\/\//i.test(url)) throw new BodianError("invalid-response", "波点未返回可用的音频地址");
    // 官方客户端同款元数据：响应里的 format/bitrate/duration/size 以服务端实际返回为准（高音质可能回退）
    return {
      url,
      quality: key,
      format: pickString(data && data.format, fmt.format),
      bitrate: Number(data && data.bitrate) || 0,
      duration: Number(data && data.duration) || 0,
      size: pickString(data && data.size),
      raw: data,
    };
  }

  // 统一取址：权限校验 → 试听判定 → 正式取址
  // 默认档位用 ogg（官方免费播放实测档），params.quality 可覆盖为 high / lossless / standard
  async function audio(id, params = {}) {
    const freeSign = String(params.freeSign || "");
    const quality = params.quality || "ogg";
    const right = await checkRight(id, freeSign);
    if (right.status === 3) {
      if (!right.preview || !right.preview.url) {
        throw new BodianError("not-playable", "该歌曲为试听且未返回试听地址");
      }
      return {
        url: right.preview.url,
        quality: "standard",
        format: "mp3",
        preview: { startTime: right.preview.start, endTime: right.preview.end },
      };
    }
    // status 7 = 服务器限免：官方 _checkPay3SongPermission 打印「验证波点歌曲通过服务器限免播放」
    //   后直接放行到取址，不是在拦——旧版把 7 抛成 not-playable，限免歌就整首播不了。
    // status 1=有权益 4=特殊权益（PyBodian 视为可播）7=服务器限免；
    // 0=已下线（SONG_OFFLINE）等其他值 = 无播放权限，直接给明确原因
    if (right.status !== 1 && right.status !== 4 && right.status !== 7) {
      throw new BodianError("not-playable", `该歌曲暂无播放权限（status ${right.status}）`);
    }
    const got = await audioUrl(id, quality, freeSign);
    return {
      url: got.url,
      quality: got.quality,
      format: got.format,
      bitrate: got.bitrate,
      duration: got.duration,
      size: got.size,
    };
  }

  // ---------- 歌词 ----------
  // 官方客户端请求 mlyric 时带 songname/artist（URL 编码后再整体 base64），命中率比留空更高
  async function lyrics(id, name = "", artist = "") {
    const mid = mediaId(id);
    const songname = encodeURIComponent(String(name || ""));
    const singer = encodeURIComponent(String(artist || ""));
    const query = `type=lyric&req=2&lrcx=1&rid=${mid}&songname=${songname}&artist=${singer}&corp=kuwo&fromchannel=bodian`;
    const data = (await client.call("/mobi.s", {
      lyric: true,
      params: { f: "bodian", q: Buffer.from(query, "utf8").toString("base64") },
    })).data;
    const content = data && data.content;
    if (typeof content !== "string" || !content) {
      // 带歌名/歌手没命中时回退到空参数再试一次（官方早期写法，部分冷门歌只认空参数）
      if (name || artist) return await lyrics(id, "", "");
      throw new BodianError("invalid-response", "波点未返回歌词内容");
    }
    return decodeLyrics(content);
  }

  // ---------- 歌单 / 专辑 / 歌手 ----------
  async function playlistTracks(id, params = {}) {
    const p = makePagination(params, 1);
    const data = await call(`service/playlist/${mediaId(id)}/musicList`, {
      params: { source: String(params.source || 4), pn: p.pn, rn: p.rn },
    });
    const page = slicePage(data, ["list", "musicList", "resultList"], p);
    return { songs: page.list.map(normalizeSong).filter(Boolean), pagination: page.pagination };
  }

  async function playlistDetail(id, source = 4) {
    return await call(`service/playlist/info/${mediaId(id)}`, { params: { source: String(source) } });
  }

  async function albumTracks(id, params = {}) {
    const p = makePagination(params, 1);
    const data = await call(`service/album/music/${mediaId(id)}`, { params: { pn: p.pn, rn: p.rn } });
    const page = slicePage(data, ["resultList", "list", "musicList"], p);
    return { songs: page.list.map(normalizeSong).filter(Boolean), pagination: page.pagination };
  }

  async function artistSongs(id, params = {}) {
    const p = makePagination(params, 1);
    const data = await call(`service/artist/music/${mediaId(id)}`, { params: { pn: p.pn, rn: p.rn } });
    const page = slicePage(data, ["resultList", "list", "musicList"], p);
    return { songs: page.list.map(normalizeSong).filter(Boolean), pagination: page.pagination };
  }

  // ---------- 推荐 ----------
  async function recommendations(params = {}) {
    const p = makePagination(params, 0);
    const data = await call("service/music/recommendList", { params: { pn: p.pn, rn: p.rn } });
    return slicePage(data, ["resultList", "list", "musicList"], p).list.map(normalizeSong).filter(Boolean);
  }

  async function homeModule(moduleId = 1) {
    return await call("service/home/module", { params: { moduleId: String(moduleId) } });
  }

  // ---------- 搜索增强（官方客户端同款：热搜词 + 搜索联想）----------
  async function searchTips(keyword) {
    const kw = String(keyword || "").trim();
    if (!kw) return [];
    const data = await call("search/tip/v2/list", { params: { keyword: kw } });
    return ((data && data.resultList) || [])
      .map((x) => (typeof x === "string" ? x : pickString(x.relword, x.word, x.name)))
      .filter(Boolean);
  }

  async function hotTopics() {
    const data = await call("search/topic/word/list", { params: {} });
    return ((data && (data.hotTopic || data.list)) || [])
      .map((x) => ({
        id: x.id || 0,
        name: pickString(x.name, x.word, x.title),
        description: x.description || "",
        pic: x.pic || "",
        playlistId: x.playlistId || 0,
      }))
      .filter((x) => x.name);
  }

  // ---------- 波点扫码登录（协议同 PyBodian：qrCode → qrCodeStatus → POST users/login authType=10）----------
  function requireSession() {
    const s = getSession();
    if (!s || !s.uid || !s.token) throw new BodianError("auth-required", "尚未登录波点账号");
    return s;
  }

  function parseLoginData(data) {
    const uid = pickString(data && data.id, data && data.uid, data && data.userId);
    const token = pickString(data && data.token, data && data.userToken);
    const u = (data && data.userInfo) || {};
    const pay = (data && data.payInfo) || {};
    if (!uid || uid === "-1" || !token) throw new BodianError("invalid-response", "波点登录响应缺少会话凭证");
    return {
      uid,
      token,
      user: {
        nickname: pickString(u.nickname, "波点用户"),
        avatarUrl: pickString(u.avatar, u.avatarUrl, u.headImg, u.avatarPic),
        isVip: Number(u.isVip) || 0,
        vipType: Number(pay.vipType || u.vipType) || 0,
      },
    };
  }

  async function qrCode() {
    const data = await call("ucenter/login/qrCode", { params: {}, signed: true, anonymous: true });
    const code = pickString(data && data.qrCode, data && data.qr_code);
    if (!code) throw new BodianError("invalid-response", "波点未返回登录二维码");
    // 与官方 PC 客户端一致的移动端扫码链接（PyBodian: _make_qr_url）
    return {
      qrCode: code,
      qrUrl: `https://bodian-oia.kuwo.cn/bodian/download.html?pageName=login_pc&pt=3&id=${encodeURIComponent(code)}`,
    };
  }

  async function qrStatus(qrCode) {
    const data = await call("ucenter/login/qrCodeStatus", { params: { qrCode }, signed: true, anonymous: true });
    return { status: Number(data && data.status), raw: data };
  }

  async function loginByQr(qrCode) {
    const data = await call("ucenter/users/login", {
      params: {},
      body: { authType: 10, qrCode },
      method: "POST",
      signed: true,
      anonymous: true,
    });
    return parseLoginData(data);
  }

  // 用已保存的 uid/token 调一次 users/login：返回轮换后的新凭证（官方客户端登录后 token 会变）
  // ⚠️ 实测该接口对任意 uid/token（含无效 token）返回 HTTP 500 {"code":-1,"msg":"Service error"}，
  //    不能作为登录态校验依据 → 校验改用 verifySession()
  async function sessionInfo() {
    requireSession();
    const data = await call("ucenter/users/login", { params: {}, signed: true });
    return parseLoginData(data);
  }

  function isAuthFailure(e) {
    return !!(e && (e.code === "auth-required" || e.upstreamCode === -101 || e.upstreamCode === 11012 || e.upstreamCode === 11027));
  }

  // 登录态校验（playlist/userCreate：有效 token → 200 + playLists；无效 token → code -101）
  async function verifySession() {
    const s = requireSession();
    try {
      const data = await call("service/playlist/userCreate", { params: { userId: String(s.uid) } });
      return { ok: true, hasPlaylists: !!(data && (data.playLists || data.playlists || data.list)) };
    } catch (e) {
      if (isAuthFailure(e)) throw new BodianError("auth-required", "波点登录态已失效", e.upstreamCode || 11012);
      throw e;
    }
  }

  // ---------- 我的歌单（登录后）：红心 + 自建 + 收藏 ----------
  async function myPlaylists() {
    const s = requireSession();
    const uid = String(s.uid);
    const [created, fond, collected] = await Promise.all([
      call("service/playlist/userCreate", { params: { userId: uid } }).catch((e) => { if (isAuthFailure(e)) throw new BodianError("auth-required", "波点登录态已失效", e.upstreamCode || 11012); return null; }),
      call("service/playlist/fond", { params: { userId: uid } }).catch((e) => { if (isAuthFailure(e)) throw e; return null; }),
      call("service/collect/4/list", { params: { userId: uid, fromUid: uid, pn: "1", rn: "50" } }).catch((e) => { if (isAuthFailure(e)) throw e; return null; }),
    ]);
    const mapPlaylist = (p, extra = {}) => {
      if (!p || typeof p !== "object") return null;
      const id = pickString(p.id, p.playlistId, p.pid, p.dissId);
      if (!id) return null;
      return {
        id,
        name: pickString(p.name, p.title, "未命名歌单"),
        pic: pickString(p.pic, p.cover, p.img, p.coverUrl),
        trackCount: Number(p.musicCount || p.songCount || p.total || p.count || 0) || 0,
        sourceType: Number(extra.sourceType || p.sourceType || 5) || 5,
        creator: pickString(p.creatorName, p.nickName, p.creator, ""),
        ...extra,
      };
    };
    const out = [];
    const fondObj = mapPlaylist(fond && (fond.playlist || fond), { heart: true, sourceType: Number(fond && fond.sourceType) || 5 });
    if (fondObj) out.push({ ...fondObj, name: fondObj.name || "我喜欢的音乐" });
    for (const p of (created && (created.playLists || created.playlists || created.list)) || []) {
      const m = mapPlaylist(p);
      if (m && !out.some((x) => x.id === m.id)) out.push(m);
    }
    for (const p of (collected && (collected.playLists || collected.playlists || collected.list)) || []) {
      const m = mapPlaylist(p);
      if (m && !out.some((x) => x.id === m.id)) out.push(m);
    }
    return out;
  }

  return {
    search,
    searchTips,
    hotTopics,
    songDetail,
    checkRight,
    audioUrl,
    audio,
    lyrics,
    playlistTracks,
    playlistDetail,
    albumTracks,
    artistSongs,
    recommendations,
    homeModule,
    qrCode,
    qrStatus,
    loginByQr,
    sessionInfo,
    verifySession,
    myPlaylists,
  };
}

module.exports = { QUALITIES, mediaId, normalizeSong, makePagination, createBodianApi };
