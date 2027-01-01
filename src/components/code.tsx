import { CopyButton } from './ui';

export function Code({ children, label }: { children: string; label: string }) {
  return (
    <figure className="overflow-hidden rounded-card border border-line bg-code text-[#f3f1e7]">
      <figcaption className="flex items-center justify-between gap-4 border-b border-[#2a2f45] py-1 pl-4 pr-1 text-sm text-[#a5abc2]">
        {label}
        <CopyButton value={children} variant="quiet" className="text-sm text-[#c4bdfb]! hover:bg-[#231f45]!" />
      </figcaption>
      <pre tabIndex={0} aria-label={label} className="overflow-x-auto p-4 font-mono text-[13px] leading-6"><code>{children}</code></pre>
    </figure>
  );
}
