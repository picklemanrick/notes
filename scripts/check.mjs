import fs from 'node:fs';
import path from 'node:path';
const root = path.resolve(import.meta.dirname, '..');
const out = path.join(root, 'dist');
const config = JSON.parse(fs.readFileSync(path.join(root, 'site.json'), 'utf8'));
const siteUrl = (process.env.SITE_URL || config.url || '').replace(/\/$/, '');
const base = siteUrl ? new URL(siteUrl).pathname.replace(/\/$/, '') : '';
const htmlFiles = [];
function walk(dir) {
  for (const name of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, name.name);
    if (name.isDirectory()) walk(full);
    else if (name.name.endsWith('.html')) htmlFiles.push(full);
  }
}
walk(out);
let checked = 0;
for (const file of htmlFiles) {
  const html = fs.readFileSync(file, 'utf8');
  if (!html.includes('<title>') || !html.includes('name="description"')) throw new Error(`页面缺少标题或摘要：${file}`);
  if (/\/(?:Users|home)\//.test(html)) throw new Error(`页面含本地路径：${file}`);
  if (siteUrl && html.includes('noindex')) throw new Error(`公开页面错误设置了 noindex：${file}`);
  for (const match of html.matchAll(/(?:href|src)="([^"]+)"/g)) {
    const href = match[1].replaceAll('&amp;', '&');
    if (/^(?:https?:|mailto:|data:|#)/.test(href)) continue;
    const urlPath = decodeURIComponent(href.split(/[?#]/)[0]);
    if (urlPath.startsWith('/') && base && !urlPath.startsWith(base + '/')) throw new Error(`链接遗漏站点子路径：${href}`);
    const relative = urlPath.startsWith('/') ? urlPath.slice(base.length + 1) : path.join(path.relative(out, path.dirname(file)), urlPath);
    let target = path.resolve(out, relative);
    if (!(target === out || target.startsWith(out + path.sep))) throw new Error(`链接越界：${href}`);
    if (href.split(/[?#]/)[0].endsWith('/')) target = path.join(target, 'index.html');
    if (!fs.existsSync(target)) throw new Error(`链接不存在：${href}，来源 ${file}`);
    checked++;
  }
}
if (siteUrl && (!fs.readFileSync(path.join(out, 'sitemap.xml'), 'utf8').includes(siteUrl) || !fs.readFileSync(path.join(out, 'robots.txt'), 'utf8').includes('Allow: /'))) throw new Error('搜索发现配置不完整。');
console.log(`检查通过：${htmlFiles.length} 个页面、${checked} 个本地链接及资源、页面元数据和搜索配置。`);
