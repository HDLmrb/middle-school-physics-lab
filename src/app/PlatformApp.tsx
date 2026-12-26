import { BrowserRouter, Route, Routes } from 'react-router-dom'
import HomePage from '../pages/HomePage'
import ModulePage from '../pages/ModulePage'
import NotFoundPage from '../pages/NotFoundPage'
import TopLevelPage from '../pages/TopLevelPage'
import PlatformLayout from './PlatformLayout'
import './platform.css'

/**
 * 平台入口。
 *
 * 路由层级：学科与分类共用顶层路径（/:id），模块使用两级路径（/:categoryId/:moduleId）。
 * 学科归属由注册中心的层级关系决定，不要求 URL 包含学科前缀。
 */
export default function PlatformApp() {
  return (
    <BrowserRouter>
      <PlatformLayout>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/:first" element={<TopLevelPage />} />
          <Route path="/:categoryId/:moduleId" element={<ModulePage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </PlatformLayout>
    </BrowserRouter>
  )
}
