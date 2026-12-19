'use client'

import { useEffect, useRef } from 'react'
import styles from './CommunityHero.module.css'

export default function GlobeMotion() {
  const canvas = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const layer = canvas.current
    const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection
    if (!layer || !window.WebGL2RenderingContext || connection?.saveData) return

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
    let visible = false
    let contextLost = false
    let disposed = false
    let requested = false
    let globe: ReturnType<typeof import('./globeScene').createGlobe>

    const sync = () => {
      if (!visible || contextLost || document.hidden || reduced.matches) {
        globe?.stop()
      } else if (globe) {
        globe.start()
      } else if (!requested) {
        requested = true
        import('./globeScene').then(({ createGlobe }) => {
          if (disposed) return
          globe = createGlobe(layer)
          sync()
        }).catch(() => {
          // 网络或显卡不可用时，保留服务端渲染的海报。
          delete layer.dataset.live
        })
      }
    }

    const onContext = (event: Event) => {
      contextLost = event.type === 'webglcontextlost'
      if (contextLost) delete layer.dataset.live
      sync()
    }

    // 只观察地球本身，扣除固定导航遮住的区域。
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting
      sync()
    }, { rootMargin: '-74px 0px 0px' })
    observer.observe(layer)
    layer.addEventListener('webglcontextlost', onContext)
    layer.addEventListener('webglcontextrestored', onContext)
    document.addEventListener('visibilitychange', sync)
    reduced.addEventListener('change', sync)
    return () => {
      disposed = true
      observer.disconnect()
      layer.removeEventListener('webglcontextlost', onContext)
      layer.removeEventListener('webglcontextrestored', onContext)
      document.removeEventListener('visibilitychange', sync)
      reduced.removeEventListener('change', sync)
      globe?.dispose()
    }
  }, [])

  return <canvas ref={canvas} aria-hidden className={styles.orbit} />
}
