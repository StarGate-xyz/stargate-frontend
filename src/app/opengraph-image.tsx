import { ImageResponse } from 'next/og';

export const alt = 'Stargate: don’t start until it’s green';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

export default function Image() {
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', background: '#0d0f1a', color: '#eceef6', padding: 80 }}>
        <div style={{ display: 'flex', alignItems: 'center', fontSize: 40, fontWeight: 700 }}>
          <svg width="64" height="64" viewBox="0 0 32 32">
            <path d="M8 27V15a8 8 0 0 1 16 0v12" fill="none" stroke="#6c5ce7" strokeWidth="3.5" strokeLinecap="round" />
            <path d="M3 21h26" stroke="#00cec9" strokeWidth="3" strokeLinecap="round" />
          </svg>
          <span style={{ marginLeft: 20 }}>Stargate</span>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', fontSize: 84, fontWeight: 700, lineHeight: 1.1, letterSpacing: -2 }}>
          <span>Don’t start</span>
          <span style={{ color: '#55dfdb' }}>until it’s green.</span>
        </div>
        <div style={{ display: 'flex', fontSize: 32, color: '#a5abc2' }}>Your client locks the price first. On Stellar testnet today.</div>
      </div>
    ),
    size,
  );
}
