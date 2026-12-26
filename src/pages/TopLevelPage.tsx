import { useParams } from 'react-router-dom'
import { resolveTopLevel } from '../registry'
import CategoryPage from './CategoryPage'
import DisciplinePage from './DisciplinePage'
import NotFoundPage from './NotFoundPage'

/**
 * 顶层路径 `/:id` 的解析页。
 * 学科与分类共享顶层命名空间（注册校验保证二者 id 互斥），因此可无歧义分派。
 */
export default function TopLevelPage() {
  const { first = '' } = useParams()
  const entry = resolveTopLevel(first)

  if (!entry) return <NotFoundPage />
  return entry.kind === 'discipline' ? (
    <DisciplinePage discipline={entry.discipline} />
  ) : (
    <CategoryPage category={entry.category} />
  )
}
