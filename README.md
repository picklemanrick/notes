# test

GitHub Pages 试水博客。当前页面与文章内容均为 test。

## 写一篇文章

在 `content/posts/` 新建 Markdown 文件，例如 `2026-12-05-my-note.md`：

```markdown
---
title: 我的新笔记
slug: my-note
date: 2026-12-05
category: test-one
description: 用一两句话介绍这篇文章。
tags: [学习笔记]
draft: false
---

正文从这里开始。

## 一个小标题

支持段落、列表、链接、代码块，以及单独成行的 $$ 数学公式块。
```

当前分类可用 `test-one`、`test-two`、`test-three`。`slug` 使用英文小写和短横线，不要重复。

GitHub 中保存到 `main` 后，Actions 自动构建并发布。中文、图片、公式的最终样式以网站为准，GitHub 文件预览与网站主题不同。

公开仓库的原始文件和提交历史都可见。**未公开素材和私密草稿不要提交到本仓库**。`draft: true` 只会阻止文章出现在网站中，不会让仓库中的文件变成私有。

## 本地预览

```sh
npm ci
npm run build
npm run check
npm run preview
```

打开终端显示的本地地址。Node.js 22 或更高版本即可。

## GitHub Pages 首次发布

1. 在个人账号下创建公开仓库。
2. 将本项目的源文件上传到仓库根目录；不要上传 `node_modules/`、`dist/` 或其他项目内容。
3. 在仓库 Settings → Pages 中，将 Source 设为 **GitHub Actions**。
4. 在 Actions 中运行 **Publish personal blog** 工作流，或提交一次文章更新。
5. 工作流成功后打开 Pages 地址。

站名、简介和默认网址在 `site.json` 中修改。正式构建优先使用 GitHub Pages 提供的网址，以兼容个人主页和项目子路径。

## 公开内容范围

当前仅发布 test 内容。网站构建只读取当前博客目录中指定的内容和资源。

## 搜索与备份

发布产物包含 `sitemap.xml`、`robots.txt`、`feed.xml`，以及文章的 canonical、摘要与结构化数据。可以在 Google Search Console 验证站点并提交站点地图；搜索收录由搜索引擎决定。

文章、图片和配置可以直接从仓库下载保存；不依赖数据库。
