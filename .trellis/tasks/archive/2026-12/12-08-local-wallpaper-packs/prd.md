# 本地多套壁纸切换 — PRD

## 1. 背景与目标

当前博客壁纸硬编码指向 `https://cdn.jsdelivr.net/gh/D1rection/img@main/images/bg-*.png`（分布在 `index.html`、`src/components/NavBar.jsx`、`src/styles/global.css`）。本地已就绪第一套壁纸 `public/bg/kisaki/`（`bg-0.png`、`bg-1.png`、`bg-2.png` 及移动端 `bg-mb.png`），后续还会按 `public/bg/<pack>/` 目录结构持续扩充多套壁纸。

本需求目标：
1. 将壁纸资源完全迁移至本地 `public/bg/<pack>/`，消除背景对 jsDelivr CDN 的依赖。
2. 一步到位支持**多套壁纸配置、切换与持久化**，新增套系只需放入目录并在 `src/config.js` 补一行配置。
3. 修复首屏与组件按天轮换时区不一致（00:00–08:00 差 1 天）、`body::before` 缺少像素化渲染、移动端硬编码 CDN 壁纸等现存问题。

## 2. 现状与约束

- **本地资源结构**：`public/bg/kisaki/` 已包含 `bg-0.png`、`bg-1.png`、`bg-2.png`（桌面端 16:9）与 `bg-mb.png`（移动端 2:3）。
- **jsDelivr 预连接保留**：`content/posts/` 下正文配图仍大量使用 `cdn.jsdelivr.net`，`index.html` 中的 `dns-prefetch` 与 `preconnect` 必须保留。
- **SSG 构建约束**：`scripts/static-renderer.js` 以纯 Node ESM 直接 `import` `src/config.js`，配置模块必须保持纯数据（不直接依赖 `import.meta.env` 或浏览器 API）。
- **首屏与水合约束**：全站为 SSG 静态输出，首屏内联脚本与 React 水合初始状态需协调一致，避免首屏闪烁（FOUC）与 React hydration mismatch。

## 3. 功能需求

### 3.1 单一数据源配置
- 在 `src/config.js` 中集中定义壁纸套系列表（`BG_PACKS`，含套系 `id`、展示名 `label`、桌面端数量 `count`、移动端文件名 `mobile`）及默认套系（`DEFAULT_BG_PACK = 'kisaki'`）。
- 新增套系时，只需放入 `public/bg/<pack>/` 并在 `src/config.js` 追加一条配置，首屏脚本、导航栏与构建产物自动同步，无需修改多处代码。

### 3.2 状态持久化与安全兜底
- 使用 `localStorage` 持久化：
  - `cixain-bg-pack`：当前套系 ID。
  - `cixain-bg`：当前套系内桌面端图片索引（沿用旧 key 兼容已有用户）。
- 安全兜底规则：
  - `cixain-bg-pack` 缺失或不在 `BG_PACKS` 中时，回退到默认套系 `DEFAULT_BG_PACK`。
  - `cixain-bg` 缺失、非纯数字（如空串、小数、带字母、负数）或超出 `[0, pack.count - 1]` 时，回退到按本地时区天数计算的默认索引。
  - 隐私模式等导致 `localStorage` 读写抛异常时静默降级，不中断页面渲染与切换。

### 3.3 首屏防闪烁与路径兼容
- `index.html` 首屏内联脚本同步读取 `cixain-bg-pack` 与 `cixain-bg`，结合 Vite `%BASE_URL%` 拼接本地路径，同时设置 `--bg-image`（桌面图）与 `--bg-image-mb`（移动端图，套系无 `mobile` 时降级为桌面图）。
- `src/styles/global.css` 的 `body::before` 补齐 `image-rendering: pixelated;`，与切换过渡层保持一致。
- `@media (max-width: 768px)` 下 `body::before` 改为读取 `var(--bg-image-mb, var(--bg-image, none))`。

### 3.4 时区一致的按天轮换
- 统一 `index.html` 首屏脚本与 React 运行时的按天轮换算法为**本地时区自然日**，修复此前 `index.html` 用本地时区而 `NavBar.jsx` 用 UTC 导致 00:00–08:00 差 1 的 bug。

### 3.5 导航栏交互方案（待审阅确认）

在保持像素风与现有导航栏简洁度的前提下，提供以下交互方案供确认：

- **推荐方案 A — 渐进式单按钮（按套系数量自适应）**：
  - **仅 1 套壁纸时（当前仅 `kisaki`）**：
    - 桌面端：保持现有单个壁纸按钮，单击直接切换下一张桌面图，零额外弹窗。
    - 移动端（`<= 768px`）：保持现有 6 列汉堡菜单，不展示多余的壁纸切换入口。
  - **多套壁纸时（`BG_PACKS.length > 1` 自动激活）**：
  - 桌面端：导航栏仍仅占 1 个图标位；点击展开贴合导航栏下方的不透明手风琴缩略图面板（`--color-card-bg` + 1px 边框 + 2px 像素阴影，宽 256px）：所有套系以无框纵向列表展示（选中项左侧带 `▸` 并高亮 `--color-accent`，右侧显示 `x/N`），**仅当前选中套系在正下方展开 3 列 `16:9` 缩略图网格**（未选中套系折叠不渲染缩略图；图片套系按需懒加载，CSS 套系展示极简纹理预览块）。点击套系行或缩略图均保持面板开启，仅在点击外部、`Esc`、切换路由或打开汉堡菜单时关闭。
  - 移动端（`<= 768px`）：汉堡菜单保持干净的 6 列单行纯图标；菜单展开时通过 `createPortal(..., document.body)` 在视口底部居中（`bottom: 20px`，避开右下角 `BackToTop`）显示悬浮按钮（`[图标] 套系名 ▴/▾`），点击在按钮正上方（`bottom: calc(100% + 8px)`，宽 `min(calc(100vw - 32px), 280px)`）向上展开同一套手风琴列表（图片套系用 `2:3` 缩略图，CSS 套系用极简预览块）。点击外部 / `Esc` / 关闭汉堡菜单 / 切路由自动收起。
- **备选方案 B — 左键切图 + 副入口切套系**：单套与多套下桌面端点击主按钮永远切图，旁侧增加套系下拉/右键菜单。缺点：占用额外导航宽度或桌面右键/移动端入口不统一。
- **备选方案 C — 始终弹出面板**：无论 1 套还是多套，点击壁纸按钮都弹出面板。缺点：当前仅 1 套时多一次点击，略显冗余。

### 3.6 切换过渡体验
- 切换单图或切换套系时，保留预加载 + fixed overlay 淡出过渡，避免直接替换背景导致闪烁；快速连续点击时仅生效最后一次请求。
- 移动端（`<= 768px`）切换套系时同样通过预加载 `bg-mb.png`（或降级桌面图）+ overlay 淡出过渡。

## 4. 非目标（Out of Scope）

- 不迁移 `content/` 下的文章正文配图（仍使用 jsDelivr）。
- 不修改明暗主题切换逻辑。
- 不引入构建期自动扫描 `public/bg/` 目录的隐式发现机制（坚持在 `src/config.js` 显式配置展示名与顺序）。

## 5. 验收标准

1. `npm run dev` 下桌面端（`> 768px`）与移动端（`<= 768px`）网络请求均只加载本地 `/bg/kisaki/...`，无 `cdn.jsdelivr.net` 背景图片请求。
2. 清除 `localStorage` 后刷新页面，首屏背景与 `NavBar` 初始状态完全一致，首次点击切换即刻生效。
3. 手动在 `localStorage` 写入非法值或越界索引（如 `cixain-bg: "99"`、`"-1"`、`"abc"`，`cixain-bg-pack: "unknown"`），刷新后自动安全回退，控制台无报错且无 404 图片请求。
4. 切换单图及（多套配置下）切换套系后刷新页面，状态正确持久化。
5. `npm run build` 后 `dist/bg/kisaki/` 包含完整壁纸资源，`dist/index.html` 中 `%BASE_URL%` 已正确替换且无 jsDelivr 背景 URL。
6. `npm run test:content` 与 `npm run test:revisions` 全部通过；新增壁纸纯函数单测通过。
