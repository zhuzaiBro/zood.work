import * as THREE from 'three'

// 世界坐标以海报原尺寸为基准，航线起点和终点始终贴合地表。
const WIDTH = 1672
const HEIGHT = 941
const DISTANCE = 1200
const routes = [
  // 起点、两个贝塞尔控制点、终点、离地高度
  [213, 650, 313, 554, 442, 560, 525, 630, 24],
  [310, 686, 438, 554, 573, 543, 708, 597, 30],
  [798, 586, 921, 485, 1072, 526, 1189, 652, 32],
  [1158, 626, 1260, 532, 1421, 590, 1506, 736, 20],
  [477, 681, 595, 584, 723, 582, 867, 683, 180],
  [867, 683, 978, 580, 1111, 620, 1196, 720, 135],
  [1196, 720, 1116, 711, 1047, 733, 965, 794, 95],
  [965, 794, 953, 743, 929, 722, 867, 683, 65],
]

function buildLights() {
  const positions: number[] = []
  const attributes: number[] = []
  const point = (x: number, y: number, z = 0) =>
    new THREE.Vector3(x - WIDTH / 2, HEIGHT / 2 - y, z)
  function add(p: THREE.Vector3, kind: number, phase: number, speed: number, size: number) {
    positions.push(p.x, p.y, p.z)
    attributes.push(kind, phase, speed, size)
  }

  routes.forEach(([x, y, cx, cy, dx, dy, endX, endY, lift], i) => {
    const arc = new THREE.CubicBezierCurve3(
      point(x, y), point(cx, cy, lift), point(dx, dy, lift), point(endX, endY),
    )
    const steps = Math.ceil(arc.getLength() / 1.2)
    for (let j = 0; j <= steps; j++) {
      const t = j / steps
      add(arc.getPointAt(t), 0, t + i * 0.381, 0.18 + 0.025 * (i % 4), 1)
    }
    add(arc.v0, 1, i, 1, 34)
  })

  // 空中微粒分布在不同景深，避开标题和操作区。
  for (let i = 0; i < 480; i++) {
    const x = Math.random() * WIDTH
    const y = 90 + Math.random() * 694
    if (Math.abs(x - WIDTH / 2) < 415 && y < 550) continue
    add(point(x, y, Math.random() * 420 - 240), 2, i * 2.4, 0.4 + Math.random(), 2 + Math.random() * 3)
  }
  for (let i = 0; i < 220; i++) {
    const angle = i * Math.PI * 2 / 220
    add(new THREE.Vector3(Math.cos(angle), Math.sin(angle), 0), 3, angle, Math.random(), 4)
  }

  const geometry = new THREE.BufferGeometry()
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3))
  geometry.setAttribute('light', new THREE.Float32BufferAttribute(attributes, 4))
  return geometry
}

const vertexShader = `
  attribute vec4 light;
  uniform float time, scale, tappedAt;
  uniform vec2 pointer, origin;
  varying float intensity;

  void main() {
    vec3 p = position;
    float elapsed = time - tappedAt;
    float fade = max(0., 1. - elapsed / 1.6);
    float radius = 320. * (1. - fade * fade);
    float distanceToTap = length(p.xy - origin);
    float wave = fade * (1. - smoothstep(0., 55., abs(distanceToTap - radius)));
    float hover = 1. - smoothstep(0., 210., length(p.xy - pointer));
    float size = light.w;
    float phase = time * light.z - light.y;

    if (light.x < 0.5) {
      // 航线上同一束光的尾迹及亮点
      float t = fract(phase);
      float head = 1. - smoothstep(0., .019, min(t, 1. - t));
      float trail = 1. - smoothstep(0., .24, t);
      size = 3. + 4. * trail + 21. * head + 4. * hover + 6. * wave;
      intensity = .17 + .29 * trail + .48 * head + .31 * hover + .45 * wave;
    } else if (light.x < 1.5) {
      float pulse = .5 + .5 * sin(phase * 2.8);
      size *= .83 + .36 * pulse + hover + wave;
      intensity = .8 + .45 * pulse + hover + wave;
    } else if (light.x < 2.5) {
      p.y += 19. * sin(phase * .55);
      p.x += 12. * cos(phase * .35);
      p.xy += (pointer - p.xy) * hover * .17;
      size *= 1. + hover * 1.8 + wave * 2.;
      intensity = .44 + .33 * sin(phase * 1.7) + hover + wave;
    } else {
      p.xy = origin + p.xy * (radius + light.z * elapsed * 30.);
      intensity = fade * fade * (.55 + light.z);
      size *= fade + fade * fade;
    }

    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.);
    gl_PointSize = max(1., size * scale * 1200. / gl_Position.w);
  }
`

const fragmentShader = `
  varying float intensity;
  void main() {
    float r = length(gl_PointCoord - .5) * 2.;
    float core = 1. - smoothstep(.02, .30, r);
    float glow = pow(max(0., 1. - r), 2.);
    vec3 color = mix(vec3(1., .15, .07), vec3(1., .92, .76), core);
    gl_FragColor = vec4(color, clamp((.45 * glow + .78 * core) * intensity, 0., 1.));
  }
`

export function createGlobe(canvas: HTMLCanvasElement, hero: HTMLElement) {
  const context = canvas.getContext('webgl2', { alpha: true, powerPreference: 'low-power' })
  if (!context) return
  const renderer = new THREE.WebGLRenderer({ canvas, context, alpha: true })
  const scene = new THREE.Scene()
  const fov = 2 * Math.atan(HEIGHT / (2 * DISTANCE)) * 180 / Math.PI
  const camera = new THREE.PerspectiveCamera(fov, WIDTH / HEIGHT, 1, 2500)
  camera.position.z = DISTANCE

  const pointer = new THREE.Vector2(-3000, -3000)
  const origin = new THREE.Vector2()
  const uniforms = {
    time: { value: 0 }, scale: { value: 1 }, tappedAt: { value: -10 },
    pointer: { value: pointer }, origin: { value: origin },
  }
  const geometry = buildLights()
  const material = new THREE.ShaderMaterial({
    uniforms, vertexShader, fragmentShader, transparent: true,
    blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false,
  })
  scene.add(new THREE.Points(geometry, material))

  const resize = new ResizeObserver(() => {
    const { clientWidth: width, clientHeight: height } = canvas
    const ratio = Math.min(window.devicePixelRatio, 1.5, 2400 / width)
    renderer.setSize(width * ratio, height * ratio, false)
    uniforms.scale.value = Math.max(.72, width / WIDTH) * ratio
  })
  resize.observe(canvas)

  function locate(event: MouseEvent, target: THREE.Vector2) {
    const rect = canvas.getBoundingClientRect()
    target.set(
      ((event.clientX - rect.left) / rect.width - .5) * WIDTH,
      (.5 - (event.clientY - rect.top) / rect.height) * HEIGHT,
    )
  }
  const tilt = new THREE.Vector2()
  function move(event: PointerEvent) {
    if (event.pointerType === 'touch') return
    locate(event, pointer)
    tilt.copy(pointer).multiplyScalar(.085)
  }
  function leave() {
    pointer.set(-3000, -3000)
    tilt.set(0, 0)
  }
  function tap(event: MouseEvent) {
    if (event.target instanceof Element && event.target.closest('a,button')) return
    locate(event, origin)
    uniforms.tappedAt.value = uniforms.time.value
  }

  let frame = 0
  let previous = 0
  const interval = window.matchMedia('(pointer: coarse)').matches ? 1000 / 30 : 1000 / 60
  function render(now: number) {
    frame = requestAnimationFrame(render)
    if (now - previous < interval - 1) return
    const dt = Math.min(.05, (now - previous) / 1000)
    previous = now
    uniforms.time.value += dt
    // 移动相机并补偿地表的投影偏移，只有空中的光束和粒子产生视差。
    camera.position.x = THREE.MathUtils.damp(camera.position.x, tilt.x, 5, dt)
    camera.position.y = THREE.MathUtils.damp(camera.position.y, tilt.y, 5, dt)
    camera.setViewOffset(WIDTH, HEIGHT, -camera.position.x, camera.position.y, WIDTH, HEIGHT)
    renderer.render(scene, camera)
  }

  function stop() {
    cancelAnimationFrame(frame)
    frame = 0
    hero.removeEventListener('pointermove', move)
    hero.removeEventListener('pointerleave', leave)
    hero.removeEventListener('click', tap)
    leave()
  }

  return {
    start() {
      if (frame) return
      previous = performance.now()
      hero.addEventListener('pointermove', move)
      hero.addEventListener('pointerleave', leave)
      hero.addEventListener('click', tap)
      frame = requestAnimationFrame(render)
    },
    stop,
    dispose() {
      stop()
      resize.disconnect()
      geometry.dispose()
      material.dispose()
      renderer.dispose()
    },
  }
}
