import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getDocument, GlobalWorkerOptions, type PDFDocumentProxy, type PDFPageProxy, type RenderTask } from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import {
  Bookmark, BookOpen, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Columns2, Copy, Download,
  FileText, List, Lock, Maximize2, MessageSquare, Minimize2, Minus, Palette, Plus, Printer, RotateCcw,
  RotateCw, Rows3, Save, Search, Square, Wrench, X, ZoomIn,
} from 'lucide-react';
import type { OpenDocument } from '../types';
import { ContextMenu, type MenuEntry } from './WorkspaceTools';
import { readPdfLocalState, writePdfLocalState } from '../lib/pdfState';
import type { StatRow } from '../lib/fileStats';
import type {
  PdfDefaultSidebar,
  PdfFitMode,
  PdfScrollMode,
  PdfSpreadMode,
  PdfStageTheme,
} from '../lib/preferences';
import { setLinkPreview } from '../lib/linkPreview';
import { createOutputWriter } from '../lib/jobs/output';

GlobalWorkerOptions.workerSrc = workerUrl;

type PdfSidebarTab = 'outline' | 'bookmarks' | 'pages' | 'annotations';
interface SearchRequest { id: number; backwards: boolean }
export interface PdfTargetPageRequest { id: number; page: number }

interface PdfMatchBox {
  page: number;
  /** Coordonnées normalisées [0..1] dans le viewport non pivoté (origine haut-gauche). */
  left: number;
  top: number;
  width: number;
  height: number;
}

interface PdfSearchState {
  query: string;
  caseSensitive: boolean;
  pages: number[];
  matches: PdfMatchBox[];
  occurrences: number;
  searching: boolean;
  scannedPages: number;
  totalPages: number;
}

interface PdfOutlineEntry { title: string; page: number; depth: number }
interface RawOutlineItem { title?: string; dest?: string | unknown[] | null; items?: RawOutlineItem[] }

interface PdfPageLink {
  id: string;
  left: number;
  top: number;
  width: number;
  height: number;
  targetPage?: number;
  externalUrl?: string;
  title?: string;
}

interface PdfAnnotationSummary {
  id: string;
  page: number;
  subtype: string;
  author?: string;
  contents: string;
  fieldName?: string;
}

const EMPTY_SEARCH: PdfSearchState = {
  query: '',
  caseSensitive: false,
  pages: [],
  matches: [],
  occurrences: 0,
  searching: false,
  scannedPages: 0,
  totalPages: 0,
};

const ZOOM_PRESETS = [0.5, 0.75, 0.9, 1, 1.25, 1.5, 2, 2.5, 3];

export interface PdfViewerPreferences {
  defaultFit?: PdfFitMode;
  defaultZoom?: number;
  scrollMode?: PdfScrollMode;
  spreadMode?: PdfSpreadMode;
  defaultSidebar?: PdfDefaultSidebar;
  stageTheme?: PdfStageTheme;
}

export interface PdfViewerProps {
  document: OpenDocument;
  searchQuery: string;
  searchRequest: SearchRequest | null;
  targetPageRequest?: PdfTargetPageRequest | null;
  fileContextItems: MenuEntry[];
  onReadout?: (rows: StatRow[]) => void;
  viewerPreferences?: PdfViewerPreferences;
  onStageThemeChange?: (theme: PdfStageTheme) => void;
  onPrint?: () => void;
  onOpenInStudio?: () => void;
  fullscreenSupported?: boolean;
  isFullscreen?: boolean;
  onToggleFullscreen?: () => void;
  notify?: (message: string, kind?: 'success' | 'error') => void;
}

export function PdfViewer({
  document,
  searchQuery,
  searchRequest,
  targetPageRequest,
  fileContextItems,
  onReadout,
  viewerPreferences,
  onStageThemeChange,
  onPrint,
  onOpenInStudio,
  fullscreenSupported = false,
  isFullscreen = false,
  onToggleFullscreen,
  notify,
}: PdfViewerProps) {
  const stageRef = useRef<HTMLDivElement>(null);
  const handledRequestId = useRef(0);
  const handledTargetPageId = useRef(0);
  const programmaticScrollUntil = useRef(0);
  const pageRefs = useRef<Map<number, HTMLDivElement>>(new Map());

  const pdfIdentifier = `${document.source}:${document.path || document.name}`;
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null);
  const [pageNumber, setPageNumber] = useState(1);
  const [pageInputValue, setPageInputValue] = useState('1');
  const [pageCount, setPageCount] = useState(0);
  const [defaultPageSize, setDefaultPageSize] = useState({ width: 595, height: 842 });
  const [fitMode, setFitMode] = useState<PdfFitMode>(viewerPreferences?.defaultFit ?? 'width');
  const [zoom, setZoom] = useState(viewerPreferences?.defaultZoom ?? 1);
  const [rotation, setRotation] = useState<0 | 90 | 180 | 270>(0);
  const [scrollMode, setScrollMode] = useState<PdfScrollMode>(viewerPreferences?.scrollMode ?? 'continuous');
  const [spreadMode, setSpreadMode] = useState<PdfSpreadMode>(viewerPreferences?.spreadMode ?? 'single');
  const [stageTheme, setStageTheme] = useState<PdfStageTheme>(viewerPreferences?.stageTheme ?? 'neutral');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [passwordNeeded, setPasswordNeeded] = useState(false);
  const [passwordIncorrect, setPasswordIncorrect] = useState(false);
  const [passwordInput, setPasswordInput] = useState('');
  const [submittedPassword, setSubmittedPassword] = useState<string | undefined>(undefined);
  const [savingRotated, setSavingRotated] = useState(false);

  const [inlineSearchOpen, setInlineSearchOpen] = useState(false);
  const [inlineQuery, setInlineQuery] = useState('');
  const [caseSensitive, setCaseSensitive] = useState(false);
  const [activeMatchIndex, setActiveMatchIndex] = useState(0);
  const [searchState, setSearchState] = useState<PdfSearchState>(EMPTY_SEARCH);

  const [stageSize, setStageSize] = useState({ width: 960, height: 680 });
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number } | null>(null);
  const [outline, setOutline] = useState<PdfOutlineEntry[]>([]);
  const [outlineLoading, setOutlineLoading] = useState(true);
  const [annotationsList, setAnnotationsList] = useState<PdfAnnotationSummary[]>([]);
  const [annotationsLoading, setAnnotationsLoading] = useState(false);
  const [bookmarks, setBookmarks] = useState<number[]>([]);
  const [sidebarTab, setSidebarTab] = useState<PdfSidebarTab | null>(() => {
    const pref = viewerPreferences?.defaultSidebar;
    return pref && pref !== 'none' ? pref : null;
  });
  const [pageTextOpen, setPageTextOpen] = useState(false);
  const [pageText, setPageText] = useState('');
  const [pageTextLoading, setPageTextLoading] = useState(false);
  const [copyFeedback, setCopyFeedback] = useState('');

  const effectiveQuery = (searchQuery.trim() || (inlineSearchOpen ? inlineQuery.trim() : '')).trim();

  useEffect(() => {
    setPageInputValue(String(pageNumber));
  }, [pageNumber]);

  useEffect(() => {
    if (viewerPreferences?.stageTheme) setStageTheme(viewerPreferences.stageTheme);
  }, [viewerPreferences?.stageTheme]);

  // Relevé lu par la barre d’état et la fenêtre d’informations.
  useEffect(() => {
    onReadout?.([
      { label: 'Pages', value: pageCount ? pageCount.toLocaleString('fr-FR') : '—' },
      { label: 'Page affichée', value: pageCount ? `${pageNumber} / ${pageCount}` : '—', raw: pageNumber },
      ...(rotation !== 0 ? [{ label: 'Vue pivotée', value: `${rotation}°` }] : []),
    ]);
  }, [onReadout, pageCount, pageNumber, rotation]);

  // Reset password state when switching documents.
  useEffect(() => {
    setPasswordNeeded(false);
    setPasswordIncorrect(false);
    setPasswordInput('');
    setSubmittedPassword(undefined);
  }, [document.id]);

  // Chargement du PDF avec prise en charge des mots de passe en mémoire.
  useEffect(() => {
    setPdf(null);
    setPageCount(0);
    setPageNumber(1);
    setBookmarks([]);
    setLoading(true);
    setError('');
    setSearchState(EMPTY_SEARCH);
    setOutline([]);
    setOutlineLoading(true);
    setAnnotationsList([]);
    setPageText('');
    handledRequestId.current = 0;

    if (!document.bytes?.length) {
      setError('Ce document PDF ne contient aucune donnée lisible.');
      setOutlineLoading(false);
      setLoading(false);
      return;
    }

    const task = getDocument({
      data: document.bytes.slice(),
      password: submittedPassword,
      isEvalSupported: false,
      useSystemFonts: true,
      stopAtErrors: false,
    });

    let disposed = false;
    task.promise.then(async (loaded) => {
      if (disposed) {
        void loaded.destroy();
        return;
      }
      setPasswordNeeded(false);
      setPasswordIncorrect(false);
      setPdf(loaded);
      setPageCount(loaded.numPages);

      const saved = readPdfLocalState(pdfIdentifier);
      const initialPage = Math.max(1, Math.min(loaded.numPages || 1, saved.lastPage));
      setPageNumber(initialPage);
      setBookmarks(saved.bookmarks.filter((page) => page <= loaded.numPages));
      setRotation(saved.rotation ?? 0);
      setFitMode(saved.fitMode ?? viewerPreferences?.defaultFit ?? 'width');
      setZoom(saved.zoom ?? viewerPreferences?.defaultZoom ?? 1);
      setScrollMode(saved.scrollMode ?? viewerPreferences?.scrollMode ?? 'continuous');
      setSpreadMode(saved.spreadMode ?? viewerPreferences?.spreadMode ?? 'single');

      try {
        const firstPage = await loaded.getPage(1);
        const unit = firstPage.getViewport({ scale: 1 });
        if (!disposed) setDefaultPageSize({ width: unit.width || 595, height: unit.height || 842 });
      } catch {
        // Fallback A4 dimensions remain active.
      }

      setLoading(false);

      // Position initiale en mode continu.
      if ((saved.scrollMode ?? viewerPreferences?.scrollMode ?? 'continuous') === 'continuous' && initialPage > 1) {
        window.requestAnimationFrame(() => {
          programmaticScrollUntil.current = Date.now() + 450;
          pageRefs.current.get(initialPage)?.scrollIntoView({ block: 'start' });
        });
      }

      try {
        const items = await loaded.getOutline();
        if (!disposed && items) setOutline(await resolveOutline(loaded, items as RawOutlineItem[]));
        if (!disposed) setOutlineLoading(false);
      } catch {
        if (!disposed) {
          setOutline([]);
          setOutlineLoading(false);
        }
      }
    }).catch((err: unknown) => {
      if (disposed) return;
      const errName = (err as { name?: string })?.name;
      const errCode = (err as { code?: number })?.code;
      if (errName === 'PasswordException') {
        setPasswordNeeded(true);
        setPasswordIncorrect(errCode === 2);
        setOutlineLoading(false);
        setLoading(false);
        return;
      }
      setError('Ce fichier PDF est invalide, endommagé ou ne peut pas être ouvert.');
      setOutlineLoading(false);
      setLoading(false);
    });

    return () => {
      disposed = true;
      void task.destroy();
    };
    // viewerPreferences are intentionally read only as initial defaults on document load.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [document.id, document.bytes, pdfIdentifier, submittedPassword]);

  // Persistance locale par document (position, signets, vue).
  useEffect(() => {
    if (!pdf || !pageCount) return;
    writePdfLocalState(pdfIdentifier, {
      lastPage: pageNumber,
      bookmarks,
      ...(rotation !== 0 ? { rotation } : {}),
      fitMode,
      zoom,
      scrollMode,
      spreadMode,
    });
  }, [bookmarks, fitMode, pageCount, pageNumber, pdf, pdfIdentifier, rotation, scrollMode, spreadMode, zoom]);

  // Lecture des annotations et champs lorsque l’onglet Annotations est ouvert.
  useEffect(() => {
    if (!pdf || sidebarTab !== 'annotations') return;
    let cancelled = false;
    setAnnotationsLoading(true);
    void (async () => {
      const collected: PdfAnnotationSummary[] = [];
      const limitPages = Math.min(pdf.numPages, 150);
      for (let num = 1; num <= limitPages; num += 1) {
        if (cancelled) return;
        const page = await pdf.getPage(num);
        const annots = await page.getAnnotations();
        for (const annot of annots as Array<Record<string, unknown>>) {
          const subtype = String(annot.subtype ?? 'Note');
          if (subtype === 'Link') continue;
          const contents = String(annot.contents ?? annot.fieldValue ?? '').trim();
          const fieldName = typeof annot.fieldName === 'string' ? annot.fieldName : undefined;
          const author = typeof annot.titleObj === 'object' && annot.titleObj && 'str' in annot.titleObj
            ? String((annot.titleObj as { str?: string }).str ?? '')
            : typeof annot.title === 'string' ? annot.title : undefined;
          if (contents || fieldName) {
            collected.push({
              id: String(annot.id ?? `${num}-${collected.length}`),
              page: num,
              subtype,
              author: author || undefined,
              contents: contents || '(champ vide)',
              fieldName,
            });
          }
        }
      }
      if (!cancelled) {
        setAnnotationsList(collected);
        setAnnotationsLoading(false);
      }
    })().catch(() => {
      if (!cancelled) setAnnotationsLoading(false);
    });
    return () => { cancelled = true; };
  }, [pdf, sidebarTab]);

  // Observation de la taille de la scène de lecture.
  useEffect(() => {
    if (!stageRef.current) return;
    const observer = new ResizeObserver(([entry]) => {
      if (!entry) return;
      setStageSize({ width: entry.contentRect.width, height: entry.contentRect.height });
    });
    observer.observe(stageRef.current);
    return () => observer.disconnect();
  }, []);

  const goToPage = useCallback((value: number, smooth = false) => {
    if (!Number.isFinite(value)) return;
    const clamped = Math.max(1, Math.min(pageCount || 1, Math.floor(value)));
    setPageNumber(clamped);
    if (scrollMode === 'continuous') {
      programmaticScrollUntil.current = Date.now() + 450;
      window.requestAnimationFrame(() => {
        const node = pageRefs.current.get(clamped);
        if (node && typeof node.scrollIntoView === 'function') {
          node.scrollIntoView({ block: 'start', behavior: smooth ? 'smooth' : 'auto' });
        }
      });
    }
  }, [pageCount, scrollMode]);

  // Saut externe demandé (ex: depuis le rapport d’analyse documentaire).
  useEffect(() => {
    if (!targetPageRequest || targetPageRequest.id === handledTargetPageId.current || !pageCount) return;
    handledTargetPageId.current = targetPageRequest.id;
    goToPage(targetPageRequest.page, true);
  }, [goToPage, pageCount, targetPageRequest]);

  // Recherche asynchrone dans le PDF avec coordonnées des occurrences.
  useEffect(() => {
    if (!pdf || !effectiveQuery) {
      setSearchState(effectiveQuery
        ? { ...EMPTY_SEARCH, query: effectiveQuery, caseSensitive, totalPages: pdf?.numPages ?? 0 }
        : EMPTY_SEARCH);
      setActiveMatchIndex(0);
      return;
    }

    let cancelled = false;
    setSearchState({
      query: effectiveQuery,
      caseSensitive,
      pages: [],
      matches: [],
      occurrences: 0,
      searching: true,
      scannedPages: 0,
      totalPages: pdf.numPages,
    });

    const timeout = window.setTimeout(() => {
      void (async () => {
        const escaped = effectiveQuery.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        const flags = caseSensitive ? 'g' : 'gi';
        const expression = new RegExp(escaped, flags);
        const pages: number[] = [];
        const matches: PdfMatchBox[] = [];
        let occurrences = 0;

        for (let number = 1; number <= pdf.numPages; number += 1) {
          const page = await pdf.getPage(number);
          const unitViewport = page.getViewport({ scale: 1 });
          const content = await page.getTextContent();
          let pageOccurrences = 0;

          for (const rawItem of content.items) {
            if (!('str' in rawItem) || !rawItem.str) continue;
            const item = rawItem as { str: string; transform: number[]; width: number; height: number };
            expression.lastIndex = 0;
            let match: RegExpExecArray | null;
            while ((match = expression.exec(item.str)) !== null) {
              pageOccurrences += 1;
              if (matches.length < 600) {
                const strLen = Math.max(1, item.str.length);
                const fontSize = Math.abs(item.transform[3]) || Math.abs(item.transform[0]) || item.height || 10;
                const itemWidth = item.width > 0 ? item.width : strLen * fontSize * 0.52;
                const itemHeight = (item.height > 0 ? item.height : fontSize) * 1.25;
                const ratioStart = match.index / strLen;
                const ratioWidth = Math.max(0.08, match[0].length / strLen);
                const pdfX = item.transform[4] + itemWidth * ratioStart;
                const pdfY = item.transform[5];
                const topPx = unitViewport.height - pdfY - itemHeight * 0.85;
                matches.push({
                  page: number,
                  left: clamp01(pdfX / (unitViewport.width || 1)),
                  top: clamp01(topPx / (unitViewport.height || 1)),
                  width: clamp01((itemWidth * ratioWidth) / (unitViewport.width || 1)),
                  height: clamp01(itemHeight / (unitViewport.height || 1)),
                });
              }
              if (match[0].length === 0) expression.lastIndex += 1;
            }
          }

          if (pageOccurrences > 0) {
            pages.push(number);
            occurrences += pageOccurrences;
          }

          if (number % 8 === 0) {
            if (cancelled) return;
            setSearchState({
              query: effectiveQuery,
              caseSensitive,
              pages: [...pages],
              matches: [...matches],
              occurrences,
              searching: true,
              scannedPages: number,
              totalPages: pdf.numPages,
            });
            await new Promise<void>((resolve) => window.setTimeout(resolve, 0));
          }
          if (cancelled) return;
        }

        if (cancelled) return;
        setSearchState({
          query: effectiveQuery,
          caseSensitive,
          pages,
          matches,
          occurrences,
          searching: false,
          scannedPages: pdf.numPages,
          totalPages: pdf.numPages,
        });
        setActiveMatchIndex(0);
        if (matches.length > 0) goToPage(matches[0].page);
        else if (pages.length > 0) goToPage(pages[0]);
      })().catch(() => {
        if (!cancelled) setSearchState({ ...EMPTY_SEARCH, query: effectiveQuery, totalPages: pdf.numPages });
      });
    }, 160);

    return () => {
      cancelled = true;
      window.clearTimeout(timeout);
    };
  }, [caseSensitive, effectiveQuery, goToPage, pdf]);

  const stepSearchMatch = useCallback((backwards: boolean) => {
    if (searchState.matches.length > 0) {
      const nextIdx = backwards
        ? (activeMatchIndex - 1 + searchState.matches.length) % searchState.matches.length
        : (activeMatchIndex + 1) % searchState.matches.length;
      setActiveMatchIndex(nextIdx);
      goToPage(searchState.matches[nextIdx].page, true);
      return;
    }
    if (!searchState.pages.length) return;
    const currentIndex = searchState.pages.indexOf(pageNumber);
    const nextIndex = backwards
      ? (currentIndex < 0 ? searchState.pages.length - 1 : (currentIndex - 1 + searchState.pages.length) % searchState.pages.length)
      : (currentIndex < 0 ? 0 : (currentIndex + 1) % searchState.pages.length);
    goToPage(searchState.pages[nextIndex], true);
  }, [activeMatchIndex, goToPage, pageNumber, searchState.matches, searchState.pages]);

  useEffect(() => {
    if (!searchRequest || searchRequest.id === handledRequestId.current || searchState.query !== effectiveQuery) return;
    handledRequestId.current = searchRequest.id;
    stepSearchMatch(searchRequest.backwards);
  }, [effectiveQuery, searchRequest, searchState.query, stepSearchMatch]);

  // Extraction du texte sélectionnable de la page courante.
  useEffect(() => {
    if (!pdf || !pageTextOpen) return;
    let cancelled = false;
    setPageText('');
    setCopyFeedback('');
    setPageTextLoading(true);
    void pdf.getPage(pageNumber).then((page) => page.getTextContent()).then((content) => {
      if (cancelled) return;
      let result = '';
      let previousY: number | null = null;
      for (const item of content.items) {
        if (!('str' in item) || !item.str) continue;
        const y = item.transform?.[5] ?? null;
        if (result && y !== null && previousY !== null && Math.abs(y - previousY) > 2) result += '\n';
        else if (result && !result.endsWith('\n')) result += ' ';
        result += item.str;
        previousY = y;
      }
      setPageText(result || 'Aucun texte extractible sur cette page.');
    }).catch(() => {
      if (!cancelled) setPageText('Impossible d’extraire le texte de cette page.');
    }).finally(() => { if (!cancelled) setPageTextLoading(false); });
    return () => { cancelled = true; };
  }, [pageNumber, pageTextOpen, pdf]);

  // Navigation clavier (flèches / PageUp / PageDown / Home / End / Ctrl + +/- / 0).
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target;
      if (target instanceof HTMLElement && (target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName))) return;
      if ((event.ctrlKey || event.metaKey) && (event.key === '+' || event.key === '=')) {
        event.preventDefault();
        setFitMode('actual');
        setZoom((v) => Math.min(3.5, Math.round((v + 0.15) * 100) / 100));
        return;
      }
      if ((event.ctrlKey || event.metaKey) && event.key === '-') {
        event.preventDefault();
        setFitMode('actual');
        setZoom((v) => Math.max(0.3, Math.round((v - 0.15) * 100) / 100));
        return;
      }
      if ((event.ctrlKey || event.metaKey) && event.key === '0') {
        event.preventDefault();
        setFitMode('width');
        setZoom(1);
        return;
      }
      const step = spreadMode === 'double' && scrollMode === 'single' ? 2 : 1;
      if (event.key === 'ArrowRight' || (scrollMode === 'single' && event.key === 'PageDown')) {
        event.preventDefault();
        goToPage(Math.min(pageCount || 1, pageNumber + step));
      } else if (event.key === 'ArrowLeft' || (scrollMode === 'single' && event.key === 'PageUp')) {
        event.preventDefault();
        goToPage(Math.max(1, pageNumber - step));
      } else if (event.key === 'Home') {
        event.preventDefault();
        goToPage(1);
      } else if (event.key === 'End' && pageCount > 0) {
        event.preventDefault();
        goToPage(pageCount);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [goToPage, pageCount, pageNumber, scrollMode, spreadMode]);

  // Échelle effective commune.
  const effectiveScale = useMemo(() => {
    const rotatedQuarter = rotation === 90 || rotation === 270;
    const unitW = rotatedQuarter ? defaultPageSize.height : defaultPageSize.width;
    const unitH = rotatedQuarter ? defaultPageSize.width : defaultPageSize.height;
    const columns = spreadMode === 'double' && pageCount > 1 ? 2 : 1;
    const availableWidth = Math.max(180, (stageSize.width - (columns === 2 ? 84 : 56)) / columns);
    const availableHeight = Math.max(180, stageSize.height - 48);
    const widthScale = availableWidth / Math.max(1, unitW);
    const heightScale = availableHeight / Math.max(1, unitH);
    const baseScale = fitMode === 'actual' ? 1 : fitMode === 'page' ? Math.min(widthScale, heightScale) : widthScale;
    return Math.max(0.25, Math.min(3.5, baseScale * zoom));
  }, [defaultPageSize.height, defaultPageSize.width, fitMode, pageCount, rotation, spreadMode, stageSize.height, stageSize.width, zoom]);

  const effectivePercent = Math.round(effectiveScale * 100);

  // Mise à jour automatique du numéro de page pendant le défilement continu.
  const handleStageScroll = useCallback(() => {
    if (scrollMode !== 'continuous' || Date.now() < programmaticScrollUntil.current) return;
    const stage = stageRef.current;
    if (!stage || !pageCount) return;
    const stageRect = stage.getBoundingClientRect();
    const probeY = stageRect.top + Math.min(180, stageRect.height * 0.35);
    let bestPage = pageNumber;
    let bestDistance = Number.POSITIVE_INFINITY;
    for (const [num, element] of pageRefs.current.entries()) {
      const rect = element.getBoundingClientRect();
      if (rect.top <= probeY && rect.bottom >= probeY) {
        bestPage = num;
        bestDistance = 0;
        break;
      }
      const dist = Math.abs(rect.top - probeY);
      if (dist < bestDistance) {
        bestDistance = dist;
        bestPage = num;
      }
    }
    if (bestPage !== pageNumber) setPageNumber(bestPage);
  }, [pageCount, pageNumber, scrollMode]);

  const isBookmarked = bookmarks.includes(pageNumber);
  const toggleBookmark = useCallback(() => {
    setBookmarks((current) => current.includes(pageNumber)
      ? current.filter((page) => page !== pageNumber)
      : [...current, pageNumber].sort((left, right) => left - right).slice(0, 100));
  }, [pageNumber]);

  const rotateView = useCallback((delta: -90 | 90) => {
    setRotation((current) => (((current + delta) % 360 + 360) % 360) as 0 | 90 | 180 | 270);
  }, []);

  const exportCopy = useCallback(async () => {
    if (!document.bytes?.length) return;
    try {
      const writer = await createOutputWriter({});
      const baseName = document.name.replace(/\.pdf$/i, '') || 'document';
      const written = await writer.write({
        name: `${baseName}-copie.pdf`,
        bytes: document.bytes,
        format: 'pdf',
        note: 'Copie conforme du PDF',
      });
      notify?.(`Copie exportée : ${written.name}.`);
    } catch (err) {
      notify?.(err instanceof Error ? err.message : 'Impossible d’exporter une copie de ce PDF.', 'error');
    }
  }, [document.bytes, document.name, notify]);

  const saveRotatedCopy = useCallback(async () => {
    if (!document.bytes?.length || rotation === 0 || savingRotated) return;
    setSavingRotated(true);
    try {
      const { PDFDocument, degrees } = await import('pdf-lib');
      const pdfDoc = await PDFDocument.load(document.bytes);
      for (const page of pdfDoc.getPages()) {
        const currentAngle = page.getRotation().angle;
        page.setRotation(degrees((currentAngle + rotation) % 360));
      }
      const rotatedBytes = await pdfDoc.save();
      const writer = await createOutputWriter({});
      const baseName = document.name.replace(/\.pdf$/i, '') || 'document';
      const written = await writer.write({
        name: `${baseName}-pivote-${rotation}.pdf`,
        bytes: rotatedBytes,
        format: 'pdf',
        note: `Rotation permanente de ${rotation}°`,
      });
      notify?.(`Copie pivotée enregistrée : ${written.name}. Le fichier original reste intact.`);
    } catch (err) {
      notify?.(
        err instanceof Error
          ? `Impossible d’enregistrer la rotation permanente : ${err.message}`
          : 'Ce PDF (par ex. chiffré) ne peut pas être réécrit localement.',
        'error',
      );
    } finally {
      setSavingRotated(false);
    }
  }, [document.bytes, document.name, notify, rotation, savingRotated]);

  const copyPageText = useCallback(async () => {
    if (!navigator.clipboard?.writeText) { setCopyFeedback('Presse-papiers indisponible.'); return; }
    try {
      await navigator.clipboard.writeText(pageText);
      setCopyFeedback('Texte copié.');
      window.setTimeout(() => setCopyFeedback(''), 1_800);
    } catch {
      setCopyFeedback('Copie refusée par le système.');
    }
  }, [pageText]);

  const changeStageTheme = (nextTheme: PdfStageTheme) => {
    setStageTheme(nextTheme);
    onStageThemeChange?.(nextTheme);
  };

  const pdfContextItems: MenuEntry[] = [
    ...fileContextItems,
    { id: 'previous-page', label: 'Page précédente', shortcut: '←', disabled: pageNumber <= 1, onSelect: () => goToPage(pageNumber - 1) },
    { id: 'next-page', label: 'Page suivante', shortcut: '→', disabled: pageNumber >= pageCount, onSelect: () => goToPage(pageNumber + 1) },
    { id: 'toggle-page-bookmark', label: isBookmarked ? 'Retirer le signet de cette page' : 'Ajouter un signet à cette page', icon: <Bookmark size={15} />, dividerBefore: true, onSelect: toggleBookmark },
    { id: 'rotate-pdf-left', label: 'Pivoter la vue à gauche (90°)', icon: <RotateCcw size={15} />, dividerBefore: true, onSelect: () => rotateView(-90) },
    { id: 'rotate-pdf-right', label: 'Pivoter la vue à droite (90°)', icon: <RotateCw size={15} />, onSelect: () => rotateView(90) },
    { id: 'toggle-scroll-mode', label: scrollMode === 'continuous' ? 'Passer en lecture page par page' : 'Activer le défilement continu', icon: <Rows3 size={15} />, onSelect: () => setScrollMode((m) => (m === 'continuous' ? 'single' : 'continuous')) },
    { id: 'toggle-spread-mode', label: spreadMode === 'double' ? 'Afficher sur une seule colonne' : 'Afficher en double page', icon: <Columns2 size={15} />, disabled: pageCount < 2, onSelect: () => setSpreadMode((m) => (m === 'double' ? 'single' : 'double')) },
    { id: 'toggle-pdf-text', label: pageTextOpen ? 'Masquer le texte de la page' : 'Afficher le texte sélectionnable', icon: <Copy size={15} />, dividerBefore: true, disabled: !pageTextOpen && !pdf, onSelect: () => setPageTextOpen((open) => !open) },
    { id: 'copy-pdf-page-text', label: 'Copier le texte de la page', icon: <Copy size={15} />, disabled: !pageText || pageTextLoading || pageText.startsWith('Aucun') || pageText.startsWith('Impossible'), onSelect: () => void copyPageText() },
    { id: 'zoom-in', label: 'Augmenter le zoom', icon: <Plus size={15} />, dividerBefore: true, onSelect: () => { setFitMode('actual'); setZoom((value) => Math.min(3.5, Math.round((value + 0.15) * 100) / 100)); } },
    { id: 'zoom-out', label: 'Réduire le zoom', icon: <Minus size={15} />, onSelect: () => { setFitMode('actual'); setZoom((value) => Math.max(0.3, Math.round((value - 0.15) * 100) / 100)); } },
    { id: 'fit-width', label: 'Ajuster à la largeur', icon: <ZoomIn size={15} />, onSelect: () => { setFitMode('width'); setZoom(1); } },
  ];

  const searchLabel = effectiveQuery
    ? searchState.query !== effectiveQuery
      ? 'Recherche…'
      : searchState.searching
        ? `Recherche ${searchState.scannedPages}/${searchState.totalPages} p.${searchState.occurrences ? ` · ${searchState.occurrences}` : ''}`
        : searchState.occurrences
          ? searchState.matches.length > 0
            ? `${activeMatchIndex + 1} / ${searchState.occurrences} (${searchState.pages.length} p.)`
            : `${searchState.occurrences} résultat${searchState.occurrences > 1 ? 's' : ''} · ${searchState.pages.length} p.`
          : 'Aucun résultat'
    : '';

  // Liste des pages affichées dans la scène.
  const displayedPages = useMemo(() => {
    if (!pageCount) return [];
    if (scrollMode === 'continuous') {
      return Array.from({ length: pageCount }, (_, i) => i + 1);
    }
    if (spreadMode === 'double' && pageCount > 1) {
      const first = pageNumber % 2 === 0 ? Math.max(1, pageNumber - 1) : pageNumber;
      return first + 1 <= pageCount ? [first, first + 1] : [first];
    }
    return [pageNumber];
  }, [pageCount, pageNumber, scrollMode, spreadMode]);

  // Groupes de lignes de pages (1 ou 2 par rangée).
  const pageRows = useMemo(() => {
    if (spreadMode !== 'double' || pageCount <= 1) {
      return displayedPages.map((p) => [p]);
    }
    const rows: number[][] = [];
    for (let i = 0; i < displayedPages.length; i += 2) {
      rows.push(displayedPages.slice(i, i + 2));
    }
    return rows;
  }, [displayedPages, pageCount, spreadMode]);

  return (
    <div
      className={`pdf-viewer pdf-stage-theme-${stageTheme}`}
      onContextMenu={(event) => {
        event.preventDefault();
        event.stopPropagation();
        setContextMenu({ x: event.clientX, y: event.clientY });
      }}
    >
      {sidebarTab && (
        <aside className="pdf-sidebar" aria-label="Navigation du PDF">
          <div className="pdf-sidebar-heading">
            <strong>
              {sidebarTab === 'outline'
                ? 'Sommaire'
                : sidebarTab === 'bookmarks'
                  ? 'Signets'
                  : sidebarTab === 'annotations'
                    ? 'Annotations & champs'
                    : 'Miniatures'}
            </strong>
            <button
              className="tool-button"
              type="button"
              title="Fermer le panneau"
              aria-label="Fermer le panneau latéral du PDF"
              onClick={() => setSidebarTab(null)}
            >
              <X size={14} />
            </button>
          </div>
          <div className="pdf-sidebar-content">
            {sidebarTab === 'outline' && (
              outlineLoading ? (
                <div className="pdf-sidebar-empty">Lecture du sommaire…</div>
              ) : outline.length ? (
                outline.map((item, index) => (
                  <button
                    className={`pdf-outline-item ${item.page === pageNumber ? 'is-active' : ''}`}
                    type="button"
                    key={`${item.title}-${item.page}-${index}`}
                    style={{ paddingLeft: `${10 + item.depth * 12}px` }}
                    title={`${item.title} · page ${item.page}`}
                    onClick={() => goToPage(item.page, true)}
                  >
                    <span>{item.title || `Page ${item.page}`}</span>
                    <small>{item.page}</small>
                  </button>
                ))
              ) : (
                <div className="pdf-sidebar-empty">Ce PDF ne contient pas de sommaire intégré.</div>
              )
            )}
            {sidebarTab === 'bookmarks' && (
              loading ? (
                <div className="pdf-sidebar-empty">Lecture des signets…</div>
              ) : bookmarks.length ? (
                bookmarks.map((page) => (
                  <div className="pdf-bookmark-item" key={page}>
                    <button type="button" onClick={() => goToPage(page, true)}>
                      <Bookmark size={13} />
                      <span>Page {page}</span>
                    </button>
                    <button
                      className="pdf-bookmark-remove"
                      type="button"
                      title={`Retirer le signet de la page ${page}`}
                      aria-label={`Retirer le signet de la page ${page}`}
                      onClick={() => setBookmarks((current) => current.filter((item) => item !== page))}
                    >
                      <X size={13} />
                    </button>
                  </div>
                ))
              ) : (
                <div className="pdf-sidebar-empty">Ajoutez un signet depuis la barre d’outils pour le retrouver ici.</div>
              )
            )}
            {sidebarTab === 'annotations' && (
              annotationsLoading ? (
                <div className="pdf-sidebar-empty">Inspection des annotations et champs…</div>
              ) : annotationsList.length ? (
                annotationsList.map((annot) => (
                  <button
                    key={annot.id}
                    type="button"
                    className={`pdf-outline-item ${annot.page === pageNumber ? 'is-active' : ''}`}
                    onClick={() => goToPage(annot.page, true)}
                    title={`${annot.subtype}${annot.author ? ` (${annot.author})` : ''} — page ${annot.page}`}
                  >
                    <span>
                      <strong>{annot.fieldName ? `Champ « ${annot.fieldName} »` : annot.subtype}</strong> : {annot.contents.slice(0, 90)}
                    </span>
                    <small>p.{annot.page}</small>
                  </button>
                ))
              ) : (
                <div className="pdf-sidebar-empty">Aucune annotation ni champ de formulaire renseigné détecté.</div>
              )
            )}
            {sidebarTab === 'pages' && (
              <PdfThumbnailList pdf={pdf} pageCount={pageCount} currentPage={pageNumber} onSelect={(p) => goToPage(p, true)} />
            )}
          </div>
        </aside>
      )}

      <div className="pdf-main">
        <div className="viewer-tools pdf-tools" role="toolbar" aria-label="Barre d’outils du lecteur PDF">
          <div className="tool-group pdf-nav-tabs" aria-label="Panneaux latéraux PDF">
            <button className={`tool-button ${sidebarTab === 'pages' ? 'is-selected' : ''}`} type="button" title="Miniatures des pages" aria-label="Afficher les miniatures des pages" aria-pressed={sidebarTab === 'pages'} onClick={() => setSidebarTab((c) => (c === 'pages' ? null : 'pages'))}><BookOpen size={15} /></button>
            <button className={`tool-button ${sidebarTab === 'outline' ? 'is-selected' : ''}`} type="button" title="Sommaire et table des matières" aria-label="Afficher le sommaire" aria-pressed={sidebarTab === 'outline'} onClick={() => setSidebarTab((c) => (c === 'outline' ? null : 'outline'))}><List size={15} /></button>
            <button className={`tool-button ${sidebarTab === 'bookmarks' ? 'is-selected' : ''}`} type="button" title="Signets personnels" aria-label="Afficher les signets" aria-pressed={sidebarTab === 'bookmarks'} onClick={() => setSidebarTab((c) => (c === 'bookmarks' ? null : 'bookmarks'))}><Bookmark size={15} /></button>
            <button className={`tool-button ${sidebarTab === 'annotations' ? 'is-selected' : ''}`} type="button" title="Annotations et champs de formulaire" aria-label="Afficher les annotations et champs" aria-pressed={sidebarTab === 'annotations'} onClick={() => setSidebarTab((c) => (c === 'annotations' ? null : 'annotations'))}><MessageSquare size={15} /></button>
          </div>

          <div className="tool-group">
            <button className="tool-button" type="button" title="Page précédente (←)" aria-label="Page précédente" disabled={pageNumber <= 1} onClick={() => goToPage(pageNumber - 1)}><ChevronLeft size={17} /></button>
            <label className="page-input-label">
              <input
                aria-label="Numéro de page"
                type="number"
                min={1}
                max={pageCount || 1}
                value={pageInputValue}
                onChange={(event) => {
                  setPageInputValue(event.target.value);
                  const parsed = Number(event.target.value);
                  if (Number.isInteger(parsed) && parsed >= 1 && parsed <= (pageCount || 1)) {
                    goToPage(parsed);
                  }
                }}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') goToPage(Number(pageInputValue), true);
                }}
                onBlur={() => goToPage(Number(pageInputValue) || pageNumber)}
              />
              <span>/ {pageCount || '—'}</span>
            </label>
            <button className="tool-button" type="button" title="Page suivante (→)" aria-label="Page suivante" disabled={pageNumber >= pageCount} onClick={() => goToPage(pageNumber + 1)}><ChevronRight size={17} /></button>
            <button className={`tool-button pdf-bookmark-toggle ${isBookmarked ? 'is-selected' : ''}`} type="button" title={isBookmarked ? 'Retirer le signet' : 'Ajouter un signet'} aria-label={isBookmarked ? 'Retirer le signet de cette page' : 'Ajouter un signet à cette page'} aria-pressed={isBookmarked} onClick={toggleBookmark}><Bookmark size={15} fill={isBookmarked ? 'currentColor' : 'none'} /></button>
          </div>

          <div className="tool-group pdf-zoom-group">
            <button className="tool-button" type="button" title="Réduire le zoom (Ctrl+-)" aria-label="Réduire le zoom" onClick={() => { setFitMode('actual'); setZoom((value) => Math.max(0.3, Math.round((value - 0.1) * 100) / 100)); }}><Minus size={15} /></button>
            <select
              className="fit-select zoom-preset-select"
              aria-label="Niveau de zoom"
              value={fitMode === 'actual' && ZOOM_PRESETS.includes(zoom) ? String(zoom) : 'custom'}
              onChange={(event) => {
                const next = Number(event.target.value);
                if (Number.isFinite(next) && next > 0) {
                  setFitMode('actual');
                  setZoom(next);
                }
              }}
            >
              <option value="custom" disabled>{effectivePercent} %</option>
              {ZOOM_PRESETS.map((preset) => (
                <option key={preset} value={String(preset)}>{Math.round(preset * 100)} %</option>
              ))}
            </select>
            <button className="tool-button" type="button" title="Augmenter le zoom (Ctrl++)" aria-label="Augmenter le zoom" onClick={() => { setFitMode('actual'); setZoom((value) => Math.min(3.5, Math.round((value + 0.1) * 100) / 100)); }}><Plus size={15} /></button>
            <span className="tool-divider" />
            <button className={`tool-button ${fitMode === 'width' ? 'is-selected' : ''}`} type="button" title="Ajuster à la largeur" aria-label="Ajuster à la largeur" onClick={() => { setFitMode('width'); setZoom(1); }}><ZoomIn size={15} /></button>
            <select className="fit-select" aria-label="Ajustement de la page" value={fitMode} onChange={(event) => { setFitMode(event.target.value as PdfFitMode); setZoom(1); }}>
              <option value="width">Largeur</option>
              <option value="page">Page entière</option>
              <option value="actual">Taille réelle (100 %)</option>
            </select>
          </div>

          <div className="tool-group pdf-layout-group" aria-label="Affichage et rotation">
            <button
              className={`tool-button ${scrollMode === 'continuous' ? 'is-selected' : ''}`}
              type="button"
              title={scrollMode === 'continuous' ? 'Défilement continu activé (cliquer pour page par page)' : 'Mode page par page (cliquer pour défilement continu)'}
              aria-label={scrollMode === 'continuous' ? 'Passer en mode page par page' : 'Activer le défilement continu'}
              aria-pressed={scrollMode === 'continuous'}
              onClick={() => setScrollMode((m) => (m === 'continuous' ? 'single' : 'continuous'))}
            >
              {scrollMode === 'continuous' ? <Rows3 size={15} /> : <Square size={14} />}
            </button>
            <button
              className={`tool-button ${spreadMode === 'double' ? 'is-selected' : ''}`}
              type="button"
              disabled={pageCount < 2}
              title={spreadMode === 'double' ? 'Vue double page activée' : 'Activer la vue double page'}
              aria-label="Basculer l’affichage double page"
              aria-pressed={spreadMode === 'double'}
              onClick={() => setSpreadMode((m) => (m === 'double' ? 'single' : 'double'))}
            >
              <Columns2 size={15} />
            </button>
            <button className="tool-button" type="button" title="Pivoter la vue à gauche (-90°, sans modifier le fichier)" aria-label="Pivoter la vue à gauche" onClick={() => rotateView(-90)}><RotateCcw size={15} /></button>
            <button className="tool-button" type="button" title="Pivoter la vue à droite (+90°, sans modifier le fichier)" aria-label="Pivoter la vue à droite" onClick={() => rotateView(90)}><RotateCw size={15} /></button>
            {rotation !== 0 && (
              <button
                className="tool-button pdf-save-rotation"
                type="button"
                disabled={savingRotated}
                title={`Enregistrer une nouvelle copie PDF avec la rotation ${rotation}° appliquée`}
                onClick={() => void saveRotatedCopy()}
              >
                <Save size={14} />
                <span>{savingRotated ? 'Copie…' : `Copie ${rotation}°`}</span>
              </button>
            )}
          </div>

          <div className="tool-group pdf-comfort-actions">
            <label className="pdf-theme-picker" title="Arrière-plan de lecture PDF">
              <Palette size={14} aria-hidden="true" />
              <select
                className="fit-select"
                aria-label="Thème de fond du lecteur PDF"
                value={stageTheme}
                onChange={(e) => changeStageTheme(e.target.value as PdfStageTheme)}
              >
                <option value="neutral">Neutre</option>
                <option value="light">Clair</option>
                <option value="sepia">Confort (sépia)</option>
                <option value="dark">Sombre</option>
              </select>
            </label>

            <button
              className={`tool-button ${inlineSearchOpen || Boolean(searchQuery.trim()) ? 'is-selected' : ''}`}
              type="button"
              title="Rechercher dans ce PDF"
              aria-label="Rechercher dans ce PDF"
              aria-pressed={inlineSearchOpen}
              onClick={() => setInlineSearchOpen((v) => !v)}
            >
              <Search size={15} />
            </button>

            <button
              className={`tool-button pdf-text-toggle ${pageTextOpen ? 'is-selected' : ''}`}
              type="button"
              title="Afficher le texte sélectionnable de la page"
              aria-label="Afficher ou masquer le texte de la page"
              aria-pressed={pageTextOpen}
              onClick={() => setPageTextOpen((open) => !open)}
            >
              <FileText size={15} />
              <span>Texte</span>
            </button>

            {onPrint && (
              <button className="tool-button" type="button" title="Imprimer ce PDF (Ctrl+P)" aria-label="Imprimer depuis le lecteur PDF" onClick={onPrint}>
                <Printer size={15} />
              </button>
            )}
            <button className="tool-button" type="button" title="Exporter / enregistrer une copie du PDF" aria-label="Exporter une copie du PDF" onClick={() => void exportCopy()}>
              <Download size={15} />
            </button>
            {onOpenInStudio && (
              <button className="tool-button" type="button" title="Ouvrir dans l’Atelier PDF (fusion, découpe, compression, caviardage…)" aria-label="Ouvrir dans l’Atelier PDF" onClick={onOpenInStudio}>
                <Wrench size={15} />
              </button>
            )}
            {fullscreenSupported && onToggleFullscreen && (
              <button className="tool-button" type="button" title={isFullscreen ? 'Quitter le plein écran (F11)' : 'Plein écran (F11)'} aria-label={isFullscreen ? 'Quitter le plein écran PDF' : 'Plein écran PDF'} onClick={onToggleFullscreen}>
                {isFullscreen ? <Minimize2 size={15} /> : <Maximize2 size={15} />}
              </button>
            )}
          </div>

          {searchLabel && !inlineSearchOpen && (
            <span className="pdf-search-count" aria-live="polite">
              <Search size={12} />{searchLabel}
            </span>
          )}
        </div>

        {inlineSearchOpen && !searchQuery.trim() && (
          <div className="pdf-inline-searchbar" role="search" aria-label="Recherche interne au PDF">
            <Search size={14} />
            <input
              type="search"
              value={inlineQuery}
              onChange={(event) => setInlineQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') stepSearchMatch(event.shiftKey);
                if (event.key === 'Escape') setInlineSearchOpen(false);
              }}
              placeholder="Rechercher du texte dans le PDF…"
              aria-label="Rechercher du texte dans le PDF"
              autoFocus
            />
            <button
              type="button"
              className={`search-option ${caseSensitive ? 'selected' : ''}`}
              title="Respecter la casse"
              aria-pressed={caseSensitive}
              onClick={() => setCaseSensitive((v) => !v)}
            >
              Aa
            </button>
            <span className="pdf-inline-search-status" aria-live="polite">{searchLabel || 'Saisissez un terme'}</span>
            <button type="button" className="tool-button" title="Occurrence précédente" aria-label="Occurrence PDF précédente" disabled={!searchState.occurrences} onClick={() => stepSearchMatch(true)}><ChevronUp size={14} /></button>
            <button type="button" className="tool-button" title="Occurrence suivante" aria-label="Occurrence PDF suivante" disabled={!searchState.occurrences} onClick={() => stepSearchMatch(false)}><ChevronDown size={14} /></button>
            <button type="button" className="tool-button" title="Fermer la recherche PDF" aria-label="Fermer la recherche PDF" onClick={() => { setInlineSearchOpen(false); setInlineQuery(''); }}><X size={14} /></button>
          </div>
        )}

        <div className={`pdf-main-content ${pageTextOpen ? 'with-page-text' : ''}`}>
          <div className={`pdf-stage is-${scrollMode}`} ref={stageRef} onScroll={handleStageScroll}>
            {passwordNeeded ? (
              <form
                className="pdf-password-card"
                onSubmit={(event) => {
                  event.preventDefault();
                  if (!passwordInput) return;
                  setLoading(true);
                  setSubmittedPassword(passwordInput);
                }}
              >
                <span className="pdf-password-icon"><Lock size={22} /></span>
                <h3>Ce PDF est protégé par un mot de passe</h3>
                <p>Saisissez le mot de passe pour déverrouiller l’affichage localement en mémoire. Il n’est ni enregistré ni transmis.</p>
                {passwordIncorrect && <div className="pdf-password-error" role="alert">Le mot de passe saisi est incorrect.</div>}
                <div className="pdf-password-row">
                  <input
                    type="password"
                    value={passwordInput}
                    onChange={(event) => setPasswordInput(event.target.value)}
                    placeholder="Mot de passe du document"
                    aria-label="Mot de passe du PDF"
                    autoFocus
                  />
                  <button type="submit" className="primary-button" disabled={!passwordInput}>Déverrouiller</button>
                </div>
              </form>
            ) : error ? (
              <div className="viewer-empty">{error}</div>
            ) : loading ? (
              <div className="viewer-empty"><span className="loading-dot" />Préparation du document…</div>
            ) : (
              <div className={`pdf-pages-track is-${spreadMode}`}>
                {pageRows.map((row) => (
                  <div className={`pdf-page-row ${row.length === 2 ? 'is-double' : 'is-single'}`} key={row.join('-')}>
                    {row.map((num) => {
                      const shouldRender = scrollMode === 'single' || Math.abs(num - pageNumber) <= 3;
                      const pageMatches = searchState.matches.filter((m) => m.page === num);
                      const activeBox = searchState.matches[activeMatchIndex];
                      return (
                        <PdfPageSurface
                          key={num}
                          pdf={pdf}
                          pageNumber={num}
                          scale={effectiveScale}
                          rotation={rotation}
                          defaultSize={defaultPageSize}
                          shouldRender={shouldRender}
                          isCurrent={num === pageNumber}
                          matches={pageMatches}
                          activeMatch={activeBox && activeBox.page === num ? activeBox : null}
                          onNavigatePage={(target) => goToPage(target, true)}
                          registerRef={(node) => {
                            if (node) pageRefs.current.set(num, node);
                            else pageRefs.current.delete(num);
                          }}
                        />
                      );
                    })}
                  </div>
                ))}
              </div>
            )}
          </div>

          {pageTextOpen && (
            <section className="pdf-page-text" aria-label={`Texte de la page ${pageNumber}`}>
              <div className="pdf-page-text-heading">
                <strong>Texte de la page {pageNumber}</strong>
                <button
                  className="subtle-button"
                  type="button"
                  disabled={pageTextLoading || !pageText || pageText.startsWith('Aucun') || pageText.startsWith('Impossible')}
                  onClick={() => void copyPageText()}
                >
                  <Copy size={13} />{copyFeedback || 'Copier'}
                </button>
              </div>
              <textarea readOnly value={pageTextLoading ? 'Extraction du texte…' : pageText} aria-label="Texte sélectionnable extrait du PDF" />
            </section>
          )}
        </div>
      </div>
      {contextMenu && <ContextMenu position={contextMenu} items={pdfContextItems} onClose={() => setContextMenu(null)} />}
    </div>
  );
}

interface PdfPageSurfaceProps {
  pdf: PDFDocumentProxy | null;
  pageNumber: number;
  scale: number;
  rotation: 0 | 90 | 180 | 270;
  defaultSize: { width: number; height: number };
  shouldRender: boolean;
  isCurrent: boolean;
  matches: PdfMatchBox[];
  activeMatch: PdfMatchBox | null;
  onNavigatePage: (page: number) => void;
  registerRef: (node: HTMLDivElement | null) => void;
}

function PdfPageSurface({
  pdf,
  pageNumber,
  scale,
  rotation,
  defaultSize,
  shouldRender,
  isCurrent,
  matches,
  activeMatch,
  onNavigatePage,
  registerRef,
}: PdfPageSurfaceProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [unitSize, setUnitSize] = useState(defaultSize);
  const [links, setLinks] = useState<PdfPageLink[]>([]);
  const [renderFailed, setRenderFailed] = useState(false);

  const rotatedQuarter = rotation === 90 || rotation === 270;
  const displayWidth = Math.max(40, Math.round((rotatedQuarter ? unitSize.height : unitSize.width) * scale));
  const displayHeight = Math.max(40, Math.round((rotatedQuarter ? unitSize.width : unitSize.height) * scale));

  useEffect(() => {
    setUnitSize(defaultSize);
  }, [defaultSize]);

  useEffect(() => {
    if (!pdf || !shouldRender || !canvasRef.current) return;
    let cancelled = false;
    let renderTask: RenderTask | undefined;
    const canvas = canvasRef.current;

    setRenderFailed(false);
    pdf.getPage(pageNumber).then(async (page: PDFPageProxy) => {
      if (cancelled) return;
      const baseUnit = page.getViewport({ scale: 1 });
      setUnitSize({ width: baseUnit.width || defaultSize.width, height: baseUnit.height || defaultSize.height });

      const totalRotation = ((page.rotate + rotation) % 360 + 360) % 360;
      const viewport = page.getViewport({ scale, rotation: totalRotation });
      const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
      const context = canvas.getContext('2d', { alpha: false });
      if (!context) throw new Error('Canvas indisponible');

      canvas.width = Math.max(1, Math.round(viewport.width * pixelRatio));
      canvas.height = Math.max(1, Math.round(viewport.height * pixelRatio));
      canvas.style.width = `${Math.round(viewport.width)}px`;
      canvas.style.height = `${Math.round(viewport.height)}px`;
      context.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
      context.fillStyle = '#ffffff';
      context.fillRect(0, 0, viewport.width, viewport.height);

      renderTask = page.render({ canvasContext: context, viewport });
      await renderTask.promise;

      // Liens internes et externes présents sur la page.
      if (cancelled) return;
      try {
        const annots = await page.getAnnotations();
        const extractedLinks: PdfPageLink[] = [];
        for (const rawAnnot of annots as Array<Record<string, unknown>>) {
          if (rawAnnot.subtype !== 'Link' || !Array.isArray(rawAnnot.rect) || rawAnnot.rect.length < 4) continue;
          const rect = viewport.convertToViewportRectangle(rawAnnot.rect as number[]);
          const minX = Math.min(rect[0], rect[2]);
          const maxX = Math.max(rect[0], rect[2]);
          const minY = Math.min(rect[1], rect[3]);
          const maxY = Math.max(rect[1], rect[3]);
          const w = Math.max(4, maxX - minX);
          const h = Math.max(4, maxY - minY);

          if (typeof rawAnnot.url === 'string' && /^(https?:|mailto:)/i.test(rawAnnot.url)) {
            extractedLinks.push({
              id: String(rawAnnot.id ?? `${pageNumber}-${extractedLinks.length}`),
              left: minX / Math.max(1, viewport.width),
              top: minY / Math.max(1, viewport.height),
              width: w / Math.max(1, viewport.width),
              height: h / Math.max(1, viewport.height),
              externalUrl: rawAnnot.url,
              title: rawAnnot.url,
            });
          } else if (rawAnnot.dest) {
            const destPage = await resolveSingleDestination(pdf, rawAnnot.dest);
            if (destPage && destPage >= 1 && destPage <= pdf.numPages) {
              extractedLinks.push({
                id: String(rawAnnot.id ?? `${pageNumber}-${extractedLinks.length}`),
                left: minX / Math.max(1, viewport.width),
                top: minY / Math.max(1, viewport.height),
                width: w / Math.max(1, viewport.width),
                height: h / Math.max(1, viewport.height),
                targetPage: destPage,
                title: `Aller à la page ${destPage}`,
              });
            }
          }
        }
        if (!cancelled) setLinks(extractedLinks);
      } catch {
        if (!cancelled) setLinks([]);
      }
    }).catch((renderError: unknown) => {
      if (!cancelled && (renderError as { name?: string }).name !== 'RenderingCancelledException') {
        setRenderFailed(true);
      }
    });

    return () => {
      cancelled = true;
      renderTask?.cancel();
    };
  }, [defaultSize.height, defaultSize.width, pageNumber, pdf, rotation, scale, shouldRender]);

  return (
    <div
      ref={registerRef}
      className={`pdf-paper-wrap ${isCurrent ? 'is-current-page' : ''}`}
      data-pdf-page={pageNumber}
      style={{ width: `${displayWidth}px`, height: `${displayHeight}px` }}
    >
      {shouldRender ? (
        <>
          <canvas ref={canvasRef} className="pdf-canvas" />
          {renderFailed && <div className="pdf-page-placeholder">Impossible d’afficher la page {pageNumber}.</div>}
          {matches.length > 0 && (
            <div className="pdf-highlight-layer" aria-hidden="true">
              {matches.map((box, index) => {
                const rotated = rotateNormalizedBox(box, rotation);
                const isActive = activeMatch === box;
                return (
                  <span
                    key={`${box.page}-${index}`}
                    className={`pdf-search-highlight ${isActive ? 'is-active' : ''}`}
                    style={{
                      left: `${rotated.left * 100}%`,
                      top: `${rotated.top * 100}%`,
                      width: `${Math.max(1, rotated.width * 100)}%`,
                      height: `${Math.max(1, rotated.height * 100)}%`,
                    }}
                  />
                );
              })}
            </div>
          )}
          {links.length > 0 && (
            <div className="pdf-link-layer">
              {links.map((link) => (
                link.externalUrl ? (
                  <a
                    key={link.id}
                    className="pdf-link-hotspot"
                    href={link.externalUrl}
                    target="_blank"
                    rel="noreferrer"
                    title={link.externalUrl}
                    aria-label={`Lien externe : ${link.externalUrl}`}
                    style={{
                      left: `${link.left * 100}%`,
                      top: `${link.top * 100}%`,
                      width: `${link.width * 100}%`,
                      height: `${link.height * 100}%`,
                    }}
                  />
                ) : (
                  <button
                    key={link.id}
                    type="button"
                    className="pdf-link-hotspot is-internal"
                    title={link.title}
                    aria-label={link.title}
                    style={{
                      left: `${link.left * 100}%`,
                      top: `${link.top * 100}%`,
                      width: `${link.width * 100}%`,
                      height: `${link.height * 100}%`,
                    }}
                    onMouseEnter={() => setLinkPreview({ href: `#page-${link.targetPage}`, label: `Page ${link.targetPage} de ce PDF`, kind: 'anchor' })}
                    onMouseLeave={() => setLinkPreview(null)}
                    onClick={() => { if (link.targetPage) onNavigatePage(link.targetPage); }}
                  />
                )
              ))}
            </div>
          )}
        </>
      ) : (
        <div className="pdf-page-placeholder" aria-hidden="true">Page {pageNumber}</div>
      )}
      <span className="pdf-page-badge" aria-hidden="true">{pageNumber}</span>
    </div>
  );
}

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(1, value));
}

function rotateNormalizedBox(box: PdfMatchBox, rotation: 0 | 90 | 180 | 270) {
  if (rotation === 90) {
    return {
      left: clamp01(1 - box.top - box.height),
      top: box.left,
      width: box.height,
      height: box.width,
    };
  }
  if (rotation === 180) {
    return {
      left: clamp01(1 - box.left - box.width),
      top: clamp01(1 - box.top - box.height),
      width: box.width,
      height: box.height,
    };
  }
  if (rotation === 270) {
    return {
      left: box.top,
      top: clamp01(1 - box.left - box.width),
      width: box.height,
      height: box.width,
    };
  }
  return box;
}

async function resolveSingleDestination(pdf: PDFDocumentProxy, dest: unknown): Promise<number | null> {
  try {
    const resolved = typeof dest === 'string' ? await pdf.getDestination(dest) : dest;
    const reference = Array.isArray(resolved) ? resolved[0] : undefined;
    if (typeof reference === 'number') return reference + 1;
    if (reference) {
      return (await pdf.getPageIndex(reference as Parameters<PDFDocumentProxy['getPageIndex']>[0])) + 1;
    }
  } catch {
    return null;
  }
  return null;
}

async function resolveOutline(pdf: PDFDocumentProxy, items: RawOutlineItem[], depth = 0): Promise<PdfOutlineEntry[]> {
  if (depth > 20) return [];
  const result: PdfOutlineEntry[] = [];
  for (const item of items) {
    const page = item.dest ? (await resolveSingleDestination(pdf, item.dest)) ?? 0 : 0;
    if (page > 0 && page <= pdf.numPages) result.push({ title: item.title?.trim() ?? '', page, depth: Math.min(depth, 8) });
    if (item.items?.length) result.push(...await resolveOutline(pdf, item.items, depth + 1));
  }
  return result;
}

const PDF_THUMBNAIL_ROW_HEIGHT = 164;
const PDF_THUMBNAIL_OVERSCAN = 3;

function PdfThumbnailList({ pdf, pageCount, currentPage, onSelect }: { pdf: PDFDocumentProxy | null; pageCount: number; currentPage: number; onSelect: (page: number) => void }) {
  const listRef = useRef<HTMLDivElement>(null);
  const [scrollTop, setScrollTop] = useState(0);
  const [viewportHeight, setViewportHeight] = useState(0);

  useEffect(() => {
    const list = listRef.current;
    if (!list) return;
    const updateSize = () => setViewportHeight(list.clientHeight);
    updateSize();
    const observer = new ResizeObserver(updateSize);
    observer.observe(list);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const list = listRef.current;
    if (!list || !pageCount) return;
    const rowTop = (currentPage - 1) * PDF_THUMBNAIL_ROW_HEIGHT;
    const rowBottom = rowTop + PDF_THUMBNAIL_ROW_HEIGHT;
    if (rowTop < list.scrollTop || rowBottom > list.scrollTop + list.clientHeight) {
      list.scrollTop = Math.max(0, rowTop - PDF_THUMBNAIL_ROW_HEIGHT);
      setScrollTop(list.scrollTop);
    }
  }, [currentPage, pageCount]);

  const firstPageIndex = Math.max(0, Math.floor(scrollTop / PDF_THUMBNAIL_ROW_HEIGHT) - PDF_THUMBNAIL_OVERSCAN);
  const lastPageIndex = Math.min(pageCount, Math.ceil((scrollTop + (viewportHeight || PDF_THUMBNAIL_ROW_HEIGHT * 8)) / PDF_THUMBNAIL_ROW_HEIGHT) + PDF_THUMBNAIL_OVERSCAN);
  const visiblePages = Array.from({ length: Math.max(0, lastPageIndex - firstPageIndex) }, (_, index) => firstPageIndex + index + 1);

  return (
    <div ref={listRef} className="pdf-thumbnail-list" aria-label={`Miniatures des ${pageCount} pages`} onScroll={(event) => setScrollTop(event.currentTarget.scrollTop)}>
      <div className="pdf-thumbnail-track" style={{ height: `${pageCount * PDF_THUMBNAIL_ROW_HEIGHT}px` }}>
        {visiblePages.map((page) => (
          <div className="pdf-thumbnail-slot" key={page} style={{ top: `${(page - 1) * PDF_THUMBNAIL_ROW_HEIGHT}px`, height: `${PDF_THUMBNAIL_ROW_HEIGHT}px` }}>
            <PdfThumbnail pdf={pdf} page={page} active={page === currentPage} onSelect={() => onSelect(page)} />
          </div>
        ))}
      </div>
    </div>
  );
}

function PdfThumbnail({ pdf, page, active, onSelect }: { pdf: PDFDocumentProxy | null; page: number; active: boolean; onSelect: () => void }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!pdf || !canvasRef.current) return;
    let cancelled = false;
    let task: RenderTask | undefined;
    const canvas = canvasRef.current;
    void pdf.getPage(page).then((pdfPage) => {
      if (cancelled) return;
      const unit = pdfPage.getViewport({ scale: 1 });
      const viewport = pdfPage.getViewport({ scale: Math.min(0.2, 96 / unit.width, 112 / unit.height) });
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      const context = canvas.getContext('2d', { alpha: false });
      if (!context) return;
      context.fillStyle = '#fff';
      context.fillRect(0, 0, canvas.width, canvas.height);
      task = pdfPage.render({ canvasContext: context, viewport });
      return task.promise;
    }).catch(() => undefined);
    return () => { cancelled = true; task?.cancel(); };
  }, [page, pdf]);

  return (
    <button className={`pdf-thumbnail ${active ? 'is-active' : ''}`} type="button" aria-label={`Aller à la page ${page}`} aria-current={active ? 'page' : undefined} onClick={onSelect}>
      <span className="pdf-thumbnail-paper"><canvas ref={canvasRef} /></span>
      <span>Page {page}</span>
    </button>
  );
}
