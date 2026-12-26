import { useEffect } from 'react'

/** 设置当前页面的文档标题 */
export function useDocumentTitle(title: string): void {
  useEffect(() => {
    document.title = title
  }, [title])
}
