import type { RefObject } from 'react';

export interface MarkdownToolbarProps {
  textareaRef: RefObject<HTMLTextAreaElement | null>;
  value: string;
  onChange: (nextValue: string) => void;
}

export function MarkdownToolbar({ textareaRef, value, onChange }: MarkdownToolbarProps) {
  const wrapSelection = (before: string, after = before, placeholder = 'texte') => {
    const el = textareaRef.current;
    const start = el ? el.selectionStart : value.length;
    const end = el ? el.selectionEnd : value.length;
    const selected = value.slice(start, end) || placeholder;
    const next = `${value.slice(0, start)}${before}${selected}${after}${value.slice(end)}`;
    onChange(next);
    requestAnimationFrame(() => {
      if (!el) return;
      el.focus();
      el.setSelectionRange(start + before.length, start + before.length + selected.length);
    });
  };

  const prefixLine = (prefix: string) => {
    const el = textareaRef.current;
    const pos = el ? el.selectionStart : value.length;
    const lineStart = value.lastIndexOf('\n', Math.max(0, pos - 1)) + 1;
    const next = `${value.slice(0, lineStart)}${prefix}${value.slice(lineStart)}`;
    onChange(next);
    requestAnimationFrame(() => {
      if (!el) return;
      el.focus();
      el.setSelectionRange(pos + prefix.length, pos + prefix.length);
    });
  };

  const insertBlock = (snippet: string) => {
    const el = textareaRef.current;
    const start = el ? el.selectionStart : value.length;
    const end = el ? el.selectionEnd : value.length;
    const needsLeadNewline = start > 0 && value[start - 1] !== '\n' ? '\n\n' : '';
    const inserted = `${needsLeadNewline}${snippet}\n`;
    const next = `${value.slice(0, start)}${inserted}${value.slice(end)}`;
    onChange(next);
    requestAnimationFrame(() => {
      if (!el) return;
      el.focus();
      const caret = start + inserted.length;
      el.setSelectionRange(caret, caret);
    });
  };

  return (
    <div className="md-editor-toolbar" role="toolbar" aria-label="Mise en forme Markdown">
      <button type="button" onClick={() => prefixLine('# ')} title="Titre de niveau 1">H1</button>
      <button type="button" onClick={() => prefixLine('## ')} title="Titre de niveau 2">H2</button>
      <button type="button" onClick={() => prefixLine('### ')} title="Titre de niveau 3">H3</button>
      <span className="md-toolbar-sep" aria-hidden="true" />
      <button type="button" onClick={() => wrapSelection('**', '**', 'texte en gras')} title="Gras"><strong>G</strong></button>
      <button type="button" onClick={() => wrapSelection('*', '*', 'italique')} title="Italique"><em>I</em></button>
      <button type="button" onClick={() => wrapSelection('~~', '~~', 'barré')} title="Barré"><s>S</s></button>
      <button type="button" onClick={() => wrapSelection('`', '`', 'code')} title="Code en ligne">{'`code`'}</button>
      <span className="md-toolbar-sep" aria-hidden="true" />
      <button type="button" onClick={() => prefixLine('- ')} title="Liste à puces">• Liste</button>
      <button type="button" onClick={() => prefixLine('1. ')} title="Liste numérotée">1. Liste</button>
      <button type="button" onClick={() => prefixLine('- [ ] ')} title="Case à cocher">☑ Tâche</button>
      <button type="button" onClick={() => prefixLine('> ')} title="Citation">❝ Citation</button>
      <span className="md-toolbar-sep" aria-hidden="true" />
      <button type="button" onClick={() => wrapSelection('[', '](https://exemple.fr)', 'libellé du lien')} title="Insérer un lien">Lien</button>
      <button type="button" onClick={() => insertBlock('```txt\ncode\n```')} title="Bloc de code">Bloc code</button>
      <button
        type="button"
        onClick={() => insertBlock('| Colonne 1 | Colonne 2 |\n| --- | --- |\n| Valeur A | Valeur B |')}
        title="Insérer un tableau Markdown"
      >
        Tableau
      </button>
      <button type="button" onClick={() => insertBlock('---')} title="Séparateur horizontal">—</button>
    </div>
  );
}
