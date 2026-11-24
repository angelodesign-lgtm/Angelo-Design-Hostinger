import { useState } from 'react'
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom'
import { Menu, MessageCircle, Search, ShoppingBag, UserRound, X } from 'lucide-react'
import { Logo } from './Logo'
import { WhatsAppButton } from './WhatsAppButton'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetTrigger } from '@/components/ui/sheet'
import { useAuth } from '@/contexts/AuthContext'
import { useCart } from '@/contexts/CartContext'
import { cn } from '@/lib/utils'

const nav = [
  { to: '/', label: 'Início', end: true },
  { to: '/loja', label: 'Loja' },
  { to: '/ferramentas', label: 'Ferramentas Grátis' },
  { to: '/minha-conta', label: 'Minha conta' },
]

export function StoreLayout() {
  const navigate = useNavigate()
  const { user, isAdmin } = useAuth()
  const { count } = useCart()
  const [search, setSearch] = useState('')
  const [mobileOpen, setMobileOpen] = useState(false)

  const submitSearch = (event: React.FormEvent) => {
    event.preventDefault()
    navigate(`/loja${search.trim() ? `?busca=${encodeURIComponent(search.trim())}` : ''}`)
  }

  return (
    <div className="min-h-screen bg-background">
      <div className="bg-brand-gradient px-4 py-2 text-center text-xs font-semibold text-white sm:text-sm">
        Ganhe cashback em cada pedido • Atendimento personalizado para sua marca
      </div>
      <header className="sticky top-0 z-40 border-b border-border/70 bg-white/95 backdrop-blur-xl">
        <div className="container-page flex h-[82px] items-center gap-4">
          <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
            <SheetTrigger asChild>
              <Button variant="ghost" size="icon" className="lg:hidden" aria-label="Abrir menu">
                <Menu className="h-5 w-5" />
              </Button>
            </SheetTrigger>
            <SheetContent side="left" className="w-[310px] p-0">
              <SheetHeader className="border-b p-5 text-left">
                <SheetTitle>
                  <Logo compact to="/" className="drop-shadow-[0_2px_10px_rgba(0,0,0,.45)]" />
                </SheetTitle>
              </SheetHeader>
              <nav className="flex flex-col gap-1 p-4">
                {nav.map((item) => (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.end}
                    onClick={() => setMobileOpen(false)}
                    className={({ isActive }) =>
                      cn(
                        'rounded-xl px-4 py-3 font-semibold',
                        isActive ? 'bg-primary/10 text-primary' : 'text-foreground hover:bg-muted',
                      )
                    }
                  >
                    {item.label}
                  </NavLink>
                ))}
                {isAdmin && (
                  <NavLink
                    to="/painel"
                    onClick={() => setMobileOpen(false)}
                    className="rounded-xl px-4 py-3 font-semibold text-primary hover:bg-primary/10"
                  >
                    Painel interno
                  </NavLink>
                )}
              </nav>
            </SheetContent>
          </Sheet>

          <Logo compact className="mr-1 drop-shadow-[0_2px_10px_rgba(0,0,0,.45)]" to="/" />
          <nav className="hidden items-center gap-1 lg:flex">
            {nav.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  cn(
                    'rounded-full px-4 py-2 text-sm font-semibold transition',
                    isActive
                      ? 'bg-primary/10 text-primary'
                      : 'text-slate-700 hover:bg-muted hover:text-primary',
                  )
                }
              >
                {item.label}
              </NavLink>
            ))}
            {isAdmin && (
              <NavLink
                to="/painel"
                className="rounded-full px-4 py-2 text-sm font-semibold text-primary hover:bg-primary/10"
              >
                Painel
              </NavLink>
            )}
          </nav>

          <form
            onSubmit={submitSearch}
            className="relative ml-auto hidden w-full max-w-sm md:block"
          >
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Buscar produtos..."
              className="h-11 rounded-full bg-muted/60 pl-10 pr-10"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </form>

          <Link
            to={user ? '/minha-conta' : '/entrar'}
            className="hidden items-center gap-2 rounded-full px-3 py-2 text-sm font-semibold text-slate-700 transition hover:bg-muted sm:flex"
          >
            <UserRound className="h-5 w-5 text-primary" />
            <span className="hidden xl:inline">
              {user ? user.name?.split(' ')[0] || 'Conta' : 'Entrar'}
            </span>
          </Link>
          <Link
            to="/carrinho"
            className="relative grid h-11 w-11 place-items-center rounded-full bg-primary/10 text-primary transition hover:bg-primary hover:text-white"
            aria-label={`Carrinho com ${count} itens`}
          >
            <ShoppingBag className="h-5 w-5" />
            {count > 0 && (
              <span className="absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-accent px-1 text-[10px] font-bold text-white">
                {count}
              </span>
            )}
          </Link>
        </div>
      </header>

      <main>
        <Outlet />
      </main>

      <footer className="mt-20 overflow-hidden bg-[#150b2e] text-white">
        <div className="container-page grid gap-10 py-14 md:grid-cols-[1.4fr_1fr_1fr]">
          <div>
            <div className="inline-flex">
              <Logo compact to="/" className="drop-shadow-[0_2px_10px_rgba(0,0,0,.45)]" />
            </div>
            <p className="mt-5 max-w-md text-sm leading-relaxed text-white/65">
              Impressos, comunicação visual e soluções criativas para sua marca ganhar destaque.
              Produção com cuidado do primeiro arquivo ao acabamento.
            </p>
          </div>
          <div>
            <h3 className="font-display text-sm font-bold uppercase tracking-[.18em] text-white/80">
              Navegue
            </h3>
            <div className="mt-4 flex flex-col gap-3 text-sm text-white/65">
              <Link to="/loja" className="hover:text-white">
                Todos os produtos
              </Link>
              <Link to="/minha-conta" className="hover:text-white">
                Acompanhar pedidos
              </Link>
              <Link to="/ferramentas" className="hover:text-white">
                Ferramentas grátis
              </Link>
              <Link to="/carrinho" className="hover:text-white">
                Meu carrinho
              </Link>
            </div>
          </div>
          <div>
            <h3 className="font-display text-sm font-bold uppercase tracking-[.18em] text-white/80">
              Atendimento
            </h3>
            <a
              href={`https://wa.me/5564992642950?text=${defaultMessage}`}
              target="_blank"
              rel="noreferrer"
              className="mt-4 flex items-center gap-3 text-sm text-white/70 hover:text-white"
            >
              <MessageCircle className="h-5 w-5 text-[#25D366]" />
              (64) 9 9264-2950
            </a>
            <p className="mt-4 text-xs leading-relaxed text-white/45">
              Valores e prazos podem variar conforme arte, quantidade e acabamento. Não realizamos
              cálculo automático de frete.
            </p>
          </div>
        </div>
        <div className="border-t border-white/10 py-5 text-center text-xs text-white/40">
          © {new Date().getFullYear()} Angelo Design — Serviços Gráficos.
        </div>
      </footer>
      <WhatsAppButton />
    </div>
  )
}

const defaultMessage = encodeURIComponent('Olá! Gostaria de um orçamento com a Angelo Design.')
