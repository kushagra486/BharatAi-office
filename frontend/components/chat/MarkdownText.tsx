import ReactMarkdown from 'react-markdown';

/** Nova's replies are Markdown; styled here directly (no typography plugin in this project). */
export function MarkdownText({ children }: { children: string }) {
  return (
    <ReactMarkdown
      components={{
        p: ({ children }) => <p className="mb-2 leading-relaxed last:mb-0">{children}</p>,
        ul: ({ children }) => <ul className="mb-2 list-disc space-y-1 pl-5 last:mb-0">{children}</ul>,
        ol: ({ children }) => <ol className="mb-2 list-decimal space-y-1 pl-5 last:mb-0">{children}</ol>,
        strong: ({ children }) => <strong className="font-semibold text-ink">{children}</strong>,
        a: ({ children, href }) => (
          <a href={href} target="_blank" rel="noopener noreferrer" className="text-violet underline underline-offset-2">
            {children}
          </a>
        ),
        code: ({ children }) => <code className="rounded bg-void px-1.5 py-0.5 font-mono text-[12px] text-cyan">{children}</code>,
        pre: ({ children }) => <pre className="mb-2 overflow-x-auto rounded-xl bg-void p-3 font-mono text-[12px]">{children}</pre>,
      }}
    >
      {children}
    </ReactMarkdown>
  );
}
