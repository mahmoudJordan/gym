import { useEffect, useRef } from 'react'
import type { AnimationAsset } from '../types'

interface Props {
  animation: AnimationAsset
  alt: string
  className?: string
}

/**
 * One player for every asset type (frames, GIF, video, Lottie), so assets can
 * be upgraded later without touching the screens. Frames are cross-faded in
 * a loop with CSS; everything is bundled so it works in airplane mode.
 */
export function AnimationPlayer({ animation, alt, className = '' }: Props) {
  const box = `relative overflow-hidden rounded-2xl bg-white ${className}`
  switch (animation.type) {
    case 'frames':
      return <Frames src={animation.src} alt={alt} className={box} />
    case 'gif':
      return (
        <div className={box}>
          <img src={animation.src} alt={alt} className="absolute inset-0 w-full h-full object-contain" />
        </div>
      )
    case 'video':
      return (
        <div className={box}>
          <video src={animation.src} autoPlay loop muted playsInline aria-label={alt} className="absolute inset-0 w-full h-full object-contain" />
        </div>
      )
    case 'lottie':
      return <Lottie src={animation.src} alt={alt} className={box} />
  }
}

function Frames({ src, alt, className }: { src: string[]; alt: string; className: string }) {
  const [first, ...rest] = src
  return (
    <div className={className} role="img" aria-label={`${alt} animation`}>
      {rest.map((s, i) => (
        <img key={s} src={s} alt="" aria-hidden draggable={false} className="absolute inset-0 w-full h-full object-contain" style={{ zIndex: i }} />
      ))}
      <img src={first} alt="" aria-hidden draggable={false} className="frame-a absolute inset-0 w-full h-full object-contain" style={{ zIndex: rest.length }} />
    </div>
  )
}

/** Lottie via the lottie-player web component if it has been registered; otherwise a static fallback. */
function Lottie({ src, alt, className }: { src: string; alt: string; className: string }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = ref.current
    if (!el || !customElements.get('lottie-player')) return
    const player = document.createElement('lottie-player')
    player.setAttribute('src', src)
    player.setAttribute('loop', '')
    player.setAttribute('autoplay', '')
    player.setAttribute('aria-label', alt)
    player.style.width = '100%'
    player.style.height = '100%'
    el.appendChild(player)
    return () => {
      el.removeChild(player)
    }
  }, [src, alt])
  return <div ref={ref} className={className} />
}
