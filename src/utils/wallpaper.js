import { BG_PACKS, DEFAULT_BG_PACK } from '../config.js'

export const BG_PACK_KEY = 'cixain-bg-pack'
export const BG_INDEX_KEY = 'cixain-bg'

/**
 * 规范化基础路径，确保以 `/` 结尾以兼容子路径部署。
 * @param {string} [baseUrl]
 * @returns {string}
 */
export function normalizeBaseUrl(baseUrl) {
  const raw = baseUrl ?? (typeof import.meta !== 'undefined' && import.meta.env?.BASE_URL) ?? '/'
  return raw.endsWith('/') ? raw : `${raw}/`
}

/**
 * 按本地时区自然日计算默认壁纸索引，与 index.html 首屏脚本保持一致。
 * @param {number} count
 * @param {Date} [now]
 * @returns {number}
 */
export function getLocalDayIndex(count, now = new Date()) {
  if (!Number.isInteger(count) || count <= 0) return 0
  // 减去本地时区偏移，避免 UTC 00:00–08:00 与本地自然日差一天
  const days = Math.floor((now.getTime() - now.getTimezoneOffset() * 60000) / 86400000)
  return ((days % count) + count) % count
}

/**
 * 根据套系 ID 查找配置，无效时依次回退到默认套系与首项。
 * @param {string | null | undefined} packId
 * @param {Array} [packs]
 * @param {string} [defaultPackId]
 * @returns {object}
 */
export function getPackById(packId, packs = BG_PACKS, defaultPackId = DEFAULT_BG_PACK) {
  return (
    packs.find(p => p.id === packId) ||
    packs.find(p => p.id === defaultPackId) ||
    packs[0]
  )
}

/**
 * 校验并解析套系内图片索引，非法或越界时回退到按天轮换索引。
 * @param {string | number | null | undefined} raw
 * @param {number} count
 * @param {Date} [now]
 * @returns {number}
 */
export function parseSafeIndex(raw, count, now = new Date()) {
  if (!Number.isInteger(count) || count <= 0) return 0
  const str = typeof raw === 'number' ? String(raw) : raw
  if (typeof str === 'string' && /^\d+$/.test(str)) {
    const idx = Number(str)
    if (idx >= 0 && idx < count) return idx
  }
  return getLocalDayIndex(count, now)
}

/**
 * 解析并兜底壁纸状态（套系 + 索引）。
 * @param {string | null | undefined} rawPackId
 * @param {string | number | null | undefined} rawIndex
 * @param {object} [options]
 * @returns {{ pack: object, index: number }}
 */
export function resolveWallpaperState(rawPackId, rawIndex, options = {}) {
  const {
    packs = BG_PACKS,
    defaultPackId = DEFAULT_BG_PACK,
    now = new Date(),
  } = options
  const pack = getPackById(rawPackId, packs, defaultPackId)
  const index = parseSafeIndex(rawIndex, pack?.count ?? 0, now)
  return { pack, index }
}

/**
 * 判断套系是否为纯 CSS 底纹模式。
 * @param {object} pack
 * @returns {boolean}
 */
export function isCssPack(pack) {
  return pack?.type === 'css'
}

/**
 * 获取 CSS 模式套系在指定索引下的底纹名称。
 * @param {object} pack
 * @param {number} index
 * @returns {string}
 */
export function getCssVariant(pack, index) {
  return pack?.variants?.[index] || 'solid'
}

/**
 * 拼接桌面端壁纸 URL；纯 CSS 套系返回 null。
 * @param {object} pack
 * @param {number} index
 * @param {string} [baseUrl]
 * @returns {string | null}
 */
export function getDesktopBgUrl(pack, index, baseUrl) {
  if (isCssPack(pack)) return null
  return `${normalizeBaseUrl(baseUrl)}bg/${pack.id}/bg-${index}.png`
}

/**
 * 拼接移动端壁纸 URL；纯 CSS 套系返回 null，无移动端图时降级为当前桌面图。
 * @param {object} pack
 * @param {number} index
 * @param {string} [baseUrl]
 * @returns {string | null}
 */
export function getMobileBgUrl(pack, index, baseUrl) {
  if (isCssPack(pack)) return null
  if (pack.mobile) {
    return `${normalizeBaseUrl(baseUrl)}bg/${pack.id}/${pack.mobile}`
  }
  return getDesktopBgUrl(pack, index, baseUrl)
}

/**
 * 从 localStorage 安全读取当前壁纸状态。
 * @param {Date} [now]
 * @returns {{ pack: object, index: number }}
 */
export function readWallpaperState(now = new Date()) {
  if (typeof localStorage === 'undefined') {
    return resolveWallpaperState(null, null, { now })
  }
  try {
    return resolveWallpaperState(
      localStorage.getItem(BG_PACK_KEY),
      localStorage.getItem(BG_INDEX_KEY),
      { now },
    )
  } catch {
    // 隐私模式或禁用存储时静默回退，避免中断页面渲染
    return resolveWallpaperState(null, null, { now })
  }
}

/**
 * 将当前壁纸套系与索引安全写入 localStorage。
 * @param {string} packId
 * @param {number} index
 */
export function saveWallpaperState(packId, index) {
  if (typeof localStorage === 'undefined') return
  try {
    localStorage.setItem(BG_PACK_KEY, packId)
    localStorage.setItem(BG_INDEX_KEY, String(index))
  } catch {
    // 存储配额受限或被禁用时忽略持久化失败
  }
}

/**
 * 同步写入壁纸 CSS 变量与纯 CSS 模式属性。
 * @param {HTMLElement} root
 * @param {object} pack
 * @param {number} index
 * @param {string} [baseUrl]
 */
export function applyWallpaperCssVars(root, pack, index, baseUrl) {
  if (!root?.style) return
  if (isCssPack(pack)) {
    root.setAttribute?.('data-bg-mode', 'css')
    root.setAttribute?.('data-bg-pattern', getCssVariant(pack, index))
    root.style.setProperty('--bg-image', 'none')
    root.style.setProperty('--bg-image-mb', 'none')
    return
  }
  root.removeAttribute?.('data-bg-mode')
  root.removeAttribute?.('data-bg-pattern')
  root.style.setProperty('--bg-image', `url(${getDesktopBgUrl(pack, index, baseUrl)})`)
  root.style.setProperty('--bg-image-mb', `url(${getMobileBgUrl(pack, index, baseUrl)})`)
}
