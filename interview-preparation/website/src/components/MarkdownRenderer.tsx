import { isValidElement, useState, type ReactNode } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import rehypeHighlight from 'rehype-highlight';
import { Check, Copy } from 'lucide-react';

interface MarkdownRendererProps {
  content: string;
}

function extractText(node: ReactNode): string {
  if (typeof node === 'string' || typeof node === 'number') {
    return String(node);
  }
  if (Array.isArray(node)) {
    return node.map(extractText).join('');
  }
  if (isValidElement<{ children?: ReactNode }>(node)) {
    return extractText(node.props.children);
  }
  return '';
}

function CodeBlock({
  children,
  language,
}: {
  children: ReactNode;
  language: string;
}) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    const text = extractText(children).replace(/\n$/, '');
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Fallback ignored if clipboard permission is unavailable
    }
  };

  return (
    <div className="group relative my-4 overflow-hidden rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/90 shadow-xs">
      <div className="flex items-center justify-between border-b border-slate-200/80 dark:border-slate-800/80 bg-slate-100/70 dark:bg-slate-900 px-3.5 py-1.5">
        <span className="text-[11px] font-mono font-medium uppercase tracking-wider text-slate-500 dark:text-slate-400">
          {language || 'text'}
        </span>
        <button
          type="button"
          onClick={handleCopy}
          className="inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-[11px] font-medium text-slate-500 hover:bg-slate-200/70 hover:text-slate-800 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-200 transition-colors"
          aria-label="Copy code snippet"
        >
          {copied ? (
            <>
              <Check className="h-3 w-3 text-emerald-500" />
              <span className="text-emerald-600 dark:text-emerald-400">Copied</span>
            </>
          ) : (
            <>
              <Copy className="h-3 w-3" />
              <span>Copy</span>
            </>
          )}
        </button>
      </div>
      <pre className="overflow-x-auto p-4 text-[13px] leading-relaxed">
        {children}
      </pre>
    </div>
  );
}

export function MarkdownRenderer({ content }: MarkdownRendererProps) {
  return (
    <div className="markdown-body text-[15px] leading-7 text-slate-700 dark:text-slate-300">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        rehypePlugins={[[rehypeHighlight, { ignoreMissing: true }]]}
        components={{
          p: ({ children }) => {
            const raw = extractText(children).trim();
            const isSectionLabel =
              raw === 'Core Concept' ||
              raw === 'Example' ||
              raw === 'Interview Angle' ||
              raw === 'Common Pitfall';

            if (isSectionLabel) {
              return (
                <div className="mt-5 mb-2 flex items-center gap-2">
                  <span className="text-xs font-semibold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                    {children}
                  </span>
                  <div className="h-px flex-1 bg-slate-200/80 dark:bg-slate-800/80" />
                </div>
              );
            }
            return <p className="my-3 leading-7">{children}</p>;
          },
          ul: ({ children }) => (
            <ul className="my-2.5 ml-5 list-disc space-y-2 marker:text-indigo-500/70">
              {children}
            </ul>
          ),
          ol: ({ children }) => (
            <ol className="my-2.5 ml-5 list-decimal space-y-2 marker:text-indigo-500/80">
              {children}
            </ol>
          ),
          li: ({ children }) => <li className="pl-1 leading-7">{children}</li>,
          strong: ({ children }) => (
            <strong className="font-semibold text-slate-900 dark:text-slate-100">
              {children}
            </strong>
          ),
          a: ({ href, children }) => (
            <a
              href={href}
              target="_blank"
              rel="noreferrer"
              className="font-medium text-indigo-600 dark:text-indigo-400 underline decoration-indigo-500/30 underline-offset-4 hover:decoration-indigo-500"
            >
              {children}
            </a>
          ),
          blockquote: ({ children }) => (
            <blockquote className="my-4 border-l-2 border-indigo-500/60 bg-indigo-50/50 dark:bg-indigo-500/5 pl-4 pr-3 py-2 rounded-r-lg text-slate-700 dark:text-slate-300">
              {children}
            </blockquote>
          ),
          table: ({ children }) => (
            <div className="my-4 overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
              <table className="w-full border-collapse text-left text-sm">
                {children}
              </table>
            </div>
          ),
          thead: ({ children }) => (
            <thead className="bg-slate-100/80 dark:bg-slate-900 text-xs font-semibold uppercase tracking-wider text-slate-600 dark:text-slate-300">
              {children}
            </thead>
          ),
          th: ({ children }) => (
            <th className="border-b border-slate-200 dark:border-slate-800 px-3.5 py-2.5">
              {children}
            </th>
          ),
          td: ({ children }) => (
            <td className="border-b border-slate-200/70 dark:border-slate-800/70 px-3.5 py-2.5">
              {children}
            </td>
          ),
          code: ({ className, children, ...props }) => {
            const isBlock = Boolean(className && className.includes('language-'));
            if (isBlock) {
              return (
                <code className={className} {...props}>
                  {children}
                </code>
              );
            }
            return (
              <code
                className="rounded-md bg-slate-100 dark:bg-slate-800/90 px-1.5 py-0.5 text-[13px] font-mono text-indigo-700 dark:text-indigo-300 border border-slate-200/60 dark:border-slate-700/60"
                {...props}
              >
                {children}
              </code>
            );
          },
          pre: ({ children }) => {
            let language = '';
            if (isValidElement<{ className?: string }>(children)) {
              const cls = children.props.className || '';
              const match = cls.match(/language-([\w-]+)/);
              if (match) language = match[1];
            }
            return <CodeBlock language={language}>{children}</CodeBlock>;
          },
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  );
}
