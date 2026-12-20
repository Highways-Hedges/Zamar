import { resolve } from 'node:path'
import { defineConfig } from 'electron-vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  main: {
    build: {
      rollupOptions: {
        input: { index: resolve(__dirname, 'src/main/index.ts') },
        external: ['node:sqlite']
      }
    }
  },
  preload: {
    build: {
      rollupOptions: {
        input: {
          operator: resolve(__dirname, 'src/preload/operator.ts'),
          projector: resolve(__dirname, 'src/preload/projector.ts'),
          browser: resolve(__dirname, 'src/preload/browser.ts')
        }
      }
    }
  },
  renderer: {
    root: resolve(__dirname, 'src/renderer'),
    plugins: [react()],
    build: {
      rollupOptions: {
        input: {
          operator: resolve(__dirname, 'src/renderer/operator/index.html'),
          projector: resolve(__dirname, 'src/renderer/projector/index.html'),
          convert: resolve(__dirname, 'src/renderer/convert/index.html'),
          browser: resolve(__dirname, 'src/renderer/browser/index.html')
        }
      }
    }
  }
})
