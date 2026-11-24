import { useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import {
  Boxes,
  Calculator,
  ChevronLeft,
  CircleDollarSign,
  ClipboardList,
  CreditCard,
  FileText,
  Briefcase,
  Images,
  LayoutDashboard,
  LogOut,
  Menu,
  PackageSearch,
  ReceiptText,
  Settings,
  ShoppingBag,
  Tags,
  UsersRound,
  X,
} from 'lucide-react'
import { useAuth } from '@/contexts/AuthContext'
import { Logo } from '@/components/Logo'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

const links = [
  { to: '/painel', end: true, label: 'Visão geral', icon: LayoutDashboard },
  { to: '/painel/pedidos', label: 'Pedidos', icon: ClipboardList },
  { to: '/painel/produtos', label: 'Produtos', icon: PackageSearch },
  { to: '/painel/custos', label: 'Custo de produção', icon: Calculator },
  { to: '/painel/estoque', label: 'Estoque', icon: Boxes },
  { to: '/painel/financeiro', label: 'Financeiro', icon: CircleDollarSign },
  { to: '/painel/contas', label: 'Contas a pagar', icon: ReceiptText },
  { to: '/painel/clientes', label: 'Clientes', icon: UsersRound },
  { to: '/painel/cupons', label: 'Cupons', icon: CreditCard },
  { to: '/painel/hero', label: 'Slides do Hero', icon: Images },
  { to: '/painel/portfolio', label: 'Portfólio', icon: Briefcase },
  { to: '/painel/documentos', label: 'Documentos', icon: FileText },
  { to: '/painel/configuracoes', label: 'Configurações', icon: Settings },
]

const titles: Record<string, string> = {
  '/painel': 'Visão geral',
  '/painel/pedidos': 'Pedidos',
  '/painel/produtos': 'Produtos e serviços',
  '/painel/custos': 'Custo de produção',
  '/painel/estoque': 'Controle de estoque',
  '/painel/financeiro': 'Financeiro',
  '/painel/contas': 'Contas a pagar',
  '/painel/clientes': 'Clientes',
  '/painel/cupons': 'Cupons de desconto',
  '/painel/hero': 'Slides do Hero',
  '/painel/portfolio': 'Portfólio',
  '/painel/documentos': 'Documentos',
  '/painel/configuracoes': 'Configurações da loja',
}

export function AdminLayout() {
  const [mobileOpen, setMobileOpen] = useState(false)
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()

  const signOut = () => {
    logout()
    navigate('/')
  }

  const sidebar = (
    <>
      <div className="flex h-[88px] items-center border-b border-white/10 px-5">
        <span className="inline-flex">
          <Logo compact onDark className="drop-shadow-[0_2px_10px_rgba(0,0,0,.45)]" />
        </span>
      </div>
      <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-5">
        {links.map(({ to, end, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            onClick={() => setMobileOpen(false)}
            className={({ isActive }) =>
              cn(
                'flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition',
                isActive
                  ? 'bg-white text-primary shadow-lg'
                  : 'text-white/65 hover:bg-white/10 hover:text-white',
              )
            }
          >
            <Icon className="h-[18px] w-[18px]" />
            {label}
          </NavLink>
        ))}
      </nav>
      <div className="border-t border-white/10 p-3">
        <Button
          variant="ghost"
          className="w-full justify-start text-white/65 hover:bg-white/10 hover:text-white"
          onClick={() => navigate('/')}
        >
          <ShoppingBag className="mr-3 h-4 w-4" />
          Ver loja
        </Button>
        <Button
          variant="ghost"
          className="mt-1 w-full justify-start text-white/65 hover:bg-white/10 hover:text-white"
          onClick={signOut}
        >
          <LogOut className="mr-3 h-4 w-4" />
          Sair
        </Button>
      </div>
    </>
  )

  return (
    <div className="min-h-screen bg-[#f7f6fa] lg:grid lg:grid-cols-[260px_1fr]">
      <aside className="fixed inset-y-0 left-0 z-50 hidden w-[260px] flex-col bg-[#170b30] lg:flex">
        {sidebar}
      </aside>
      {mobileOpen && (
        <>
          <button
            className="fixed inset-0 z-40 bg-black/55 lg:hidden"
            onClick={() => setMobileOpen(false)}
            aria-label="Fechar menu"
          />
          <aside className="fixed inset-y-0 left-0 z-50 flex w-[280px] flex-col bg-[#170b30] lg:hidden">
            <button
              className="absolute right-3 top-3 z-10 grid h-9 w-9 place-items-center rounded-full bg-white/10 text-white"
              onClick={() => setMobileOpen(false)}
            >
              <X className="h-4 w-4" />
            </button>
            {sidebar}
          </aside>
        </>
      )}
      <div className="min-w-0 lg:col-start-2">
        <header className="sticky top-0 z-30 flex h-[72px] items-center gap-4 border-b border-border/70 bg-white/90 px-4 backdrop-blur-xl sm:px-7">
          <Button
            variant="ghost"
            size="icon"
            className="lg:hidden"
            onClick={() => setMobileOpen(true)}
          >
            <Menu className="h-5 w-5" />
          </Button>
          <div>
            <p className="font-display text-lg font-bold sm:text-xl">
              {titles[location.pathname] ?? 'Painel interno'}
            </p>
            <p className="hidden text-xs text-muted-foreground sm:block">Gestão Angelo Design</p>
          </div>
          <div className="ml-auto flex items-center gap-3">
            <div className="hidden text-right sm:block">
              <p className="text-sm font-semibold">{user?.name || 'Administrador'}</p>
              <p
                className="text-xs text-muted-foreground truncate max-w-[200px]"
                title={user?.email || 'admin'}
              >
                {user?.email || 'Administrador'}
              </p>
            </div>
            <span className="grid h-10 w-10 place-items-center rounded-full bg-brand-gradient font-display font-bold text-white">
              {user?.name?.[0]?.toUpperCase() || 'A'}
            </span>
          </div>
        </header>
        <main className="p-4 sm:p-7 lg:p-8">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
