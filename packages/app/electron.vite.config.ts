import { resolve } from 'node:path'
import { defineConfig } from 'electron-vite'

import react from '@vitejs/plugin-react'
import svgr from 'vite-plugin-svgr'
import tsconfigPaths from 'vite-tsconfig-paths'

const src = (path: string): string =>
  resolve(__dirname, 'src', path)

export default defineConfig({
  main: {
    resolve: { },
    build: {
      emptyOutDir: true,
      outDir: './dist/main',
      rolldownOptions: {
        input: { index: src('backend/index.ts') }
      }
    }
  },
  preload: {
    resolve: { },
    build: {
      outDir: './dist/preload',
      rolldownOptions: {
        input: {
          index: src('backend/preload.ts')
        }
      }
    }
  },
  renderer: {
    root: src('frontend'),
    resolve: {
      alias: {
        '@': src('frontend'),
        '@pkg': src('..'),
        '@src': src('.'),
        '@hooks': src('frontend/hooks'),
        '@parser': src('frontend/parser'),
        '@components': src('frontend/components'),
        '@containers': src('frontend/containers'),
        '@store': src('frontend/store'),
        '@styles': src('frontend/styles'),
        '@static': src('frontend/static'),
        '@utils': src('frontend/utils'),
        '@modules': src('frontend/modules'),
        '@views': src('frontend/views'),
        '@pages': src('frontend/pages'),
        '@layouts': src('frontend/layouts'),
        '@stitched': src('frontend/stitched'),
        '@middlewares': src('frontend/middlewares')
      }
    },
    plugins: [react(), svgr(), tsconfigPaths()],
    build: {
      // Never inline fonts as dataURLs, which the Content
      // Securityu Policy blocks.
      outDir: './dist/renderer',
      assetsInlineLimit: (file: string) =>
        file.endsWith('.woff2') ? false : undefined,
      rolldownOptions: {
        input: src('frontend/index.html')
      }
    }
  }
})
