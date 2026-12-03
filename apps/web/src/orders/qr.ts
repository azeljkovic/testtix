import { create } from 'qrcode';

/** The quiet zone around a QR code, in modules: the standard 4, as on the PDF ticket. */
export const QR_MARGIN = 4;

/** A QR code as SVG geometry: the side of the square in modules (quiet zone included) and a path of its dark modules. */
export interface QrSvg {
  size: number;
  path: string;
}

/**
 * The QR code of a ticket code, as on the PDF ticket and in the e-ticket email: it encodes the code
 * and nothing else, with error correction level M. Each row's dark modules are joined into runs, so
 * the path stays short.
 */
export function ticketQrSvg(code: string): QrSvg {
  const { modules } = create(code, { errorCorrectionLevel: 'M' });
  const runs: string[] = [];
  for (let row = 0; row < modules.size; row++) {
    let col = 0;
    while (col < modules.size) {
      if (!modules.get(row, col)) {
        col++;
        continue;
      }
      const start = col;
      while (col < modules.size && modules.get(row, col)) col++;
      const length = (col - start).toString();
      runs.push(
        `M${(start + QR_MARGIN).toString()} ${(row + QR_MARGIN).toString()}h${length}v1h-${length}z`,
      );
    }
  }
  return { size: modules.size + 2 * QR_MARGIN, path: runs.join('') };
}
