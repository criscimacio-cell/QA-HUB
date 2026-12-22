import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { createBrowserRouter, RouterProvider } from 'react-router'
import App from './App'
import '@fontsource-variable/instrument-sans/index.css'
import '@fontsource-variable/plus-jakarta-sans/index.css'
import '@fontsource-variable/red-hat-mono/index.css'
import './index.css'

// A data router (rather than <BrowserRouter>) so pages can warn before unsaved work is lost.
// App keeps its own <Routes>; this single catch-all route hands every path to it.
const router = createBrowserRouter([{ path: '*', element: <App /> }])

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>,
)
