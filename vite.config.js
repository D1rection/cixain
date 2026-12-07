import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'path'
import contentPlugin from './plugins/vite-plugin-content.js'
import { BG_PACKS, DEFAULT_BG_PACK } from './src/config.js'

/** 将壁纸配置注入 index.html 内联脚本，确保首屏脚本与 src/config.js 单源同步 */
function wallpaperConfigPlugin() {
  const payload = JSON.stringify({
    d: DEFAULT_BG_PACK,
    p: BG_PACKS.map(({ id, type, count, mobile, variants }) => ({
      id,
      t: type === 'css' ? 'css' : 'image',
      c: count,
      m: mobile || '',
      ...(variants ? { v: variants } : {}),
    })),
  })
  return {
    name: 'cixain-wallpaper-config',
    transformIndexHtml(html) {
      return html.replace('__BG_CONFIG__', () => payload.replace(/</g, '\\u003c'))
    },
  }
}

export default defineConfig({
  base: process.env.VITE_BASE_URL || '/',
  plugins: [react(), contentPlugin(), wallpaperConfigPlugin()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, 'src'),
    },
  },
})
