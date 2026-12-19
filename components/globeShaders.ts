// 光照固定在相机一侧。陆地点阵以球体 UV 取样，随自转和拖动一起移动。
export const surfaceVertex = `
  varying vec2 mapUV;
  varying vec3 surface;
  void main() {
    mapUV = uv;
    surface = (modelMatrix * vec4(position, 1.)).xyz;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
  }
`

export const surfaceFragment = `
  uniform sampler2D land;
  uniform float rows;
  uniform vec2 pointer;
  varying vec2 mapUV;
  varying vec3 surface;

  void main() {
    vec3 n = normalize(surface);
    float horizon = max(n.z, 0.);
    float rim = exp(-7.4 * horizon);
    float sun = exp(-7. * n.x * n.x);
    float nearMouse = 1. - smoothstep(.0, .26, length(pointer - surface.xy));

    // 向两极逐行减少经度采样，避免亮点在极地挤成一团。
    float row = floor(mapUV.y * rows) + .5;
    float cols = max(1., floor(2. * rows * sin(3.14159265 * row / rows) + .5));
    vec2 grid = vec2(cols, rows);
    vec2 cell = mapUV * grid;
    float solid = texture2D(land, (floor(cell) + .5) / grid).r;
    float aa = clamp(length(fwidth(mapUV) * grid) * .45, .04, .34);
    float dots = 1. - smoothstep(.265 - aa, .265 + aa, length(fract(cell) - .5));
    float visible = smoothstep(.06, .32, horizon);

    vec3 sea = mix(vec3(.055,.027,.034), vec3(.185,.068,.063), pow(1. - horizon, 1.6));
    vec3 landColor = mix(vec3(.53,.087,.055), vec3(.89,.48,.34), 1. - horizon);
    vec3 color = sea + solid * (dots * (.21 + .42 * visible) + .024) * landColor;
    color += nearMouse * vec3(.18,.035,.013) * (1. + 2. * solid * dots);
    color += vec3(1.,.36,.25) * rim * (.33 + 1.12 * sun);
    color += vec3(1.,.83,.69) * exp(-50. * horizon * horizon) * (.35 + .95 * sun);
    gl_FragColor = vec4(color, 1.);
  }
`

// 所有航线、脉冲、微粒和触碰波纹共用一批顶点，逐帧只更新旋转和少量 uniform。
export const lightVertex = `
  attribute vec4 light;
  uniform float time, scale, tappedAt, lift;
  uniform vec2 pointer, origin;
  varying float intensity;

  void main() {
    vec3 p = (modelMatrix * vec4(position, 1.)).xyz;
    float elapsed = time - tappedAt;
    float fade = max(0., 1. - elapsed / 1.45);
    float radius = .50 * (1. - fade * fade);
    float wave = fade * (1. - smoothstep(0., .10, abs(length(p.xy - origin) - radius)));
    float hover = 1. - smoothstep(0., .27, length(p.xy - pointer));
    float size = light.w;
    float phase = time * light.z - light.y;

    if (light.x < .5) {
      p *= 1.001 + light.w * lift;
      float t = fract(phase);
      float head = 1. - smoothstep(0., .016, min(t, 1. - t));
      float trail = 1. - smoothstep(0., .22, t);
      size = 4.5 + 4.3 * trail + 18. * head + 3. * hover + 4. * wave;
      intensity = .36 + .22 * trail + .42 * head + .25 * hover + .32 * wave;
    } else if (light.x < 1.5) {
      float pulse = .5 + .5 * sin(phase * 2.8);
      size *= .88 + .3 * pulse + .7 * hover + wave;
      intensity = .95 + .42 * pulse + hover + wave;
    } else if (light.x < 2.5) {
      p = position;
      p.y += .035 * sin(phase * .55);
      p.x += .02 * cos(phase * .35);
      p.xy += (pointer - p.xy) * .16 * (1. - smoothstep(0., .3, length(p.xy - pointer)));
      intensity = .5 + .32 * sin(phase * 1.7);
    } else {
      p = vec3(origin + position.xy * (radius + light.z * elapsed * .05), 1.3);
      intensity = fade * fade * (.55 + light.z);
      size *= fade + fade * fade;
    }
    gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
    gl_PointSize = max(1., size * scale);
  }
`

export const lightFragment = `
  varying float intensity;
  void main() {
    float r = length(gl_PointCoord - .5) * 2.;
    float core = 1. - smoothstep(.02, .30, r);
    float glow = pow(max(0., 1. - r), 2.);
    vec3 color = mix(vec3(1., .15, .07), vec3(1., .92, .76), core);
    gl_FragColor = vec4(color, clamp((.45 * glow + .78 * core) * intensity, 0., 1.));
  }
`
