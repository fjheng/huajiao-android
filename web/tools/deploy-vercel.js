/**
 * 不依赖 Vercel CLI 的部署脚本。
 *
 * 为什么不用 CLI：这台机器的计算机名是中文「方佳恒」，Vercel CLI 把它塞进请求头，
 * Node 直接抛 ByteString 错误，连 `vercel login` 都过不去。改用 REST API 就没这问题。
 *
 * 用法：
 *   set VERCEL_TOKEN=xxxx      (Windows cmd)
 *   export VERCEL_TOKEN=xxxx   (bash)
 *   node tools/deploy-vercel.js [项目名]
 *
 * 需要的 token 权限：完整账户权限即可，在 vercel.com/account/tokens 创建。
 */

const crypto = require('crypto');
const dns = require('dns');
const fs = require('fs');
const path = require('path');

// 这台机器 IPv6 出去不通，api.vercel.com 会卡住，强制 IPv4
dns.setDefaultResultOrder('ipv4first');

const TOKEN = process.env.VERCEL_TOKEN;
const WEB_ROOT = path.resolve(__dirname, '..');
const PROJECT_NAME = process.argv[2] || 'huajiao-calendar';
const API = 'https://api.vercel.com';

if (!TOKEN) {
  console.error('缺少 VERCEL_TOKEN 环境变量');
  process.exit(1);
}

const IGNORE = ['serve.js', 'tools/', 'README.md', '.vercelignore', '.vercel'];

function shouldIgnore(rel) {
  const p = rel.split(path.sep).join('/');
  return IGNORE.some((rule) =>
    rule.endsWith('/') ? p.startsWith(rule) : p === rule
  );
}

function walk(dir, base, out) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const abs = path.join(dir, entry.name);
    const rel = path.join(base, entry.name);
    if (shouldIgnore(rel)) continue;
    if (entry.isDirectory()) walk(abs, rel, out);
    else out.push(rel);
  }
  return out;
}

async function api(pathname, options = {}) {
  const res = await fetch(API + pathname, {
    ...options,
    headers: {
      Authorization: 'Bearer ' + TOKEN,
      ...(options.headers || {}),
    },
  });
  const text = await res.text();
  let body = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch (e) {
    body = text;
  }
  if (!res.ok) {
    const detail = body && body.error ? body.error.message : text;
    throw new Error(pathname + ' -> HTTP ' + res.status + ' ' + detail);
  }
  return body;
}

async function uploadFile(rel) {
  const abs = path.join(WEB_ROOT, rel);
  const buf = fs.readFileSync(abs);
  const sha = crypto.createHash('sha1').update(buf).digest('hex');

  await api('/v2/files', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/octet-stream',
      'Content-Length': String(buf.length),
      'x-vercel-digest': sha,
    },
    body: buf,
  });

  return { file: rel.split(path.sep).join('/'), sha, size: buf.length };
}

(async () => {
  const files = walk(WEB_ROOT, '', []);
  console.log('待部署 ' + files.length + ' 个文件');

  const uploaded = [];
  for (const rel of files) {
    const item = await uploadFile(rel);
    uploaded.push(item);
    console.log('  上传 ' + item.file + '  (' + item.size + 'B)');
  }

  console.log('创建部署…');
  const dep = await api('/v13/deployments?forceNew=1', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: PROJECT_NAME,
      files: uploaded,
      target: 'production',
      projectSettings: {
        framework: null,
        buildCommand: null,
        outputDirectory: null,
        installCommand: null,
      },
    }),
  });

  console.log('');
  console.log('部署已创建：https://' + dep.url);
  console.log('状态页：https://vercel.com/' + (dep.ownerId ? '' : '') + 'deployments/' + dep.id);
  console.log('稍等十几秒让构建完成，然后访问上面的地址。');
})().catch((err) => {
  console.error('部署失败：' + err.message);
  process.exit(1);
});
