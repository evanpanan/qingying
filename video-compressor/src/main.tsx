import { StrictMode } from 'react'
import { createRoot,hydrateRoot } from 'react-dom/client'
import './index.css'
import './studio-polish.css'
import './cleanup.css'
import App from './App.tsx'
import './seo/seo.css'

const root=document.getElementById('root')!
const app=<StrictMode><App initialPath={root.dataset.route}/></StrictMode>
if(root.dataset.prerendered==='true')hydrateRoot(root,app)
else createRoot(root).render(app)
