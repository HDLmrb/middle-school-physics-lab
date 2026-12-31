import { createRoot } from 'react-dom/client'
import DevForce2DTestApp from './App'

const root = document.getElementById('dev-force2d-root')
if (root) createRoot(root).render(<DevForce2DTestApp />)
