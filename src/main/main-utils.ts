import { app } from 'electron'
import { is } from '@electron-toolkit/utils'
import { dirname, join } from 'path'
import { createWriteStream } from 'fs'
import { get as httpGet } from 'http'
import { get as httpsGet } from 'https'
import { URL } from 'url'
import { access, readdir, rm, stat, unlink } from 'fs/promises'
import { getHttp } from './http'
import { spawnPromise } from './spawn'

/** `runConcurrent` 在 `abortOnError: false` 时每一项的归纳结果 */
export type RunConcurrentSettledItem<R> = { ok: true; value: R } | { ok: false; error: unknown }

/** 未传 `maxConcurrency` 时 {@link this.runConcurrent} 使用的默认并行上限 */
export const RUN_CONCURRENT_DEFAULT_MAX = 3

/**
 * `runConcurrent` 的 options。
 * `maxConcurrency` 省略时为 {@link RUN_CONCURRENT_DEFAULT_MAX}。
 * `abortOnError` 请使用字面量 `true` / `false`（或省略），以便 TS 用 {@link RunConcurrentReturn} 推断返回类型。
 */
export type RunConcurrentOptions =
  | { maxConcurrency?: number; abortOnError?: true }
  | { maxConcurrency?: number; abortOnError: false }

/** 由 options 上的 `abortOnError` 字面量推导返回值：仅 `false` 时为逐项 settled，否则为 `R[]`。 */
export type RunConcurrentReturn<R, O extends RunConcurrentOptions> = O extends {
  abortOnError: false
}
  ? RunConcurrentSettledItem<R>[]
  : R[]

/** GitHub `GET .../releases/latest` 响应（仅用到的字段） */
interface GitHubLatestRelease {
  tag_name?: string
  name?: string
  html_url?: string
  assets?: Array<{ browser_download_url?: string }>
}

export class MainUtils {
  /**
   * 并发执行器
   *
   * - `abortOnError` 省略或为 `true`：任一任务失败则不再领取新任务，并 **抛出** 该错误（已在执行的会继续跑完，与历史实现一致）。
   * - `abortOnError: false`：所有下标都会执行；失败项记在返回数组对应位置，不抛错。
   * - `maxConcurrency` 省略或为 `undefined` 时使用 {@link RUN_CONCURRENT_DEFAULT_MAX}。
   * - `options` 整体可省略，等价于 `{ maxConcurrency: 3 }` 且失败即中止。
   *
   * 返回类型随 `options.abortOnError` 字面量由 {@link RunConcurrentReturn} 推导，无需函数重载。
   */
  static async runConcurrent<T, R, const O extends RunConcurrentOptions = { abortOnError?: true }>(
    items: readonly T[],
    fn: (item: T, index: number) => Promise<R>,
    options?: O,
  ): Promise<RunConcurrentReturn<R, O>> {
    const n = items.length
    if (n === 0) {
      return [] as RunConcurrentReturn<R, O>
    }

    const opts = options ?? ({} as O)
    const maxConcurrency = Math.max(
      1,
      Math.floor(opts.maxConcurrency ?? RUN_CONCURRENT_DEFAULT_MAX),
    )
    const poolSize = Math.min(maxConcurrency, n)
    const abortOnError = opts.abortOnError !== false

    if (abortOnError) {
      const results: R[] = new Array(n)
      let cursor = 0
      let aborted = false

      const pickNext = (): number | undefined => {
        if (aborted) return undefined
        const i = cursor++
        if (i >= n) return undefined
        return i
      }

      const worker = async (): Promise<void> => {
        while (!aborted) {
          const i = pickNext()
          if (i === undefined) return
          try {
            results[i] = await fn(items[i]!, i)
          } catch (e) {
            aborted = true
            throw e
          }
        }
      }

      await Promise.all(Array.from({ length: poolSize }, () => worker()))
      return results as RunConcurrentReturn<R, O>
    }

    const outcomes: RunConcurrentSettledItem<R>[] = new Array(n)
    let cursor = 0

    const pickNext = (): number | undefined => {
      const i = cursor++
      if (i >= n) return undefined
      return i
    }

    const worker = async (): Promise<void> => {
      while (true) {
        const i = pickNext()
        if (i === undefined) return
        try {
          const value = await fn(items[i]!, i)
          outcomes[i] = { ok: true, value }
        } catch (error) {
          outcomes[i] = { ok: false, error }
        }
      }
    }

    await Promise.all(Array.from({ length: poolSize }, () => worker()))
    return outcomes as RunConcurrentReturn<R, O>
  }

  /**
   * 获取当前环境根目录
   */
  static getTargetDir() {
    if (is.dev) {
      return app.getAppPath()
    } else {
      // 生产环境：获取应用可执行文件所在目录
      return dirname(app.getPath('exe'))
    }
  }

  /**
   * 下载文件到指定路径
   * @param url 下载地址（支持 http 和 https）
   * @param filePath 保存文件的完整路径
   * @param onProgress 可选的进度回调函数，参数为 (downloaded: number, total: number, progress: number)
   * @returns Promise<void> 下载成功时 resolve
   * @throws Error 下载失败时抛出错误
   */
  static async downloadFile(
    url: string,
    filePath: string,
    onProgress?: (downloaded: number, total: number, progress: number) => void,
  ): Promise<void> {
    return new Promise<void>((resolve, reject) => {
      try {
        const urlObj = new URL(url)
        const isHttps = urlObj.protocol === 'https:'
        const getRequest = isHttps ? httpsGet : httpGet

        const fileStream = createWriteStream(filePath)

        const req = getRequest(url, (res) => {
          const { statusCode } = res

          // 检查状态码
          if (!statusCode || statusCode < 200 || statusCode >= 300) {
            res.resume() // 丢弃数据，避免内存泄漏
            fileStream.destroy()
            return reject(
              new Error(`下载文件失败: ${url} (${statusCode} ${res.statusMessage || 'Unknown'})`),
            )
          }

          const totalBytes = Number(res.headers['content-length'] || 0)
          let downloadedBytes = 0

          // 监听数据流
          res.on('data', (chunk: Buffer) => {
            downloadedBytes += chunk.length
            fileStream.write(chunk)

            // 如果有进度回调且知道总大小，则调用回调
            if (onProgress && totalBytes > 0) {
              const progress = Math.min(1, downloadedBytes / totalBytes)
              onProgress(downloadedBytes, totalBytes, progress)
            }
          })

          // 响应结束
          res.on('end', () => {
            fileStream.end()

            // 如果不知道总大小，在结束时调用一次进度回调（100%）
            if (onProgress && totalBytes === 0) {
              onProgress(downloadedBytes, downloadedBytes, 1)
            }

            resolve()
          })

          // 响应错误
          res.on('error', (err) => {
            fileStream.destroy()
            reject(err)
          })
        })

        // 请求错误
        req.on('error', (err) => {
          fileStream.destroy()
          reject(err)
        })

        // 文件流错误
        fileStream.on('error', (err) => {
          req.destroy()
          reject(err)
        })
      } catch (error) {
        reject(error instanceof Error ? error : new Error(String(error)))
      }
    })
  }

  /**
   * 检查 GitHub releases 最新版本
   * @param repoOwner 仓库所有者，例如 "nyaruhodoo"
   * @param repoName 仓库名称，例如 "r2beat-launcher"
   * @returns Promise<{ success: boolean; latestVersion?: string; downloadUrl?: string; error?: string }>
   */
  static async checkLatestVersion(
    repoOwner: string,
    repoName: string,
  ): Promise<{
    success: boolean
    latestVersion?: string
    downloadUrl?: string
    error?: string
  }> {
    const apiUrl = `https://api.github.com/repos/${repoOwner}/${repoName}/releases/latest`

    try {
      const http = await getHttp()
      const { data } = await http.get<GitHubLatestRelease>(apiUrl, {
        headers: {
          'User-Agent': 'r2beat-launcher',
          Accept: 'application/vnd.github.v3+json',
        },
      })
      const latestVersion = data.tag_name || data.name

      if (!latestVersion) {
        const errorMsg = 'GitHub API 响应中未找到版本号'
        console.error('[Utils]', errorMsg)
        return { success: false, error: errorMsg }
      }

      // 移除版本号前缀的 'v'（如果有）
      const cleanVersion = latestVersion.startsWith('v') ? latestVersion.slice(1) : latestVersion

      // 获取下载地址：优先使用 html_url（releases 页面），如果没有则使用第一个 asset 的下载地址
      let downloadUrl = data.html_url || undefined
      if (!downloadUrl && data.assets && data.assets.length > 0) {
        downloadUrl = data.assets[0].browser_download_url || undefined
      }
      // 如果都没有，使用 releases/latest 页面地址
      if (!downloadUrl) {
        downloadUrl = `https://github.com/${repoOwner}/${repoName}/releases/latest`
      }

      return { success: true, latestVersion: cleanVersion, downloadUrl }
    } catch (error) {
      const errorMsg = `检查更新失败: ${error instanceof Error ? error.message : String(error)}`
      console.error('[Utils]', errorMsg)
      return { success: false, error: errorMsg }
    }
  }

  /**
   * 比较两个版本号
   * @param currentVersion 当前版本号，例如 "1.1.3"
   * @param latestVersion 最新版本号，例如 "1.1.4"
   * @returns 如果 latestVersion > currentVersion 返回 1，相等返回 0，小于返回 -1
   */
  static compareVersions(currentVersion: string, latestVersion: string): number {
    const currentParts = currentVersion.split('.').map(Number)
    const latestParts = latestVersion.split('.').map(Number)

    const maxLength = Math.max(currentParts.length, latestParts.length)

    for (let i = 0; i < maxLength; i++) {
      const current = currentParts[i] || 0
      const latest = latestParts[i] || 0

      if (latest > current) return 1
      if (latest < current) return -1
    }

    return 0
  }

  static async getPsList() {
    const result = await spawnPromise('wmic', ['process', 'get', 'Name,ProcessId'], {
      collectStdout: true,
      collectStderr: false,
    })

    const stdout = result.stdout || ''

    // 1. 按行分割
    const lines = stdout.split(/\r?\n/)

    const processList = lines
      .map((line) => line.trim())
      // 2. 过滤掉空行、表头(Name)以及 wmic 自身产生的干扰行
      .filter((line) => line && !line.startsWith('Name') && !line.startsWith('Node'))
      .map((line) => {
        // 3. 使用正则匹配：通常格式是 "进程名   PID"
        // wmic 的输出中间会有多个空格，这里用 \s+ 匹配
        // 注意：wmic 默认输出通常是 PID 在后，Name 在前（取决于字段字母排序或指定顺序）
        const parts = line.split(/\s+/)

        // 针对 'Name,ProcessId'，通常最后一项是 PID，前面的部分是进程名
        // 考虑到有些进程名可能包含空格（虽然少见），这里做个简单的健壮性处理
        const pid = parseInt(parts.pop(), 10)
        const name = parts.join(' ')

        return { name, pid }
      })
      // 再次过滤无效解析
      .filter((p) => !isNaN(p.pid))

    return processList
  }

  /**
   * 检查游戏是否正在运行中
   */
  static async checkGameRunning() {
    const list = (await this.getPsList()).map((i) => i.name)
    const processesToCheck = ['Game.exe', 'VLauncher.exe']

    for (const processName of processesToCheck) {
      if (list.includes(processName)) {
        throw new Error(`游戏正在运行中，请关闭后重试`)
      }
    }
  }

  /**
   * 检测文件是否存在
   */
  static async exists(path: string) {
    try {
      await access(path)
      return true
    } catch {
      return false
    }
  }

  /**
   * 安全执行 Promise 函数
   * 即使内部抛出异常，也会被捕获并打印，Promise 最终会 resolve
   */
  static async safeExecute(promiseFn: () => Promise<unknown>, errorMsg?: string) {
    try {
      // 执行传入的异步函数
      const result = await promiseFn()
      return result
    } catch (error) {
      // 仅打印错误，不向上抛出
      console.error(`[this.safeExecute]:`, errorMsg)
      console.log(error)

      // 返回 null 或自定义的默认值，确保外部 await 不会崩溃
      return null
    }
  }

  /**
   * 获取指定目录下所有文件（默认递归）
   * @param dir 目录路径
   * @param options.recursive 是否递归子目录，默认 true
   * @param options.filter 自定义过滤规则：返回 true 表示保留该文件
   * @returns 绝对路径文件列表
   */
  static async getAllFilesInDir(
    dir: string,
    options?: {
      recursive?: boolean
      filter?: (file: { path: string; name: string; ext: string }) => boolean
    },
  ): Promise<Array<{ path: string; name: string }>> {
    const recursive = options?.recursive ?? true
    const filter = options?.filter

    if (!dir || typeof dir !== 'string' || dir.trim() === '') {
      return []
    }

    if (!(await this.exists(dir))) {
      return []
    }

    const results: Array<{ path: string; name: string }> = []

    const walk = async (currentDir: string) => {
      const entries = await readdir(currentDir, { withFileTypes: true })
      for (const entry of entries) {
        const fullPath = join(currentDir, entry.name)
        if (entry.isDirectory()) {
          if (recursive) {
            await walk(fullPath)
          }
          continue
        }
        if (!entry.isFile()) continue

        const lowerName = entry.name.toLowerCase()
        const dot = lowerName.lastIndexOf('.')
        const ext = dot >= 0 ? lowerName.slice(dot) : ''

        const ok = filter ? filter({ path: fullPath, name: entry.name, ext }) : true
        if (!ok) continue

        results.push({ path: fullPath, name: entry.name })
      }
    }

    const dirStat = await stat(dir)
    if (!dirStat.isDirectory()) return []

    await walk(dir)
    return results
  }

  /**
   * 清空指定目录下的文件（递归删除文件，默认保留目录结构）
   * @param dir 目录路径
   * @param options.recursive 是否递归子目录，默认 true
   * @param options.filter 自定义过滤规则：返回 true 表示删除该文件
   * @returns 删除的文件数量
   */
  static async clearDirFiles(
    dir: string,
    options?: {
      recursive?: boolean
      filter?: (file: { path: string; name: string; ext: string }) => boolean
    },
  ): Promise<number> {
    let deleted = 0

    const recursive = options?.recursive ?? true
    const filter = options?.filter

    if (!dir || typeof dir !== 'string' || dir.trim() === '') return 0
    if (!(await this.exists(dir))) return 0

    const dirStat = await stat(dir)
    if (!dirStat.isDirectory()) return 0

    // 递归删除目录内容，但不删除 dir 本身
    const clear = async (currentDir: string) => {
      const entries = await readdir(currentDir, { withFileTypes: true })
      for (const entry of entries) {
        const fullPath = join(currentDir, entry.name)

        if (entry.isDirectory()) {
          if (recursive) {
            await clear(fullPath)
          }
          // 清空逻辑与历史 clear-screenshots 一致：把子目录也移除
          await this.safeExecute(
            () => rm(fullPath, { recursive: true, force: true }),
            `清空目录失败: ${fullPath}`,
          )
          continue
        }

        if (!entry.isFile()) continue

        const lowerName = entry.name.toLowerCase()
        const dot = lowerName.lastIndexOf('.')
        const ext = dot >= 0 ? lowerName.slice(dot) : ''

        const ok = filter ? filter({ path: fullPath, name: entry.name, ext }) : true
        if (!ok) continue

        await this.safeExecute(async () => {
          await unlink(fullPath)
          deleted++
        }, `清空目录文件失败: ${fullPath}`)
      }
    }

    await clear(dir)
    return deleted
  }

  /**
   * 返回一个指定时间后决议为 resolve 的 promise
   */
  static wait(millisecond: number) {
    if (millisecond <= 0) return undefined
    return new Promise((resolve) => setTimeout(resolve, millisecond))
  }
}
