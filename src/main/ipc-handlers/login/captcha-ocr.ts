import type { DdddOcr } from 'ddddocr-node'
import { logError, logInfo } from '../../log'

/**
 * 喜游戏图片验证码的字符集：大小写字母 + 数字。
 *
 * 注意：setRanges 会把不在集合内的字符直接丢弃，所以不能只写 [a-z0-9]——
 * 该验证码含大写字母，只允许小写会导致整张图少识别 1~2 个字符（实测 5 位完整率 6/15 → 14/15）。
 * 识别结果最终统一转小写提交（服务端不区分大小写，实测 6 次全小写提交通过 5 次）。
 */
const CAPTCHA_CHARSET = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'

/** 验证码固定位数，用于判断识别结果是否可信（位数不符视为识别失败） */
const CAPTCHA_LENGTH = 5

let ocrInstance: DdddOcr | undefined
let ocrLoading: Promise<DdddOcr> | undefined

/**
 * 懒加载 OCR 实例：ddddocr-node 会拉起 onnxruntime 和模型文件，
 * 放在首次识别时初始化，避免拖慢应用启动。
 */
const getOcr = (): Promise<DdddOcr> => {
  if (ocrInstance) return Promise.resolve(ocrInstance)

  if (!ocrLoading) {
    ocrLoading = (async () => {
      // ddddocr-node 是 CJS 包，动态引入可以推迟加载体积较大的模型依赖
      const { DdddOcr: DdddOcrClass } = await import('ddddocr-node')
      const instance = new DdddOcrClass()
      instance.setRanges(CAPTCHA_CHARSET)
      ocrInstance = instance
      logInfo('[OCR] 验证码识别模型已加载')
      return instance
    })().catch((error) => {
      // 加载失败时清掉缓存的 Promise，下次还能再试
      ocrLoading = undefined
      throw error
    })
  }

  return ocrLoading
}

/**
 * 识别验证码图片（`data:image/jpeg;base64,...`）。
 * 识别失败或结果不可信时返回空字符串，由调用方决定是否让用户手动输入。
 */
export const recognizeCaptcha = async (imageDataUrl: string): Promise<string> => {
  const base64 = imageDataUrl.split(',')[1]
  if (!base64) return ''

  try {
    const ocr = await getOcr()
    // Jimp 支持传 Buffer，但库的类型声明只写了 string
    const text = await ocr.classification(
      Buffer.from(base64, 'base64') as unknown as string,
    )
    // 字符集保留大写是为了让模型完整解码；服务端校验不区分大小写，统一转小写规避大小写误判
    const code = text.trim().toLowerCase()

    // 位数不符基本都是漏识别，直接交给用户处理，避免无谓的登录尝试
    if (code.length !== CAPTCHA_LENGTH) {
      logInfo(`[OCR] 识别结果不可信: "${text}"`)
      return ''
    }

    return code
  } catch (error) {
    logError(`[OCR] 验证码识别失败: ${error instanceof Error ? error.message : String(error)}`)
    return ''
  }
}
