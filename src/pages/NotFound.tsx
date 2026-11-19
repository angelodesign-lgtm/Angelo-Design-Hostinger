import { Link } from 'react-router-dom'
import { Home } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Logo } from '@/components/Logo'

export default function NotFound() {
  return (
    <main className="grid min-h-screen place-items-center bg-soft-gradient px-4">
      <div className="text-center">
        <Logo className="mb-8 justify-center" to="/" />
        <p className="font-display text-8xl font-black text-gradient">404</p>
        <h1 className="mt-4 font-display text-3xl font-bold">Esta página saiu do papel.</h1>
        <p className="mt-3 text-muted-foreground">
          O endereço acessado não existe ou foi alterado.
        </p>
        <Button asChild className="mt-7 rounded-full">
          <Link to="/">
            <Home className="mr-2 h-4 w-4" />
            Voltar ao início
          </Link>
        </Button>
      </div>
    </main>
  )
}
