import { useState } from 'react'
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
  Crop,
  Spline,
  type LucideIcon,
} from 'lucide-react'
import { PageIntro } from '@/components/PageIntro'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { useAuth } from '@/contexts/AuthContext'
import { cn } from '@/lib/utils'
import calculadoraFolhaImg from '@/assets/01-calculadora-aproveitamento-folha-7163b.png'
import geradorQrImg from '@/assets/02-gerador-qr-code-7c698.png'
import removedorFundoImg from '@/assets/03-removedor-de-fundo-b31a4.png'
import conversorImagensImg from '@/assets/04-conversor-de-imagens-b5fbb.png'
import paletaCoresImg from '@/assets/05-gerador-paleta-de-cores-5fdc1.png'
import upscaleImagemImg from '@/assets/06-upscale-de-imagem-334e2.png'
import cortarImagemImg from '@/assets/09-cortar-imagem-5aa86.png'
import correcaoImagemImg from '@/assets/07-correcao-de-imagem-4f3b6.png'
import mockup3dImg from '@/assets/08-mockup-3d-6083a.png'
import vetorizacaoImagemImg from '@/assets/vetorizacao-imagem-capa.svg'

/**
 * Catálogo das Ferramentas Grátis. Cada ferramenta é um card que leva à sua própria área.
 * Ferramentas com `image` usam a arte completa (título e descrição já estão na imagem):
 * o card mostra só a imagem + botão "Abrir Ferramenta".
 * Para adicionar uma ferramenta: 1) inclua uma entrada aqui; 2) crie a rota em src/App.tsx.
 */
interface ToolDefinition {
  to: string
  icon: LucideIcon
  title: string
  subtitle: string
  image?: string
}

const TOOLS: ToolDefinition[] = [
  {
    to: '/ferramentas/aproveitamento-folhas',
    icon: Printer,
    title: 'Calculadora de Aproveitamento de Folhas',
    subtitle:
      'Descubra quantas unidades do seu material gráfico cabem em uma folha e aproveite melhor o papel.',
    image: calculadoraFolhaImg,
  },
  {
    to: '/ferramentas/gerador-qr-code',
    icon: QrCode,
    title: 'Gerador de QR Code',
    subtitle:
      'Crie QR Codes para site, WhatsApp, Wi-Fi, contato e muito mais, personalize as cores e baixe em alta resolução.',
    image: geradorQrImg,
  },
  {
    to: '/ferramentas/removedor-fundo',
    icon: Scissors,
    title: 'Removedor de Fundo',
    subtitle:
      'Remova o fundo de fotos de produtos e logotipos direto no navegador e baixe em PNG com transparência.',
    image: removedorFundoImg,
  },
  {
    to: '/ferramentas/conversor-imagens',
    icon: Repeat,
    title: 'Conversor de Imagens',
    subtitle:
      'Converta suas imagens para PNG, JPEG, WebP, ICO ou PDF direto no navegador, com ajuste de qualidade e tamanho.',
    image: conversorImagensImg,
  },
  {
    to: '/ferramentas/paleta-cores',
    icon: Palette,
    title: 'Gerador de Paletas de Cores',
    subtitle:
      'Crie paletas harmoniosas a partir de uma cor base, veja os valores em RGB ou CMYK, copie com um clique e baixe em PNG.',
    image: paletaCoresImg,
  },
  {
    to: '/ferramentas/upscale-imagens',
    icon: Maximize2,
    title: 'Upscale de Imagens',
    subtitle:
      'Aumente a resolução de fotos e logotipos em 2x ou 4x com máxima nitidez e baixe em PNG sem perdas, direto no navegador.',
    image: upscaleImagemImg,
  },
  {
    to: '/ferramentas/correcao-imagens',
    icon: Wand2,
    title: 'Correção de Imagens',
    subtitle:
      'Melhore fotos escuras, amareladas ou sem contraste com um clique (ou ajuste brilho, contraste e saturação) e baixe em PNG sem perdas.',
    image: correcaoImagemImg,
  },
  {
    to: '/ferramentas/mockup-3d',
    icon: Layers3,
    title: 'Mockup 3D',
    subtitle:
      'Veja sua arte impressa em 3D antes de mandar para produção: cartão de visita, panfleto A5 ou tag 7×7, com acabamento e cenário, direto no navegador.',
    image: mockup3dImg,
  },
  {
    to: '/ferramentas/cortar-imagem',
    icon: Crop,
    title: 'Cortar Imagem',
    subtitle:
      'Recorte fotos e artes com as alças dos cantos ou digitando o tamanho exato em pixels, com proporções prontas (1:1, 4:3, 16:9), e baixe em PNG direto no navegador.',
    image: cortarImagemImg,
  },
  {
    to: '/ferramentas/vetorizacao-imagem',
    icon: Spline,
    title: 'Vetorização de Imagem',
    subtitle:
      'Transforme sua imagem em SVG vetorial, com formas e curvas completas, ou extraia só o contorno para um visual de desenho de linhas.',
    image: vetorizacaoImagemImg,
  },
]

/** Card com texto (ferramentas sem imagem): visual atual, sem alterações. */
function ToolTextContent({ tool }: { tool: ToolDefinition }) {
  return (
    <>
      <span className="grid h-6 w-6 place-items-center rounded-lg bg-primary/10 text-primary transition group-hover:bg-primary group-hover:text-white">
        <tool.icon className="h-3 w-3" />
      </span>
      <h2 className="font-display text-sm font-bold leading-tight tracking-tight">{tool.title}</h2>
      <p className="text-xs leading-relaxed text-muted-foreground">{tool.subtitle}</p>
      <span className="mt-auto inline-flex items-center gap-1 text-xs font-bold text-primary">
        Abrir ferramenta
        <ArrowRight className="h-3 w-3 transition group-hover:translate-x-1" />
      </span>
    </>
  )
}

/** Card com imagem: a arte preenche o card (object-cover) e o botão fica abaixo. */
function ToolImageContent({ tool }: { tool: ToolDefinition }) {
  return (
    <>
      <span className="relative block aspect-[367/500] w-full overflow-hidden bg-muted">
        <img
          src={tool.image}
          alt={tool.title}
          loading="lazy"
          className="absolute inset-0 h-full w-full object-cover"
        />
      </span>
      <span className="flex min-h-11 items-center justify-center gap-1 bg-primary px-2 py-2 text-xs font-bold text-primary-foreground transition group-hover:bg-primary/90">
        Abrir Ferramenta
        <ArrowRight className="h-3.5 w-3.5 shrink-0 transition group-hover:translate-x-1" />
      </span>
    </>
  )
}

const TEXT_CARD_CLASS =
  'group flex flex-col gap-1.5 rounded-2xl border border-border bg-card p-3 shadow-lg shadow-primary/10 transition hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-xl hover:shadow-primary/25'
const IMAGE_CARD_CLASS =
  'group flex flex-col overflow-hidden rounded-2xl border border-border bg-card shadow-lg shadow-primary/10 transition hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-xl hover:shadow-primary/25'

export default function ToolsPage() {
  const { isAuthenticated } = useAuth()
  const [inviteTool, setInviteTool] = useState<ToolDefinition | null>(null)

  return (
    <>
      <PageIntro
        eyebrow="Serviço gratuito da Angelo Design"
        title="Ferramentas Grátis"
        description="Ferramentas práticas e gratuitas para o seu dia a dia — use direto no navegador, sem pagar nada. Exclusivas para clientes cadastrados e logados. Escolha uma ferramenta, personalize como quiser e baixe o resultado na hora."
      />
      <section className="container-page pt-10">
        <div className="grid grid-cols-2 gap-5 sm:grid-cols-4 sm:gap-6 lg:grid-cols-6 lg:gap-8">
          {TOOLS.map((tool) => {
            const className = tool.image ? IMAGE_CARD_CLASS : TEXT_CARD_CLASS
            const content = tool.image ? (
              <ToolImageContent tool={tool} />
            ) : (
              <ToolTextContent tool={tool} />
            )
            return isAuthenticated ? (
              <Link key={tool.to} to={tool.to} className={className}>
                {content}
              </Link>
            ) : (
              <button
                key={tool.to}
                type="button"
                onClick={() => setInviteTool(tool)}
                className={cn(className, 'text-left')}
              >
                {content}
              </button>
            )
          })}
        </div>
      </section>

      <Dialog open={inviteTool !== null} onOpenChange={(open) => !open && setInviteTool(null)}>
        <DialogContent className="max-w-md rounded-3xl">
          <DialogHeader>
            <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-primary/10 text-primary">
              <LockKeyhole className="h-7 w-7" />
            </span>
            <DialogTitle className="text-center font-display text-2xl font-bold tracking-tight">
              Ferramentas exclusivas para clientes
            </DialogTitle>
            <DialogDescription className="text-center leading-relaxed">
              {inviteTool ? (
                <>
                  A ferramenta <strong className="text-foreground">{inviteTool.title}</strong> é
                  exclusiva para clientes cadastrados. Entre na sua conta ou crie uma em poucos
                  segundos para usar todas elas.
                </>
              ) : (
                'Entre na sua conta ou crie uma em poucos segundos para usar todas as ferramentas.'
              )}
            </DialogDescription>
          </DialogHeader>
          <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row sm:justify-center">
            <Button asChild size="lg" className="rounded-full font-bold">
              <Link
                to="/entrar"
                state={{ from: inviteTool?.to ?? '/ferramentas' }}
                onClick={() => setInviteTool(null)}
              >
                Entrar
              </Link>
            </Button>
            <Button asChild size="lg" variant="outline" className="rounded-full font-bold">
              <Link
                to="/entrar"
                state={{ from: inviteTool?.to ?? '/ferramentas', tab: 'register' }}
                onClick={() => setInviteTool(null)}
              >
                Criar conta
              </Link>
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  )
}
