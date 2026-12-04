import fs from 'node:fs';
import path from 'node:path';
import MarkdownIt from 'markdown-it';
import YAML from 'yaml';
import katex from 'katex';
import hljs from 'highlight.js';

const root = path.resolve(import.meta.dirname, '..');
const out = path.join(root, 'dist');
const config = JSON.parse(fs.readFileSync(path.join(root, 'site.json'), 'utf8'));
const origin = (process.env.SITE_URL || config.url || '').replace(/\/$/, '');
if (process.env.CI && !origin) throw new Error('发布构建必须设置 SITE_URL。');
if (origin && !/^https?:\/\//.test(origin)) throw new Error('SITE_URL 必须是完整的 HTTP(S) 地址。');
const prefix = origin ? new URL(origin).pathname.replace(/\/$/, '') : '';
const link = (p = '') => `${prefix}/${p}`;
const absolute = p => `${origin}/${p}`;
const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const md = new MarkdownIt({ html: false, linkify: true, typographer: true, highlight(code, lang) {
  return lang && hljs.getLanguage(lang) ? hljs.highlight(code, { language: lang }).value : escape(code);
}});

md.block.ruler.before('fence', 'display_math', (state, start, end, silent) => {
  const first = state.src.slice(state.bMarks[start] + state.tShift[start], state.eMarks[start]).trim();
  if (first !== '$$') return false;
  let close = start + 1;
  while (close < end && state.src.slice(state.bMarks[close], state.eMarks[close]).trim() !== '$$') close++;
  if (close === end) throw new Error('公式缺少结束的 $$。');
  if (silent) return true;
  const token = state.push('display_math', 'div', 0);
  token.content = state.getLines(start + 1, close, 0, false).trim();
  state.line = close + 1;
  return true;
});
md.renderer.rules.display_math = (tokens, i) => `<div class="equation">${katex.renderToString(tokens[i].content, { displayMode: true, throwOnError: true, output: 'htmlAndMathml' })}</div>\n`;

const posts = fs.readdirSync(path.join(root, 'content/posts')).filter(n => n.endsWith('.md')).map(file => {
  const text = fs.readFileSync(path.join(root, 'content/posts', file), 'utf8');
  const match = text.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/);
  if (!match) throw new Error(`${file} 缺少文章信息。`);
  const data = YAML.parse(match[1]);
  if (data.draft !== false) return null;
  for (const field of ['title', 'slug', 'date', 'description', 'category']) if (!data[field]) throw new Error(`${file} 缺少 ${field}`);
  if (!/^[a-z0-9-]+$/.test(data.slug)) throw new Error(`${file} 的 slug 格式不正确。`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(data.date))) throw new Error(`${file} 的日期格式不正确。`);
  if (!config.categories.some(c => c.slug === data.category)) throw new Error(`${file} 的分类不存在。`);
  const tokens = md.parse(match[2], {});
  const toc = [];
  for (let i = 0; i < tokens.length; i++) {
    if (tokens[i].type === 'heading_open' && tokens[i].tag === 'h2') {
      const id = `section-${toc.length + 1}`;
      tokens[i].attrSet('id', id);
      toc.push({ id, title: tokens[i + 1].content });
    }
  }
  return { ...data, date: String(data.date), file, body: md.renderer.render(tokens, md.options, {}), toc,
    minutes: Math.max(1, Math.ceil(match[2].replace(/https?:\/\/\S+/g, '').length / 450)),
    path: `articles/${data.slug}/` };
}).filter(Boolean).sort((a, b) => b.date.localeCompare(a.date));
if (new Set(posts.map(p => p.slug)).size !== posts.length) throw new Error('文章 slug 重复。');

fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });
fs.cpSync(path.join(root, 'assets'), path.join(out, 'assets'), { recursive: true });
fs.mkdirSync(path.join(out, 'assets/katex'), { recursive: true });
fs.copyFileSync(path.join(root, 'node_modules/katex/dist/katex.min.css'), path.join(out, 'assets/katex/katex.min.css'));
fs.cpSync(path.join(root, 'node_modules/katex/dist/fonts'), path.join(out, 'assets/katex/fonts'), { recursive: true });
fs.copyFileSync(path.join(root, 'node_modules/highlight.js/styles/github.min.css'), path.join(out, 'assets/code.css'));
fs.mkdirSync(path.join(out, 'assets/licenses'), { recursive: true });
fs.copyFileSync(path.join(root, 'node_modules/katex/LICENSE'), path.join(out, 'assets/licenses/katex.txt'));
fs.copyFileSync(path.join(root, 'node_modules/highlight.js/LICENSE'), path.join(out, 'assets/licenses/highlight.txt'));

const category = slug => config.categories.find(c => c.slug === slug);
const dateLabel = date => date.replaceAll('-', '.');
function shell(title, description, body, pagePath = '', options = {}) {
  const fullTitle = title ? `${title} · ${config.title}` : `${config.title} — ${config.subtitle}`;
  const canonical = origin ? `<link rel="canonical" href="${escape(absolute(pagePath))}"><meta property="og:url" content="${escape(absolute(pagePath))}">` : '<meta name="robots" content="noindex,nofollow">';
  const structured = options.post && origin ? `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@type': 'BlogPosting', headline: options.post.title, datePublished: options.post.date, description, mainEntityOfPage: absolute(pagePath), inLanguage: config.language }).replace(/</g, '\\u003c')}</script>` : '';
  return `<!doctype html>
<html lang="${config.language}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escape(fullTitle)}</title><meta name="description" content="${escape(description)}">
<meta name="theme-color" content="#173b35"><meta property="og:title" content="${escape(fullTitle)}"><meta property="og:description" content="${escape(description)}"><meta property="og:type" content="${options.post ? 'article' : 'website'}"><meta property="og:locale" content="zh_CN">
${canonical}<link rel="icon" type="image/svg+xml" href="${link('assets/favicon.svg')}"><link rel="stylesheet" href="${link('assets/style.css')}">
${options.post ? `<link rel="stylesheet" href="${link('assets/katex/katex.min.css')}"><link rel="stylesheet" href="${link('assets/code.css')}">` : ''}
<link rel="alternate" type="application/rss+xml" title="${escape(config.title)}" href="${link('feed.xml')}">${structured}</head>
<body><a class="skip" href="#main">跳到正文</a><header class="site-header"><div class="header-inner"><a class="brand" href="${link()}"><span class="brand-mark" aria-hidden="true">t</span><span>${escape(config.title)}<small>test</small></span></a><nav aria-label="主导航"><a href="${link('#articles')}"${!title ? ' aria-current="page"' : ''}>文章</a><a href="${link('about/')}"${pagePath === 'about/' ? ' aria-current="page"' : ''}>关于</a><a class="rss-link" href="${link('feed.xml')}">RSS<span aria-hidden="true"> ↗</span></a></nav></div></header>
<main id="main">${body}</main><footer class="site-footer"><div><strong>${escape(config.title)}</strong><span>test</span></div><p>© 2026 ${escape(config.title)}<span class="footer-dot">·</span><a href="${link('about/')}">关于这个站点</a></p></footer></body></html>`;
}
function write(relativePath, html) { const dest = path.join(out, relativePath); fs.mkdirSync(path.dirname(dest), { recursive: true }); fs.writeFileSync(dest, html); }
function row(p) { return `<article class="post-row"><div class="post-side"><time datetime="${p.date}">${dateLabel(p.date)}</time><span>${escape(category(p.category).name)}</span></div><div class="post-summary"><a class="post-title" href="${link(p.path)}"><h3>${escape(p.title)}</h3><span aria-hidden="true">↗</span></a><p>${escape(p.description)}</p><div class="post-meta">${p.minutes} 分钟阅读<span>·</span>${(p.tags || []).slice(0, 2).map(escape).join(' / ')}</div></div></article>`; }

const sketch = `<svg class="hero-sketch" viewBox="0 0 360 280" role="img" aria-label="test"><defs><pattern id="grid" width="24" height="24" patternUnits="userSpaceOnUse"><circle cx="1" cy="1" r="1" fill="#c9d5d0"/></pattern></defs><rect width="360" height="280" fill="url(#grid)"/><path d="M45 185 C80 63 147 67 186 133 S270 245 315 100" fill="none" stroke="#9bb5aa" stroke-width="1.4"/><path d="M90 110 L186 133 L265 75 M186 133 L245 217 M90 110 L67 216" fill="none" stroke="#346658" stroke-width="1.5"/><circle cx="90" cy="110" r="10" fill="#214f42"/><circle cx="186" cy="133" r="16" fill="#214f42"/><circle cx="265" cy="75" r="8" fill="#b85b3d"/><circle cx="245" cy="217" r="9" fill="#729687"/><circle cx="67" cy="216" r="6" fill="#729687"/><circle cx="186" cy="133" r="30" fill="none" stroke="#8faa9e" stroke-width="1" stroke-dasharray="3 6"/><text x="203" y="116" fill="#53685f" font-size="14" font-family="Georgia,serif">test</text><text x="281" y="69" fill="#b85b3d" font-size="14" font-family="Georgia,serif">test</text><text x="28" y="267" fill="#53685f" font-size="12" letter-spacing="2" font-family="sans-serif">test · test · test</text></svg>`;
write('index.html', shell('', config.description, `<section class="hero"><div class="hero-copy"><p class="eyebrow">test · test · test</p><h1>test<br><em>test.</em></h1><p class="hero-description">test test test<br class="desktop-break">test test test.</p><a class="text-link" href="#articles">开始阅读<span aria-hidden="true">↘</span></a></div><div class="hero-art">${sketch}</div></section>
<section class="articles-section" id="articles"><div class="section-heading"><div><p class="eyebrow">test</p><h2>test</h2></div><span class="article-count">${posts.length} 篇笔记</span></div>${posts.map(row).join('')}</section>
<section class="topics-section"><div class="section-heading"><h2>test</h2></div><div class="topics-grid">${config.categories.map((c, i) => `<a class="topic" href="${link(`topics/${c.slug}/`)}"><span class="topic-symbol" aria-hidden="true">${['◎', '⌘', '〰'][i]}</span><h3>${escape(c.name)}</h3><p>${escape(c.description)}</p><span class="topic-count">${posts.filter(p => p.category === c.slug).length} 篇文章</span></a>`).join('')}</div></section>`));

for (const p of posts) {
  const toc = p.toc.map(h => `<li><a href="#${h.id}">${escape(h.title)}</a></li>`).join('');
  write(`${p.path}index.html`, shell(p.title, p.description, `<div class="article-layout"><article class="article"><header class="article-header"><a class="back-link" href="${link()}">全部文章</a><div class="article-kicker">${escape(category(p.category).name)}<span>·</span>test</div><h1>${escape(p.title)}</h1><p class="article-description">${escape(p.description)}</p><div class="article-meta"><time datetime="${p.date}">${dateLabel(p.date)}</time><span>${p.minutes} 分钟阅读</span></div></header><details class="mobile-toc"><summary>文章目录</summary><ol>${toc}</ol></details><div class="prose">${p.body}</div><div class="article-end"><span>test</span><a href="${link()}">返回文章列表</a></div></article><aside class="toc"><p class="eyebrow">test</p><h2>文章目录</h2><ol>${toc}</ol><p class="toc-note">test</p></aside></div>`, p.path, { post: p }));
}
for (const c of config.categories) {
  const selected = posts.filter(p => p.category === c.slug);
  write(`topics/${c.slug}/index.html`, shell(c.name, c.description, `<section class="collection"><a class="back-link" href="${link()}">全部文章</a><p class="eyebrow">test</p><h1>${escape(c.name)}</h1><p class="collection-intro">${escape(c.description)}</p>${selected.length ? selected.map(row).join('') : '<div class="empty-state"><p>test</p><a class="text-link" href="' + link() + '">返回文章列表</a></div>'}</section>`, `topics/${c.slug}/`));
}
write('about/index.html', shell('test', 'test', `<section class="about-page"><p class="eyebrow">test</p><h1>test</h1><p class="about-lead">test test test.</p><div class="prose"><h2>test</h2><p>test test test.</p><h2>test</h2><p>test test test.</p><h2>test</h2><p>test test test.</p></div><a class="text-link" href="${link()}">返回文章列表</a></section>`, 'about/'));

const urls = ['', 'about/', ...config.categories.filter(c => posts.some(p => p.category === c.slug)).map(c => `topics/${c.slug}/`), ...posts.map(p => p.path)];
write('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${origin ? urls.map(p => `<url><loc>${escape(absolute(p))}</loc></url>`).join('') : ''}</urlset>`);
write('feed.xml', `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>${escape(config.title)}</title><link>${escape(origin || '/')}</link><description>${escape(config.description)}</description><language>${config.language}</language>${posts.map(p => `<item><title>${escape(p.title)}</title><link>${escape(origin ? absolute(p.path) : link(p.path))}</link><guid isPermaLink="true">${escape(origin ? absolute(p.path) : link(p.path))}</guid><description>${escape(p.description)}</description><pubDate>${new Date(p.date + 'T00:00:00+08:00').toUTCString()}</pubDate></item>`).join('')}</channel></rss>`);
write('robots.txt', origin ? `User-agent: *\nAllow: /\nSitemap: ${absolute('sitemap.xml')}\n` : 'User-agent: *\nDisallow: /\n');
write('.nojekyll', '');
write('404.html', shell('test', 'test', `<section class="about-page"><p class="eyebrow">404</p><h1>test</h1><p class="about-lead">test</p><a class="text-link" href="${link()}">回到首页</a></section>`, '404.html'));
console.log(`已生成 ${posts.length} 篇文章和 ${urls.length} 个索引页面。${origin ? `网站地址：${origin}` : '本地预览模式，不允许搜索收录。'}`);
