import { lazy, StrictMode, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'

// The component gallery, at /#/ui in development only.
const Root =
  import.meta.env.DEV && window.location.hash === '#/ui'
    ? lazy(() => import('./gallery/Gallery.tsx'))
    : App

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <Suspense>
      <Root />
    </Suspense>
  </StrictMode>,
)
