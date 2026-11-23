import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'

// Rola a janela para o topo em cada mudança de rota (sem animação). Executa
// antes da nova página pintar, para que toda página abra já apresentando o topo.
export function ScrollToTop() {
  const { pathname, search, hash } = useLocation()

  useEffect(() => {
    // Navegação com âncora (#elemento): deixa o navegador cuidar do scroll.
    if (hash) return
    window.scrollTo({ top: 0, left: 0, behavior: 'instant' as ScrollBehavior })
  }, [pathname, search, hash])

  return null
}
