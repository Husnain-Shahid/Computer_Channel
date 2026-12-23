export const LAPTOP_SCREEN_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

export const LAPTOP_SCREEN_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform float uPowerOn;
  uniform float uIntensity;
  uniform vec3 uPrimaryColor;
  uniform vec3 uAccentColor;
  uniform sampler2D uWallpaperTex;
  varying vec2 vUv;

  void main() {
    vec2 uv = vUv;

    // Gentle organic illumination envelope (smooth glass wake)
    float powerMask = smoothstep(0.0, 0.35, uPowerOn);

    // Serene layered silk & floral bloom curves (no pixelated noise or cyber scanlines)
    vec2 p = uv - 0.5;
    float breathe = sin(uTime * 0.32) * 0.04;
    float petalA = sin(p.x * 4.2 + p.y * 3.1 + uTime * 0.22 + breathe) * 0.5 + 0.5;
    float petalB = cos(p.x * 2.8 - p.y * 4.6 - uTime * 0.18) * 0.5 + 0.5;
    float blossom = smoothstep(0.18, 0.88, petalA * 0.58 + petalB * 0.42);

    vec3 silkNavy = vec3(0.035, 0.095, 0.22);
    vec3 silkCobalt = mix(vec3(0.12, 0.34, 0.72), uPrimaryColor, 0.45);
    vec3 petalMist = mix(vec3(0.84, 0.90, 0.98), uAccentColor, 0.22);

    vec3 wallpaper = mix(silkNavy, silkCobalt, blossom * 0.78);
    float centerBloom = exp(-dot(p * vec2(1.1, 1.45), p * vec2(1.1, 1.45)) * 3.2);
    wallpaper += petalMist * centerBloom * 0.34;
    float warmPetal = exp(-length(uv - vec2(0.72 + sin(uTime * 0.25) * 0.04, 0.48)) * 3.8);
    wallpaper += mix(vec3(0.96, 0.58, 0.36), uAccentColor, 0.4) * warmPetal * 0.22;

    // Subtle UI typography & Windows/HP Studio overlay
    vec4 texCol = texture2D(uWallpaperTex, uv);
    vec3 combined = mix(wallpaper, texCol.rgb, texCol.a * 0.95);

    // Natural anti-glare display glass sheen & soft edge falloff
    float diagReflection = smoothstep(0.45, 0.95, 1.0 - abs((uv.x * 0.65 + uv.y * 0.35) - 0.42));
    combined += vec3(0.88, 0.94, 1.0) * diagReflection * 0.035;

    float vig = 1.0 - 0.18 * dot(p, p) * 2.0;
    combined *= vig * mix(0.95, 1.18, clamp(uIntensity - 1.0, 0.0, 1.0));

    // Off-state deep sapphire optical glass reflection
    vec3 offGlass = vec3(0.018, 0.025, 0.042) + vec3(0.045, 0.065, 0.11) * (1.0 - uv.y) * 0.35;
    vec3 finalRgb = mix(offGlass, combined, powerMask);

    gl_FragColor = vec4(finalRgb, 1.0);
  }
`;

export const IMMERSION_BACKDROP_VERTEX = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = vec4(position.xy, 0.0, 1.0);
  }
`;

export const IMMERSION_BACKDROP_FRAGMENT = /* glsl */ `
  uniform float uTime;
  uniform float uScrollProgress;
  uniform float uReveal;
  uniform vec3 uPrimaryColor;
  uniform vec3 uAccentColor;
  varying vec2 vUv;

  void main() {
    vec2 uv = vUv;
    vec2 centered = uv - 0.5;
    float waveA = sin(centered.x * 3.5 + centered.y * 2.6 - uScrollProgress * 4.5 - uTime * 0.35) * 0.5 + 0.5;
    float waveB = cos(centered.x * 2.4 - centered.y * 3.8 + uScrollProgress * 3.2) * 0.5 + 0.5;

    vec3 bg = vec3(0.02, 0.07, 0.16);
    vec3 col = mix(bg, uPrimaryColor * 0.55, smoothstep(0.25, 0.95, waveA) * 0.48);
    col += uAccentColor * pow(waveB, 3.0) * 0.16;

    gl_FragColor = vec4(col, uReveal);
  }
`;
