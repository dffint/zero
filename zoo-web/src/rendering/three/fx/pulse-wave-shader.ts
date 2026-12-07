// src/rendering/three/fx/pulse-wave-shader.ts

import * as THREE from "three";

export interface PulseWaveOptions {
  pulseColor?: number;
  baseColor?: number;
  speed?: number;
}

export function createPulseWaveMaterial(options: PulseWaveOptions = {}): THREE.ShaderMaterial {
  const pulseColor = new THREE.Color(options.pulseColor ?? 0x38bdf8);
  const baseColor = new THREE.Color(options.baseColor ?? 0x0f172a);
  const speed = options.speed ?? 4.0;

  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uPulseColor: { value: pulseColor },
      uBaseColor: { value: baseColor },
      uPulseSpeed: { value: speed }
    },
    vertexShader: `
      varying vec2 vUv;
      varying vec3 vNormal;
      void main() {
        vUv = uv;
        vNormal = normalize(normalMatrix * normal);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform vec3 uPulseColor;
      uniform vec3 uBaseColor;
      uniform float uPulseSpeed;
      varying vec2 vUv;

      void main() {
        float wave = sin((vUv.x * 20.0) - (uTime * uPulseSpeed));
        float intensity = smoothstep(0.6, 1.0, wave);
        vec3 col = mix(uBaseColor, uPulseColor, intensity);
        float alpha = mix(0.4, 0.95, intensity);
        gl_FragColor = vec4(col, alpha);
      }
    `,
    transparent: true,
    side: THREE.DoubleSide
  });
}
