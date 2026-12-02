import { useToast } from './composables/useToast'

const { error: toastError, success: toastSuccess } = useToast()

export class RendererUtils {
  /**
   * 合并配置对象：以默认配置为基准，用户配置覆盖默认配置
   * @param defaultValue 默认配置
   * @param currentValue 当前/用户配置
   * @returns 合并后的新对象
   */
  static mergeSettings<T extends object>(defaultValue: T, currentValue?: Partial<T>): T {
    if (!currentValue) return defaultValue

    // 1. 创建空的新对象，避免修改原数据
    const merged = { ...defaultValue }

    // 2. 遍历默认配置的所有 key
    for (const key in currentValue) {
      if (Object.hasOwn(merged, key)) {
        merged[key] = currentValue[key]!
      }
    }

    // 4. 返回全新的合并对象
    return merged
  }

  static async copy(text: string) {
    try {
      await navigator.clipboard.writeText(text)
      toastSuccess('复制成功')
    } catch {
      toastError('复制失败，请检查剪贴板权限')
    }
  }

  /**
   * 把非首屏必需的副作用（网络请求、磁盘扫描等）推迟到首帧渲染之后执行，
   * 避免和首屏抢主线程。`timeout` 保证即使一直没有空闲也会在超时后执行。
   */
  static runWhenIdle(task: () => void, timeout = 1500) {
    const idleCallback = (window as Window & { requestIdleCallback?: typeof requestIdleCallback })
      .requestIdleCallback

    if (typeof idleCallback === 'function') {
      idleCallback(task, { timeout })
      return
    }

    setTimeout(task, 0)
  }
}
