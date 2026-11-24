import { MessageCircle } from 'lucide-react'

const defaultMessage = encodeURIComponent(
  'Olá! Gostaria de saber mais sobre os serviços gráficos da Angelo Design.',
)

export function WhatsAppButton() {
  return (
    <a
      href={`https://wa.me/5564992642950?text=${defaultMessage}`}
      target="_blank"
      rel="noreferrer"
      className="fixed bottom-5 right-5 z-50 flex h-14 items-center gap-2 rounded-full bg-[#25D366] px-4 text-sm font-bold text-white shadow-[0_16px_40px_rgba(37,211,102,.35)] transition hover:-translate-y-1 hover:bg-[#20bd5a] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#25D366]/30 sm:px-5 pr-[3px]"
      aria-label="Falar com a Angelo Design pelo WhatsApp"
    >
      <MessageCircle className="h-6 w-6 fill-current" />
      <span className="hidden sm:inline">
        <br />
      </span>
    </a>
  )
}
