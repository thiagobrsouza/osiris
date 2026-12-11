import ReactMarkdown, { defaultUrlTransform, type Components } from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { cn } from '@/lib/cn';

/**
 * Markdown exibido com segurança (H26): HTML bruto é descartado (`skipHtml`) e links
 * só aceitam http(s), mailto e âncoras — `javascript:` e afins viram links vazios.
 */
const SAFE_URL = /^(https?:|mailto:|#|\/)/i;

function safeUrl(url: string): string {
  const transformed = defaultUrlTransform(url);
  return SAFE_URL.test(transformed) ? transformed : '';
}

const components: Components = {
  h1: (p) => (
    <h2 className="mt-6 font-headline text-headline-md text-on-surface first:mt-0" {...p} />
  ),
  h2: (p) => <h3 className="mt-5 font-headline text-title-lg text-on-surface first:mt-0" {...p} />,
  h3: (p) => <h4 className="mt-4 font-headline text-title-md text-on-surface first:mt-0" {...p} />,
  h4: (p) => <h5 className="mt-4 text-label-lg text-on-surface first:mt-0" {...p} />,
  p: (p) => <p className="my-3 first:mt-0 last:mb-0" {...p} />,
  ul: (p) => <ul className="my-3 list-disc pl-6" {...p} />,
  ol: (p) => <ol className="my-3 list-decimal pl-6" {...p} />,
  li: (p) => <li className="my-1" {...p} />,
  a: ({ href, ...p }) =>
    href ? (
      <a
        href={href}
        className="text-primary underline underline-offset-2"
        target={href.startsWith('#') || href.startsWith('/') ? undefined : '_blank'}
        rel="noopener noreferrer"
        {...p}
      />
    ) : (
      <span {...p} />
    ),
  blockquote: (p) => (
    <blockquote
      className="my-3 border-l-4 border-outline-variant pl-4 text-on-surface-variant"
      {...p}
    />
  ),
  code: ({ className, ...p }) => (
    <code
      className={cn(
        'rounded-sm bg-surface-container px-1 font-mono text-mono-sm',
        className?.startsWith('language-') && 'block bg-transparent px-0',
      )}
      {...p}
    />
  ),
  pre: (p) => (
    <pre
      className="my-3 overflow-x-auto rounded-control bg-surface-container p-3 font-mono text-mono-sm"
      {...p}
    />
  ),
  table: (p) => (
    <div className="my-3 overflow-x-auto">
      <table className="w-full border-collapse text-body-md" {...p} />
    </div>
  ),
  th: (p) => (
    <th className="border border-outline-variant px-3 py-1.5 text-left font-semibold" {...p} />
  ),
  td: (p) => <td className="border border-outline-variant px-3 py-1.5" {...p} />,
  hr: () => <hr className="my-6 border-outline-variant" />,
  img: ({ alt }) => <span className="text-on-surface-variant">[{alt || 'imagem'}]</span>,
};

export function Markdown({ children, className }: { children: string; className?: string }) {
  return (
    <div className={cn('text-body-md break-words text-on-surface', className)}>
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        skipHtml
        urlTransform={safeUrl}
        components={components}
      >
        {children}
      </ReactMarkdown>
    </div>
  );
}
