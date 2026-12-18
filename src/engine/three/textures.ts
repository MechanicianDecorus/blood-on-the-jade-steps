/**
 * @module engine/three/textures
 * RasterImage → THREE.DataTexture with the HD-2D sampling rules (docs/02 §1):
 * NearestFilter both ways, no mipmaps, sRGB for colour and linear for data
 * maps (normals, roughness). Rows are flipped, since DataTexture rows run
 * bottom-up. Textures are cached by key for the life of the page.
 */
import * as THREE from 'three';
import type { RasterImage } from '../sprites/pixelArt.ts';

const cache = new Map<string, THREE.DataTexture>();

export function toTexture(img: RasterImage, colour: boolean, wrap = false): THREE.DataTexture {
  const flipped = new Uint8Array(img.data.length);
  const row = img.width * 4;
  for (let y = 0; y < img.height; y++) flipped.set(img.data.subarray(y * row, (y + 1) * row), (img.height - 1 - y) * row);
  const tex = new THREE.DataTexture(flipped, img.width, img.height, THREE.RGBAFormat);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.generateMipmaps = false;
  tex.colorSpace = colour ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  if (wrap) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
  }
  tex.needsUpdate = true;
  return tex;
}

/** Cached `toTexture`: the first call for a key builds, later calls share. */
export function texture(key: string, colour: boolean, make: () => RasterImage, wrap = false): THREE.DataTexture {
  let hit = cache.get(key);
  if (!hit) {
    hit = toTexture(make(), colour, wrap);
    cache.set(key, hit);
  }
  return hit;
}
