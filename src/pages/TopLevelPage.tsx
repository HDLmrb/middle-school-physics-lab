import { useParams } from 'react-router-dom'
import { resolveTopLevel } from '../registry'
import { TEXTBOOK_ENTRY_ID } from '../textbook'
import CategoryPage from './CategoryPage'
import DisciplinePage from './DisciplinePage'
import NotFoundPage from './NotFoundPage'
import TextbookPage from './TextbookPage'

/**
 * 顶层路径 `/:id` 的解析页。
 * 学科与分类共享顶层命名空间（注册校验保证二者 id 互斥），因此可无歧义分派。
 * `/textbooks` 为教材学习保留顶层入口，使用查询参数逐级浏览，不新增 URL 层级。
 */
export default function TopLevelPage() {
  const { first = '' } = useParams()
  if (first === TEXTBOOK_ENTRY_ID) return <TextbookPage />
  const entry = resolveTopLevel(first)

  if (!entry) return <NotFoundPage />
  return entry.kind === 'discipline' ? (
    <DisciplinePage discipline={entry.discipline} />
  ) : (
    <CategoryPage category={entry.category} />
  )
}
