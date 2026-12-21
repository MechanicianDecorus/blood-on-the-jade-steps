/**
 * @module engine/postfx/FeelOverlay
 * The post stack's last effect (docs/02 §5 row 9, docs/08 M8): one custom
 * pass that draws
 *
 * - the setback overlay: a chromatic split growing toward the screen's edges
 *   and faint ink veins creeping in from them (contour lines of a warped value
 *   noise, so no texture; they only darken), from Qi Deviation 2 or Heart
 *   Demon 3;
 * - the Breakthrough Flourish: a radial bloom burst and three jade Qi rings.
 *
 * It samples its input at offset UVs (the split), so it is a convolution
 * effect, and `PostFX` gives it an EffectPass of its own (merged into the
 * grade's pass, its input would be the ungraded frame). It stays mounted;
 * `PostFX` switches its pass off while there is nothing to draw (the shader
 * also returns its input untouched then). Uniforms are written every frame by
 * `PostFX` from `feel/flourish.ts`.
 */
import { BlendFunction, Effect, EffectAttribute } from 'postprocessing';
import { Uniform, Vector3 } from 'three';

const fragment = /* glsl */ `
uniform float uSplit;
uniform float uVeins;
uniform float uBurst;
uniform vec3 uRingP;
uniform vec3 uRingA;
uniform float uSeed;

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}

// Ink veins: thin contour lines of a domain-warped value noise (where it
// crosses one half), finer octaves fainter, like ink seeping along fibres.
float veins(vec2 p) {
  p += 0.6 * vec2(vnoise(p * 0.7), vnoise(p * 0.7 + 5.2));
  float v = 0.0;
  float a = 1.0;
  for (int i = 0; i < 3; i++) {
    v += a * (1.0 - smoothstep(0.0, 0.03, abs(vnoise(p) - 0.5)));
    p = p * 2.1 + vec2(17.1, 9.2);
    a *= 0.5;
  }
  return min(v, 1.0);
}

void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
  if (uSplit + uVeins + uBurst + uRingA.x + uRingA.y + uRingA.z <= 0.0001) {
    outputColor = inputColor;
    return;
  }
  vec2 d = uv - 0.5;
  d.x *= aspect;
  float r = length(d);
  float edge = smoothstep(0.25, 0.85, r);
  vec3 c = inputColor.rgb;

  if (uSplit > 0.0) {
    vec2 off = (uv - 0.5) * edge * uSplit * 0.013;
    c.r = texture2D(inputBuffer, uv + off).r;
    c.b = texture2D(inputBuffer, uv - off).b;
  }

  if (uVeins > 0.0) {
    vec2 p = vec2(d.x, d.y) * 4.0 + uSeed;
    float ink = veins(p) * smoothstep(0.3, 0.85, r) * uVeins;
    // Ink only ever darkens (a dark plum stain), so a black void stays black.
    c = mix(c, c * vec3(0.16, 0.07, 0.1), clamp(ink * 0.85, 0.0, 0.8));
    // The edges darken a little with the veins, like a page soaking.
    c *= 1.0 - edge * uVeins * 0.18;
  }

  if (uBurst > 0.0) {
    float glow = exp(-r * r * 7.0);
    c += uBurst * glow * vec3(1.0, 0.93, 0.78) * 0.85;
  }

  vec3 jade = vec3(0.55, 0.95, 0.78);
  for (int i = 0; i < 3; i++) {
    float a = i == 0 ? uRingA.x : i == 1 ? uRingA.y : uRingA.z;
    float p = i == 0 ? uRingP.x : i == 1 ? uRingP.y : uRingP.z;
    if (a <= 0.0) continue;
    float radius = 0.05 + p * 0.95;
    float w = 0.012 + 0.03 * p;
    float ring = exp(-pow((r - radius) / w, 2.0));
    c += jade * ring * a * 0.6;
  }

  outputColor = vec4(c, inputColor.a);
}
`;

export class FeelOverlayEffect extends Effect {
  constructor() {
    super('FeelOverlayEffect', fragment, {
      blendFunction: BlendFunction.SRC,
      attributes: EffectAttribute.CONVOLUTION,
      uniforms: new Map<string, Uniform>([
        ['uSplit', new Uniform(0)],
        ['uVeins', new Uniform(0)],
        ['uBurst', new Uniform(0)],
        ['uRingP', new Uniform(new Vector3())],
        ['uRingA', new Uniform(new Vector3())],
        ['uSeed', new Uniform(3.7)],
      ]),
    });
  }

  set(values: {
    readonly split: number;
    readonly veins: number;
    readonly burst: number;
    readonly rings: readonly { readonly progress: number; readonly alpha: number }[];
  }): void {
    const u = this.uniforms;
    (u.get('uSplit') as Uniform<number>).value = values.split;
    (u.get('uVeins') as Uniform<number>).value = values.veins;
    (u.get('uBurst') as Uniform<number>).value = values.burst;
    const [a, b, c] = values.rings;
    (u.get('uRingP') as Uniform<Vector3>).value.set(a?.progress ?? 0, b?.progress ?? 0, c?.progress ?? 0);
    (u.get('uRingA') as Uniform<Vector3>).value.set(a?.alpha ?? 0, b?.alpha ?? 0, c?.alpha ?? 0);
  }
}
