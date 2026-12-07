/*
 * Node 预加载（S7）：把所有「监听全部网卡」的 server.listen 改为只监听 127.0.0.1。
 * 原因：Remotion Studio 4.0.549 的监听地址写死为 '::' / '0.0.0.0'（无 host 参数），会把工程暴露给局域网。
 * 经 tools/_remotion.py 的 NODE_OPTIONS=--require 注入；只影响由该封装启动的 Node 进程。
 */
"use strict";
const net = require("node:net");
const WILDCARD = new Set(["::", "0.0.0.0", "", undefined, null]);
const LOOPBACK = "127.0.0.1";
const origListen = net.Server.prototype.listen;

net.Server.prototype.listen = function patchedListen(...args) {
  const first = args[0];
  if (first === null || first === undefined || typeof first === "function") {
    // listen() / listen(null) / listen(cb)：随机端口 + 全部网卡（webpack lazyCompilation 即如此）
    const rest = first === null || first === undefined ? args.slice(1) : args;
    return origListen.apply(this, [{ port: 0, host: LOOPBACK }, ...rest]);
  }
  if (first && typeof first === "object" && !Array.isArray(first) && first.path === undefined && first.handle === undefined && first.fd === undefined) {
    if (WILDCARD.has(first.host)) args[0] = { ...first, host: LOOPBACK, ipv6Only: false };
  } else if (typeof first === "number" || (typeof first === "string" && /^\d+$/.test(first))) {
    if (typeof args[1] !== "string" || WILDCARD.has(args[1])) {
      args.splice(1, typeof args[1] === "string" || args[1] === undefined || args[1] === null ? 1 : 0, LOOPBACK);
    }
  }
  return origListen.apply(this, args);
};
