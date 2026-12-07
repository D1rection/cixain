# 本地多套壁纸切换 — Technical Design

## 1. 架构与数据流

```
src/config.js (唯一数据源: DEFAULT_BG_PACK, BG_PACKS)
   ├──▶ vite.config.js (transformIndexHtml 注入精简 JSON 到 index.html)
   │       └──▶ index.html 内联脚本 (同步读取 localStorage + %BASE_URL% → 设置 --bg-image / --bg-image-mb)
   │               └──▶ static-renderer.js (读取 dist/index.html 模板生成全部 SSG 页面)
   └──▶ src/utils/wallpaper.js (状态校验、本地时区天数、URL 拼接、持久化、CSS 变量同步)
           └──▶ src/components/NavBar.jsx (交互面板、预加载 + overlay 淡出过渡)
```

## 2. 单一数据源配置（`src/config.js` & `vite.config.js`）

### 2.1 `src/config.js`
移除仅用于旧 CDN 计数且全仓无其他模块依赖的 `BG_COUNT`，新增纯数据配置（Node ESM 与 Vite 客户端均可直接导入）：

```js
export const DEFAULT_BG_PACK = 'kisaki'

export const BG_PACKS = [
  { id: 'kisaki', label: 'Kisaki', type: 'image', count: 3, mobile: 'bg-mb.png' },
  { id: 'origin', label: 'Origin', type: 'css', count: 3, variants: ['solid', 'dots', 'grid'] },
]
```

字段契约：
- `id`：目录名，对应 `public/bg/<id>/`。
- `label`：UI 展示名称。
- `count`：桌面端壁纸数量，文件固定为 `bg-0.png` ~ `bg-(count-1).png`。
- `mobile`：移动端壁纸文件名（可选）；缺失或为空时移动端降级使用当前桌面图。

### 2.2 `vite.config.js` 注入同步
新增轻量 `transformIndexHtml` 插件，直接从 `./src/config.js` 导入 `BG_PACKS` 与 `DEFAULT_BG_PACK`，将 `index.html` 内联脚本中的 `__BG_CONFIG__` 替换为精简 JSON：

```js
JSON.stringify({
  d: DEFAULT_BG_PACK,
  p: BG_PACKS.map(({ id, count, mobile }) => ({ id, c: count, m: mobile || '' })),
})
```

这样 `vite dev` 与 `vite build` 均自动与 `src/config.js` 保持一致，新增套系无需手动修改 `index.html`。

## 3. 壁纸工具模块（`src/utils/wallpaper.js`）

提供纯函数与浏览器副作用封装，供 `NavBar.jsx` 与单元测试复用：

- `normalizeBaseUrl(baseUrl)`：确保 `baseUrl` 以 `/` 结尾（默认读取 `import.meta.env?.BASE_URL || '/'`）。
- `getLocalDayIndex(count, now = new Date())`：
  `Math.floor((now.getTime() - now.getTimezoneOffset() * 60000) / 86400000)`，再做非负取模 `((days % count) + count) % count`。
- `getPackById(packId)`：匹配 `BG_PACKS`，无效时依次回退 `DEFAULT_BG_PACK` 与 `BG_PACKS[0]`。
- `parseSafeIndex(raw, count, now)`：仅接受 `/^\d+$/` 且 `0 <= idx < count`，否则回退 `getLocalDayIndex(count, now)`。
- `resolveWallpaperState(rawPackId, rawIndex, now)`：返回 `{ pack, index }`。
- `getDesktopBgUrl(pack, index, baseUrl)` / `getMobileBgUrl(pack, index, baseUrl)`：拼接 `${base}bg/${pack.id}/...`。
- `readWallpaperState()` / `saveWallpaperState(packId, index)`：带 `try/catch` 保护 `localStorage` 读写，key 分别为 `cixain-bg-pack` 与 `cixain-bg`。
- `applyWallpaperCssVars(root, pack, index, baseUrl)`：同时更新 `--bg-image` 与 `--bg-image-mb`。

## 4. 首屏内联脚本（`index.html`）与全局样式（`src/styles/global.css`）

### 4.1 `index.html`
- **保留** `<link rel="dns-prefetch" href="//cdn.jsdelivr.net">` 与 `<link rel="preconnect" href="https://cdn.jsdelivr.net">`（正文配图仍在使用）。
- 内联脚本在保留主题初始化的同时，新增同步壁纸初始化：
  - 使用注入的 `var cfg = __BG_CONFIG__` 与 Vite 内置占位符 `var base = '%BASE_URL%'`。
  - `try/catch` 读取 `cixain-bg-pack` 与 `cixain-bg`，校验套系与 `/^\d+$/` 索引边界。
  - 越界或缺失时采用与 `wallpaper.js` 完全一致的本地时区天数公式计算默认索引。
  - 同时写入 `document.documentElement.style.setProperty('--bg-image', ...)` 与 `'--bg-image-mb'`。

### 4.2 `src/styles/global.css`
- `body::before` 补齐 `image-rendering: pixelated;`，与 `NavBar.jsx` 中 overlay 的像素化渲染对齐。
- `@media (max-width: 768px)` 中 `body::before` 改为：
  `background-image: var(--bg-image-mb, var(--bg-image, none));`

## 5. 导航栏交互与组件设计（`NavBar.jsx` & `NavBar.module.css`）

### 5.1 交互行为（对应 PRD 方案 A）
- **状态**：`wallpaper`（`{ pack, index }`）、`bgMenuOpen`（仅多套时使用）。
- **SSR 水合安全**：初始状态在服务端使用确定性默认值 `{ pack: getPackById(), index: 0 }`；挂载后在 `useEffect` 中调用 `readWallpaperState()` 同步真实 `localStorage`/本地日期状态，并对按钮 `aria-label` 等受本地状态影响的文本使用 `suppressHydrationWarning`（与现存 `themeBtn` 一致）。
- **单套模式（`BG_PACKS.length <= 1`）**：
  - 桌面端点击壁纸按钮直接切换到 `(index + 1) % pack.count`（若 `count <= 1` 则按钮可隐藏或保持无操作）。
  - 移动端 `.bgBtn` 保持隐藏，汉堡菜单维持现有 6 列结构。
- **多套模式（`BG_PACKS.length > 1`）**：
  - 桌面端点击壁纸按钮切换 `bgMenuOpen`；展开贴合导航栏下方的不透明手风琴缩略图面板（`256px` 宽，`var(--color-card-bg)` + `1px solid var(--color-border)` + `2px 2px 0 var(--color-border)`）：
    - 套系列表：单列纵向无框菜单项，选中项左侧显示 `▸` 并高亮 `--color-accent`，右侧 `--color-muted` 显示 `x/N` 进度；**仅当前选中套系在正下方展开 3 列缩略图网格**（未选中套系折叠不挂载缩略图）。点击未选中套系行立即切换过去（默认索引 `0`）并展开其缩略图，同时保持面板开启。
    - 缩略图：图片套系桌面端 `16:9`（`loading="lazy"`、`decoding="async"`、`object-fit: cover`、`image-rendering: pixelated`），CSS 套系 `origin` 渲染 3 格纯 CSS 极简预览块（`solid` / `dots` / `grid`）；未选中 `1px solid var(--color-border)` + `opacity: 0.78`，激活项 `2px solid var(--color-accent)`；点击缩略图直接切换并保持面板开启。
    - 关闭机制：点击面板外区域、`Escape` 键、路由 `location` 变化、汉堡菜单打开时自动关闭；`bgMenuOpen` 为 `true` 时 `hideNav` 强制为 `false`。
  - 移动端（`<= 768px`）：汉堡菜单保持干净的 6 列单行纯图标；客户端挂载后（`mounted && BG_PACKS.length > 1`）通过 `createPortal(..., document.body)` 渲染视口底部居中悬浮控件（避开 `.nav` 的 `backdrop-filter` 含块限制及右下角 `BackToTop`），随 `menuOpen` 平滑淡入淡出，按钮显示 `[图标] {pack.label} ▴/▾`；点击在按钮正上方（`bottom: calc(100% + 8px)`，宽 `min(calc(100vw - 32px), 280px)`）向上展开同一套手风琴列表（图片套系用 `2:3` 缩略图，CSS 套系用极简预览块）。点击外部 / `Esc` / 关闭汉堡菜单 / 切路由自动收起。

### 5.2 过渡动画与竞态防护
封装 `clearTransition()` 与 `transitionWallpaper(nextPack, nextIndex)`：
1. `clearTransition()`：清理未结束的 `fadeTimerRef`、`removeTimerRef`，并立即移除已挂载的 `overlayRef.current`；每次创建新 overlay 前以及组件卸载时均调用，避免本地缓存图快速连点导致 overlay 叠层或定时器泄漏。
2. `transitionWallpaper(nextPack, nextIndex)`：递增 `transitionSeqRef.current` 记录本次 `seq`。
3. 通过 `window.matchMedia('(max-width: 768px)').matches` 判断当前视口实际展示的是移动端图还是桌面端图，确定预加载目标 URL `preloadUrl` 与需保留在 overlay 上的旧背景变量名（`--bg-image-mb` 或 `--bg-image`）。
4. 创建 `new Image()` 预加载 `preloadUrl`：
   - 若 `img.onload` 触发时 `seq !== transitionSeqRef.current`，直接丢弃。
   - 调用 `clearTransition()`，创建 fixed overlay（使用旧背景 + `image-rendering: pixelated` + 92% `--color-bg` 遮罩）并记录到 `overlayRef.current`，随后写入 `applyWallpaperCssVars`、`saveWallpaperState` 与 `setWallpaper`，再在 20ms 后淡出并在 400ms 后调用 `clearTransition()` 移除 overlay。
   - `img.onerror` 时（若序号仍有效）调用 `clearTransition()` 并直接落盘与更新 CSS 变量作为兜底。

## 6. 兼容性与回滚

- **老用户兼容**：已有 `cixain-bg`（如 `"1"`）在无 `cixain-bg-pack` 时自动匹配默认套系 `kisaki` 的第 1 张图，无需迁移脚本。
- **回滚策略**：本次变更仅涉及 `src/config.js`、`src/utils/wallpaper.js`、`vite.config.js`、`index.html`、`src/styles/global.css`、`src/components/NavBar.jsx` 及 `NavBar.module.css`，回滚直接还原对应文件即可。
