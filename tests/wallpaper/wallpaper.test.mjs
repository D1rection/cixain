import test from 'node:test'
import assert from 'node:assert/strict'
import {
  normalizeBaseUrl,
  getLocalDayIndex,
  getPackById,
  isCssPack,
  getCssVariant,
  parseSafeIndex,
  resolveWallpaperState,
  getDesktopBgUrl,
  getMobileBgUrl,
  applyWallpaperCssVars,
} from '../../src/utils/wallpaper.js'

function mockLocalDate(isoUtc, offsetMinutes = -480) {
  const ms = Date.parse(isoUtc)
  return {
    getTime: () => ms,
    getTimezoneOffset: () => offsetMinutes,
  }
}

test('normalizeBaseUrl ensures trailing slash', () => {
  assert.equal(normalizeBaseUrl('/'), '/')
  assert.equal(normalizeBaseUrl('/cixain'), '/cixain/')
  assert.equal(normalizeBaseUrl('/cixain/'), '/cixain/')
})

test('getLocalDayIndex stays consistent across 00:00–08:00 local time', () => {
  // 2026-12-08 02:00+08:00 (2026-12-07T18:00:00Z) vs 2026-12-08 10:00+08:00 (2026-12-08T02:00:00Z)
  const earlyMorning = mockLocalDate('2026-12-07T18:00:00Z', -480)
  const midMorning = mockLocalDate('2026-12-08T02:00:00Z', -480)
  assert.equal(getLocalDayIndex(3, earlyMorning), getLocalDayIndex(3, midMorning))
})

test('parseSafeIndex falls back on invalid or out-of-bounds values', () => {
  const now = mockLocalDate('2026-12-08T02:00:00Z', -480)
  const expectedFallback = getLocalDayIndex(3, now)

  assert.equal(parseSafeIndex('0', 3, now), 0)
  assert.equal(parseSafeIndex('2', 3, now), 2)
  for (const invalid of [null, undefined, '', 'abc', '-1', '1.5', '1abc', '3', '99']) {
    assert.equal(parseSafeIndex(invalid, 3, now), expectedFallback)
  }
})

test('resolveWallpaperState supports legacy storage and invalid pack fallback', () => {
  const now = mockLocalDate('2026-12-08T02:00:00Z', -480)

  // 老用户仅存了 cixain-bg，无 cixain-bg-pack
  const legacy = resolveWallpaperState(null, '1', { now })
  assert.equal(legacy.pack.id, 'kisaki')
  assert.equal(legacy.index, 1)

  // 非法套系回退到默认套系
  const badPack = resolveWallpaperState('unknown', '2', { now })
  assert.equal(badPack.pack.id, 'kisaki')
  assert.equal(badPack.index, 2)
})

test('multi-pack selection and mobile fallback URLs', () => {
  const packs = [
    { id: 'kisaki', label: 'Kisaki', count: 3, mobile: 'bg-mb.png' },
    { id: 'minimal', label: 'Minimal', count: 2, mobile: '' },
  ]
  const kisaki = getPackById('kisaki', packs, 'kisaki')
  const minimal = getPackById('minimal', packs, 'kisaki')

  assert.equal(getDesktopBgUrl(kisaki, 2, '/blog'), '/blog/bg/kisaki/bg-2.png')
  assert.equal(getMobileBgUrl(kisaki, 2, '/blog'), '/blog/bg/kisaki/bg-mb.png')
  assert.equal(getMobileBgUrl(minimal, 1, '/'), '/bg/minimal/bg-1.png')
})

test('origin CSS pack returns null image URLs and toggles DOM mode attributes', () => {
  const origin = getPackById('origin')
  assert.equal(isCssPack(origin), true)
  assert.equal(getCssVariant(origin, 0), 'solid')
  assert.equal(getCssVariant(origin, 1), 'dots')
  assert.equal(getCssVariant(origin, 2), 'grid')
  assert.equal(getDesktopBgUrl(origin, 1, '/'), null)
  assert.equal(getMobileBgUrl(origin, 1, '/'), null)

  const attrs = new Map()
  const props = new Map()
  const mockRoot = {
    setAttribute: (k, v) => attrs.set(k, v),
    removeAttribute: k => attrs.delete(k),
    style: {
      setProperty: (k, v) => props.set(k, v),
    },
  }

  applyWallpaperCssVars(mockRoot, origin, 2, '/')
  assert.equal(attrs.get('data-bg-mode'), 'css')
  assert.equal(attrs.get('data-bg-pattern'), 'grid')
  assert.equal(props.get('--bg-image'), 'none')
  assert.equal(props.get('--bg-image-mb'), 'none')

  const kisaki = getPackById('kisaki')
  applyWallpaperCssVars(mockRoot, kisaki, 1, '/')
  assert.equal(attrs.has('data-bg-mode'), false)
  assert.equal(attrs.has('data-bg-pattern'), false)
  assert.equal(props.get('--bg-image'), 'url(/bg/kisaki/bg-1.png)')
  assert.equal(props.get('--bg-image-mb'), 'url(/bg/kisaki/bg-mb.png)')
})
