import { useEffect, useMemo, useRef } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import { ContactShadows, OrbitControls } from '@react-three/drei'
import * as THREE from 'three'
import {
  MODEL_PRESETS,
  FINISH_PRESETS,
  createPrintedFaceGeometry,
  type ModelId,
  type FinishId,
} from '@/lib/mockup3d'

export type ViewerSide = 'front' | 'back'

interface ViewerProps {
  model: ModelId
  frontUrl: string | null
  backUrl: string | null
  finish: FinishId
  bgColor: string
  bgTop: string | null
  shadow: number
  side: ViewerSide
  /** Entrega o canvas WebGL para o pai (exportação em alta resolução). */
  onCanvasReady?: (canvas: HTMLCanvasElement) => void
}

/* -------------------------------------------------------------------------- */
/* Impresso: caixa fina com texturas diferentes na frente e no verso           */
/* -------------------------------------------------------------------------- */

function PrintedSheet({
  preset,
  frontTex,
  backTex,
  finish,
}: {
  preset: (typeof MODEL_PRESETS)[ModelId]
  frontTex: THREE.Texture | null
  backTex: THREE.Texture | null
  finish: FinishId
}) {
  const geometry = useMemo(() => createPrintedFaceGeometry(preset), [preset])
  useEffect(() => () => geometry.dispose(), [geometry])

  const materials = useMemo(() => {
    const f = FINISH_PRESETS[finish]
    const face = (tex: THREE.Texture | null) =>
      new THREE.MeshPhysicalMaterial({
        map: tex ?? undefined,
        color: tex ? '#ffffff' : '#efeaE2',
        roughness: f.roughness,
        metalness: f.metalness,
        envMapIntensity: f.envMapIntensity,
        clearcoat: f.clearcoat,
        clearcoatRoughness: 0.25,
      })
    const front = face(frontTex)
    const back = face(backTex)
    const edge = new THREE.MeshStandardMaterial({
      color: '#f5f0e8',
      roughness: 0.9,
      metalness: 0.02,
    })
    return [edge, edge, edge, edge, front, back] as THREE.Material[]
  }, [frontTex, backTex, finish])

  useEffect(() => {
    return () => {
      materials[4].dispose()
      materials[5].dispose()
      materials[0].dispose()
    }
  }, [materials])

  return <mesh geometry={geometry} material={materials} />
}

/* -------------------------------------------------------------------------- */
/* Grupo que gira suavemente ao alternar frente/verso                          */
/* -------------------------------------------------------------------------- */

function FlipGroup({ side, children }: { side: ViewerSide; children: React.ReactNode }) {
  const group = useRef<THREE.Group>(null!)
  const target = side === 'back' ? Math.PI : 0
  useFrame((_, delta) => {
    const g = group.current
    if (!g) return
    const speed = Math.min(1, delta * 7)
    g.rotation.y += (target - g.rotation.y) * speed
    if (Math.abs(target - g.rotation.y) < 0.001) g.rotation.y = target
  })
  return <group ref={group}>{children}</group>
}

/* -------------------------------------------------------------------------- */
/* Cyclorama (plano curvo de fundo) — permite mostrar gradiente atrás da peça  */
/* -------------------------------------------------------------------------- */

function Cyclorama({ bgColor, bgTop }: { bgColor: string; bgTop: string | null }) {
  const material = useMemo(() => {
    if (!bgTop) return new THREE.MeshBasicMaterial({ color: bgColor })
    const canvas = document.createElement('canvas')
    canvas.width = 4
    canvas.height = 512
    const ctx = canvas.getContext('2d')!
    const grad = ctx.createLinearGradient(0, 0, 0, 512)
    grad.addColorStop(0, bgTop)
    grad.addColorStop(1, bgColor)
    ctx.fillStyle = grad
    ctx.fillRect(0, 0, 4, 512)
    const tex = new THREE.CanvasTexture(canvas)
    tex.colorSpace = THREE.SRGBColorSpace
    return new THREE.MeshBasicMaterial({ map: tex })
  }, [bgColor, bgTop])

  useEffect(() => () => material.dispose(), [material])

  return (
    <mesh position={[0, 8, -18]}>
      <planeGeometry args={[120, 70]} />
      <primitive object={material} attach="material" />
    </mesh>
  )
}

/* -------------------------------------------------------------------------- */
/* Viewer                                                                      */
/* -------------------------------------------------------------------------- */

export default function Mockup3DViewer({
  model,
  frontUrl,
  backUrl,
  finish,
  bgColor,
  bgTop,
  shadow,
  side,
  onCanvasReady,
}: ViewerProps) {
  const preset = MODEL_PRESETS[model]

  const frontTex = useMemo(() => (frontUrl ? loadTexture(frontUrl) : null), [frontUrl])
  const backTex = useMemo(() => (backUrl ? loadTexture(backUrl) : null), [backUrl])
  useEffect(
    () => () => {
      frontTex?.dispose()
      backTex?.dispose()
    },
    [frontTex, backTex],
  )

  // Textura padrão "Sua arte aqui" quando nenhuma arte foi enviada.
  const placeholder = useMemo(() => makePlaceholderTexture(preset), [preset])
  useEffect(() => () => placeholder.dispose(), [placeholder])

  return (
    <Canvas
      shadows
      dpr={[1, 2]}
      gl={{ preserveDrawingBuffer: true, antialias: true }}
      camera={{ position: [0, 4, Math.max(preset.width, preset.height) * 2.6], fov: 32 }}
      onCreated={({ gl }) => {
        gl.setClearColor(bgColor)
        onCanvasReady?.(gl.domElement)
      }}
    >
      <color attach="background" args={[bgTop ?? bgColor]} />
      <ambientLight intensity={0.75} />
      <directionalLight
        position={[6, 12, 8]}
        intensity={1.3}
        castShadow
        shadow-mapSize-width={1024}
        shadow-mapSize-height={1024}
      />
      <directionalLight position={[-8, 6, -6]} intensity={0.45} />
      <Cyclorama bgColor={bgColor} bgTop={bgTop} />
      <FlipGroup side={side}>
        <PrintedSheet
          preset={preset}
          frontTex={frontTex ?? placeholder}
          backTex={backTex ?? placeholder}
          finish={finish}
        />
      </FlipGroup>
      <ContactShadows
        position={[0, -preset.height / 2 - 0.02, 0]}
        opacity={shadow}
        scale={Math.max(preset.width, preset.height) * 4}
        blur={2.2}
        far={12}
        color="#000000"
      />
      <OrbitControls
        makeDefault
        enablePan={false}
        minDistance={Math.max(preset.width, preset.height) * 1.1}
        maxDistance={Math.max(preset.width, preset.height) * 6}
        enableDamping
        dampingFactor={0.08}
      />
    </Canvas>
  )
}

/* -------------------------------------------------------------------------- */
/* Helpers de textura                                                          */
/* -------------------------------------------------------------------------- */

function loadTexture(url: string): THREE.Texture {
  const tex = new THREE.TextureLoader().load(url)
  tex.colorSpace = THREE.SRGBColorSpace
  tex.anisotropy = 8
  return tex
}

const PLACEHOLDER_TEXT = 'SUA ARTE AQUI'

function makePlaceholderTexture(preset: (typeof MODEL_PRESETS)[ModelId]): THREE.Texture {
  const w = 640
  const h = Math.round((preset.height / preset.width) * 640)
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, w, h)
  ctx.strokeStyle = '#d8d2c6'
  ctx.lineWidth = 4
  ctx.setLineDash([14, 10])
  ctx.strokeRect(10, 10, w - 20, h - 20)
  ctx.fillStyle = '#8d8779'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.font = `bold ${Math.round(h * 0.12)}px system-ui, sans-serif`
  ctx.fillText(PLACEHOLDER_TEXT, w / 2, h / 2)
  const tex = new THREE.CanvasTexture(canvas)
  tex.colorSpace = THREE.SRGBColorSpace
  return tex
}
