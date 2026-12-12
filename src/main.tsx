import { createRoot } from 'react-dom/client'
import './style.css'
import './tools.css'
import App from './App'
import { registerOffline } from './offline'

createRoot(document.getElementById('root')!).render(<App />)
if (import.meta.env.PROD) window.addEventListener('load', registerOffline)

// A file dropped outside the picker must never navigate away from an open tool.
for (const event of ['dragover', 'drop'] as const) {
  window.addEventListener(event, (e) => {
    if (e.dataTransfer?.types.includes('Files')) e.preventDefault()
  })
}
