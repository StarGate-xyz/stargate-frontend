export const shorten = (value: string, lead = 6, tail = 6): string =>
  value.length <= lead + tail + 1 ? value : `${value.slice(0, lead)}…${value.slice(value.length - tail)}`;

const dateTime = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
export const formatDate = (iso: string): string => {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? iso : dateTime.format(date);
};

/** "4:09", "1:02:09" or "2 days 3 h" until the given number of milliseconds runs out. */
export function formatRemaining(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const days = Math.floor(total / 86_400);
  const hours = Math.floor((total % 86_400) / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = String(total % 60).padStart(2, '0');
  if (days) return `${days} ${days === 1 ? 'day' : 'days'} ${hours} h`;
  if (hours) return `${hours}:${String(minutes).padStart(2, '0')}:${seconds}`;
  return `${minutes}:${seconds}`;
}

export const explorerTx = (hash: string, network: 'testnet' | 'public' = 'testnet'): string =>
  `https://stellar.expert/explorer/${network}/tx/${encodeURIComponent(hash)}`;
export const explorerContract = (id: string, network: 'testnet' | 'public' = 'testnet'): string =>
  `https://stellar.expert/explorer/${network}/contract/${encodeURIComponent(id)}`;
export const explorerAccount = (address: string, network: 'testnet' | 'public' = 'testnet'): string =>
  `https://stellar.expert/explorer/${network}/account/${encodeURIComponent(address)}`;
