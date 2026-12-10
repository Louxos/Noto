import { useMemo, useRef, useState } from 'react';
import { RefreshCw, X } from 'lucide-react';
import { formatForDocument, sniffFormat } from '../lib/documents/formats';
import { saveBinaryCopy } from '../lib/fileOperations';
import { loadBrowserFile } from '../lib/files';
import { operationsForFormat } from '../lib/operations';
import { defaultParamValues, normalizeParamValues, type Operation, type ParamValues } from '../lib/operations/types';
import type { OpenDocument } from '../types';

export interface QuickConverterDialogProps {
  document: OpenDocument | null;
  defaultImageFormat?: 'png' | 'jpeg' | 'webp';
  defaultImageQuality?: number;
  onClose: () => void;
  onOpenConvertedDocument?: (doc: OpenDocument) => void;
  onOpenFullStudio?: () => void;
  onNotify?: (message: string) => void;
}

const CONVERSION_CATEGORIES = new Set([
  'pdf-convert',
  'image-convert',
  'table-convert',
  'text-convert',
  'office-convert',
]);

const NATURE_LABELS: Record<NonNullable<Operation['nature']>, string> = {
  native: 'Conversion directe',
  overlay: 'Superposition sur copie',
  rebuild: 'Reconstruction de la mise en page',
  measure: 'Extraction du contenu',
};

export function QuickConverterDialog({
  document,
  defaultImageFormat = 'png',
  defaultImageQuality = 90,
  onClose,
  onOpenConvertedDocument,
  onOpenFullStudio,
  onNotify,
}: QuickConverterDialogProps) {
  const inputFormat = useMemo(
    () => (document ? (document.bytes ? sniffFormat(document.bytes, document.name).format : formatForDocument(document.name, document.kind)) : undefined),
    [document],
  );

  const availableConversions = useMemo(() => {
    if (!inputFormat) return [];
    return operationsForFormat(inputFormat).filter((op) => CONVERSION_CATEGORIES.has(op.category));
  }, [inputFormat]);

  const [selectedOpId, setSelectedOpId] = useState<string>(() => availableConversions[0]?.id ?? '');
  const selectedOp = useMemo(
    () => availableConversions.find((op) => op.id === selectedOpId) ?? availableConversions[0],
    [availableConversions, selectedOpId],
  );

  const [paramValues, setParamValues] = useState<ParamValues>(() => {
    if (!selectedOp) return {};
    const defaults = defaultParamValues(selectedOp.params);
    if ('format' in defaults && selectedOp.category === 'image-convert') defaults.format = defaultImageFormat;
    if ('quality' in defaults && selectedOp.category === 'image-convert') defaults.quality = defaultImageQuality;
    return defaults;
  });

  const [running, setRunning] = useState(false);
  const [progressLabel, setProgressLabel] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const abortRef = useRef<AbortController | null>(null);

  const handleSelectOp = (id: string) => {
    setSelectedOpId(id);
    const nextOp = availableConversions.find((op) => op.id === id);
    if (nextOp) {
      const defaults = defaultParamValues(nextOp.params);
      if ('format' in defaults && nextOp.category === 'image-convert') defaults.format = defaultImageFormat;
      if ('quality' in defaults && nextOp.category === 'image-convert') defaults.quality = defaultImageQuality;
      setParamValues(defaults);
    }
    setErrorMsg('');
  };

  const runConversion = async (openInTabAfter: boolean) => {
    if (!document || !inputFormat || !selectedOp) return;
    setRunning(true);
    setErrorMsg('');
    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const inputBytes = document.bytes ?? new TextEncoder().encode(document.content);
      const normalized = normalizeParamValues(selectedOp.params, paramValues);
      const result = await selectedOp.run(
        [
          {
            name: document.name,
            path: document.path,
            bytes: inputBytes,
            format: inputFormat,
            size: inputBytes.byteLength,
          },
        ],
        normalized,
        {
          signal: controller.signal,
          progress: (p) => setProgressLabel(p.label),
          report: (msg) => setProgressLabel(msg),
          warn: () => {},
        },
      );

      if (result.outputs.length === 0) {
        setErrorMsg('Aucun fichier de sortie n’a été produit pour cette conversion.');
        return;
      }

      const first = result.outputs[0];
      if (openInTabAfter && onOpenConvertedDocument) {
        const fileObj = new File([first.bytes.slice().buffer], first.name);
        const newDoc = await loadBrowserFile(fileObj);
        if (newDoc) {
          onOpenConvertedDocument(newDoc);
          onNotify?.(`Converti et ouvert : ${first.name}`);
          onClose();
          return;
        }
      }

      for (const out of result.outputs) {
        await saveBinaryCopy(out.bytes, out.name, out.format);
      }
      onNotify?.(`${result.outputs.length} fichier(s) converti(s) enregistré(s) sans modifier l’original.`);
      onClose();
    } catch (error) {
      if ((error as { name?: string })?.name === 'AbortError') {
        setErrorMsg('Conversion annulée.');
      } else {
        setErrorMsg(error instanceof Error ? error.message : 'La conversion a échoué.');
      }
    } finally {
      setRunning(false);
      abortRef.current = null;
    }
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="quick-converter-title" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="modal-card converter-modal">
        <header className="modal-header">
          <div>
            <h2 id="quick-converter-title">Convertisseur local{document ? ` — ${document.name}` : ''}</h2>
            <p className="security-report-meta">
              Seules les conversions réellement prises en charge hors ligne sont proposées. Le fichier d’origine reste intact.
            </p>
          </div>
          <button type="button" className="icon-action" aria-label="Fermer le convertisseur" onClick={onClose}>
            <X size={17} />
          </button>
        </header>

        <div className="modal-body">
          {!document ? (
            <p className="explorer-muted">Ouvrez un fichier ou passez par l’Atelier pour convertir un lot de fichiers.</p>
          ) : availableConversions.length === 0 ? (
            <div className="security-summary-box">
              <p>
                Aucune conversion directe n’est disponible pour le format <strong>.{document.extension || 'inconnu'}</strong>.
                Noto ne propose jamais de conversion approximative non maîtrisée.
              </p>
              {onOpenFullStudio && (
                <button type="button" className="secondary-button" onClick={onOpenFullStudio}>
                  Ouvrir l’Atelier complet
                </button>
              )}
            </div>
          ) : (
            <>
              <label className="field-label">
                <span>Conversion souhaitée</span>
                <select value={selectedOp?.id ?? ''} onChange={(e) => handleSelectOp(e.target.value)}>
                  {availableConversions.map((op) => (
                    <option key={op.id} value={op.id}>{op.label}</option>
                  ))}
                </select>
              </label>

              {selectedOp && (
                <div className="security-summary-box converter-details-box">
                  <p>{selectedOp.description}</p>
                  {selectedOp.nature && (
                    <p><strong>Nature technique :</strong> {NATURE_LABELS[selectedOp.nature]}</p>
                  )}
                  {selectedOp.limits.length > 0 && (
                    <ul className="converter-limits-list">
                      {selectedOp.limits.map((lim) => <li key={lim}>{lim}</li>)}
                    </ul>
                  )}

                  {selectedOp.params.filter((p) => !p.advanced).map((param) => (
                    <div key={param.id} className="converter-param-row">
                      <span>{param.label}</span>
                      {param.kind === 'select' && (
                        <select
                          value={String(paramValues[param.id] ?? param.default)}
                          onChange={(e) => setParamValues((prev) => ({ ...prev, [param.id]: e.target.value }))}
                        >
                          {param.options.map((opt) => (
                            <option key={opt.value} value={opt.value}>{opt.label}</option>
                          ))}
                        </select>
                      )}
                      {param.kind === 'number' && (
                        <input
                          type="number"
                          min={param.min}
                          max={param.max}
                          step={param.step ?? 1}
                          value={Number(paramValues[param.id] ?? param.default)}
                          onChange={(e) => setParamValues((prev) => ({ ...prev, [param.id]: Number(e.target.value) }))}
                        />
                      )}
                      {param.kind === 'boolean' && (
                        <input
                          type="checkbox"
                          checked={Boolean(paramValues[param.id] ?? param.default)}
                          onChange={(e) => setParamValues((prev) => ({ ...prev, [param.id]: e.target.checked }))}
                        />
                      )}
                      {param.kind === 'text' && (
                        <input
                          type="text"
                          value={String(paramValues[param.id] ?? param.default)}
                          onChange={(e) => setParamValues((prev) => ({ ...prev, [param.id]: e.target.value }))}
                        />
                      )}
                    </div>
                  ))}
                </div>
              )}

              {running && (
                <p className="explorer-muted"><RefreshCw size={14} className="spin" /> {progressLabel || 'Conversion en cours…'}</p>
              )}
              {errorMsg && <p className="explorer-error" role="alert">{errorMsg}</p>}
            </>
          )}
        </div>

        <footer className="modal-footer">
          {running ? (
            <button type="button" className="secondary-button" onClick={() => abortRef.current?.abort()}>
              Annuler la conversion
            </button>
          ) : (
            <>
              {onOpenFullStudio && (
                <button type="button" className="ghost-button" onClick={onOpenFullStudio}>
                  Traitement par lot dans l’Atelier…
                </button>
              )}
              <button type="button" className="ghost-button" onClick={onClose}>
                Fermer
              </button>
              {document && selectedOp && onOpenConvertedDocument && (
                <button type="button" className="secondary-button" onClick={() => void runConversion(true)}>
                  Convertir et ouvrir dans Noto
                </button>
              )}
              {document && selectedOp && (
                <button type="button" className="primary-button" onClick={() => void runConversion(false)}>
                  Convertir et enregistrer une copie…
                </button>
              )}
            </>
          )}
        </footer>
      </div>
    </div>
  );
}
