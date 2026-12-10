import { useEffect, useMemo, useRef } from 'react';
import { collectInvisibleTokens, renderVisibleBadgesInLine } from '../lib/docSecurity/unicodeScanner';
import { highlightCode } from '../lib/highlighting';
import { languageForExtension } from '../lib/fileTypes';

interface CodeViewerProps {
  content: string;
  extension: string;
  lineNumbers: boolean;
  wordWrap: boolean;
  fontSize: number;
  validationMessage?: string;
  showInvisibleCharacters?: boolean;
  targetLineRequest?: { line: number; nonce: number } | null;
}

export function CodeViewer({
  content,
  extension,
  lineNumbers,
  wordWrap,
  fontSize,
  validationMessage,
  showInvisibleCharacters = false,
  targetLineRequest = null,
}: CodeViewerProps) {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const language = languageForExtension(extension);
  const { html: highlighted, simplified } = highlightCode(content, extension);
  const lines = useMemo(() => content.split('\n'), [content]);
  const lineCount = Math.max(1, lines.length);
  const showLineNumbers = lineNumbers && lineCount <= 20_000;

  const invisibleScan = useMemo(() => {
    if (!showInvisibleCharacters) return null;
    const { tokens } = collectInvisibleTokens(content, 500_000);
    const affectedLines = [...new Set(tokens.map((t) => t.line))].slice(0, 20);
    return {
      total: tokens.length,
      samples: affectedLines.map((ln) => ({
        line: ln,
        rendered: renderVisibleBadgesInLine(lines[ln - 1] ?? ''),
      })),
    };
  }, [content, lines, showInvisibleCharacters]);

  useEffect(() => {
    if (!targetLineRequest || !viewportRef.current) return;
    const approxLineHeight = Math.round(fontSize * 1.6);
    viewportRef.current.scrollTop = Math.max(0, (targetLineRequest.line - 3) * approxLineHeight);
  }, [fontSize, targetLineRequest]);

  return (
    <div className={`code-viewport ${wordWrap ? 'is-wrapped' : ''}`} ref={viewportRef}>
      {simplified && <div className="code-performance-hint">Coloration simplifiée pour préserver la fluidité sur ce fichier volumineux.</div>}
      {validationMessage && <div className="json-validation" role="alert">{validationMessage}</div>}
      {invisibleScan && (
        <div className="invisible-inspector-banner" role="region" aria-label="Inspection des caractères invisibles">
          <strong>
            Inspection Unicode : {invisibleScan.total === 0
              ? 'aucun caractère invisible ou contrôle de direction détecté.'
              : `${invisibleScan.total} caractère(s) invisible(s) ou de contrôle détecté(s).`}
          </strong>
          {invisibleScan.samples.length > 0 && (
            <ul className="invisible-inspector-list">
              {invisibleScan.samples.map((s) => (
                <li key={s.line}>
                  <span>Ligne {s.line} :</span> <code>{s.rendered}</code>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      <div className="code-shell" style={{ fontSize }}>
        {showLineNumbers && (
          <div className="code-gutter" aria-hidden="true">
            {Array.from({ length: lineCount }, (_, index) => <span key={index}>{index + 1}</span>)}
          </div>
        )}
        <pre className="code-content"><code className={language ? `hljs language-${language}` : 'hljs'} dangerouslySetInnerHTML={{ __html: highlighted }} /></pre>
      </div>
    </div>
  );
}
