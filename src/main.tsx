import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource/literata/latin-400.css'
import '@fontsource/cormorant-garamond/latin-500.css'
import '@fontsource/cormorant-garamond/latin-600.css'
import '@fontsource/nosifer/latin-400.css'
import './index.css'
import App from './App.tsx'
import { installGestureLatch } from './haunts/engine/gate/gestureLatch'

// Remember the first click or key, so audio can start when a book opens after it.
installGestureLatch()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
