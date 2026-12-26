import type { ReactNode } from 'react'
import { useLocation } from 'react-router-dom'
import Breadcrumbs from '../core/components/Breadcrumbs'
import { PLATFORM_ENGLISH, PLATFORM_TITLE } from '../core/labels'

/**
 * 平台外壳。
 * 主页显示平台品牌头与页脚；其余页面显示紧凑面包屑条，
 * 模块页因此把版面主导权留给模块自身。
 */
export default function PlatformLayout({ children }: { children: ReactNode }) {
  const location = useLocation()
  const segments = location.pathname.split('/').filter(Boolean)
  const isHome = segments.length === 0

  return (
    <div className="pl-shell">
      {isHome ? (
        <header className="pl-header">
          <div className="pl-brand">
            <p className="pl-brand-title">{PLATFORM_TITLE}</p>
            <span className="pl-brand-en">{PLATFORM_ENGLISH}</span>
          </div>
          <p className="pl-brand-desc">
            面向中学生的浏览器端科学交互实验平台。物理为首期建设学科，其他学科将逐步接入。
          </p>
        </header>
      ) : (
        <div className="pl-bar">
          <Breadcrumbs />
        </div>
      )}

      <main className="pl-main">{children}</main>

      {isHome ? (
        <footer className="pl-footer">
          {PLATFORM_TITLE}（{PLATFORM_ENGLISH}）· 学科、分类与模块均由注册中心驱动，新增内容无需修改平台页面。
        </footer>
      ) : null}
    </div>
  )
}
