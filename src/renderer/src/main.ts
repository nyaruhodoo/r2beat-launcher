import './assets/css/index.css'
import { createApp } from 'vue'

const params = new URLSearchParams(window.location.search)
const windowType = params.get('windowType') as 'announcementDetail' | 'shippingAssistant' | null

/**
 * 按窗口类型加载对应的根组件。
 *
 * 这里刻意使用动态 import：发货助手（element-plus TableV2、dexie、pinyin-pro）和公告详情
 * 只在打开对应窗口时才需要，做成独立 chunk 后主窗口启动时不再解析这部分代码。
 */
const loadRootComponent = () => {
  switch (windowType) {
    case 'announcementDetail':
      return import('./AnnouncementDetailWindow.vue')
    case 'shippingAssistant':
      return import('./ShippingAssistantWindow/index.vue')
    default:
      return import('./App.vue')
  }
}

loadRootComponent()
  .then(({ default: RootComponent }) => {
    createApp(RootComponent).mount('#app')
  })
  .catch((error) => {
    console.error('[Renderer] 根组件加载失败:', error)
    const container = document.getElementById('app')
    if (container) {
      container.innerHTML =
        '<div class="boot-skeleton"><p class="boot-text">界面加载失败，请重新启动启动器</p></div>'
    }
  })
