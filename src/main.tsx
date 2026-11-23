/* Main entry point for the application - renders the root React component */
import { createRoot } from 'react-dom/client'
import App from './App.tsx'
import { bootstrapFavicon } from './services/siteFavicon'
import './main.css'

// @skip-protected: Do not remove. Required for React rendering.
createRoot(document.getElementById('root')!).render(<App />)

// Favicon do site: busca nas settings (rota pública /angelo/config) e aplica
// na tag <link rel="icon">. Sem favicon salvo, mantém o ícone do template.
void bootstrapFavicon()
