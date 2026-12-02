import type { AxiosInstance } from 'axios'

let clientPromise: Promise<AxiosInstance> | undefined

/**
 * 主进程 HTTP 客户端（懒加载）
 *
 * axios 连同 follow-redirects / form-data 等依赖首次 require 约 80ms，而窗口显示前
 * 不需要任何网络请求，所以推迟到真正发出第一个请求时再加载。
 */
export const getHttp = (): Promise<AxiosInstance> => {
  if (!clientPromise) {
    clientPromise = import('axios')
      .then(({ default: axios }) => axios.create({ timeout: 15000 }))
      .catch((error) => {
        // 加载失败时清掉缓存，下次还能重试
        clientPromise = undefined
        throw error
      })
  }

  return clientPromise
}
