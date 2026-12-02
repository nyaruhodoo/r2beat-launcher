import { resolve } from 'path'
import { defineConfig } from 'electron-vite'
import vue from '@vitejs/plugin-vue'
import vueDevTools from 'vite-plugin-vue-devtools'
import AutoImport from 'unplugin-auto-import/vite'
import Components from 'unplugin-vue-components/vite'
import { ElementPlusResolver } from 'unplugin-vue-components/resolvers'

export default defineConfig({
  main: {
    resolve: {
      alias: {
        '@src': resolve('src'),
      },
    },
    build: {
      reportCompressedSize: false,
      // 部分用户反应无法运行，看上去是lzma库的问题，暂时关闭bytecode功能
      // bytecode: true
    },
  },
  preload: {
    build: {
      reportCompressedSize: false,
    },
  },
  renderer: {
    resolve: {
      alias: {
        '@renderer': resolve('src/renderer/src'),
        '@src': resolve('src'),
      },
    },
    plugins: [
      vue(),
      // vue-devtools 只在调试布局时用得上，且会明显拖慢 dev 冷启动，默认关闭，需要时设 VUE_DEVTOOLS=1
      ...(process.env.VUE_DEVTOOLS === '1' ? [vueDevTools()] : []),
      AutoImport({
        resolvers: [ElementPlusResolver()],
      }),
      Components({
        resolvers: [ElementPlusResolver()],
      }),
    ],
    build: {
      reportCompressedSize: false,
    },
  },
})
