# Component Guidelines

> How components are built in this project.

## Component Patterns

- **Functional components only**. No class components.
- Each component is a single `.jsx` file.
- Co-locate CSS Module: `ComponentName.jsx` + `ComponentName.module.css`.

## Styling Patterns

- **CSS Modules** for component-scoped styles.
- **CSS custom properties** (defined in `src/styles/global.css`) for theme values: colors, fonts, spacing.
- No utility-first CSS framework (Tailwind, etc.).
- Theme switching via `[data-theme="dark"]` attribute on `<html>`, with CSS variable overrides.

```css
/* PostCard.module.css — example */
.card {
  background: var(--color-bg);
  color: var(--color-text);
  font-family: var(--font-body);
}
```

### CSS Modules 类名引用教训（防回归）

- **不要用字符串拼接动态访问样式类**：`styles['tag' + tierName]` 会因大小写不匹配静默返回 `undefined`（如 `'tag' + 'hot'` → `'taghot'` ≠ 导出键 `tagHot`），渲染出无效 class。应直接引用 styles 对象：`count >= max / 2 ? styles.tagHot : ''`。
- 多档样式（如热度分档）用三元链/映射表选择具体类，而不是拼字符串（`08-21-sidebar-counts-tags`）。

## Data Injection

Components receive page data through `window.__BLOG_DATA__`:

```jsx
// entry-client.jsx — hydration
const data = JSON.parse(document.getElementById('__BLOG_DATA__').textContent)
root.hydrateRoot(
  document.getElementById('root'),
  <BrowserRouter>
    <App initialData={data} />
  </BrowserRouter>
)
```

Pages use a `useBlogData` hook to access their specific slice:

```jsx
function Home() {
  const { posts } = useBlogData()  // only posts metadata
}

function BlogPost() {
  const { post, postContent } = useBlogData()  // single post
}
```

## Interactive Components (react:xxx)

Markdown code blocks marked with `react:ComponentName` are compiled to DOM placeholders at build time. `InteractiveWrapper` mounts real React components at runtime via `createRoot`.

```html
<!-- Build output HTML placeholder -->
<div data-interactive="CodeSandbox" data-code='{"code":"..."}'></div>
```

```jsx
// InteractiveWrapper.jsx — runtime component mounting
useEffect(() => {
  document.querySelectorAll('[data-interactive]').forEach(el => {
    const { component, code } = el.dataset
    mountReactComponent(el, component, JSON.parse(code))
  })
}, [])
```

## Code Copy Button

- **Build-time injection**: `rehypeCopyButton` plugin in `build-posts.js` appends `<button class="copy-btn">复制</button>` to every `<pre>` element.
- **No runtime DOM injection**: Button lives in static HTML from the start. No `useEffect`, no `MutationObserver`.
- **Event delegation**: A single `document` click handler in `main.jsx` handles all `.copy-btn` clicks via `e.target.closest('.copy-btn')`.
- **Visibility**: CSS `opacity: 0 → 1` on `<pre>` hover.
- **Copy**: `navigator.clipboard.writeText(pre.querySelector('code').textContent)`, button shows "已复制" for 1.5s.

## Post End Module (`PostEnd`)

文章页底部统一的「终端窗口」风格模块（上一篇/下一篇 + 相关推荐 + 版权）：

- **数据源**：`useBlogData()` 的 `posts`（已按 date 降序），当前文章经 `meta = posts.find(...) || post` 传入
- **上一篇/下一篇**：`posts.findIndex(p => p.slug === post.slug)` 取相邻索引；`idx < 0` 时导航整体不渲染
- **系列分流**：文章有 `series` 字段时，上一篇/下一篇替换为系列内相邻篇（prompt 每行 `$ cat series/prev` / `$ cat series/next`，无方向标签），排序规则见 `src/utils/series.js`；相关推荐排除同系列文章（系列内联系已由导航覆盖）。非系列文章维持全局上下篇（`$ cat ../prev` / `../next`）+ 全量推荐
- **相关推荐**：共同 tag 数量打分，同分按日期新→旧，取前 3；无共同 tag 或 tags 为空时模块隐藏
- **分享入口**：窗口最底部（版权块之后）一排圆形品牌色图标按钮（微信/QQ/小红书/知乎，Simple Icons 官方 SVG path，`fill="currentColor"`）。微信/小红书/知乎无公开 web 分享接口 → 点击复制链接（`navigator.clipboard` 写 `window.location.href`），按钮排下方提示「✓ 已复制，去微信/小红书/知乎粘贴」2s 消失；QQ 跳官方 intent（`connect.qq.com/widget/shareqq`）。**全部用 button**（非 `<a href>`）：分享链接需当前页面绝对 URL，SSG 渲染期无 `window`，点击时才取 `window.location.href` 拼参数；`window.open(url, '_blank', 'noopener')`
- **样式**：窗口标题栏（三色圆点 + `cicada@blog:~`）+ 等宽字体 prompt 行（`$ cat ../prev` 等）+ `→` accent 箭头，圆角 8px 容器，区别于全局硬阴影盒子；分享按钮用 `.shareIcon`/`.shareRow`/`.shareHint`（16px 图标、品牌色、无边框，贴合小字号）
- **版权**：文案与 Footer 保持一致（`© 2026 Cicada` + CC BY-NC-SA 4.0 链接）

## NavBar

顶部导航栏，左段品牌打字机标题 + 右段链接（首页/归档/关于）与操作按钮（GitHub/搜索/背景/主题）：

- **宽度策略（有意决策）**：`.inner` **不做 `max-width` 约束**，内容铺满导航条全宽。左段贴容器左缘、右段贴容器右缘（`justify-content: space-between`），两端留白响应式：移动端（≤768px）16px（≤480px 12px）、桌面端（≥769px）32px（Material 桌面 24dp 与常见 24–64px 区间的折中）。大屏下两段之间的中间空隙随视口变宽而变大，属预期行为。
- **防回归教训**：曾用 `max-width: 1200px` + `margin: 0 auto` 让内容居中，导致导航条背景满宽而内容悬于中部——≥1200px 视口下两端各露出 120px+（1920px 时 360px+）空导航条背景。**不要为了压缩中间空隙而恢复宽度约束**（`08-21-navbar-edge-gap`）。
- **断点**：≤768px 折叠为汉堡按钮 + 全宽 6 列导航菜单（入口只显示图标，文字保留在 `aria-label` 等可访问名称中；`.actions` 用 `display: contents` 并入菜单行；移动端隐藏 GitHub、背景，显示「文章索引」）；≤480px 时 `.inner` padding 收窄为 12px。移动端一级入口数量固定为 6，不随分类/系列/标签数量增长。
- **移动端文章索引**：`/browse/` 是分类、系列、标签的统一入口，面向用户的页面名称为「文章索引」；聚合统计必须与 `Sidebar` 共享确定性数据源，不在 `NavBar` 内嵌完整标签云。
- **文章索引视觉基线**：`Browse` 必须以 `Archive` 为同类页面基准，沿用 680px 内容宽度、页面四周留白、小号像素标题、细分隔线、4px 小圆角和轻量 hover 底色。分类、系列、标签应使用无卡片的紧凑文字目录；外部设计参考只能补充排版方法，不得引入与归档页脱节的大号展示标题、满宽贴边布局、卡片或胶囊标签。移动端链接保持至少 44px 可点击高度。
- **品牌打字机**：`TEXTS` 循环打字/删除（`Cicada's blog` ↔ `cixain`），宽度动态变化不影响右段贴边。SSG 与客户端初始状态必须同时渲染完整的第一段文案，首屏停留后再从删除阶段进入循环；不要用空字符串作为初始值，否则弱网或主线程繁忙时首帧只剩光标。递归动画每次只保留一个当前 timer，并在 effect cleanup 中清理。
- **背景切换**：壁纸配置以 `src/config.js`（`DEFAULT_BG_PACK`、`BG_PACKS`，支持 `type: 'image' | 'css'`）为唯一数据源，经 `vite.config.js` 注入 `index.html` 首屏内联脚本，同步设置 `--bg-image` / `--bg-image-mb` 或 `data-bg-mode="css"` + `data-bg-pattern`。`NavBar` 通过 `src/utils/wallpaper.js` 读写状态；单套时点击直接切图，多套时桌面端展开不透明手风琴缩略图面板（`256px`，仅当前套系展开 3 列缩略图/CSS 预览，点击外部/`Esc`/切路由关闭）、移动端汉堡菜单保持干净 6 列单行并通过 `createPortal` 在视口底部居中显示悬浮按钮，点击在按钮正上方展开同一套手风琴列表；`transitionWallpaper` 每次新切换前与卸载时清理旧 overlay 与定时器，预加载后淡出避免闪烁（纯 CSS 套系立即切换）。
- **图片预览**：预览覆盖层不写入浏览器 history；预览状态必须绑定打开时的路由，路由变化时立即卸载覆盖层，避免移动端后退后遮罩残留。
- **滚动收起**：离开顶部后导航整体上滑并让出高度，回到顶部再下滑展开；与右下角回到顶部按钮共用 `useScrolledFromTop`（>8px 收起 / ≤2px 展开，8/2 是滞回区间）。收起用 `margin-top: calc(-1 * var(--nav-h))`。**`.nav` 不能用 `position: sticky`**——sticky 会把负 margin 顶回原位，导航压住正文而不是滑走（`11-09-navbar-collapse`）。`--nav-h`（53px，≤480px 49px）必须与 `.inner` 高度 + 1px 边框同步；汉堡菜单展开期间不收起，收起时加 `inert`，否则 Tab 聚焦视口外链接会让 `overflow: hidden` 的 `#root` 被浏览器滚动、整页下移。

## ScrollToTop

SPA 客户端导航时滚动位置会保留，需在路由变化时手动回顶：

- **实现**：`ScrollToTop` 组件挂在 App 最外层，`useLayoutEffect`（绘制前执行，避免闪烁）监听 wouter `useLocation()[0]`，pathname 变化时对 `useScrollTarget()` 返回的目标执行 `target.scrollTo(0, 0)`
- **hash 保护**：`window.location.hash` 存在时跳过（wouter 的 location 不含 hash，必须读 `window.location.hash` 检查）
- **不误触**：搜索打开、主题切换等状态变更不改变 pathname，不会触发
- **已知取舍**：分页 `?page=` 查询串不变 pathname，翻页不滚动回顶

筛选列表（分类/标签/系列）分页必须从 `useSearch()` 读取 `page`，对过滤结果切片，并把当前筛选路径作为 `Pagination` 的 `base`；禁止回退到首页根路径。

## ScrollContainer 与滚动目标

所有视口使用 `ScrollProvider` + `ScrollContainer` 将正文滚动从 `body` 移到独立容器，Navbar 始终位于正文滚动区域之外；移动端同时保留避免根滚动参与浏览器工具栏行为的方案：

- 所有视口的 `html`、`body` 固定为视口尺寸并 `overflow: hidden`；`#root` 同样裁剪溢出；`ScrollContainer` 设置 `overflow-y: auto`、`min-height: 0` 和 `overscroll-behavior-y: contain`。
- 站点级 `NavBar` 必须作为 `ScrollContainer` 的兄弟节点位于其外部；经典滚动条可能占用滚动容器的 client width，不能让 Navbar 的全宽背景受正文滚动条 gutter 影响。`#root` 用 flex column 让 Navbar 占固定高度，`ScrollContainer` 用 `flex: 1` 消费剩余高度。
- 桌面与移动端统一以 `ScrollContainer` 为滚动目标；挂载前与 SSR 期间 `target` 为空，挂载后提供容器。跨响应式断点不更换目标、不重置阅读位置。组件通过 `useScrollTarget()` 获取目标，禁止直接假定 `window`。
- 需要锁定背景的搜索和图片预览统一使用 `useScrollLock()`；锁定必须支持嵌套浮层，最后一层关闭后恢复原有 overflow；跨断点继续锁定同一个容器。
- 路由回顶、阅读进度、导航收起状态和目录高亮必须监听当前滚动目标；滚动容器的 `scrollTop`、`scrollHeight` 与 `clientHeight` 只在目标为元素时读取。
- 正文滚动容器提供 `tabIndex=0`、具名 region 和可见焦点样式，支持 Tab 进入后的原生滚动键；不通过全局键盘拦截或自动抢焦点模拟滚动。
- 打印媒体查询必须解除 `html`、`body`、`#root` 和滚动容器的高度与 overflow 限制，确保长文完整输出。

### 目录跳转稳定性

- 目录跳转必须通过 `useScrollTarget()` 得到的当前滚动目标定位，不能直接调用标题的 `scrollIntoView()`；桌面与移动端均使用 `ScrollContainer`。
- 标题默认 `scroll-margin-top` 引用 `--heading-scroll-margin`：桌面 8px、移动 60px；普通文章与版本比较标题保持一致，并保留作者已有 style。容器顶部已经在 Navbar 下方，不得再次叠加导航高度；目录高亮从实际滚动容器顶部计算。
- 首次跳转允许平滑滚动，但懒加载图片或其他正文尺寸变化可能在动画期间改变标题位置。导航会话应在滚动结束后按标题的 `scroll-margin-top` 重新计算坐标，并在有限窗口内进行即时校正。
- 坐标必须按滚动目标分别计算并钳制到实际可滚动范围：`window` 使用 `scrollY`/`scrollingElement`，元素容器使用 `scrollTop`/`scrollHeight`/`clientHeight`。文章末尾无法顶对齐时不得循环修正。
- 导航会话必须监听正文尺寸变化、图片 `load/error` 和滚动结束的兼容回退；新目录点击、路由/正文/滚动目标变化，以及用户 wheel、touch、滚动键或拖动滚动条时立即清理监听、计时器和观察器，不能把用户拉回标题。
- 必须尊重 `prefers-reduced-motion: reduce`，不等待所有图片加载，也不能常驻逐帧扫描；修正窗口和稳定判定使用命名常量，且必须有超时兜底。

## Accessibility

- Semantic HTML: `<article>`, `<nav>`, `<main>`, `<time>` for blog content.
- Headings hierarchy preserved (h1 → h2 → h3, no skipping).
- Images must have `alt` text.

## SearchOverlay / SearchResultsList

搜索保留单个弹层，统一显示标题、最多两行摘要和匹配标签，不显示内容类型；子文章额外显示“提炼自：父文章标题”。查询状态、索引与排序归 `SearchOverlay`；`SearchResultsList` 使用 `@tanstack/react-virtual` 负责全量结果的动态高度渲染，不再截取前 10 条或显示更多按钮。输入框与结果总数固定，列表独立滚动。

- `count` 为完整结果数，key 为内容 `id`；overscan 为 5，范围额外保留活动条目，确保 `aria-activedescendant` 引用有效。option 声明全量 `aria-posinset` / `aria-setsize`，真实链接设 `tabIndex=-1`；弹层 Tab 环排除负 tabIndex。
- 只有带序号的键盘 `navigationRequest` 调用 `scrollToIndex`；鼠标移动仅改变选择，手动滚动不能被旧选择拉回。查询、索引状态或重试变化重建列表会话，清空滚动与测量缓存。
- 行由 `measureElement` 观察；宽度/字体变化需清除屏外高度缓存。宽度变化前保存首个可见行与行内偏移，重测已挂载行后恢复阅读位置；显式重测使用 CSS 布局高度 `offsetHeight`，不能用缩放后的屏幕矩形高度。恢复最多延后一帧，卸载清理观察器、字体监听与帧回调。
- 验收需覆盖混合高度的 1000 条结果、320/390px 窄屏、跨视口键盘选择、尾项可达、查询重置及宽度变化。节点数不随结果总数线性增长；仅通过 DOM 检查不能声称读屏器实测通过。

## 父子文章

文章 parent、元数据 parentId、子文章列表和相关展示范围遵守 [Post Hierarchy](./post-hierarchy.md)。子文章为 post，碎片不支持 parent。共享文章元数据保持完整，各列表仅在消费时筛选顶层文章。
