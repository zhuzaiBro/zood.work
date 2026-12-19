import * as THREE from 'three'
import landRows from '@/lib/globe-land.json'
import { lightFragment, lightVertex, surfaceFragment, surfaceVertex } from './globeShaders'

const DEG = Math.PI / 180
const SPIN = 1.6 * DEG

// 经度、纬度。SphereGeometry 的 0° 经线对应 +X，东经朝 -Z。
const hubs = {
  shanghai: [121.47, 31.23], tokyo: [139.69, 35.68], singapore: [103.82, 1.35],
  bangkok: [100.5, 13.75], mumbai: [72.88, 19.08], delhi: [77.21, 28.61],
  dubai: [55.27, 25.2], nairobi: [36.82, -1.29],
  london: [-.13, 51.51], madrid: [-3.7, 40.42], istanbul: [28.98, 41.01],
  lagos: [3.38, 6.52], newYork: [-74.01, 40.71], mexico: [-99.13, 19.43],
  sanFrancisco: [-122.42, 37.77], honolulu: [-157.86, 21.31], sydney: [151.21, -33.87],
  saoPaulo: [-46.63, -23.55], lima: [-77.04, -12.05], auckland: [174.76, -36.85],
  manila: [120.98, 14.6], seattle: [-122.33, 47.61], capeTown: [18.42, -33.93],
} as const

type City = keyof typeof hubs
const routes: [City, City][] = [
  ['shanghai', 'tokyo'], ['shanghai', 'singapore'], ['singapore', 'delhi'],
  ['bangkok', 'shanghai'], ['mumbai', 'bangkok'], ['dubai', 'mumbai'],
  ['delhi', 'shanghai'], ['delhi', 'dubai'], ['dubai', 'istanbul'], ['istanbul', 'london'],
  ['nairobi', 'dubai'], ['istanbul', 'delhi'], ['lagos', 'dubai'],
  ['madrid', 'lagos'], ['lagos', 'nairobi'], ['nairobi', 'bangkok'],
  ['london', 'newYork'], ['newYork', 'sanFrancisco'], ['mexico', 'newYork'],
  ['sanFrancisco', 'honolulu'], ['honolulu', 'tokyo'], ['tokyo', 'seattle'],
  ['honolulu', 'lima'], ['manila', 'honolulu'],
  ['seattle', 'sanFrancisco'], ['tokyo', 'manila'], ['manila', 'sydney'],
  ['singapore', 'sydney'], ['sydney', 'auckland'], ['auckland', 'honolulu'],
  ['mexico', 'lima'], ['lima', 'saoPaulo'], ['saoPaulo', 'lagos'],
  ['nairobi', 'capeTown'], ['capeTown', 'saoPaulo'], ['madrid', 'istanbul'],
]

function locationOf(city: City) {
  const [lon, lat] = hubs[city]
  const radius = Math.cos(lat * DEG)
  return new THREE.Vector3(radius * Math.cos(lon * DEG), Math.sin(lat * DEG), -radius * Math.sin(lon * DEG))
}

function landTexture() {
  const width = landRows.length * 2
  const data = new Uint8Array(width * landRows.length)
  landRows.forEach((spans, row) => {
    for (let i = 0; i < spans.length; i += 2) {
      data.fill(255, row * width + spans[i], row * width + spans[i + 1])
    }
  })
  const texture = new THREE.DataTexture(data, width, landRows.length, THREE.RedFormat)
  texture.needsUpdate = true
  return texture
}

function buildLights() {
  const positions: number[] = []
  const attributes: number[] = []
  function add(p: THREE.Vector3, kind: number, phase: number, speed: number, size: number) {
    positions.push(p.x, p.y, p.z)
    attributes.push(kind, phase, speed, size)
  }

  const point = new THREE.Vector3()
  routes.forEach(([from, to], i) => {
    const a = locationOf(from)
    const b = locationOf(to)
    const angle = a.angleTo(b)
    const steps = Math.ceil(angle * 680)
    const height = Math.min(1, angle * 2.2)
    for (let j = 0; j <= steps; j++) {
      const t = j / steps
      // 沿大圆等角度插值，起落点贴地，弧顶升高。
      point.copy(a).multiplyScalar(Math.sin((1 - t) * angle))
        .addScaledVector(b, Math.sin(t * angle))
        .normalize()
      add(point, 0, t + i * .381, .18 + .025 * (i % 4), height * Math.sin(Math.PI * t))
    }
  })
  Object.keys(hubs).forEach((city, i) => add(locationOf(city as City).multiplyScalar(1.005), 1, i, 1, 32))
  for (let i = 0; i < 230; i++) {
    add(point.set(Math.random() * 3 - 1.5, .35 + Math.random() * .8, -.8), 2, i * 2.4, .4 + Math.random(), 2 + Math.random() * 3)
    const angle = i * Math.PI * 2 / 230
    add(point.set(Math.cos(angle), Math.sin(angle), 0), 3, angle, Math.random(), 4)
  }

  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('light', new THREE.Float32BufferAttribute(attributes, 4))
  return geometry
}

export function createGlobe(canvas: HTMLCanvasElement) {
  const context = canvas.getContext('webgl2', { alpha: true, powerPreference: 'low-power' })
  if (!context) return
  const renderer = new THREE.WebGLRenderer({ canvas, context, alpha: true })
  const scene = new THREE.Scene()
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, .1, 8)
  camera.position.z = 3

  const pointer = new THREE.Vector2(-10, -10)
  const origin = new THREE.Vector2()
  const land = landTexture()
  const uniforms = {
    land: { value: land }, rows: { value: landRows.length }, lift: { value: 0 },
    time: { value: 0 }, scale: { value: 1 }, tappedAt: { value: -10 },
    pointer: { value: pointer }, origin: { value: origin },
  }
  const earth = new THREE.Mesh(
    new THREE.SphereGeometry(1, 160, 88),
    new THREE.ShaderMaterial({ uniforms, vertexShader: surfaceVertex, fragmentShader: surfaceFragment }),
  )
  const lights = new THREE.Points(buildLights(), new THREE.ShaderMaterial({
    uniforms, vertexShader: lightVertex, fragmentShader: lightFragment,
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
  }))
  earth.add(lights)
  earth.rotation.set(-43 * DEG, -193 * DEG, 0)
  scene.add(earth)

  const poster = canvas.closest('section')?.querySelector('img')
  let radiusY = 1
  let radiusX = 1
  let resolution = 1.5
  function fitCanvas() {
    const { clientWidth: w, clientHeight: h } = canvas
    if (!w || !h) return
    // 海报地平线顶点距底部 38.1%，左右各 35% 宽处下沉约 16% 高。
    // 按这三个点拟合相机视野，手机也采用海报裁切前的尺寸。
    const posterWidth = poster?.clientWidth || w
    const posterHeight = poster?.clientHeight || h * 2
    const halfChord = posterWidth * .35
    const sagitta = posterHeight * .16
    radiusY = Math.min(posterWidth * .79, posterHeight * .82)
    radiusX = halfChord / Math.sqrt(1 - (1 - sagitta / radiusY) ** 2)
    const horizon = Math.max(h * .15, h - posterHeight * .381)
    const center = radiusY + horizon
    uniforms.lift.value = Math.min(.12, .85 * horizon / radiusY)
    uniforms.rows.value = THREE.MathUtils.clamp(Math.round(radiusX * .56), 290, 1000)
    canvas.style.setProperty('--radius', radiusX + 'px ' + radiusY + 'px')
    canvas.style.setProperty('--center', center + 'px')
    camera.left = -.5 * w / radiusX
    camera.right = -camera.left
    camera.top = center / radiusY
    camera.bottom = camera.top - h / radiusY
    camera.updateProjectionMatrix()

    // 只绘制页面可见的球冠，不为整个屏幕或高倍屏分配大画布。
    const ratio = Math.min(window.devicePixelRatio, resolution, Math.sqrt(950000 / (w * h)))
    renderer.setSize(w * ratio, h * ratio, false)
    uniforms.scale.value = THREE.MathUtils.clamp(radiusX / 690, .67, 1.15) * ratio
  }
  const resize = new ResizeObserver(fitCanvas)
  resize.observe(canvas)
  if (poster) resize.observe(poster)

  let drag: { id: number; x: number; y: number; time: number; distance: number } | null = null
  let velocity = SPIN
  const locate = (e: PointerEvent) => pointer.set(camera.left + e.offsetX / radiusX, camera.top - e.offsetY / radiusY)
  function down(e: PointerEvent) {
    if (!e.isPrimary || e.button !== 0 || drag) return
    canvas.setPointerCapture(e.pointerId)
    locate(e)
    velocity = 0
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, time: e.timeStamp, distance: 0 }
  }
  function move(e: PointerEvent) {
    if (!e.isPrimary) return
    locate(e)
    if (!drag || drag.id !== e.pointerId) return
    const dx = e.clientX - drag.x
    const dy = e.clientY - drag.y
    const yaw = dx / (radiusX * .65)
    earth.rotation.y += yaw
    earth.rotation.x = THREE.MathUtils.clamp(earth.rotation.x + dy / radiusY, -1.8, .55)
    velocity = THREE.MathUtils.clamp(yaw * 1000 / Math.max(8, e.timeStamp - drag.time), -2, 2)
    drag.distance += Math.abs(dx) + Math.abs(dy)
    drag.x = e.clientX
    drag.y = e.clientY
    drag.time = e.timeStamp
  }
  function leave() {
    if (!drag) pointer.set(-10, -10)
  }
  function up(e: PointerEvent) {
    if (!drag || drag.id !== e.pointerId) return
    if (e.type === 'pointerup' && drag.distance < 5) {
      origin.copy(locate(e))
      uniforms.tappedAt.value = uniforms.time.value
    }
    if (e.type !== 'pointerup' || e.timeStamp - drag.time > 90) velocity = 0
    drag = null
    if (e.pointerType !== 'mouse') leave()
  }

  let slowFrames = 0
  let input: AbortController | undefined
  let frame = 0
  let previous = 0
  function render(now: number) {
    frame = requestAnimationFrame(render)
    const interval = drag ? 1000 / 60 : 1000 / 30
    if (now - previous < interval - 1 || radiusY === 1) return
    const dt = Math.min(.06, (now - previous) / 1000)
    // 只有持续掉帧才降采样，避免短时卡顿造成画布反复重建。
    slowFrames = dt > .047 ? slowFrames + 1 : 0
    if (slowFrames === 15 && resolution > .8) {
      slowFrames = 0
      resolution = Math.max(.8, canvas.width / Math.max(1, canvas.clientWidth) * .75)
      fitCanvas()
    }
    previous = now
    uniforms.time.value += dt
    if (!drag) {
      velocity = THREE.MathUtils.damp(velocity, SPIN, 5, dt)
      earth.rotation.y += velocity * dt
    }
    renderer.render(scene, camera)
    if (!canvas.hasAttribute('data-live')) canvas.dataset.live = ''
  }

  function stop() {
    cancelAnimationFrame(frame)
    frame = 0
    if (drag && canvas.hasPointerCapture(drag.id)) canvas.releasePointerCapture(drag.id)
    drag = null
    velocity = SPIN
    slowFrames = 0
    leave()
    input?.abort()
  }

  return {
    start() {
      if (frame) return
      input = new AbortController()
      const options = { signal: input.signal, passive: true }
      canvas.addEventListener('pointerdown', down, options)
      canvas.addEventListener('pointermove', move, options)
      canvas.addEventListener('pointerup', up, options)
      canvas.addEventListener('pointercancel', up, options)
      canvas.addEventListener('lostpointercapture', up, options)
      canvas.addEventListener('pointerleave', leave, options)
      previous = performance.now()
      frame = requestAnimationFrame(render)
    },
    stop,
    dispose() {
      stop()
      delete canvas.dataset.live
      resize.disconnect()
      land.dispose()
      earth.geometry.dispose()
      earth.material.dispose()
      lights.geometry.dispose()
      lights.material.dispose()
      renderer.dispose()
    },
  }
}
