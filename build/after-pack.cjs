/* eslint-disable @typescript-eslint/no-require-imports -- 构建钩子脚本，electron-builder 以 CJS 方式加载 */
/**
 * 打包后校验：确认 OCR 运行时依赖真的进了 app.asar。
 *
 * 背景（2026-12 事故）：electron-builder 26.4 的 pnpm 依赖收集器把 pnpm 输出的
 * “deduped 空壳节点”当成完整节点登记，导致 @jimp/js-tiff 的 utif2（及其依赖 pako）
 * 被静默漏掉。app.asar 里缺 utif2 时，jimp 一加载就抛
 * `Cannot find package 'utif2'`，整个验证码 OCR 直接不可用，而构建过程毫无提示。
 *
 * 这里把“漏包”变成构建失败，避免再发一个 OCR 全坏的安装包出去。
 */
const path = require('path')
const fs = require('fs')

/** 必须存在于 app.asar 中的 node_modules 包 */
const REQUIRED_PACKAGES = ['utif2', 'pako']

const findAsar = (appOutDir) => {
  const candidates = [
    path.join(appOutDir, 'resources', 'app.asar'),
    path.join(appOutDir, 'Contents', 'Resources', 'app.asar'),
  ]
  return candidates.find((candidate) => fs.existsSync(candidate))
}

const afterPack = async (context) => {
  const asarPath = findAsar(context.appOutDir)
  if (!asarPath) {
    console.log('  • OCR 依赖校验跳过：未找到 app.asar')
    return
  }

  // @electron/asar 由 electron-builder 自身依赖，随 devDependencies 一起安装
  const { listPackage } = require('@electron/asar')
  // listPackage 返回的是 `\node_modules\xxx\yyy` 这种带前导分隔符的形式，统一成相对路径比较
  const entries = listPackage(asarPath).map((entry) =>
    entry.replace(/\\/g, '/').replace(/^\/+/, ''),
  )

  const missing = REQUIRED_PACKAGES.filter((name) => {
    const prefix = `node_modules/${name}/`
    return !entries.some((entry) => entry.startsWith(prefix) && entry.endsWith('/package.json'))
  })

  if (missing.length > 0) {
    throw new Error(
      `app.asar 中缺少 OCR 运行时依赖: ${missing.join(', ')}\n` +
        '这会让验证码识别在用户机器上静默失效（Cannot find package）。\n' +
        '通常是 electron-builder 的 pnpm 依赖收集器漏掉了 deduped 节点的子依赖，' +
        '请检查 electron-builder 版本是否 >= 26.18.0。',
    )
  }

  console.log(`  • OCR 依赖校验通过: ${REQUIRED_PACKAGES.join(', ')}`)
}

module.exports = afterPack
module.exports.default = afterPack
