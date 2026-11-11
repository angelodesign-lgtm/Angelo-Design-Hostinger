// Biblioteca de artes vetoriais (SVG inline) para o papel de carta.
// Cada arte é desenhada centrada em (0,0), ocupando de -10 a 10, e recebe a cor
// escolhida pelo usuário. Nada é baixado de fora: tudo é código.

export type LetterArtGroup = 'Flores' | 'Desenhos' | 'Vetores'

export interface LetterArt {
  id: string
  label: string
  group: LetterArtGroup
  render: (color: string) => string
}

function starPoints(outer: number, inner: number, points = 5): string {
  const pts: string[] = []
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outer : inner
    const a = (Math.PI / points) * i - Math.PI / 2
    pts.push(`${(r * Math.cos(a)).toFixed(2)},${(r * Math.sin(a)).toFixed(2)}`)
  }
  return pts.join(' ')
}

function petals(count: number, cy: number, rx: number, ry: number, color: string): string {
  return Array.from(
    { length: count },
    (_, i) =>
      `<ellipse cx="0" cy="${cy}" rx="${rx}" ry="${ry}" transform="rotate(${(360 * i) / count})" fill="${color}"/>`,
  ).join('')
}

function rays(count: number, r1: number, r2: number, color: string): string {
  return Array.from({ length: count }, (_, i) => {
    const a = (2 * Math.PI * i) / count - Math.PI / 2
    const x1 = (r1 * Math.cos(a)).toFixed(2)
    const y1 = (r1 * Math.sin(a)).toFixed(2)
    const x2 = (r2 * Math.cos(a)).toFixed(2)
    const y2 = (r2 * Math.sin(a)).toFixed(2)
    return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${color}" stroke-width="0.9" stroke-linecap="round"/>`
  }).join('')
}

function spiralPath(): string {
  const pts: string[] = []
  for (let t = 0; t <= 4 * Math.PI; t += 0.2) {
    const r = t * 0.7
    pts.push(`${(r * Math.cos(t)).toFixed(2)},${(r * Math.sin(t)).toFixed(2)}`)
  }
  return `M${pts.join(' L')}`
}

export const LETTER_ARTS: LetterArt[] = [
  {
    id: 'flor-rosa',
    label: 'Flor rosa',
    group: 'Flores',
    render: (c) => `${petals(5, -5, 3.4, 4.8, c)}<circle r="2" fill="#ffffff"/>`,
  },
  {
    id: 'margarida',
    label: 'Margarida',
    group: 'Flores',
    render: (c) => `${petals(8, -5.5, 1.5, 4.2, c)}<circle r="2.4" fill="#facc15"/>`,
  },
  {
    id: 'tulipa',
    label: 'Tulipa',
    group: 'Flores',
    render: (c) =>
      `<path d="M-4.5 -2 Q-4.5 -9 0 -9 Q4.5 -9 4.5 -2 Q4.5 3 0 4 Q-4.5 3 -4.5 -2Z" fill="${c}"/>` +
      `<path d="M0 4 L0 10" stroke="#16a34a" stroke-width="0.9" fill="none"/>` +
      `<path d="M0 8 Q-5 7 -6 3 Q-2 3 0 8Z" fill="#16a34a"/>`,
  },
  {
    id: 'ramo',
    label: 'Ramo',
    group: 'Flores',
    render: (c) =>
      `<path d="M0 10 L0 -6" stroke="${c}" stroke-width="0.8" fill="none"/>` +
      `<path d="M0 -6 Q-4 -9 -3 -4 Q-1 -4 0 -6Z" fill="${c}"/>` +
      `<path d="M0 -2 Q4 -5 3 0 Q1 0 0 -2Z" fill="${c}"/>` +
      `<path d="M0 3 Q-4 0 -3 5 Q-1 5 0 3Z" fill="${c}"/>`,
  },
  {
    id: 'sol',
    label: 'Sol',
    group: 'Desenhos',
    render: (c) => `<circle r="4" fill="${c}"/>${rays(10, 5.5, 9, c)}`,
  },
  {
    id: 'nuvem',
    label: 'Nuvem',
    group: 'Desenhos',
    render: (c) =>
      `<path d="M-8 4 Q-10 -2 -5 -2 Q-4 -7 1 -6 Q6 -7 6 -2 Q10 -2 9 4 Z" fill="${c}"/>`,
  },
  {
    id: 'balao',
    label: 'Balão',
    group: 'Desenhos',
    render: (c) =>
      `<ellipse cx="0" cy="-3" rx="6" ry="7" fill="${c}"/>` +
      `<path d="M0 4 Q-2 6 0 8 Q2 10 0 10" stroke="${c}" stroke-width="0.6" fill="none"/>`,
  },
  {
    id: 'borboleta',
    label: 'Borboleta',
    group: 'Desenhos',
    render: (c) =>
      `<ellipse cx="-4" cy="-3" rx="4.5" ry="4" fill="${c}"/>` +
      `<ellipse cx="4" cy="-3" rx="4.5" ry="4" fill="${c}"/>` +
      `<ellipse cx="-3" cy="4" rx="3" ry="3" fill="${c}"/>` +
      `<ellipse cx="3" cy="4" rx="3" ry="3" fill="${c}"/>` +
      `<rect x="-0.6" y="-5" width="1.2" height="10" rx="0.6" fill="#1f2937"/>`,
  },
  {
    id: 'passaro',
    label: 'Pássaro',
    group: 'Desenhos',
    render: (c) => `<path d="M-9 0 Q-4 -7 0 -2 Q4 -7 9 0 Q4 -3 0 2 Q-4 -3 -9 0Z" fill="${c}"/>`,
  },
  {
    id: 'coracao',
    label: 'Coração',
    group: 'Desenhos',
    render: (c) =>
      `<path d="M0 7 C-9 1 -8 -6 -4 -6 C-2 -6 0 -4 0 -2 C0 -4 2 -6 4 -6 C8 -6 9 1 0 7Z" fill="${c}"/>`,
  },
  {
    id: 'estrela',
    label: 'Estrela',
    group: 'Vetores',
    render: (c) => `<polygon points="${starPoints(9, 4)}" fill="${c}"/>`,
  },
  {
    id: 'folha',
    label: 'Folha',
    group: 'Vetores',
    render: (c) =>
      `<path d="M0 -9 Q7 -3 0 9 Q-7 -3 0 -9Z" fill="${c}"/>` +
      `<path d="M0 -7 L0 7" stroke="#ffffff" stroke-width="0.5" fill="none"/>`,
  },
  {
    id: 'losango',
    label: 'Losango',
    group: 'Vetores',
    render: (c) => `<polygon points="0,-9 6,0 0,9 -6,0" fill="${c}"/>`,
  },
  {
    id: 'onda',
    label: 'Onda',
    group: 'Vetores',
    render: (c) =>
      `<path d="M-10 0 Q-7.5 -4 -5 0 T0 0 T5 0 T10 0" stroke="${c}" stroke-width="1.2" fill="none" stroke-linecap="round"/>`,
  },
  {
    id: 'espiral',
    label: 'Espiral',
    group: 'Vetores',
    render: (c) =>
      `<path d="${spiralPath()}" stroke="${c}" stroke-width="0.8" fill="none" stroke-linecap="round" transform="scale(0.9)"/>`,
  },
  {
    id: 'circulo-duplo',
    label: 'Círculo duplo',
    group: 'Vetores',
    render: (c) =>
      `<circle r="9" fill="none" stroke="${c}" stroke-width="0.9"/>` +
      `<circle r="7" fill="none" stroke="${c}" stroke-width="0.4"/>`,
  },
  {
    id: 'canto',
    label: 'Canto ornamental',
    group: 'Vetores',
    render: (c) =>
      `<circle cx="-9" cy="-9" r="1.4" fill="${c}"/>` +
      `<path d="M-8 -8 Q-2 -8 -1 -1 Q-7 -2 -8 -8Z" fill="${c}"/>`,
  },
]

export function getLetterArt(id: string): LetterArt | undefined {
  return LETTER_ARTS.find((art) => art.id === id)
}
