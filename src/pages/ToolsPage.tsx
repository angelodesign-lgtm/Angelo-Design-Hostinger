import { Link } from 'react-router-dom'
import { ArrowRight, Printer, Store } from 'lucide-react'
import { QrCodeGenerator } from '@/components/QrCodeGenerator'
import { LetterDesigner } from '@/components/letter/LetterDesigner'
import { PageIntro } from '@/components/PageIntro'
import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'

const TOOLS = [
  {
    to: '/ferramentas/aproveitamento-folhas',
    icon: Printer,
    title: 'Calculadora de Aproveitamento de Folhas',
    subtitle:
      'Descubra quantas unidades do seu material gráfico cabem em uma folha e aproveite melhor o papel.',
  },
]

export default function ToolsPage() {
  return (
    <>
      <PageIntro
        eyebrow="Serviço gratuito da Angelo Design"
        title="Ferramentas Grátis"
        description="Ferramentas práticas e gratuitas para o seu dia a dia — use direto no navegador, sem cadastro e sem pagar nada. Escolha uma ferramenta, personalize como quiser e baixe o resultado na hora."
      />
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
      <Tabs defaultValue="qr-code" className="w-full">
        <div className="container-page pt-10">
          <TabsList className="grid h-auto w-full grid-cols-1 gap-2 rounded-2xl bg-muted p-1 sm:grid-cols-2">
            <TabsTrigger value="qr-code" className="rounded-xl py-2.5">
              Gerador de QR Code
            </TabsTrigger>
            <TabsTrigger value="papel-carta" className="rounded-xl py-2.5">
              Papel de Carta
            </TabsTrigger>
          </TabsList>
        </div>
        <TabsContent value="qr-code" className="mt-0">
          <QrCodeGenerator />
        </TabsContent>
        <TabsContent value="papel-carta" className="mt-0">
          <LetterDesigner />
        </TabsContent>
      </Tabs>
      <section className="container-page py-16">
        <div className="flex flex-col items-center gap-4 rounded-[2rem] border border-border bg-muted/40 p-8 text-center sm:p-10">
          <span className="grid h-12 w-12 place-items-center rounded-2xl bg-primary/10 text-primary">
            <Store className="h-6 w-6" />
          </span>
          <h2 className="font-display text-2xl font-black tracking-tight sm:text-3xl">
            Gostou da ferramenta? Conheça nossa loja.
          </h2>
          <p className="max-w-xl text-muted-foreground">
            A Angelo Design produz cartões, adesivos, papelaria e comunicação visual com acabamento
            profissional. Imprimimos o seu QR Code em qualquer material.
          </p>
          <Button asChild size="lg" className="mt-2 rounded-full">
            <Link to="/loja">
              Explorar produtos <ArrowRight className="ml-2 h-4 w-4" />
            </Link>
          </Button>
        </div>
      </section>
    </>
  )
}
