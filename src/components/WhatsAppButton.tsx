import whatsappIcon from '../assets/logowhatsappicon267304-c3058.webp'

const defaultMessage = encodeURIComponent(
  'Olá! Gostaria de saber mais sobre os serviços gráficos da Angelo Design.',
)

export function WhatsAppButton() {
  return (
    <a
      href={`https://wa.me/5564992642950?text=${defaultMessage}`}
      target="_blank"
      rel="noreferrer"
      className="fixed bottom-5 right-5 z-50 block h-14 w-14 overflow-hidden rounded-2xl shadow-[0_16px_40px_rgba(37,211,102,.35)] transition hover:-translate-y-1 hover:shadow-[0_20px_44px_rgba(37,211,102,.45)] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#25D366]/30 md:h-16 md:w-16"
      aria-label="Falar com a Angelo Design pelo WhatsApp"
    >
      <img src={whatsappIcon} alt="" className="h-full w-full object-cover" draggable={false} />
    </a>
  )
}
