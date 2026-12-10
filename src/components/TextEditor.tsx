import { useCallback, useDeferredValue, useEffect, useMemo, useRef, useState, type KeyboardEvent, type MutableRefObject } from 'react';
import { collectInvisibleTokens, renderVisibleBadgesInLine } from '../lib/docSecurity/unicodeScanner';
import { highlightCode } from '../lib/highlighting';
import { languageForExtension } from '../lib/fileTypes';
import type { DocumentVersionSnapshot } from '../lib/versionHistory';
import { MarkdownToolbar } from './MarkdownToolbar';

interface TextEditorProps {
  value: string;
  extension: string;
  onChange: (value: string) => void;
  lineNumbers: boolean;
  wordWrap: boolean;
  fontSize: number;
  disabled?: boolean;
  textareaRef?: MutableRefObject<HTMLTextAreaElement | null>;
  showMarkdownToolbar?: boolean;
  showInvisibleCharacters?: boolean;
  targetLineRequest?: { line: number; nonce: number } | null;
  versionSnapshots?: DocumentVersionSnapshot[];
  onRestoreVersion?: (content: string) => void;
}

const MAX_HIGHLIGHT_CHARACTERS = 200_000;
const MAX_HIGHLIGHT_LINES = 20_000;

export function TextEditor({
  value,
  extension,
  onChange,
  lineNumbers,
  wordWrap,
  fontSize,
  disabled,
  textareaRef,
  showMarkdownToolbar = false,
  showInvisibleCharacters = false,
  targetLineRequest = null,
  versionSnapshots,
  onRestoreVersion,
}: TextEditorProps) {
  const gutterRef = useRef<HTMLDivElement | null>(null);
  const highlightRef = useRef<HTMLPreElement | null>(null);
  const internalRef = useRef<HTMLTextAreaElement | null>(null);
  const [showVersionsPanel, setShowVersionsPanel] = useState(false);

  const lines = useMemo(() => value.split('\n'), [value]);
  const lineCount = Math.max(1, lines.length);
  const showLineNumbers = lineNumbers && lineCount <= 20_000;

  const language = languageForExtension(extension);
  const deferredValue = useDeferredValue(value);
  const highlightable = Boolean(language)
    && value.length <= MAX_HIGHLIGHT_CHARACTERS
    && lineCount <= MAX_HIGHLIGHT_LINES;
  const highlighted = useMemo(() => {
    if (!highlightable) return '';
    const { html } = highlightCode(deferredValue, extension);
    return deferredValue.endsWith('\n') ? `${html} ` : html;
  }, [deferredValue, extension, highlightable]);

  const setEditorRef = useCallback((node: HTMLTextAreaElement | null) => {
    internalRef.current = node;
    if (textareaRef) textareaRef.current = node;
  }, [textareaRef]);

  function syncScroll() {
    const editor = internalRef.current;
    if (!editor) return;
    if (gutterRef.current) gutterRef.current.scrollTop = editor.scrollTop;
    if (highlightRef.current) {
      highlightRef.current.scrollTop = editor.scrollTop;
      highlightRef.current.scrollLeft = editor.scrollLeft;
    }
  }

  useEffect(() => { syncScroll(); }, [highlighted, wordWrap, fontSize]);

  // Saut vers une ligne précise (ex. depuis un rapport de sécurité)
  useEffect(() => {
    if (!targetLineRequest || !internalRef.current) return;
    const editor = internalRef.current;
    const targetIdx = Math.max(0, Math.min(lines.length - 1, targetLineRequest.line - 1));
    let charStart = 0;
    for (let i = 0; i < targetIdx; i += 1) {
      charStart += lines[i].length + 1;
    }
    const charEnd = charStart + (lines[targetIdx]?.length ?? 0);
    editor.focus();
    editor.setSelectionRange(charStart, charEnd);
    const approxLineHeight = Math.round(fontSize * 1.6);
    editor.scrollTop = Math.max(0, (targetIdx - 3) * approxLineHeight);
    syncScroll();
  }, [fontSize, lines, targetLineRequest]);

  const invisibleScan = useMemo(() => {
    if (!showInvisibleCharacters) return null;
    const { tokens } = collectInvisibleTokens(value, 500_000);
    const affected = [...new Set(tokens.map((t) => t.line))].slice(0, 15);
    return {
      total: tokens.length,
      samples: affected.map((ln) => ({
        line: ln,
        rendered: renderVisibleBadgesInLine(lines[ln - 1] ?? ''),
      })),
    };
  }, [lines, showInvisibleCharacters, value]);

  function replaceSelection(nextValue: string, selectionStart: number, selectionEnd = selectionStart) {
    onChange(nextValue);
    window.requestAnimationFrame(() => {
      const editor = internalRef.current;
      if (!editor) return;
      editor.focus();
      editor.setSelectionRange(selectionStart, selectionEnd);
    });
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (disabled || event.nativeEvent.isComposing || event.ctrlKey || event.metaKey || event.altKey) return;
    const editor = event.currentTarget;
    const { selectionStart, selectionEnd } = editor;

    if (event.key === 'Tab') {
      event.preventDefault();
      const indent = '  ';
      if (event.shiftKey) {
        const lineStart = editor.value.lastIndexOf('\n', Math.max(0, selectionStart - 1)) + 1;
        const leading = editor.value.slice(lineStart, lineStart + indent.length);
        if (leading === indent) {
          const next = `${editor.value.slice(0, lineStart)}${editor.value.slice(lineStart + indent.length)}`;
          const delta = Math.max(0, Math.min(indent.length, selectionStart - lineStart));
          replaceSelection(next, selectionStart - delta, Math.max(selectionStart - delta, selectionEnd - indent.length));
        }
        return;
      }
      const next = `${editor.value.slice(0, selectionStart)}${indent}${editor.value.slice(selectionEnd)}`;
      replaceSelection(next, selectionStart + indent.length);
      return;
    }

    if (event.key === 'Enter') {
      const lineStart = editor.value.lastIndexOf('\n', Math.max(0, selectionStart - 1)) + 1;
      const currentLine = editor.value.slice(lineStart, selectionStart);
      const indentation = currentLine.match(/^\s*/)?.[0] ?? '';
      const extraIndent = /(?:\{|\(|\[)\s*$/.test(currentLine) ? '  ' : '';
      const insertion = `\n${indentation}${extraIndent}`;
      event.preventDefault();
      const next = `${editor.value.slice(0, selectionStart)}${insertion}${editor.value.slice(selectionEnd)}`;
      const caret = selectionStart + insertion.length;
      replaceSelection(next, caret);
    }
  }

  const isMarkdown = extension === 'md' || extension === 'markdown';
  const isJson = extension === 'json';
  const hasAuxHeader = (showMarkdownToolbar && isMarkdown)
    || isJson
    || Boolean(versionSnapshots && versionSnapshots.length > 0 && onRestoreVersion);

  const formatJson = (pretty: boolean) => {
    try {
      const parsed = JSON.parse(value);
      onChange(pretty ? `${JSON.stringify(parsed, null, 2)}\n` : JSON.stringify(parsed));
    } catch {
      // Le message de validation JSON existant informe déjà l’utilisateur
    }
  };

  return (
    <div className="editor-outer-shell">
      {hasAuxHeader && (
        <div className="editor-aux-bar">
          {showMarkdownToolbar && isMarkdown && (
            <MarkdownToolbar textareaRef={internalRef} value={value} onChange={onChange} />
          )}
          {isJson && (
            <div className="md-editor-toolbar" role="toolbar" aria-label="Outils JSON">
              <button type="button" onClick={() => formatJson(true)} title="Indenter proprement le JSON">
                Formater JSON
              </button>
              <button type="button" onClick={() => formatJson(false)} title="Compacter le JSON sur une ligne">
                Compacter JSON
              </button>
            </div>
          )}
          {versionSnapshots && versionSnapshots.length > 0 && onRestoreVersion && (
            <div className="editor-version-trigger">
              <button
                type="button"
                className="ghost-button small-button"
                onClick={() => setShowVersionsPanel((v) => !v)}
              >
                Versions locales ({versionSnapshots.length})
              </button>
            </div>
          )}
        </div>
      )}

      {showVersionsPanel && versionSnapshots && onRestoreVersion && (
        <div className="editor-versions-drawer" role="region" aria-label="Historique de versions locales">
          <strong>Versions enregistrées localement</strong>
          <ul>
            {versionSnapshots.map((snap) => (
              <li key={snap.id}>
                <span>
                  {new Date(snap.savedAt).toLocaleString('fr-FR')} — {snap.label} ({snap.sizeBytes.toLocaleString('fr-FR')} o)
                </span>
                <button
                  type="button"
                  className="secondary-button small-button"
                  onClick={() => {
                    onRestoreVersion(snap.content);
                    setShowVersionsPanel(false);
                  }}
                >
                  Restaurer dans l’éditeur
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {invisibleScan && (
        <div className="invisible-inspector-banner" role="region" aria-label="Inspection des caractères invisibles">
          <strong>
            Inspection Unicode : {invisibleScan.total === 0
              ? 'aucun caractère invisible ou contrôle de direction détecté.'
              : `${invisibleScan.total} caractère(s) invisible(s) détecté(s).`}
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

      <div className={`editor-frame ${wordWrap ? 'editor-wrap' : ''}`}>
        {showLineNumbers && (
          <div className="editor-gutter" ref={gutterRef} aria-hidden="true" style={{ fontSize }}>
            {Array.from({ length: lineCount }, (_, index) => <span key={index}>{index + 1}</span>)}
          </div>
        )}
        <div className={`editor-code-layer ${highlightable ? 'is-highlighted' : ''}`}>
          {highlightable && (
            <pre className="editor-highlight" ref={highlightRef} aria-hidden="true" style={{ fontSize }}>
              <code className={`hljs language-${language}`} dangerouslySetInnerHTML={{ __html: highlighted }} />
            </pre>
          )}
          <textarea
            ref={setEditorRef}
            className="source-editor"
            aria-label={`Contenu du fichier${extension ? ` .${extension}` : ''}`}
            spellCheck={false}
            autoCapitalize="off"
            autoComplete="off"
            autoCorrect="off"
            value={value}
            disabled={disabled}
            onChange={(event) => onChange(event.target.value)}
            onKeyDown={handleKeyDown}
            onScroll={syncScroll}
            wrap={wordWrap ? 'soft' : 'off'}
            style={{ fontSize }}
          />
        </div>
      </div>
    </div>
  );
}
