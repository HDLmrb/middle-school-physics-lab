import { useEffect, useState, type ComponentType } from 'react'
import { useParams } from 'react-router-dom'
import { useDocumentTitle } from '../core/hooks/useDocumentTitle'
import { PLATFORM_TITLE } from '../core/labels'
import { getDisciplineOfModule, getModule, type ModuleMeta } from '../registry'
import ComingSoonPage from './ComingSoonPage'
import NotFoundPage from './NotFoundPage'

type ModuleLoader = NonNullable<ModuleMeta['loader']>

/** 按注册数据的 loader 加载模块页面组件 */
function ModuleHost({ loader }: { loader: ModuleLoader }) {
  const [ModuleComponent, setModuleComponent] = useState<ComponentType | null>(null)

  useEffect(() => {
    let alive = true
    loader().then((mod) => {
      if (alive) setModuleComponent(() => mod.default)
    })
    return () => {
      alive = false
    }
  }, [loader])

  if (!ModuleComponent) return <p className="pl-loading">正在加载模块…</p>
  return <ModuleComponent />
}

/**
 * 模块页：渲染注册中心登记的模块页面。
 * 未开放模块显示统一说明页，未注册路径显示 404。
 */
export default function ModulePage() {
  const { categoryId = '', moduleId = '' } = useParams()
  const module = getModule(categoryId, moduleId)
  const discipline = getDisciplineOfModule(categoryId, moduleId)

  useDocumentTitle(
    module
      ? `${module.title} · ${discipline ? discipline.title : ''}交互实验`
      : `页面不存在 · ${PLATFORM_TITLE}`,
  )

  if (!module) return <NotFoundPage />

  if (!module.loader) {
    return (
      <ComingSoonPage
        kind="module"
        title={module.title}
        description={module.description}
        backTo={`/${module.categoryId}`}
        backLabel="返回分类"
      />
    )
  }

  return <ModuleHost key={`${module.categoryId}/${module.id}`} loader={module.loader} />
}
