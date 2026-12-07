import { useState, useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { Link, useLocation } from 'wouter'
import { SITE, BG_PACKS } from '../config.js'
import { sameRoute, routePath } from '../utils/routes.js'
import {
  getPackById,
  isCssPack,
  getCssVariant,
  getDesktopBgUrl,
  getMobileBgUrl,
  readWallpaperState,
  saveWallpaperState,
  applyWallpaperCssVars,
} from '../utils/wallpaper.js'
import { useScrollTarget } from '../hooks/useScrollTarget.js'
import useScrolledFromTop from '../hooks/useScrolledFromTop.js'
import styles from './NavBar.module.css'

const TEXTS = ["Cicada's blog", 'cixain']
const CSS_VARIANT_LABELS = {
  solid: '纯色',
  dots: '点阵',
  grid: '方格',
}
const TYPING_SPEED = 80
const DELETING_SPEED = 40
const PAUSE = 2000

const ICONS = {
  light: (<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="12" cy="12" r="5"/><path d="M12 1v2M12 21v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M1 12h2M21 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42"/></svg>),
  dark: (<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>),
  auto: (<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/></svg>),
}

/** 顶部导航栏：品牌 logo + 页面链接 + 主题切换 */
export default function NavBar({ theme, onToggle, onSearch, mode }) {
  const [menuOpen, setMenuOpen] = useState(false)
  const [bgMenuOpen, setBgMenuOpen] = useState(false)
  const [mobileBgOpen, setMobileBgOpen] = useState(false)
  const [spin, setSpin] = useState(false)
  const [mounted, setMounted] = useState(false)
  // SSR 与首帧保持确定性默认值，挂载后再同步 localStorage 避免水合不匹配
  const [wallpaper, setWallpaper] = useState(() => ({ pack: getPackById(), index: 0 }))
  const bgWrapRef = useRef(null)
  const mobileBgWrapRef = useRef(null)
  const transitionSeqRef = useRef(0)
  const overlayRef = useRef(null)
  const fadeTimerRef = useRef(null)
  const removeTimerRef = useRef(null)

  const clearTransition = () => {
    clearTimeout(fadeTimerRef.current)
    clearTimeout(removeTimerRef.current)
    fadeTimerRef.current = null
    removeTimerRef.current = null
    if (overlayRef.current) {
      overlayRef.current.remove()
      overlayRef.current = null
    }
  }

  useEffect(() => {
    setMounted(true)
    setWallpaper(readWallpaperState())
    return clearTransition
  }, [])

  const transitionWallpaper = (nextPack, nextIndex) => {
    const seq = ++transitionSeqRef.current
    const root = document.documentElement

    const commitState = () => {
      applyWallpaperCssVars(root, nextPack, nextIndex)
      saveWallpaperState(nextPack.id, nextIndex)
      setWallpaper({ pack: nextPack, index: nextIndex })
    }

    // 纯 CSS 底纹无需图片预加载，立即应用以避免无谓等待
    if (isCssPack(nextPack)) {
      clearTransition()
      commitState()
      return
    }

    const isMobile = window.matchMedia('(max-width: 768px)').matches
    const targetUrl = isMobile
      ? getMobileBgUrl(nextPack, nextIndex)
      : getDesktopBgUrl(nextPack, nextIndex)
    const cssVar = isMobile ? '--bg-image-mb' : '--bg-image'
    const rawOldBg = root.style.getPropertyValue(cssVar) || root.style.getPropertyValue('--bg-image')
    const oldBg = rawOldBg && rawOldBg !== 'none' ? rawOldBg : ''

    // 预加载后再用遮罩淡出，避免新背景闪现
    const img = new Image()
    img.onload = () => {
      if (seq !== transitionSeqRef.current) return
      clearTransition()
      const overlay = document.createElement('div')
      overlay.style.cssText = 'position:fixed;inset:0;z-index:1;pointer-events:none;background:' + (oldBg || 'var(--color-bg)') + ' center/cover;image-rendering:pixelated;box-shadow:inset 0 0 0 99999px color-mix(in srgb,var(--color-bg) 92%,transparent)'
      document.body.appendChild(overlay)
      overlayRef.current = overlay

      commitState()

      // 延迟 20ms 触发过渡，确保初始 opacity:1 已渲染
      fadeTimerRef.current = setTimeout(() => {
        overlay.style.transition = 'opacity .3s'
        overlay.style.opacity = '0'
      }, 20)
      removeTimerRef.current = setTimeout(clearTransition, 400)
    }
    img.onerror = () => {
      if (seq !== transitionSeqRef.current) return
      clearTransition()
      commitState()
    }
    img.src = targetUrl
  }

  const hasMultiPacks = BG_PACKS.length > 1

  const handleBgButtonClick = () => {
    if (hasMultiPacks) {
      setBgMenuOpen(o => !o)
      return
    }
    const next = (wallpaper.index + 1) % wallpaper.pack.count
    transitionWallpaper(wallpaper.pack, next)
    closeMenu()
  }

  const handleSelectPack = pack => {
    if (pack.id === wallpaper.pack.id) return
    transitionWallpaper(pack, 0)
  }

  const handleSelectImage = index => {
    if (index === wallpaper.index) return
    transitionWallpaper(wallpaper.pack, index)
  }
  const [display, setDisplay] = useState(TEXTS[0])
  const [location] = useLocation()
  const { target } = useScrollTarget()
  const scrolled = useScrolledFromTop(target, location)
  const idx = useRef(0)
  const i = useRef(TEXTS[0].length)
  const deleting = useRef(true)

  useEffect(() => {
    let timer

    const fn = () => {
      const word = TEXTS[idx.current]
      if (deleting.current) {
        i.current--
        setDisplay(word.slice(0, i.current))
        if (i.current === 0) {
          deleting.current = false
          idx.current = (idx.current + 1) % TEXTS.length
          timer = setTimeout(fn, 200)
          return
        }
        timer = setTimeout(fn, DELETING_SPEED)
      } else {
        i.current++
        setDisplay(word.slice(0, i.current))
        if (i.current === word.length) {
          deleting.current = true
          timer = setTimeout(fn, PAUSE)
          return
        }
        timer = setTimeout(fn, TYPING_SPEED)
      }
    }
    timer = setTimeout(fn, PAUSE)
    return () => clearTimeout(timer)
  }, [])

  useEffect(() => {
    if (!menuOpen && !bgMenuOpen && !mobileBgOpen) return
    const onKeyDown = e => {
      if (e.key === 'Escape') {
        setMenuOpen(false)
        setBgMenuOpen(false)
        setMobileBgOpen(false)
      }
    }
    const onPointerDown = e => {
      if (bgMenuOpen && !bgWrapRef.current?.contains(e.target)) {
        setBgMenuOpen(false)
      }
      if (mobileBgOpen && !mobileBgWrapRef.current?.contains(e.target)) {
        setMobileBgOpen(false)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    document.addEventListener('pointerdown', onPointerDown)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      document.removeEventListener('pointerdown', onPointerDown)
    }
  }, [menuOpen, bgMenuOpen, mobileBgOpen])

  useEffect(() => {
    setMenuOpen(false)
    setBgMenuOpen(false)
    setMobileBgOpen(false)
  }, [location])

  const closeMenu = () => {
    setMenuOpen(false)
    setMobileBgOpen(false)
  }

  const renderAccordionList = isMobilePanel => (
    <div className={styles.bgPackList}>
      {BG_PACKS.map(pack => {
        const isActive = pack.id === wallpaper.pack.id
        const cssMode = isCssPack(pack)
        const mobileSingleThumb = isMobilePanel && !cssMode && Boolean(pack.mobile)
        const totalCount = mobileSingleThumb ? 1 : pack.count
        const currentPos = mobileSingleThumb ? 1 : wallpaper.index + 1

        return (
          <div key={pack.id} className={styles.bgPackGroup}>
            <button
              type="button"
              className={[styles.bgPackItem, isActive && styles.bgPackActive].filter(Boolean).join(' ')}
              aria-pressed={isActive}
              onClick={() => handleSelectPack(pack)}
            >
              <span className={styles.bgPackIndicator} aria-hidden="true">
                {isActive && (
                  <svg width="8" height="8" viewBox="0 0 8 8" fill="currentColor">
                    <path d="M2 1.2L6.5 4L2 6.8Z" />
                  </svg>
                )}
              </span>
              <span className={styles.bgPackLabel}>{pack.label}</span>
              {isActive && (
                <span className={styles.bgPackProgress}>
                  {currentPos}/{totalCount}
                </span>
              )}
            </button>
            {isActive && (
              <div className={styles.bgThumbGrid}>
                {cssMode
                  ? Array.from({ length: pack.count }, (_, i) => {
                      const variant = getCssVariant(pack, i)
                      const previewClass =
                        variant === 'dots'
                          ? styles.bgCssDots
                          : variant === 'grid'
                            ? styles.bgCssGrid
                            : styles.bgCssSolid
                      const selected = i === wallpaper.index
                      return (
                        <button
                          key={variant}
                          type="button"
                          className={[
                            styles.bgThumb,
                            isMobilePanel && styles.bgThumbMobile,
                            selected && styles.bgThumbActive,
                          ].filter(Boolean).join(' ')}
                          aria-label={`${pack.label} ${CSS_VARIANT_LABELS[variant] || variant}`}
                          aria-pressed={selected}
                          onClick={() => handleSelectImage(i)}
                        >
                          <span className={[styles.bgCssPreview, previewClass].join(' ')} aria-hidden="true">
                            <span className={styles.bgCssLabel}>
                              {CSS_VARIANT_LABELS[variant] || variant}
                            </span>
                          </span>
                        </button>
                      )
                    })
                  : mobileSingleThumb
                    ? (
                      <button
                        type="button"
                        className={[styles.bgThumb, styles.bgThumbMobile, styles.bgThumbActive].join(' ')}
                        aria-label={`${pack.label} 移动端壁纸`}
                        aria-pressed="true"
                      >
                        <img
                          src={getMobileBgUrl(pack, 0)}
                          alt=""
                          loading="lazy"
                          decoding="async"
                          className={styles.bgThumbImg}
                        />
                      </button>
                    )
                    : Array.from({ length: pack.count }, (_, i) => {
                        const selected = i === wallpaper.index
                        return (
                          <button
                            key={i}
                            type="button"
                            className={[
                              styles.bgThumb,
                              isMobilePanel && styles.bgThumbMobile,
                              selected && styles.bgThumbActive,
                            ].filter(Boolean).join(' ')}
                            aria-label={`${pack.label} 第 ${i + 1} 张`}
                            aria-pressed={selected}
                            onClick={() => handleSelectImage(i)}
                          >
                            <img
                              src={getDesktopBgUrl(pack, i)}
                              alt=""
                              loading="lazy"
                              decoding="async"
                              className={styles.bgThumbImg}
                            />
                          </button>
                        )
                      })}
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
  const browseActive = sameRoute(location, '/browse') || ['/category/', '/series/', '/tag/'].some(prefix => location.startsWith(prefix))
  // 菜单或壁纸面板展开期间不能让导航收起，否则浮层悬空
  const hideNav = scrolled && !menuOpen && !bgMenuOpen

  return (
    <nav
      className={styles.nav}
      aria-label="主导航"
      data-collapsed={hideNav || undefined}
      inert={hideNav || undefined}
    >
      <div className={styles.inner}>
        <Link href={routePath('/')} className={styles.brand} onClick={closeMenu}>
          <span className={styles.typewriter}>{display}</span>
          <span className={styles.cursor}>▌</span>
        </Link>

        <button
          className={styles.hamburger}
          onClick={() => {
            setMenuOpen(o => {
              if (o) setMobileBgOpen(false)
              return !o
            })
            setBgMenuOpen(false)
          }}
          aria-label="菜单"
          aria-expanded={menuOpen}
          aria-controls="site-navigation"
        >
          <span className={[styles.bar, menuOpen && styles.barOpen].filter(Boolean).join(' ')} />
        </button>

        <div id="site-navigation" className={[styles.links, menuOpen && styles.linksOpen].filter(Boolean).join(' ')}>
          <Link href={routePath('/')} aria-label="首页" aria-current={sameRoute(location, '/') ? 'page' : undefined} className={[styles.link, sameRoute(location, '/') && styles.active].filter(Boolean).join(' ')} onClick={closeMenu}>
            <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={styles.linkIcon}><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>
            <span className={styles.linkText}>首页</span>
          </Link>
          <Link href={routePath('/archive')} aria-label="归档" aria-current={sameRoute(location, '/archive') ? 'page' : undefined} className={[styles.link, sameRoute(location, '/archive') && styles.active].filter(Boolean).join(' ')} onClick={closeMenu}>
            <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={styles.linkIcon}><rect x="2" y="3" width="20" height="5" rx="1"/><path d="M4 8v11a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8"/><path d="M10 12h4"/></svg>
            <span className={styles.linkText}>归档</span>
          </Link>
          <Link href={routePath('/browse')} aria-label="文章索引" aria-current={browseActive ? 'page' : undefined} className={[styles.link, styles.browseLink, browseActive && styles.active].filter(Boolean).join(' ')} onClick={closeMenu}>
            <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={styles.linkIcon}><path d="M4 5h16v14H4z"/><path d="M8 9h8M8 13h5"/></svg>
            <span className={styles.linkText}>文章索引</span>
          </Link>
          <Link href={routePath('/about')} aria-label="关于" aria-current={sameRoute(location, '/about') ? 'page' : undefined} className={[styles.link, sameRoute(location, '/about') && styles.active].filter(Boolean).join(' ')} onClick={closeMenu}>
            <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={styles.linkIcon}><circle cx="12" cy="12" r="9"/><path d="M12 8h.01"/><path d="M11 12h1v4h1"/></svg>
            <span className={styles.linkText}>关于</span>
          </Link>
          <div className={styles.actions}>
            {SITE.social.github && (
              <a href={SITE.social.github} target="_blank" rel="noopener noreferrer" className={styles.ghLink}>
                <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M12 0C5.37 0 0 5.37 0 12c0 5.31 3.435 9.795 8.205 11.385.6.105.825-.255.825-.57 0-.285-.015-1.23-.015-2.235-3.015.555-3.795-.735-4.035-1.41-.135-.345-.72-1.41-1.23-1.695-.42-.225-1.02-.78-.015-.795.945-.015 1.62.87 1.845 1.23 1.08 1.815 2.805 1.305 3.495.99.105-.78.42-1.305.765-1.605-2.67-.3-5.46-1.335-5.46-5.925 0-1.305.465-2.385 1.23-3.225-.12-.3-.54-1.53.12-3.18 0 0 1.005-.315 3.3 1.23.96-.27 1.98-.405 3-.405s2.04.135 3 .405c2.295-1.56 3.3-1.23 3.3-1.23.66 1.65.24 2.88.12 3.18.765.84 1.23 1.905 1.23 3.225 0 4.605-2.805 5.625-5.475 5.925.435.375.81 1.095.81 2.22 0 1.605-.015 2.895-.015 3.3 0 .315.225.69.825.57A12.02 12.02 0 0 0 24 12c0-6.63-5.37-12-12-12z"/></svg>
              </a>
            )}
            <button className={styles.searchBtn} onClick={() => { onSearch(); closeMenu() }} aria-label="搜索">
              <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.35-4.35"/></svg>
              <span className={styles.actionText}>搜索</span>
            </button>
            <div ref={bgWrapRef} className={styles.bgControl}>
              <button
                suppressHydrationWarning
                className={`${styles.themeBtn} ${styles.bgBtn}`}
                onClick={handleBgButtonClick}
                aria-label={`背景: ${wallpaper.pack.label}`}
                aria-expanded={hasMultiPacks ? bgMenuOpen : undefined}
                aria-haspopup={hasMultiPacks ? 'dialog' : undefined}
              >
                <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>
              </button>
              {hasMultiPacks && bgMenuOpen && (
                <div className={styles.bgPopover} role="dialog" aria-label="壁纸设置">
                  {renderAccordionList(false)}
                </div>
              )}
            </div>
            <button suppressHydrationWarning className={styles.themeBtn} onClick={() => { setSpin(true); onToggle(); setTimeout(() => setSpin(false), 400) }} aria-label={`外观: ${mode}`}>
              <span aria-hidden="true" suppressHydrationWarning className={[styles.themeIcon, spin && styles.spin].filter(Boolean).join(' ')}>{ICONS[mode]}</span>
              <span className={styles.actionText}>外观</span>
            </button>
          </div>
        </div>
      </div>
      {mounted && hasMultiPacks && createPortal(
        <div
          ref={mobileBgWrapRef}
          className={[styles.mobileBgPortal, menuOpen && styles.mobileBgPortalVisible].filter(Boolean).join(' ')}
          aria-hidden={!menuOpen}
        >
          {menuOpen && mobileBgOpen && (
            <div className={styles.mobileBgPopover} role="dialog" aria-label="壁纸设置">
              {renderAccordionList(true)}
            </div>
          )}
          <button
            type="button"
            suppressHydrationWarning
            className={styles.mobileBgFab}
            tabIndex={menuOpen ? 0 : -1}
            aria-expanded={mobileBgOpen}
            aria-haspopup="dialog"
            aria-label={`壁纸设置，当前: ${wallpaper.pack.label}`}
            onClick={() => setMobileBgOpen(o => !o)}
          >
            <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"/><circle cx="8.5" cy="8.5" r="1.5"/><polyline points="21 15 16 10 5 21"/></svg>
            <span>{wallpaper.pack.label}</span>
            <span className={styles.mobileBgArrow} aria-hidden="true">
              <svg width="8" height="8" viewBox="0 0 8 8" fill="currentColor">
                {mobileBgOpen ? <path d="M1.2 2.5L4 6.2L6.8 2.5Z" /> : <path d="M1.2 5.5L4 1.8L6.8 5.5Z" />}
              </svg>
            </span>
          </button>
        </div>,
        document.body,
      )}
    </nav>
  )
}
