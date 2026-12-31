import { encode } from 'uqr';

/** Drawn as one SVG path at a fixed pixel size, always dark on white so cameras can read it. */
export function Qr({ value, label, size = 232 }: { value: string; label: string; size?: number }) {
  const { data, size: modules } = encode(value, { ecc: 'M', border: 4 });
  const path = data.flatMap((row, y) => row.flatMap((dark, x) => (dark ? [`M${x} ${y}h1v1h-1z`] : []))).join('');
  return (
    <svg role="img" aria-label={label} width={size} height={size} viewBox={`0 0 ${modules} ${modules}`} shapeRendering="crispEdges" className="block rounded-control">
      <rect width={modules} height={modules} fill="#fff" />
      <path d={path} fill="#0d0f1a" />
    </svg>
  );
}
