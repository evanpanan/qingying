import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import './studio-polish.css'
import './cleanup.css'
import App from './App.tsx'
import './seo/seo.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

