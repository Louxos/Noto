import { memo, useCallback, useEffect, useMemo, useRef, useState, isValidElement, type MouseEvent, type ReactNode } from 'react';
import ReactMarkdown from 'react-markdown';
import rehypeHighlight from 'rehype-highlight';
import remarkGfm from 'remark-gfm';
import type { OpenDocument } from '../types';
import { createHeadingSlugger, resolveAnchorTarget } from '../lib/markdownAnchors';

function flattenText(value: ReactNode): string {
  if (typeof value === 'string' || typeof value === 'number') return String(value);
  if (Array.isArray(value)) return value.map(flattenText).join('');
  if (isValidElement<{ children?: ReactNode }>(value)) return flattenText(value.props.children);
  return '';
}

interface TocHeading {
  id: string;
  level: number;
  text: string;
}

function extractTocHeadings(source: string): TocHeading[] {
  const slugger = createHeadingSlugger();
  const headings: TocHeading[] = [];
  let inFence = false;
  for (const rawLine of source.replaceAll('\r\n', '\n').split('\n')) {
    if (/^\s*```/.test(rawLine) || /^\s*~~~/.test(rawLine)) {
      inFence = !inFence;
      continue;
    }
    if (inFence) continue;
    const match = /^\s*(#{1,4})\s+(.+?)\s*#*$/u.exec(rawLine);
    if (!match) continue;
    const cleanText = match[2]
      .replace(/!\[([^\]]*)\]\([^)]*\)/gu, '$1')
      .replace(/\[([^\]]+)\]\([^)]*\)/gu, '$1')
      .replace(/[*_`~]/gu, '')
      .trim();
    if (!cleanText) continue;
    headings.push({
      id: slugger(cleanText),
      level: match[1].length,
      text: cleanText,
    });
  }
  return headings;
}

function findLocalImage(source: string, current: OpenDocument | undefined, documents: OpenDocument[]): OpenDocument | undefined {
  if (!source || /^(?:[a-z]+:|\/\/|\/)/i.test(source)) return undefined;
  let relativePath: string;
  try { relativePath = decodeURIComponent(source.split(/[?#]/, 1)[0] ?? ''); }
  catch { return undefined; }
  relativePath = relativePath.replaceAll('\\', '/').replace(/^\.\//, '');
  if (!relativePath || relativePath.split('/').includes('..')) return undefined;
  const normalizedCurrentPath = current?.path.replaceAll('\\', '/') ?? '';
  const directory = normalizedCurrentPath.split('/').slice(0, -1).join('/');
  const expected = directory ? `${directory}/${relativePath}` : relativePath;
  return documents.find((item) => item.kind === 'image' && item.path.replaceAll('\\', '/') === expected)
    ?? (!directory ? documents.find((item) => item.kind === 'image' && item.name === relativePath.split('/').pop()) : undefined);
}

function MarkdownImage({ source, alt, current, documents }: { source: string; alt: string; current?: OpenDocument; documents: OpenDocument[] }) {
  const inlineSafe = /^(data:image\/(png|jpeg|gif|webp);base64,|blob:)/i.test(source);
  const localDocument = inlineSafe ? undefined : findLocalImage(source, current, documents);
  const canInline = localDocument && !['tif', 'tiff'].includes(localDocument.extension) && Boolean(localDocument.bytes);
  const key = `${source}:${localDocument?.id ?? ''}`;
  const [objectUrl, setObjectUrl] = useState<{ key: string; url: string }>();

  useEffect(() => {
    if (!canInline || !localDocument?.bytes) return;
    const buffer = localDocument.bytes.buffer.slice(localDocument.bytes.byteOffset, localDocument.bytes.byteOffset + localDocument.bytes.byteLength) as ArrayBuffer;
    const url = URL.createObjectURL(new Blob([buffer], { type: localDocument.mimeType }));
    setObjectUrl({ key, url });
    return () => URL.revokeObjectURL(url);
  }, [canInline, key, localDocument]);

  if (inlineSafe) return <img src={source} alt={alt} loading="lazy" />;
  if (!canInline) {
    const reason = /^(?:https?:|\/\/)/i.test(source) ? 'image distante bloquée' : 'image locale non ouverte';
    return <span className="markdown-image-blocked">Image non chargée automatiquement · {alt || reason}</span>;
  }
  if (!objectUrl || objectUrl.key !== key) return <span className="markdown-image-blocked">Chargement de l’image locale…</span>;
  return <img src={objectUrl.url} alt={alt} loading="lazy" />;
}

function CodeBlockWithCopy({ children, ...props }: { children?: ReactNode }) {
  const [copied, setCopied] = useState(false);
  const codeText = flattenText(children).replace(/\n$/, '');

  const handleCopy = () => {
    if (!navigator.clipboard) return;
    void navigator.clipboard.writeText(codeText).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1_600);
    });
  };

  return (
    <div className="md-code-block-wrapper">
      <button type="button" className="md-code-copy-btn" onClick={handleCopy} title="Copier ce bloc de code">
        {copied ? 'Copié' : 'Copier'}
      </button>
      <pre {...props}>{children}</pre>
    </div>
  );
}

export interface MarkdownViewerProps {
  source: string;
  document?: OpenDocument;
  documents?: OpenDocument[];
  showToc?: boolean;
}

const MemoizedMarkdownBody = memo(function MemoizedMarkdownBody({
  source,
  document,
  documents,
  onAnchorClick,
}: {
  source: string;
  document?: OpenDocument;
  documents: OpenDocument[];
  onAnchorClick: (event: MouseEvent<HTMLAnchorElement>, href: string) => void;
}) {
  const headingSlug = createHeadingSlugger();
  return (
    <ReactMarkdown
      remarkPlugins={[remarkGfm]}
      rehypePlugins={[rehypeHighlight]}
      components={{
        h1: ({ children, node: _node, ...props }) => <h1 id={headingSlug(flattenText(children))} {...props}>{children}</h1>,
        h2: ({ children, node: _node, ...props }) => <h2 id={headingSlug(flattenText(children))} {...props}>{children}</h2>,
        h3: ({ children, node: _node, ...props }) => <h3 id={headingSlug(flattenText(children))} {...props}>{children}</h3>,
        h4: ({ children, node: _node, ...props }) => <h4 id={headingSlug(flattenText(children))} {...props}>{children}</h4>,
        h5: ({ children, node: _node, ...props }) => <h5 id={headingSlug(flattenText(children))} {...props}>{children}</h5>,
        h6: ({ children, node: _node, ...props }) => <h6 id={headingSlug(flattenText(children))} {...props}>{children}</h6>,
        pre: ({ children, node: _node, ...props }) => <CodeBlockWithCopy {...props}>{children}</CodeBlockWithCopy>,
        a: ({ href, children, node: _node, ...props }) => {
          const external = href?.startsWith('https://') || href?.startsWith('http://');
          const anchor = href?.startsWith('#') ?? false;
          return (
            <a
              href={href}
              target={external ? '_blank' : undefined}
              rel={external ? 'noreferrer' : undefined}
              {...(anchor ? { onClick: (event: MouseEvent<HTMLAnchorElement>) => onAnchorClick(event, href ?? '') } : {})}
              {...props}
            >
              {children}
            </a>
          );
        },
        img: ({ alt, src, node: _node }) => <MarkdownImage source={src ?? ''} alt={alt ?? ''} current={document} documents={documents} />,
      }}
    >
      {source}
    </ReactMarkdown>
  );
});

export function MarkdownViewer({
  source,
  document,
  documents = [],
  showToc = false,
}: MarkdownViewerProps) {
  const rootRef = useRef<HTMLElement>(null);
  const [tocCollapsed, setTocCollapsed] = useState(false);

  const tocHeadings = useMemo(
    () => (showToc ? extractTocHeadings(source) : []),
    [showToc, source],
  );

  const jumpToHeadingId = useCallback((href: string) => {
    const target = resolveAnchorTarget(rootRef.current, href);
    if (!target) return false;
    if (typeof target.scrollIntoView === 'function') {
      const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
      target.scrollIntoView({ block: 'start', behavior: reduced ? 'auto' : 'smooth' });
    }
    target.setAttribute('tabindex', '-1');
    target.focus({ preventScroll: true });
    target.classList.add('is-anchor-target');
    window.setTimeout(() => target.classList.remove('is-anchor-target'), 2_000);
    return true;
  }, []);

  const handleAnchorClick = useCallback((event: MouseEvent<HTMLAnchorElement>, href: string) => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    if (jumpToHeadingId(href)) {
      event.preventDefault();
    }
  }, [jumpToHeadingId]);

  return (
    <div className={`markdown-viewer-layout ${showToc && tocHeadings.length >= 2 ? 'with-toc' : ''}`}>
      {showToc && tocHeadings.length >= 2 && (
        <aside className={`markdown-toc ${tocCollapsed ? 'is-collapsed' : ''}`} aria-label="Sommaire du document">
          <div className="markdown-toc-header">
            <strong className="markdown-toc-title">Sommaire ({tocHeadings.length})</strong>
            <button
              type="button"
              className="ghost-button small-button"
              onClick={() => setTocCollapsed((v) => !v)}
            >
              {tocCollapsed ? 'Afficher' : 'Réduire'}
            </button>
          </div>
          {!tocCollapsed && (
            <ul className="markdown-toc-list">
              {tocHeadings.map((item) => (
                <li key={item.id} className={`toc-level-${item.level}`}>
                  <button
                    type="button"
                    className="markdown-toc-link"
                    onClick={() => jumpToHeadingId(`#${item.id}`)}
                  >
                    {item.text}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </aside>
      )}

      <article className="markdown-document" ref={rootRef}>
        {source.trim() ? (
          <MemoizedMarkdownBody
            source={source}
            document={document}
            documents={documents}
            onAnchorClick={handleAnchorClick}
          />
        ) : (
          <p className="empty-inline">Ce document Markdown est vide.</p>
        )}
      </article>
    </div>
  );
}
