'use client'

import { useEffect, useRef } from 'react'
import styles from './CommunityHero.module.css'

export default function GlobeMotion() {
  const canvas = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const layer = canvas.current
    const hero = layer?.closest('section')
    if (!layer || !hero || !window.WebGL2RenderingContext) return

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
    let visible = false
    let disposed = false
    let loading = false
    let globe: ReturnType<typeof import('./globeScene').createGlobe>

    const sync = () => {
      if (!visible || document.hidden || reduced.matches) {
        globe?.stop()
      } else if (globe) {
        globe.start()
      } else if (!loading) {
        loading = true
        import('./globeScene').then(({ createGlobe }) => {
          if (disposed) return
          globe = createGlobe(layer, hero)
          if (globe) sync()
        }).catch(() => {
          // 网络或显卡不可用时，保留服务端渲染的海报。
        })
      }
    }

    // 锚点跳转后顶部仍有一小段被固定导航遮住。
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.intersectionRatio >= 0.15
      sync()
    }, { threshold: 0.15 })
    observer.observe(hero)
    document.addEventListener('visibilitychange', sync)
    reduced.addEventListener('change', sync)
    return () => {
      disposed = true
      observer.disconnect()
      document.removeEventListener('visibilitychange', sync)
      reduced.removeEventListener('change', sync)
      globe?.dispose()
    }
  }, [])

  return <canvas ref={canvas} className={styles.orbit} />
}
