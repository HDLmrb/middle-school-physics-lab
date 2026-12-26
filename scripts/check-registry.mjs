/**
 * 构建前校验脚本。
 *
 * 通过 Vite 的 SSR 加载能力直接执行 src/registry/index.ts，
 * 触发注册中心的启动期校验（悬空引用、命名冲突、状态不一致、跨学科错误归属）。
 * 校验失败时以非零状态退出，阻断构建。
 *
 * 用法：node scripts/check-registry.mjs
 */
import { createServer } from 'vite'

const server = await createServer({
  configFile: 'vite.config.ts',
  server: { middlewareMode: true, hmr: false },
  appType: 'custom',
  logLevel: 'error',
})

let failed = false
try {
  await server.ssrLoadModule('/src/registry/index.ts')
  console.log('注册中心校验通过：学科 → 分类 → 模块关联完整')
} catch (error) {
  failed = true
  console.error('注册中心校验失败：')
  console.error(error instanceof Error ? error.message : String(error))
} finally {
  await server.close()
}

process.exit(failed ? 1 : 0)
