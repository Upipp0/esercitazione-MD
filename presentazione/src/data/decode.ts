/**
 * Zero-fetch Base64 decoders for the baked binary buffers (safe on file://).
 */
import type { SurfaceEntry } from './types';

function base64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const n = bin.length;
  const bytes = new Uint8Array(n);
  for (let i = 0; i < n; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

/** Little-endian Int16 values multiplied by `scale`. */
export function decodeInt16Base64(b64: string, scale = 0.01): Float32Array {
  const bytes = base64ToBytes(b64);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const n = bytes.byteLength >> 1;
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) out[i] = view.getInt16(i * 2, true) * scale;
  return out;
}

/** Little-endian Uint16 values. */
export function decodeUint16Base64(b64: string): Uint16Array {
  const bytes = base64ToBytes(b64);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const n = bytes.byteLength >> 1;
  const out = new Uint16Array(n);
  for (let i = 0; i < n; i++) out[i] = view.getUint16(i * 2, true);
  return out;
}

/** Vertex positions (Å) and triangle indices of a baked surface. */
export function decodeSurface(entry: SurfaceEntry): { positions: Float32Array; indices: Uint16Array } {
  const positions = decodeInt16Base64(entry.vB64, entry.scale);
  const indices = decodeUint16Base64(entry.iB64);
  if (positions.length !== entry.nVerts * 3 || indices.length !== entry.nTris * 3) {
    throw new Error(
      `surface size mismatch: ${positions.length / 3}/${entry.nVerts} verts, ` +
        `${indices.length / 3}/${entry.nTris} tris`,
    );
  }
  return { positions, indices };
}

/** Zero-copy view on frame `frameIndex` of a flat (nFrames, nAtoms, 3) coordinate buffer. */
export function decodeTrajFrame(allCoords: Float32Array, frameIndex: number, nAtoms: number): Float32Array {
  const stride = nAtoms * 3;
  const start = frameIndex * stride;
  if (frameIndex < 0 || start + stride > allCoords.length) {
    throw new RangeError(`frame ${frameIndex} out of range`);
  }
  return allCoords.subarray(start, start + stride);
}
