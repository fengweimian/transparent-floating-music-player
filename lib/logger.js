// ============================================================
// 小风音乐 · 主进程文件日志（lib/logger.js）
// 参考波点音乐 PC 客户端 bd_log：落盘到 userData/logs/main.log，按体积轮转，控制台同步输出
// 纯内置模块（fs/path），无外部依赖；CJS 明文，不参与 bytenode 字节码编译
// ============================================================
"use strict";

const fs = require("node:fs");
const path = require("node:path");
const util = require("node:util");

const MAX_BYTES = 2 * 1024 * 1024; // 单文件 2MB
const MAX_FILES = 3;               // main.log + main.1.log + main.2.log

function stamp(d = new Date()) {
  const p = (n, w = 2) => String(n).padStart(w, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}.${p(d.getMilliseconds(), 3)}`;
}

function formatArgs(args) {
  return args
    .map((a) => {
      if (a instanceof Error) return a.stack || a.message;
      if (typeof a === "string") return a;
      return util.inspect(a, { depth: 3, breakLength: 160, compact: true });
    })
    .join(" ");
}

function createLogger(dir) {
  const logDir = dir || path.join(process.cwd(), "logs");
  const file = path.join(logDir, "main.log");
  let ready = false;

  function ensureDir() {
    if (ready) return;
    try {
      fs.mkdirSync(logDir, { recursive: true });
      ready = true;
    } catch (_) { /* 目录创建失败时只走控制台 */ }
  }

  function rotateIfNeeded() {
    try {
      const st = fs.statSync(file);
      if (st.size < MAX_BYTES) return;
      // main.2.log 删掉，main.1 → main.2，main → main.1
      const f = (i) => (i === 0 ? file : path.join(logDir, `main.${i}.log`));
      try { fs.unlinkSync(f(MAX_FILES - 1)); } catch (_) {}
      for (let i = MAX_FILES - 2; i >= 1; i--) {
        try { if (fs.existsSync(f(i))) fs.renameSync(f(i), f(i + 1)); } catch (_) {}
      }
      try { fs.renameSync(file, f(1)); } catch (_) {}
    } catch (_) { /* 文件不存在等忽略 */ }
  }

  function write(level, args) {
    const line = `${stamp()} [${level}] ${formatArgs(args)}\n`;
    ensureDir();
    if (!ready) return;
    try {
      rotateIfNeeded();
      fs.appendFileSync(file, line, "utf-8");
    } catch (_) { /* 写盘失败不影响主流程 */ }
  }

  return {
    dir: logDir,
    file,
    info: (...args) => write("I", args),
    warn: (...args) => write("W", args),
    error: (...args) => write("E", args),
    log: (...args) => write("I", args),
  };
}

// 把主进程 console.* 接管为「控制台 + 文件」双写（保留原始控制台输出）
function installConsoleTee(logger) {
  if (!logger || logger.__teed) return;
  const orig = {
    log: console.log.bind(console),
    info: console.info ? console.info.bind(console) : console.log.bind(console),
    warn: console.warn.bind(console),
    error: console.error.bind(console),
  };
  const tee = (level) => (...args) => {
    try { logger[level === "log" ? "info" : level](...args); } catch (_) {}
    orig[level](...args);
  };
  console.log = tee("log");
  console.info = tee("info");
  console.warn = tee("warn");
  console.error = tee("error");
  logger.__teed = true;
}

module.exports = { createLogger, installConsoleTee };
