import { ref } from 'vue'
import type { CaptchaInfo, CaptchaPayload } from '@src/types'
import { ipcEmitter } from '@renderer/ipc'

export interface CaptchaSnapshot {
  captcha: CaptchaInfo
  /** 主进程自动识别结果，识别不可信时为空字符串 */
  code: string
}

/**
 * 取一张验证码（主进程会顺带用 ddddocr 自动识别）。
 * 获取失败（例如触发接口频率限制）会抛错，由调用方决定如何提示。
 */
export const requestCaptcha = async (): Promise<CaptchaSnapshot> => {
  const result = await ipcEmitter.invoke('get-captcha')

  if (!result.success) {
    throw new Error(result.error ?? '获取验证码失败')
  }

  return { captcha: result.captcha, code: result.code }
}

/**
 * 图片验证码状态：负责拉取验证码、保存用户输入。
 * 验证码一次性，每个账号登录前都需要重新取码。
 */
export function useCaptcha() {
  const image = ref('')
  const key = ref('')
  const code = ref('')
  const isLoading = ref(false)
  const error = ref('')

  /** 直接使用一张已取到的验证码（例如自动识别失败后交给用户手动输入） */
  const apply = (nextImage: string, nextKey: string, nextCode = ''): void => {
    image.value = nextImage
    key.value = nextKey
    code.value = nextCode
    error.value = ''
  }

  /** 重新获取一张验证码（会清空已输入的验证码） */
  const refresh = async (): Promise<void> => {
    if (isLoading.value) return

    isLoading.value = true
    error.value = ''
    code.value = ''

    try {
      const snapshot = await requestCaptcha()
      // 自动识别可信时直接回填，用户仍可手动修改
      apply(snapshot.captcha.captcha_image, snapshot.captcha.captcha_key, snapshot.code)
    } catch (e) {
      image.value = ''
      key.value = ''
      error.value = e instanceof Error ? e.message : '获取验证码失败'
    } finally {
      isLoading.value = false
    }
  }

  const reset = (): void => {
    image.value = ''
    key.value = ''
    code.value = ''
    error.value = ''
  }

  /** 组装登录接口需要的验证码参数 */
  const getPayload = (): CaptchaPayload => ({
    captcha_code: code.value.trim(),
    captcha_key: key.value,
  })

  return { image, key, code, isLoading, error, apply, refresh, reset, getPayload }
}
