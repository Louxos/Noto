import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDown, ArrowLeftRight, ArrowUp, Download, FileDiff, FileUp, X } from 'lucide-react';
import { saveBinaryCopy } from '../lib/fileOperations';
import { formatBytes } from '../lib/files';
import { sha256Bytes, sha256Text } from '../lib/hash';
import { compareCanvases, context2d, createCanvas, decodeImage, type ImageDifference } from '../lib/image/imageEngine';
import { compareTextLines, type DiffRow } from '../lib/textDiff';
import type { OpenDocument } from '../types';

const TEXT_COMPARABLE_KINDS = new Set(['markdown', 'text', 'code', 'html', 'csv', 'unknown']);

function isTextComparable(doc: OpenDocument): boolean {
  return TEXT_COMPARABLE_KINDS.has(doc.kind) && !doc.truncated;
}

function docSha256(doc: OpenDocument): string {
  if (doc.bytes) return sha256Bytes(doc.bytes);
  return sha256Text(doc.content);
}

async function extractPdfComparableText(bytes: Uint8Array): Promise<{ text: string; pageCount: number }> {
  const { openPdf } = await import('../lib/pdf/pdfEngine');
  const pdf = await openPdf(bytes);
  try {
    const pages: string[] = [];
    const limit = Math.min(pdf.numPages, 120);
    for (let p = 1; p <= limit; p += 1) {
      const page = await pdf.getPage(p);
      const tc = await page.getTextContent();
      const line = tc.items
        .map((it) => ('str' in it ? it.str : ''))
        .join(' ')
        .replace(/\s+/gu, ' ')
        .trim();
      pages.push(`--- Page ${p} ---\n${line}`);
      page.cleanup();
    }
    return { text: pages.join('\n\n'), pageCount: pdf.numPages };
  } finally {
    await pdf.destroy();
  }
}

function buildPixelDiffDataUrl(left: HTMLCanvasElement, right: HTMLCanvasElement): string {
  const width = Math.min(left.width, right.width);
  const height = Math.min(left.height, right.height);
  const out = createCanvas(width, height);
  const outCtx = context2d(out, true);
  const lData = context2d(left, true).getImageData(0, 0, width, height);
  const rData = context2d(right, true).getImageData(0, 0, width, height);
  const diffImg = outCtx.createImageData(width, height);

  for (let i = 0; i < lData.data.length; i += 4) {
    const delta = Math.abs(lData.data[i] - rData.data[i])
      + Math.abs(lData.data[i + 1] - rData.data[i + 1])
      + Math.abs(lData.data[i + 2] - rData.data[i + 2]);
    if (delta > 30) {
      diffImg.data[i] = 220;
      diffImg.data[i + 1] = 38;
      diffImg.data[i + 2] = 38;
      diffImg.data[i + 3] = 255;
    } else {
      const gray = Math.round((lData.data[i] + lData.data[i + 1] + lData.data[i + 2]) / 3);
      diffImg.data[i] = gray;
      diffImg.data[i + 1] = gray;
      diffImg.data[i + 2] = gray;
      diffImg.data[i + 3] = 90;
    }
  }
  outCtx.putImageData(diffImg, 0, 0);
  return out.toDataURL('image/png');
}

export function TextDiffDialog({
  documents,
  initialLeftId,
  onOpenFile,
  onClose,
}: {
  documents: OpenDocument[];
  initialLeftId: string | null;
  onOpenFile: () => void;
  onClose: () => void;
}) {
  const comparable = documents.filter((d) => !d.truncated);
  const [leftId, setLeftId] = useState(
    initialLeftId && comparable.some((file) => file.id === initialLeftId) ? initialLeftId : comparable[0]?.id ?? '',
  );
  const [rightId, setRightId] = useState('');
  const [ignoreWhitespace, setIgnoreWhitespace] = useState(false);
  const [ignoreLineEndings, setIgnoreLineEndings] = useState(true);
  const [viewStyle, setViewStyle] = useState<'split' | 'unified'>('split');
  const [imageMode, setImageMode] = useState<'split' | 'overlay' | 'diff'>('split');
  const [overlayAlpha, setOverlayAlpha] = useState(0.5);
  const [activeChangeIndex, setActiveChangeIndex] = useState(0);

  const [pdfTexts, setPdfTexts] = useState<{ left: string; right: string; leftPages: number; rightPages: number } | null>(null);
  const [pdfLoading, setPdfLoading] = useState(false);

  const [imgState, setImgState] = useState<{
    leftUrl: string;
    rightUrl: string;
    diffUrl: string;
    metrics: ImageDifference;
  } | null>(null);
  const [imgError, setImgError] = useState('');

  const leftScroll = useRef<HTMLDivElement>(null);
  const rightScroll = useRef<HTMLDivElement>(null);
  const syncingScroll = useRef(false);

  useEffect(() => {
    if (!comparable.some((file) => file.id === leftId)) setLeftId(comparable[0]?.id ?? '');
    const alternatives = comparable.filter((file) => file.id !== leftId);
    if (!alternatives.some((file) => file.id === rightId)) setRightId(alternatives[0]?.id ?? '');
  }, [comparable, leftId, rightId]);

  const left = comparable.find((file) => file.id === leftId);
  const right = comparable.find((file) => file.id === rightId);

  const bothText = Boolean(left && right && isTextComparable(left) && isTextComparable(right));
  const bothPdf = Boolean(left && right && left.kind === 'pdf' && right.kind === 'pdf');
  const bothImages = Boolean(left && right && left.kind === 'image' && right.kind === 'image');

  // Extraction asynchrone pour PDF vs PDF
  useEffect(() => {
    setPdfTexts(null);
    if (!bothPdf || !left?.bytes || !right?.bytes) return;
    let cancelled = false;
    setPdfLoading(true);
    void Promise.all([extractPdfComparableText(left.bytes), extractPdfComparableText(right.bytes)])
      .then(([lRes, rRes]) => {
        if (!cancelled) {
          setPdfTexts({ left: lRes.text, right: rRes.text, leftPages: lRes.pageCount, rightPages: rRes.pageCount });
        }
      })
      .catch(() => {
        if (!cancelled) setPdfTexts(null);
      })
      .finally(() => {
        if (!cancelled) setPdfLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [bothPdf, left, right]);

  // Comparaison asynchrone pour Image vs Image
  useEffect(() => {
    setImgState(null);
    setImgError('');
    if (!bothImages || !left?.bytes || !right?.bytes) return;
    let cancelled = false;
    void Promise.all([
      decodeImage(left.bytes, { name: left.name }),
      decodeImage(right.bytes, { name: right.name }),
    ])
      .then(([lDec, rDec]) => {
        if (cancelled) return;
        const metrics = compareCanvases(lDec.canvas, rDec.canvas);
        const diffUrl = buildPixelDiffDataUrl(lDec.canvas, rDec.canvas);
        setImgState({
          leftUrl: lDec.canvas.toDataURL('image/png'),
          rightUrl: rDec.canvas.toDataURL('image/png'),
          diffUrl,
          metrics,
        });
      })
      .catch((err) => {
        if (!cancelled) setImgError(err instanceof Error ? err.message : 'Décodage image impossible.');
      });
    return () => {
      cancelled = true;
    };
  }, [bothImages, left, right]);

  const comparison = useMemo(() => {
    if (!left || !right) return { result: null, error: '' };
    if (bothText) {
      try {
        return {
          result: compareTextLines(left.content, right.content, { ignoreWhitespace, ignoreLineEndings }),
          error: '',
        };
      } catch (cause) {
        return { result: null, error: cause instanceof Error ? cause.message : 'La comparaison a échoué.' };
      }
    }
    if (bothPdf && pdfTexts) {
      try {
        return {
          result: compareTextLines(pdfTexts.left, pdfTexts.right, { ignoreWhitespace, ignoreLineEndings }),
          error: '',
        };
      } catch (cause) {
        return { result: null, error: cause instanceof Error ? cause.message : 'La comparaison PDF a échoué.' };
      }
    }
    return { result: null, error: '' };
  }, [bothPdf, bothText, ignoreLineEndings, ignoreWhitespace, left, pdfTexts, right]);

  const binaryComparison = useMemo(() => {
    if (!left || !right) return null;
    const hashA = docSha256(left);
    const hashB = docSha256(right);
    return {
      identicalBytes: hashA === hashB && left.size === right.size,
      hashA,
      hashB,
    };
  }, [left, right]);

  function syncScroll(source: HTMLDivElement | null, target: HTMLDivElement | null) {
    if (!source || !target || syncingScroll.current) return;
    syncingScroll.current = true;
    target.scrollTop = source.scrollTop;
    window.requestAnimationFrame(() => { syncingScroll.current = false; });
  }

  const rows = useMemo(() => comparison.result?.rows ?? [], [comparison.result]);
  const changeIndexes = useMemo(() => rows.flatMap((row, index) => (row.kind === 'equal' ? [] : [index])), [rows]);

  useEffect(() => { setActiveChangeIndex(0); }, [leftId, rightId, ignoreLineEndings, ignoreWhitespace]);
  useEffect(() => { setActiveChangeIndex((current) => Math.min(current, Math.max(0, changeIndexes.length - 1))); }, [changeIndexes.length]);

  function navigateChange(direction: -1 | 1) {
    if (!changeIndexes.length) return;
    const nextIndex = (activeChangeIndex + direction + changeIndexes.length) % changeIndexes.length;
    setActiveChangeIndex(nextIndex);
    const rowIndex = changeIndexes[nextIndex];
    window.requestAnimationFrame(() => {
      const leftRow = leftScroll.current?.querySelector<HTMLElement>(`[data-diff-index="${rowIndex}"]`);
      const rightRow = rightScroll.current?.querySelector<HTMLElement>(`[data-diff-index="${rowIndex}"]`);
      leftRow?.scrollIntoView({ block: 'center' });
      rightRow?.scrollIntoView({ block: 'center' });
    });
  }

  const exportDiffMarkdown = async () => {
    if (!left || !right) return;
    const lines: string[] = [
      `# Rapport de comparaison — ${left.name} vs ${right.name}`,
      '',
      `- **Fichier A** : \`${left.name}\` (${formatBytes(left.size)}, SHA-256 : \`${binaryComparison?.hashA}\`)`,
      `- **Fichier B** : \`${right.name}\` (${formatBytes(right.size)}, SHA-256 : \`${binaryComparison?.hashB}\`)`,
      `- **Identité binaire exacte** : ${binaryComparison?.identicalBytes ? 'Oui (strictement identiques)' : 'Non'}`,
      '',
    ];
    if (comparison.result) {
      lines.push(
        `## Différences textuelles (${comparison.result.changes} modifiée(s), +${comparison.result.additions}, −${comparison.result.deletions})`,
        '',
        '```diff',
        ...rows
          .filter((r) => r.kind !== 'equal')
          .slice(0, 500)
          .flatMap((r) => {
            if (r.kind === 'added') return [`+ [L${r.rightLine ?? ''}] ${r.right ?? ''}`];
            if (r.kind === 'removed') return [`- [L${r.leftLine ?? ''}] ${r.left ?? ''}`];
            return [`- [L${r.leftLine ?? ''}] ${r.left ?? ''}`, `+ [L${r.rightLine ?? ''}] ${r.right ?? ''}`];
          }),
        '```',
      );
    } else if (imgState) {
      lines.push(
        '## Comparaison visuelle d’images',
        '',
        `-Pixels différents : ${imgState.metrics.differencePercent} %`,
        `-Dimensions identiques : ${imgState.metrics.sizeMismatch ? 'Non' : 'Oui'}`,
      );
    }
    const bytes = new TextEncoder().encode(lines.join('\n'));
    await saveBinaryCopy(bytes, `comparaison-${left.name}-${right.name}.md`, 'md');
  };

  const summary = comparison.result
    ? `${comparison.result.changes} modifiée${comparison.result.changes === 1 ? '' : 's'} · +${comparison.result.additions} · −${comparison.result.deletions}${bothPdf && pdfTexts ? ` · Pages : ${pdfTexts.leftPages} vs ${pdfTexts.rightPages}` : ''}`
    : bothImages && imgState
      ? `${imgState.metrics.identical ? 'Images visuellement identiques' : `${imgState.metrics.differencePercent} % de pixels différents`}${imgState.metrics.sizeMismatch ? ' · Dimensions différentes' : ''}`
      : binaryComparison && left && right
        ? binaryComparison.identicalBytes
          ? 'Fichiers strictement identiques octet par octet (SHA-256 égal).'
          : 'Fichiers différents (comparaison d’empreintes SHA-256 et métadonnées).'
        : '';

  return (
    <div className="modal-backdrop diff-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className="text-diff-dialog" role="dialog" aria-modal="true" aria-labelledby="text-diff-title">
        <header className="text-diff-header">
          <span className="group-dialog-icon"><FileDiff size={18} /></span>
          <div>
            <h2 id="text-diff-title">Comparer des fichiers</h2>
            <p>Comparaison locale multi-format (texte, PDF, images, empreinte SHA-256) ; les originaux restent intacts.</p>
          </div>
          <button className="icon-action" type="button" title="Fermer" aria-label="Fermer la comparaison" onClick={onClose}><X size={17} /></button>
        </header>

        <div className="text-diff-controls">
          <label>
            <span>Fichier A</span>
            <select aria-label="Fichier A" value={leftId} onChange={(event) => setLeftId(event.target.value)}>
              {comparable.map((file) => <option key={file.id} value={file.id}>{file.name}</option>)}
            </select>
          </label>
          <ArrowLeftRight className="text-diff-swap-icon" size={16} aria-hidden="true" />
          <label>
            <span>Fichier B</span>
            <select
              aria-label="Fichier B"
              value={rightId}
              onChange={(event) => setRightId(event.target.value)}
              disabled={!comparable.some((file) => file.id !== leftId)}
            >
              {comparable.filter((file) => file.id !== leftId).map((file) => <option key={file.id} value={file.id}>{file.name}</option>)}
            </select>
          </label>

          {(bothText || bothPdf) && (
            <>
              <div className="text-diff-options">
                <label className="text-diff-option">
                  <input type="checkbox" checked={ignoreWhitespace} onChange={(event) => setIgnoreWhitespace(event.target.checked)} />
                  Ignorer les espaces
                </label>
                <label className="text-diff-option">
                  <input type="checkbox" checked={ignoreLineEndings} onChange={(event) => setIgnoreLineEndings(event.target.checked)} />
                  Ignorer les fins de ligne
                </label>
              </div>

              <div className="segmented" role="group" aria-label="Disposition des différences">
                <button type="button" className={viewStyle === 'split' ? 'is-active' : ''} onClick={() => setViewStyle('split')}>
                  Côte à côte
                </button>
                <button type="button" className={viewStyle === 'unified' ? 'is-active' : ''} onClick={() => setViewStyle('unified')}>
                  Unifié
                </button>
              </div>

              <div className="text-diff-change-nav" aria-label="Navigation des différences">
                <button className="tool-button" type="button" title="Différence précédente" aria-label="Différence précédente" disabled={!changeIndexes.length} onClick={() => navigateChange(-1)}><ArrowUp size={14} /></button>
                <span>{changeIndexes.length ? `${activeChangeIndex + 1}/${changeIndexes.length}` : '0/0'}</span>
                <button className="tool-button" type="button" title="Différence suivante" aria-label="Différence suivante" disabled={!changeIndexes.length} onClick={() => navigateChange(1)}><ArrowDown size={14} /></button>
              </div>
            </>
          )}

          {bothImages && (
            <div className="segmented" role="group" aria-label="Mode de comparaison d’images">
              <button type="button" className={imageMode === 'split' ? 'is-active' : ''} onClick={() => setImageMode('split')}>Côte à côte</button>
              <button type="button" className={imageMode === 'overlay' ? 'is-active' : ''} onClick={() => setImageMode('overlay')}>Superposition</button>
              <button type="button" className={imageMode === 'diff' ? 'is-active' : ''} onClick={() => setImageMode('diff')}>Pixels modifiés</button>
            </div>
          )}

          <button className="secondary-button" type="button" onClick={onOpenFile}><FileUp size={14} />Ouvrir un fichier…</button>
        </div>

        <div className="text-diff-summary" aria-live="polite">
          {comparison.error || imgError ? (
            <span role="alert">{comparison.error || imgError}</span>
          ) : pdfLoading ? (
            'Extraction du texte des deux PDF en cours…'
          ) : (
            summary || 'Ouvrez un second fichier pour commencer.'
          )}
        </div>

        {/* Cas 1 : Texte ou PDF extrait */}
        {comparison.result ? (
          viewStyle === 'split' ? (
            <div className="text-diff-grid">
              <div className="text-diff-pane-heading"><strong>{left?.name}</strong><span>Fichier A</span></div>
              <div className="text-diff-pane-heading"><strong>{right?.name}</strong><span>Fichier B</span></div>
              <div className="text-diff-pane" ref={leftScroll} onScroll={() => syncScroll(leftScroll.current, rightScroll.current)} aria-label={`Comparaison du contenu de ${left?.name}`}>
                {rows.map((row, index) => <DiffLine key={`left-${index}`} index={index} active={changeIndexes[activeChangeIndex] === index} row={row} side="left" />)}
              </div>
              <div className="text-diff-pane" ref={rightScroll} onScroll={() => syncScroll(rightScroll.current, leftScroll.current)} aria-label={`Comparaison du contenu de ${right?.name}`}>
                {rows.map((row, index) => <DiffLine key={`right-${index}`} index={index} active={changeIndexes[activeChangeIndex] === index} row={row} side="right" />)}
              </div>
            </div>
          ) : (
            <div className="text-diff-unified-pane" ref={leftScroll} aria-label="Comparaison unifiée">
              {rows.map((row, index) => <UnifiedDiffBlock key={`uni-${index}`} row={row} index={index} active={changeIndexes[activeChangeIndex] === index} />)}
            </div>
          )
        ) : bothImages && imgState ? (
          /* Cas 2 : Images */
          <div className="image-diff-container">
            {imageMode === 'split' && (
              <div className="image-diff-split">
                <figure><figcaption>{left?.name}</figcaption><img src={imgState.leftUrl} alt={left?.name} /></figure>
                <figure><figcaption>{right?.name}</figcaption><img src={imgState.rightUrl} alt={right?.name} /></figure>
              </div>
            )}
            {imageMode === 'overlay' && (
              <div className="image-diff-overlay-wrap">
                <label className="image-diff-slider">
                  <span>Opacité Fichier B ({Math.round(overlayAlpha * 100)} %)</span>
                  <input type="range" min={0} max={1} step={0.02} value={overlayAlpha} onChange={(e) => setOverlayAlpha(Number(e.target.value))} />
                </label>
                <div className="image-diff-stack">
                  <img src={imgState.leftUrl} alt={left?.name} />
                  <img src={imgState.rightUrl} alt={right?.name} style={{ opacity: overlayAlpha }} className="is-top-layer" />
                </div>
              </div>
            )}
            {imageMode === 'diff' && (
              <div className="image-diff-overlay-wrap">
                <p className="explorer-muted">Les pixels dont la couleur diffère significativement apparaissent en rouge vif.</p>
                <img src={imgState.diffUrl} alt="Carte des différences de pixels" className="image-diff-map" />
              </div>
            )}
          </div>
        ) : binaryComparison && left && right && !pdfLoading ? (
          /* Cas 3 : Comparaison binaire SHA-256 / métadonnées */
          <div className="binary-diff-box">
            <table className="explorer-table">
              <thead>
                <tr>
                  <th>Propriété</th>
                  <th>{left.name} (A)</th>
                  <th>{right.name} (B)</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>Identité exacte</td>
                  <td colSpan={2}>
                    <strong>{binaryComparison.identicalBytes ? 'Strictement identiques (même taille et même SHA-256)' : 'Contenus différents'}</strong>
                  </td>
                </tr>
                <tr>
                  <td>Taille</td>
                  <td>{formatBytes(left.size)} ({left.size.toLocaleString('fr-FR')} o)</td>
                  <td>{formatBytes(right.size)} ({right.size.toLocaleString('fr-FR')} o)</td>
                </tr>
                <tr>
                  <td>Format</td>
                  <td>.{left.extension || 'inconnu'} ({left.kind})</td>
                  <td>.{right.extension || 'inconnu'} ({right.kind})</td>
                </tr>
                <tr>
                  <td>SHA-256</td>
                  <td><code>{binaryComparison.hashA}</code></td>
                  <td><code>{binaryComparison.hashB}</code></td>
                </tr>
              </tbody>
            </table>
          </div>
        ) : !comparison.error && !pdfLoading && (
          <div className="text-diff-empty">
            <FileDiff size={24} />
            <strong>Deux fichiers ouverts sont nécessaires.</strong>
            <span>Ouvrez le second fichier, puis sélectionnez-le dans « Fichier B ».</span>
            <button className="primary-button" type="button" onClick={onOpenFile}><FileUp size={15} />Ouvrir un fichier à comparer</button>
          </div>
        )}

        <footer className="text-diff-footer">
          <span>
            {bothPdf
              ? 'Comparaison du texte extrait des pages PDF (sans comparaison de mise en page graphique).'
              : 'La comparaison texte est bornée à 3 000 lignes par fichier pour préserver la réactivité.'}
          </span>
          <div className="text-diff-footer-actions">
            {left && right && (
              <button className="ghost-button" type="button" onClick={() => void exportDiffMarkdown()}>
                <Download size={14} /> Exporter le rapport (.md)
              </button>
            )}
            <button className="secondary-button" type="button" onClick={onClose}>Terminé</button>
          </div>
        </footer>
      </section>
    </div>
  );
}

function DiffLine({ row, index, active, side }: { row: DiffRow; index: number; active: boolean; side: 'left' | 'right' }) {
  const isLeft = side === 'left';
  const number = isLeft ? row.leftLine : row.rightLine;
  const content = isLeft ? row.left : row.right;
  const empty = content === undefined;
  const marker = row.kind === 'added' ? '+' : row.kind === 'removed' ? '−' : row.kind === 'changed' ? '~' : ' ';
  return (
    <div className={`text-diff-line diff-${row.kind} ${empty ? 'diff-empty-line' : ''} ${active ? 'is-active' : ''}`} data-diff-index={index}>
      <span className="text-diff-line-number">{number ?? ''}</span>
      <span className="text-diff-marker">{empty ? '' : marker}</span>
      <code>{content ?? ' '}</code>
    </div>
  );
}

function UnifiedDiffBlock({ row, index, active }: { row: DiffRow; index: number; active: boolean }) {
  if (row.kind === 'equal') {
    return (
      <div className="text-diff-line diff-equal" data-diff-index={index}>
        <span className="text-diff-line-number">{row.leftLine ?? ''}</span>
        <span className="text-diff-marker"> </span>
        <code>{row.left ?? ' '}</code>
      </div>
    );
  }
  if (row.kind === 'changed') {
    return (
      <div data-diff-index={index}>
        <div className={`text-diff-line diff-removed ${active ? 'is-active' : ''}`}>
          <span className="text-diff-line-number">{row.leftLine ?? ''}</span>
          <span className="text-diff-marker">−</span>
          <code>{row.left ?? ' '}</code>
        </div>
        <div className={`text-diff-line diff-added ${active ? 'is-active' : ''}`}>
          <span className="text-diff-line-number">{row.rightLine ?? ''}</span>
          <span className="text-diff-marker">+</span>
          <code>{row.right ?? ' '}</code>
        </div>
      </div>
    );
  }
  const added = row.kind === 'added';
  return (
    <div className={`text-diff-line diff-${row.kind} ${active ? 'is-active' : ''}`} data-diff-index={index}>
      <span className="text-diff-line-number">{added ? row.rightLine ?? '' : row.leftLine ?? ''}</span>
      <span className="text-diff-marker">{added ? '+' : '−'}</span>
      <code>{(added ? row.right : row.left) ?? ' '}</code>
    </div>
  );
}
