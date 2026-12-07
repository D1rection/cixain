/** 每页文章数 */
export const PAGE_SIZE = 10

/** 默认壁纸套系 ID */
export const DEFAULT_BG_PACK = 'kisaki'

/**
 * 本地壁纸套系配置（type: 'image' 对应 public/bg/<id>/，'css' 为纯 CSS 底纹）。
 * 新增套系只需追加一项，首屏脚本由 vite.config.js 自动注入同步。
 */
export const BG_PACKS = [
  { id: 'kisaki', label: 'Kisaki', type: 'image', count: 3, mobile: 'bg-mb.png' },
  { id: 'origin', label: 'Origin', type: 'css', count: 3, variants: ['solid', 'dots', 'grid'] },
]

/** 站点配置 */
export const SITE = {
  title: 'cixain',
  /** 导航分类：[显示名, 前端 category 字段值]（侧边栏只列具体分类，无「全部」项） */
  categories: [
    ['技术', 'Tech'],
    ['随笔', 'Life'],
    ['题解', 'Soln'],
  ],
  /** RSS 排除的分类：首页可见性由文章的 showOnHome 属性单独控制。 */
  rssExcludedCategories: ['Soln'],
  social: {
    github: 'https://github.com/D1rection',
  },
}
