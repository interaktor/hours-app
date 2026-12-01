import vue from '@vitejs/plugin-vue'
import { defineConfig } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'
import { readFileSync, existsSync, unlinkSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { resolve, dirname } from 'node:path'

const __dirname = dirname(fileURLToPath(import.meta.url))

// 仅构建期生效：把 public/favicon.svg 内联成 data URI，并删掉 dist 里被 Vite 拷出来的副本，
// 保证 dist 最终只剩一个自包含的 index.html。src/ 与 index.html 均不改动。
function inlineFavicon() {
  return {
    name: 'inline-favicon',
    transformIndexHtml(html: string) {
      const faviconPath = resolve(__dirname, 'public/favicon.svg')
      if (!existsSync(faviconPath)) return html
      const b64 = readFileSync(faviconPath).toString('base64')
      return html.replace(
        /<link\s+rel="icon"[^>]*>/,
        `<link rel="icon" type="image/svg+xml" href="data:image/svg+xml;base64,${b64}" />`,
      )
    },
    closeBundle() {
      const out = resolve(__dirname, 'dist/favicon.svg')
      if (existsSync(out)) unlinkSync(out)
    },
  }
}

// https://vite.dev/config/
// viteSingleFile（默认 useRecommendedBuildConfig: true）按插件文档自动配置：
//   build.assetsInlineLimit 内联全部资源 / build.cssCodeSplit: false / base: "./"
export default defineConfig({
  plugins: [vue(), viteSingleFile(), inlineFavicon()],
  build: {
    assetsInlineLimit: 100000000, // 与插件推荐值一致：内联大资源
    cssCodeSplit: false,          // 与插件推荐值一致：CSS 合成单文件后内联
  },
})
