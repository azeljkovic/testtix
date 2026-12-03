import { useMemo } from 'react';

import { ticketQrSvg } from './qr.js';

/**
 * A ticket's QR code (`ticketQrSvg()`), an image named "QR code: <place>". It stays black on white
 * in the dark theme too (`black` and `#fff` aren't in the dark palette), so scanners read it.
 */
export function TicketQr({ code, place }: { code: string; place: string }) {
  const { size, path } = useMemo(() => ticketQrSvg(code), [code]);
  const viewBox = `0 0 ${size.toString()} ${size.toString()}`;
  return (
    <svg
      role="img"
      aria-label={`QR code: ${place}`}
      viewBox={viewBox}
      shapeRendering="crispEdges"
      className="size-32 shrink-0"
    >
      <rect width={size} height={size} className="fill-[#fff]" />
      <path d={path} className="fill-black" />
    </svg>
  );
}
