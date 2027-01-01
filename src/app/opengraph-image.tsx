import { ImageResponse } from 'next/og';

export const alt = 'Stargate: don’t teach until it’s green';
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

export default function Image() {
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', background: '#14251d', color: '#f3f1e7', padding: 80 }}>
        <div style={{ display: 'flex', alignItems: 'center', fontSize: 40, fontWeight: 700 }}>
          <svg width="64" height="64" viewBox="0 0 32 32">
            <path d="M8 16v6c0 2.6 3.6 4.5 8 4.5s8-1.9 8-4.5v-6" fill="none" stroke="#f3f1e7" strokeWidth="3" strokeLinecap="round" />
            <path d="M16 4 30 11 16 18 2 11Z" fill="#f3f1e7" />
            <path d="M28.5 11.5V20" stroke="#4cd07d" strokeWidth="2" />
            <circle cx="28.5" cy="22.5" r="3" fill="#4cd07d" />
          </svg>
          <span style={{ marginLeft: 20 }}>Stargate</span>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', fontSize: 84, fontWeight: 700, lineHeight: 1.1, letterSpacing: -2 }}>
          <span>Don’t teach</span>
          <span style={{ color: '#4cd07d' }}>until it’s green.</span>
        </div>
        <div style={{ display: 'flex', fontSize: 32, color: '#b9c7bd' }}>For tutors. Your student locks the fee before the first lesson.</div>
      </div>
    ),
    size,
  );
}
