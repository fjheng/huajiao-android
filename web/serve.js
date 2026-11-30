'use strict';

/**
 * 本地开发服务器：静态文件 + /api/proxy 一起跑，跟线上的同源结构一致。
 *
 *   node serve.js            默认 http://localhost:8787
 *   PORT=9000 node serve.js
 *
 * Service Worker 只在 https 或 localhost 下注册，所以本机用 localhost 访问
 * 就能完整测到离线缓存；用手机连局域网 IP 测试时 SW 不会生效，这是浏览器的规矩。
 */

const http = require('http');
const fs = require('fs');
const path = require('path');
const url = require('url');

const proxyHandler = require('./api/proxy.js');

const ROOT = __dirname;
const PORT = Number(process.env.PORT) || 8787;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.css': 'text/css; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
};

/** 把 Vercel 风格的 res.status().json() 补到原生 res 上 */
function adapt(handler) {
  return (req, res) => {
    res.status = (code) => {
      res.statusCode = code;
      return res;
    };
    res.json = (obj) => {
      if (!res.getHeader('Content-Type')) {
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
      }
      res.end(JSON.stringify(obj));
      return res;
    };
    return handler(req, res);
  };
}

const runProxy = adapt(proxyHandler);

function serveStatic(req, res) {
  let pathname = decodeURIComponent(url.parse(req.url).pathname);
  if (pathname === '/') pathname = '/index.html';

  const target = path.join(ROOT, path.normalize(pathname));

  // 目录穿越兜底
  if (!target.startsWith(ROOT)) {
    res.statusCode = 403;
    res.end('forbidden');
    return;
  }

  fs.readFile(target, (err, data) => {
    if (err) {
      res.statusCode = 404;
      res.setHeader('Content-Type', 'text/plain; charset=utf-8');
      res.end('404 ' + pathname);
      return;
    }
    res.setHeader('Content-Type', MIME[path.extname(target).toLowerCase()] || 'application/octet-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.end(data);
  });
}

const server = http.createServer((req, res) => {
  if (req.url.startsWith('/api/proxy')) {
    Promise.resolve(runProxy(req, res)).catch((err) => {
      if (!res.headersSent) {
        res.statusCode = 500;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
      }
      res.end(JSON.stringify({ ok: false, error: String(err && err.message ? err.message : err) }));
    });
    return;
  }
  serveStatic(req, res);
});

server.listen(PORT, () => {
  console.log('花椒日历 网页版  http://localhost:' + PORT);
  console.log('代理自检        http://localhost:' + PORT + '/api/proxy?url=' +
    encodeURIComponent('https://jwxt.ecjtu.edu.cn/weixin/'));
});
