import { Link } from 'react-router-dom'
import {
  ArrowRight,
  LockKeyhole,
  Maximize2,
  Palette,
  Printer,
  QrCode,
  Repeat,
  Scissors,
  Layers3,
  Wand2,
  type LucideIcon,
} from 'lucide-react'
import { PageIntro } from '@/components/PageIntro'
import { LoadingState } from '@/components/LoadingState'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/contexts/AuthContext'

/**
 * Catálogo das Ferramentas Grátis. Cada ferramenta é um card que leva à sua própria área.
 * Para adicionar uma ferramenta: 1) inclua uma entrada aqui; 2) crie a rota em src/App.tsx.
 */
interface ToolDefinition {
  to: string
  icon: LucideIcon
  title: string
  subtitle: string
}

const TOOLS: ToolDefinition[] = [
  {
    to: '/ferramentas/aproveitamento-folhas',
    icon: Printer,
    title: 'Calculadora de Aproveitamento de Folhas',
    subtitle:
      'Descubra quantas unidades do seu material gráfico cabem em uma folha e aproveite melhor o papel.',
  },
  {
    to: '/ferramentas/gerador-qr-code',
    icon: QrCode,
    title: 'Gerador de QR Code',
    subtitle:
      'Crie QR Codes para site, WhatsApp, Wi-Fi, contato e muito mais, personalize as cores e baixe em alta resolução.',
  },
  {
    to: '/ferramentas/removedor-fundo',
    icon: Scissors,
    title: 'Removedor de Fundo',
    subtitle:
      'Remova o fundo de fotos de produtos e logotipos direto no navegador e baixe em PNG com transparência.',
  },
  {
    to: '/ferramentas/conversor-imagens',
    icon: Repeat,
    title: 'Conversor de Imagens',
    subtitle:
      'Converta suas imagens para PNG, JPEG, WebP, ICO ou PDF direto no navegador, com ajuste de qualidade e tamanho.',
  },
  {
    to: '/ferramentas/paleta-cores',
    icon: Palette,
    title: 'Gerador de Paletas de Cores',
    subtitle:
      'Crie paletas harmoniosas a partir de uma cor base, veja os valores em RGB ou CMYK, copie com um clique e baixe em PNG.',
  },
  {
    to: '/ferramentas/upscale-imagens',
    icon: Maximize2,
    title: 'Upscale de Imagens',
    subtitle:
      'Aumente a resolução de fotos e logotipos em 2x ou 4x com máxima nitidez e baixe em PNG sem perdas, direto no navegador.',
  },
  {
    to: '/ferramentas/correcao-imagens',
    icon: Wand2,
    title: 'Correção de Imagens',
    subtitle:
      'Melhore fotos escuras, amareladas ou sem contraste com um clique (ou ajuste brilho, contraste e saturação) e baixe em PNG sem perdas.',
  },
  {
    to: '/ferramentas/mockup-3d',
    icon: Layers3,
    title: 'Mockup 3D',
    subtitle:
      'Veja sua arte impressa em 3D antes de mandar para produção: cartão de visita, panfleto A5 ou tag 7×7, com acabamento e cenário, direto no navegador.',
  },
]

export default function ToolsPage() {
  const { isAuthenticated, loading } = useAuth()

  if (loading) return <LoadingState label="Validando seu acesso..." />

  return (
    <>
      <PageIntro
        eyebrow="Serviço gratuito da Angelo Design"
        title="Ferramentas Grátis"
        description="Ferramentas práticas e gratuitas para o seu dia a dia — use direto no navegador, sem pagar nada. Exclusivas para clientes cadastrados e logados. Escolha uma ferramenta, personalize como quiser e baixe o resultado na hora."
      />
      {!isAuthenticated ? (
        <section className="container-page pt-10">
          <div className="mx-auto flex max-w-2xl flex-col items-center gap-5 rounded-3xl border border-border bg-card p-8 text-center shadow-sm sm:p-12">
            <span className="grid h-14 w-14 place-items-center rounded-2xl bg-primary/10 text-primary">
              <LockKeyhole className="h-7 w-7" />
            </span>
            <h2 className="font-display text-2xl font-bold tracking-tight">
              Ferramentas exclusivas para clientes
            </h2>
            <p className="leading-relaxed text-muted-foreground">
              As Ferramentas Grátis são exclusivas para clientes cadastrados. Entre na sua conta ou
              crie uma em poucos segundos para usar todas elas.
            </p>
            <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
              <Button asChild size="lg" className="rounded-full font-bold">
                <Link to="/entrar" state={{ from: '/ferramentas' }}>
                  Entrar
                </Link>
              </Button>
              <Button asChild size="lg" variant="outline" className="rounded-full font-bold">
                <Link to="/entrar" state={{ from: '/ferramentas', tab: 'register' }}>
                  Criar conta
                </Link>
              </Button>
            </div>
          </div>
        </section>
      ) : (
        <section className="container-page pt-10">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {TOOLS.map((tool) => (
              <Link
                key={tool.to}
                to={tool.to}
                className="group flex flex-col gap-3 rounded-3xl border border-border bg-card p-6 shadow-sm transition hover:border-primary/40 hover:shadow-md"
              >
                <span className="grid h-12 w-12 place-items-center rounded-2xl bg-primary/10 text-primary transition group-hover:bg-primary group-hover:text-white">
                  <tool.icon className="h-6 w-6" />
                </span>
                <h2 className="font-display text-lg font-bold tracking-tight">{tool.title}</h2>
                <p className="text-sm leading-relaxed text-muted-foreground">{tool.subtitle}</p>
                <span className="mt-auto inline-flex items-center gap-1.5 text-sm font-bold text-primary">
                  Abrir ferramenta
                  <ArrowRight className="h-4 w-4 transition group-hover:translate-x-1" />
                </span>
              </Link>
            ))}
          </div>
        </section>
      )}
    </>
  )
}
