import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { defineConfig, type Plugin } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'

const rootDir = path.dirname(fileURLToPath(import.meta.url))
const nodeBuiltinShim = path.resolve(rootDir, 'src/shims/node-empty.ts')

import {
  SITE_URL,
  routeSeo,
  isToolPath,
  shortName,
  sitemapPriority,
  sitemapChangefreq
} from './src/seo'
import { toolSeoContent } from './src/toolSeoContent'

const base = process.env.VITE_BASE || '/'
const buildId = Date.now().toString(36)


const escapeHtml = (value: string) =>
  value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

const FAQ_LD_BLOCK = /\s*<script type="application\/ld\+json">((?:(?!<\/script>)[\s\S])*?"FAQPage"(?:(?!<\/script>)[\s\S])*?)<\/script>/

const routeJsonLd = (routePath: string, url: string) => {
  const name = shortName(routePath)
  const graph: Record<string, unknown>[] = [
    {
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'PaperKnife', item: `${SITE_URL}/` },
        { '@type': 'ListItem', position: 2, name, item: url }
      ]
    }
  ]
  if (isToolPath(routePath)) {
    graph.push({
      '@type': 'SoftwareApplication',
      name,
      url,
      applicationCategory: 'UtilitiesApplication',
      operatingSystem: 'Web Browser',
      description: routeSeo[routePath].description,
      offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' }
    })
  }
  const json = JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }, null, 2)
  return `    <script type="application/ld+json">\n${json}\n    </script>\n  `
}

/**
 * The tool's explainer as plain HTML inside #root, so the page has its heading
 * and text before any JavaScript runs. createRoot() replaces it on mount with
 * the app, which renders the same text from the same source under the tool.
 */
const staticToolContent = (routePath: string) => {
  const c = toolSeoContent[routePath]
  if (!c) return ''
  const e = escapeHtml
  const list = (tag: string, items: string[]) =>
    `<${tag} class="space-y-2 text-sm text-gray-600 leading-relaxed list-inside ${tag === 'ol' ? 'list-decimal' : 'list-disc'}">${items.map((i) => `<li>${e(i)}</li>`).join('')}</${tag}>`
  return [
    '<main data-prerendered class="max-w-3xl mx-auto px-6 py-16 space-y-10">',
    `<div><h1 class="text-3xl md:text-5xl font-black text-gray-900 mb-3">${e(c.title)}</h1>`,
    `<p class="text-sm md:text-base text-gray-500 leading-relaxed">${e(routeSeo[routePath].description)}</p></div>`,
    `<div><h2 class="text-2xl md:text-3xl font-black text-gray-900 tracking-tight mb-3">${e(c.headline)}</h2>`,
    `<p class="text-sm md:text-base text-gray-500 leading-relaxed">${e(c.description)}</p></div>`,
    `<div><h3 class="text-xs font-black uppercase tracking-[0.2em] text-terracotta-500 mb-4">Why use ${e(c.title)}?</h3>${list('ul', c.benefits)}</div>`,
    `<div><h3 class="text-xs font-black uppercase tracking-[0.2em] text-terracotta-500 mb-4">How it works</h3>${list('ol', c.howItWorks)}</div>`,
    '<div><h3 class="text-xs font-black uppercase tracking-[0.2em] text-terracotta-500 mb-4">Frequently asked questions</h3>',
    c.faqs.map((f) => `<h4 class="text-sm font-bold text-gray-900 mt-4">${e(f.q)}</h4><p class="text-sm text-gray-500 leading-relaxed">${e(f.a)}</p>`).join(''),
    '</div>',
    `<p class="text-xs text-gray-400 leading-relaxed">${e(c.title)} by PaperKnife runs 100% in your browser. No files are uploaded to any server. Free, private, and no account required.</p>`,
    '</main>'
  ].join('')
}

/**
 * The homepage as plain HTML: its heading, a link to every tool, and the FAQ
 * already in index.html's FAQPage data, so the text and the structured data
 * cannot drift apart.
 */
const staticHomeContent = (shell: string, paths: string[]) => {
  const e = escapeHtml
  const ld = shell.match(FAQ_LD_BLOCK)
  let faqs: { q: string; a: string }[] = []
  if (ld) {
    const data = JSON.parse(ld[1])
    const page = [data, ...(data['@graph'] ?? [])].find((n: { '@type'?: string }) => n['@type'] === 'FAQPage')
    faqs = (page?.mainEntity ?? []).map((q: { name: string; acceptedAnswer: { text: string } }) => ({ q: q.name, a: q.acceptedAnswer.text }))
  }
  const tools = paths.filter(isToolPath)
  return [
    '<main data-prerendered class="max-w-3xl mx-auto px-6 py-16 space-y-10">',
    '<div><h1 class="text-5xl md:text-7xl font-bold tracking-tight text-gray-900 mb-8 leading-tight">Your PDFs, Your Peace. <span class="text-terracotta-500">Your Protector.</span></h1>',
    `<p class="text-sm md:text-base text-gray-500 leading-relaxed">${e(routeSeo['/'].description)}</p></div>`,
    '<div><h2 class="text-2xl md:text-3xl font-black text-gray-900 tracking-tight mb-3">PDF tools</h2>',
    `<ul class="space-y-2 text-sm text-gray-600 leading-relaxed">${tools.map((t) => `<li><a class="font-bold text-terracotta-500" href="${t}">${e(shortName(t))}</a>: ${e(routeSeo[t].description)}</li>`).join('')}</ul></div>`,
    faqs.length ? '<div><h2 class="text-2xl md:text-3xl font-black text-gray-900 tracking-tight mb-3">Frequently asked questions</h2>' + faqs.map((f) => `<h3 class="text-sm font-bold text-gray-900 mt-4">${e(f.q)}</h3><p class="text-sm text-gray-500 leading-relaxed">${e(f.a)}</p>`).join('') + '</div>' : '',
    '</main>'
  ].join('')
}

const toolFaqJsonLd = (routePath: string) => {
  const c = toolSeoContent[routePath]
  if (!c?.faqs.length) return ''
  const json = JSON.stringify({
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: c.faqs.map((f) => ({
      '@type': 'Question',
      name: f.q,
      acceptedAnswer: { '@type': 'Answer', text: f.a }
    }))
  }, null, 2)
  return `    <script type="application/ld+json">\n${json}\n    </script>\n  `
}

const buildRedirects = () =>
  `# Generated by the paperknife-seo-html plugin in vite.config.ts. Do not edit.
#
# Routes are NOT listed here. Each one has its own <route>.html file and
# Workers' html_handling resolves /merge to merge.html by itself. Rewriting
# /merge -> /merge.html explicitly loops: the rewrite lands on merge.html and
# extension-stripping bounces it straight back to /merge.
#
# Anything without a matching file falls through to not_found_handling
# ("404-page" in wrangler.jsonc), so scanner probes for /wp-admin, /.env and
# ~240 PHP shell paths get the ad-free 404 rather than a 200. See e03579b.

# No HTML file of their own; the service worker handles these.
/share-target                   /   200
/__paperknife_pending_share__   /   200
`

const buildSitemap = (paths: string[]) => {
  const entries = paths
    .filter((routePath) => !routeSeo[routePath].noindex)
    .map((routePath) => {
      const loc = routePath === '/' ? `${SITE_URL}/` : `${SITE_URL}${routePath}`
      return [
        '  <url>',
        `    <loc>${loc}</loc>`,
        `    <changefreq>${sitemapChangefreq(routePath)}</changefreq>`,
        `    <priority>${sitemapPriority(routePath)}</priority>`,
        '  </url>'
      ].join('\n')
    })
    .join('\n')
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries}\n</urlset>\n`
}

/**
 * Emits a real HTML file per route, plus a sitemap derived from the same
 * source. The SPA previously served one index.html for every path, so every
 * tool page carried the homepage's title and a canonical pointing at "/" —
 * telling Google that all 22 sitemap URLs were duplicates of the homepage.
 */
function perRouteSeoHtml(): Plugin {
  return {
    name: 'paperknife-seo-html',
    apply: 'build',
    closeBundle() {
      const outDir = path.resolve(rootDir, 'dist')
      const indexPath = path.join(outDir, 'index.html')
      if (!fs.existsSync(indexPath)) return
      const shell = fs.readFileSync(indexPath, 'utf-8')

      const paths = Object.keys(routeSeo).filter(
        (routePath) =>
          !(routePath === '/pdf-to-text' && process.env.VITE_DISABLE_OCR === 'true')
      )

      for (const routePath of paths) {
        const seo = routeSeo[routePath]
        const url = routePath === '/' ? `${SITE_URL}/` : `${SITE_URL}${routePath}`
        const title = escapeHtml(seo.title)
        const description = escapeHtml(seo.description)

        let html = shell
          .replace(/<title>[\s\S]*?<\/title>/, `<title>${title}</title>`)
          .replace(/<meta\s[^>]*name="description"[^>]*>/, `<meta name="description" content="${description}" />`)
          .replace(/<link rel="canonical"[^>]*>/, `<link rel="canonical" href="${url}" />`)
          .replace(/<meta\s[^>]*property="og:title"[^>]*>/, `<meta property="og:title" content="${title}" />`)
          .replace(/<meta\s[^>]*property="og:description"[^>]*>/, `<meta property="og:description" content="${description}" />`)
          .replace(/<meta\s[^>]*property="og:url"[^>]*>/, `<meta property="og:url" content="${url}" />`)
          .replace(/<meta\s[^>]*name="twitter:title"[^>]*>/, `<meta name="twitter:title" content="${title}" />`)
          .replace(/<meta\s[^>]*name="twitter:description"[^>]*>/, `<meta name="twitter:description" content="${description}" />`)

        if (seo.noindex) {
          html = html.replace(/<meta\s[^>]*name="robots"[^>]*>/, '<meta name="robots" content="noindex, follow" />')
        }

        if (routePath === '/') {
          html = html.replace('<div id="root"></div>', `<div id="root">${staticHomeContent(shell, paths)}</div>`)
        } else {
          // The FAQ answers homepage questions; repeating it on every tool
          // page is duplicate structured data.
          html = html.replace(FAQ_LD_BLOCK, '')
          html = html.replace('</head>', `${routeJsonLd(routePath, url)}${toolFaqJsonLd(routePath)}</head>`)
          html = html.replace('<div id="root"></div>', `<div id="root">${staticToolContent(routePath)}</div>`)
        }

        const file = routePath === '/' ? 'index.html' : `${routePath.slice(1)}.html`
        fs.writeFileSync(path.join(outDir, file), html)
      }

      fs.writeFileSync(path.join(outDir, 'sitemap.xml'), buildSitemap(paths))
      fs.writeFileSync(path.join(outDir, '_redirects'), buildRedirects())
      this.warn(`emitted ${paths.length} per-route HTML files + sitemap.xml`)
    }
  }
}

// https://vitejs.dev/config/
export default defineConfig({
  define: {
    __BUILD_ID__: JSON.stringify(buildId),
    __APP_VERSION__: JSON.stringify(process.env.npm_package_version ?? JSON.parse(fs.readFileSync('./package.json', 'utf8')).version)
  },
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: 'auto',
      includeAssets: [
        'icons/logo.svg',
        'logos/icon-192.png',
        'logos/icon-512.png'
      ],
      manifest: {
        name: 'PaperKnife',
        short_name: 'PaperKnife',
        description: 'Private PDF tools that run locally in your browser.',
        theme_color: '#E68A73',
        background_color: '#FFF3F0',
        display: 'standalone',
        scope: base,
        start_url: base,
        launch_handler: {
          client_mode: ['navigate-existing', 'auto']
        },
        file_handlers: [
          {
            action: base,
            accept: {
              'application/pdf': ['.pdf']
            }
          }
        ],
        share_target: {
          action: `${base}share-target`,
          method: 'POST',
          enctype: 'multipart/form-data',
          params: {
            files: [
              {
                name: 'pdf',
                accept: ['application/pdf', '.pdf']
              }
            ]
          }
        },
        icons: [
          {
            src: 'logos/icon-192.png',
            sizes: '192x192',
            type: 'image/png',
            purpose: 'any'
          },
          {
            src: 'logos/icon-512.png',
            sizes: '512x512',
            type: 'image/png',
            purpose: 'any'
          }
        ]
      },
      workbox: {
        importScripts: ['share-target-sw.js'],
        cleanupOutdatedCaches: true,
        clientsClaim: true,
        skipWaiting: true,
        navigateFallback: `${base}index.html`,
        maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
        globPatterns: [
          '**/*.{html,js,mjs,css,ico,png,svg,jpg,jpeg,webp,ttf,woff,woff2,bcmap,wasm,txt,xml}'
        ],
        // The OCR engine (~4.7 MB) and the Word converter (~0.7 MB) serve two
        // rarely used tools, so a first visit doesn't download them. They are
        // cached the first time those tools run (see on-demand-tools below).
        globIgnores: ['tesseract/**', 'assets/WordToPdfTool-*.js'],
        runtimeCaching: [
          {
            urlPattern: ({ url }) =>
              url.origin === self.location.origin &&
              (url.pathname.startsWith('/tesseract/') || /^\/assets\/WordToPdfTool-[\w-]+\.js$/.test(url.pathname)),
            handler: 'CacheFirst',
            options: {
              cacheName: 'on-demand-tools',
              expiration: { maxEntries: 8 }
            }
          },
          {
            urlPattern: ({ request, url }) =>
              request.mode === 'navigate' && url.origin === self.location.origin,
            handler: 'NetworkFirst',
            options: {
              cacheName: 'pages',
              networkTimeoutSeconds: 3
            }
          }
        ]
      }
    }),
    perRouteSeoHtml()
  ],
  base,
  resolve: {
    alias: {
      fs: nodeBuiltinShim,
      path: nodeBuiltinShim,
      crypto: nodeBuiltinShim,
    },
  },
  server: {
    host: true
  },
  build: {
    target: 'esnext',
    minify: 'esbuild', // Faster and more stable in resource-constrained environments
    rollupOptions: {
      output: {
        manualChunks: {
          'pdf-lib-core': ['pdf-lib'],
          'pdfjs-viewer': ['pdfjs-dist'],
          'qpdf-wasm': ['@neslinesli93/qpdf-wasm'],
          'tesseract-core': ['tesseract.js'],
          'vendor-ui': ['react', 'react-dom', 'react-router-dom', 'lucide-react', 'sonner'],
          'vendor-utils': ['jszip', '@dnd-kit/core', '@dnd-kit/sortable', '@dnd-kit/utilities']
        }
      }
    }
  }
})
