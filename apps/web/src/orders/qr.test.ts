import jsQR from 'jsqr';
import { describe, expect, it } from 'vitest';

import { QR_MARGIN, type QrSvg, ticketQrSvg } from './qr.js';

const SCALE = 4;

/** Draws the path's runs ("M<x> <y>h<n>v1h-<n>z") as RGBA pixels, `SCALE` pixels per module. */
function rasterize({ size, path }: QrSvg): { data: Uint8ClampedArray; width: number } {
  const width = size * SCALE;
  const data = new Uint8ClampedArray(width * width * 4).fill(255);
  for (const [, x, y, length] of path.matchAll(/M(\d+) (\d+)h(\d+)v1h-\3z/g)) {
    for (let col = Number(x); col < Number(x) + Number(length); col++) {
      for (let dy = 0; dy < SCALE; dy++) {
        for (let dx = 0; dx < SCALE; dx++) {
          const offset = ((Number(y) * SCALE + dy) * width + col * SCALE + dx) * 4;
          data.fill(0, offset, offset + 3);
        }
      }
    }
  }
  return { data, width };
}

describe('ticketQrSvg', () => {
  const code = 'kq2b7w3m9paXz_-04Lr8Tq';

  it('encodes the ticket code and nothing else', () => {
    const { data, width } = rasterize(ticketQrSvg(code));
    expect(jsQR(data, width, width)?.data).toBe(code);
  });

  it('is the 25-module code of a 22-character ticket code, inside a 4-module quiet zone', () => {
    const qr = ticketQrSvg(code);
    expect(qr.size).toBe(25 + 2 * QR_MARGIN);
    // The top-left finder pattern starts right inside the quiet zone, as a run of 7.
    expect(qr.path.startsWith(`M${QR_MARGIN.toString()} ${QR_MARGIN.toString()}h7v1h-7z`)).toBe(
      true,
    );
  });
});
