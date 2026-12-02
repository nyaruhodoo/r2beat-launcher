import type { CaptchaInfo } from '@src/types'
import { getHttp } from '../../http'
import { recognizeCaptcha } from './captcha-ocr'

const CAPTCHA_URL = 'https://www.xiyouxi.com/api/captcha'

interface XiyouxiCaptchaJson {
  status: string | number
  code?: number
  /** 成功时是验证码对象，失败时是错误文案（如「请求频率过快」） */
  data?: CaptchaInfo | string
}

/**
 * 获取喜游戏网页登录的图片验证码。
 * 接口形如 `{"status":"success","code":0,"data":{"captcha_key":"...","expired_at":120,"captcha_image":"data:image/jpeg;base64,..."}}`
 */
export const fetchCaptcha = async (): Promise<CaptchaInfo> => {
  const http = await getHttp()
  const { data: result } = await http.get<XiyouxiCaptchaJson>(`${CAPTCHA_URL}?d=${Date.now()}`)

  const captcha = result?.data
  if (
    result?.status !== 'success' ||
    !captcha ||
    typeof captcha === 'string' ||
    !captcha.captcha_key ||
    !captcha.captcha_image
  ) {
    // 频率限制等错误信息就在 data 上，直接透出更利于排查与提示
    const detail = typeof captcha === 'string' && captcha ? `：${captcha}` : ''
    throw new Error(`获取验证码失败${detail}`)
  }

  return captcha
}

/** 取一张验证码并顺带自动识别；识别不可信时 code 为空字符串 */
export const fetchCaptchaWithCode = async (): Promise<{ captcha: CaptchaInfo; code: string }> => {
  const captcha = await fetchCaptcha()
  const code = await recognizeCaptcha(captcha.captcha_image)

  return { captcha, code }
}
