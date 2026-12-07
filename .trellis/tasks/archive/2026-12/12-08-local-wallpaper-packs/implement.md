# 本地多套壁纸切换 — 实施计划

> **前置条件**：必须等待用户审阅通过 `prd.md`、`design.md`、`implement.md` 并明确许可后，再执行 `python3 ./.trellis/scripts/task.py start .trellis/tasks/12-08-local-wallpaper-packs` 进入 Phase 2。

## 1. 有序实施清单

### Step 1：更新配置（`src/config.js`）
- 移除 `BG_COUNT`（已确认全仓仅 `NavBar.jsx` 引用）。
- 新增 `DEFAULT_BG_PACK = 'kisaki'` 与 `BG_PACKS` 数组，保持纯 ESM 数据导出与 Google JS 注释风格。

### Step 2：新增工具模块与单测（`src/utils/wallpaper.js`、`tests/wallpaper/wallpaper.test.mjs`）
- 实现纯函数：`normalizeBaseUrl`、`getLocalDayIndex`、`getPackById`、`parseSafeIndex`、`resolveWallpaperState`、`getDesktopBgUrl`、`getMobileBgUrl`。
- 实现浏览器辅助函数：`readWallpaperState`、`saveWallpaperState`、`applyWallpaperCssVars`。
- 在 `package.json` 中补充 `"test:wallpaper": "node --test tests/wallpaper/*.test.mjs"` 脚本，并编写单元测试覆盖：本地时区跨零点（00:00–08:00）一致性、非法/负值/小数/越界索引兜底、无效套系回退、无 `mobile` 时降级桌面图、`baseUrl` 子路径拼接。

### Step 3：配置注入与首屏防闪烁（`vite.config.js`、`index.html`）
- 在 `vite.config.js` 中导入 `BG_PACKS`、`DEFAULT_BG_PACK`，添加 `transformIndexHtml` 插件替换 `__BG_CONFIG__`。
- 更新 `index.html`：保留 `cdn.jsdelivr.net` 的 `dns-prefetch` / `preconnect`，重写内联脚本读取 `cixain-bg-pack` 与 `cixain-bg`，使用 `%BASE_URL%` 和本地时区天数公式同步设置 `--bg-image` 与 `--bg-image-mb`。

### Step 4：全局样式对齐（`src/styles/global.css`）
- 在 `body::before` 中补齐 `image-rendering: pixelated;`。
- 将 `@media (max-width: 768px)` 下 `body::before` 的 `background-image` 改为 `var(--bg-image-mb, var(--bg-image, none))`。

### Step 5：导航栏交互与过渡（`src/components/NavBar.jsx`、`src/components/NavBar.module.css`）
- 接入 `src/utils/wallpaper.js`，移除硬编码 `CDN` 与旧 `getBgIndex`。
- 实现确认后的交互方案（方案 A：1 套时保持单击切图；多套时弹出像素风套系/单图面板且切换套系或点「换一张」均保持面板开启，仅点外部/`Esc`/切路由/开汉堡菜单关闭；移动端汉堡菜单底部增加套系条）。
- 实现 `clearTransition()` + `transitionWallpaper()`：每次新切换前与组件卸载时清理未结束的旧 overlay 与定时器，防快速连点叠层。
- 确保 SSR 水合无警告、遵循 Google JS 注释风格（写 WHY 不写 WHAT）。

## 2. 验证清单

### 自动化验证
- `npm run test:wallpaper`
- `npm run test:content`
- `npm run test:revisions`
- `npm run build`（检查 `dist/bg/kisaki/` 资源完整、`dist/index.html` 无 `%BASE_URL%` / `__BG_CONFIG__` 残留、无 jsDelivr 背景 URL）

### 运行时验证（`npm run dev`）
- 桌面端（`> 768px`）与移动端（`<= 768px`）网络面板均只请求本地 `/bg/kisaki/...`，无 jsDelivr 背景请求。
- 清除 `localStorage` 刷新后首屏图与 `NavBar` 初始状态一致，首次点击切换即刻生效。
- 写入非法/越界 `localStorage` 值后刷新可自动回退且无报错。
- 切换单图后刷新可正确持久化。
- **临时多套实测后还原**：临时增加测试套系配置与目录，实测桌面端多套面板（切套系/切单图保持开启、点外部/`Esc` 关闭、快速连点不叠层、刷新持久化）及移动端汉堡菜单底部套系条（含无 `mobile` 图降级），实测完成后立即还原 `src/config.js` 并删除临时目录，再重跑全量测试与 `npm run build`。

## 3. Phase 3 收尾与回滚

- **Spec 同步**：检查 `.trellis/spec/frontend/component-guidelines.md` 中 NavBar 背景切换描述是否需要同步更新。
- **Commit 规范**：按 Angular 规范（描述不超过 10 字）拟定提交计划，确认后再提交；**严禁未经确认执行 `git push`**。
- **回滚点**：若需回滚，直接 `git checkout` 还原上述修改文件并删除 `src/utils/wallpaper.js` 与测试文件即可。
