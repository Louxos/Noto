import { PDFDocument, PDFName } from 'pdf-lib';
import { openPdf } from '../pdf/pdfEngine';
import {
  analyzeDocumentSecurity,
  FINDING_STATE_LABELS,
  formatSecurityReportHtml,
  formatSecurityReportMarkdown,
  formatSecurityReportPdf,
  formatSecurityReportPlainText,
  SECURITY_CATEGORY_LABELS,
  SEVERITY_LABELS,
} from '../docSecurity';
import {
  readBoolean,
  readText,
  type Operation,
  type OperationOutput,
  type ReportSection,
} from './types';

function stripExt(name: string): string {
  const dot = name.lastIndexOf('.');
  return dot > 0 ? name.slice(0, dot) : name;
}

export const securityOperations: Operation[] = [
  {
    id: 'security.analyze',
    label: 'Inspecter les contenus cachés et instructions suspectes',
    description: 'Recherche en lecture seule le texte masqué ou blanc, le micro-texte, les zones hors page, les caractères Unicode invisibles (bidi, étiquettes) et les consignes visant une IA.',
    category: 'report',
    nature: 'measure',
    inputs: {
      formats: 'any',
      min: 1,
      label: 'un ou plusieurs documents (PDF, DOCX, PPTX, ODT, ODP, EPUB, XLSX, Markdown, HTML, TXT, CSV, images)',
    },
    output: {
      format: 'report',
      cardinality: 'many',
      label: 'rapport d’inspection détaillé (exportable en Markdown, TXT, HTML ou PDF)',
    },
    params: [
      {
        id: 'level',
        label: 'Niveau d’inspection',
        kind: 'select',
        default: 'deep',
        options: [
          { value: 'fast', label: 'Rapide (contrôles courants)' },
          { value: 'deep', label: 'Approfondi (plafonds étendus, OCR image si autorisé)' },
        ],
      },
      {
        id: 'exportFormat',
        label: 'Générer un fichier de rapport',
        kind: 'select',
        default: 'md',
        options: [
          { value: 'none', label: 'Aucun fichier (afficher le rapport uniquement)' },
          { value: 'md', label: 'Rapport Markdown (.md)' },
          { value: 'txt', label: 'Rapport texte brut (.txt)' },
          { value: 'html', label: 'Rapport HTML autonome (.html)' },
          { value: 'pdf', label: 'Rapport PDF (.pdf)' },
        ],
      },
      {
        id: 'onlySuspicious',
        label: 'Masquer les éléments purement informatifs',
        kind: 'boolean',
        default: false,
        advanced: true,
      },
    ],
    limits: [
      'Cette analyse est strictement passive : elle ne modifie jamais le fichier original et n’exécute ni script ni macro.',
      'Un résultat vierge reflète les zones inspectées et ne constitue jamais une garantie absolue d’innocuité.',
      'Certains procédés techniques détectés (couche OCR invisible, notes de présentateur, commentaires HTML) ont des usages parfaitement légitimes.',
    ],
    async run(inputs, params, context) {
      const level = readText(params, 'level', 'deep') === 'fast' ? 'fast' : 'deep';
      const exportFormat = readText(params, 'exportFormat', 'md');
      const onlySuspicious = readBoolean(params, 'onlySuspicious', false);

      const sections: ReportSection[] = [];
      const outputs: OperationOutput[] = [];
      const warnings: string[] = [];
      let totalFindings = 0;
      let totalHighOrSuspicious = 0;

      for (let i = 0; i < inputs.length; i += 1) {
        const input = inputs[i];
        context.progress({
          value: i / inputs.length,
          label: `Inspection de ${input.name} (${i + 1}/${inputs.length})`,
        });

        const report = await analyzeDocumentSecurity(
          {
            name: input.name,
            path: input.path,
            size: input.size,
            extension: input.format,
            binaryData: input.bytes,
          },
          {
            level,
            signal: context.signal,
          },
        );

        const displayedFindings = onlySuspicious
          ? report.findings.filter((f) => f.severity !== 'info')
          : report.findings;

        totalFindings += displayedFindings.length;
        totalHighOrSuspicious += displayedFindings.filter((f) => f.state === 'suspicious' || f.severity === 'high').length;

        for (const limit of report.knownLimits) {
          if (!warnings.includes(limit)) warnings.push(limit);
        }

        const table: string[][] | undefined = displayedFindings.length > 0
          ? [
              ['Priorité', 'Qualification', 'Catégorie', 'Emplacement', 'Constat', 'Extrait'],
              ...displayedFindings.map((f) => [
                SEVERITY_LABELS[f.severity],
                FINDING_STATE_LABELS[f.state],
                SECURITY_CATEGORY_LABELS[f.category],
                f.location.label,
                f.title,
                f.excerpt.slice(0, 120),
              ]),
            ]
          : undefined;

        sections.push({
          title: `${input.name} — ${displayedFindings.length} signalement(s)`,
          lines: [
            `Portée réelle : ${report.coverageSummary}`,
            `Synthèse : ${report.prudentConclusion}`,
            ...(report.zonesInspected.length ? [`Zones inspectées : ${report.zonesInspected.join(' · ')}`] : []),
          ],
          table,
        });

        const baseName = `${stripExt(input.name)}-rapport-securite`;
        if (exportFormat === 'md') {
          outputs.push({
            name: `${baseName}.md`,
            bytes: new TextEncoder().encode(formatSecurityReportMarkdown(report)),
            format: 'md',
            note: `${report.findings.length} signalement(s)`,
          });
        } else if (exportFormat === 'txt') {
          outputs.push({
            name: `${baseName}.txt`,
            bytes: new TextEncoder().encode(formatSecurityReportPlainText(report)),
            format: 'txt',
            note: `${report.findings.length} signalement(s)`,
          });
        } else if (exportFormat === 'html') {
          outputs.push({
            name: `${baseName}.html`,
            bytes: new TextEncoder().encode(formatSecurityReportHtml(report)),
            format: 'html',
            note: `${report.findings.length} signalement(s)`,
          });
        } else if (exportFormat === 'pdf') {
          const pdfBytes = await formatSecurityReportPdf(report);
          outputs.push({
            name: `${baseName}.pdf`,
            bytes: pdfBytes,
            format: 'pdf',
            note: `${report.findings.length} signalement(s)`,
          });
        }
      }

      context.progress({ value: 1, label: 'Inspection terminée' });

      return {
        outputs,
        warnings,
        report: {
          title: 'Rapport d’inspection des contenus cachés et instructions suspectes',
          summary: `${inputs.length} fichier(s) analysé(s) en mode ${level === 'deep' ? 'approfondi' : 'rapide'} : ${totalFindings} signalement(s) relevé(s), dont ${totalHighOrSuspicious} élément(s) suspect(s) ou prioritaires.`,
          sections,
        },
      };
    },
  },
  {
    id: 'pdf.accessibility',
    label: 'Diagnostic d’accessibilité PDF de base',
    description: 'Vérifie la présence d’un titre de document, d’une langue déclarée, de signets, de balises d’accessibilité (Tagged PDF) et d’un texte sélectionnable.',
    category: 'pdf-secure',
    nature: 'measure',
    inputs: {
      formats: ['pdf'],
      min: 1,
      max: 10,
      label: 'un ou plusieurs PDF',
    },
    output: {
      format: 'report',
      cardinality: 'one',
      label: 'diagnostic d’accessibilité structurelle',
    },
    params: [],
    limits: [
      'Ce diagnostic vérifie la présence technique des structures PDF de base (titre, langue, balisage StructTreeRoot, texte extractible, signets).',
      'Il ne remplace pas un audit complet WCAG / PDF/UA (ordre de lecture humain, pertinence des textes alternatifs d’images ou contrastes complexes).',
    ],
    async run(inputs, _params, context) {
      const sections: ReportSection[] = [];
      for (let i = 0; i < inputs.length; i += 1) {
        const input = inputs[i];
        context.progress({ value: i / inputs.length, label: `Vérification de ${input.name}` });

        const rawDoc = await PDFDocument.load(input.bytes, { ignoreEncryption: true });
        const title = rawDoc.getTitle()?.trim() || '';
        const catalog = rawDoc.catalog;
        const langObj = catalog.get(PDFName.of('Lang'));
        const lang = langObj ? langObj.toString().replace(/^\(|\)$/g, '').replace(/^\//, '') : '';
        const hasStructTree = Boolean(catalog.get(PDFName.of('StructTreeRoot')));
        const hasMarkInfo = Boolean(catalog.get(PDFName.of('MarkInfo')));

        const pdf = await openPdf(input.bytes, { signal: context.signal });
        let outlineCount = 0;
        let pagesWithText = 0;
        const samplePages = Math.min(pdf.numPages, 50);
        try {
          const outline = await pdf.getOutline();
          outlineCount = outline?.length ?? 0;
          for (let p = 1; p <= samplePages; p += 1) {
            const page = await pdf.getPage(p);
            const tc = await page.getTextContent();
            if (tc.items.some((it) => 'str' in it && it.str.trim().length > 0)) pagesWithText += 1;
            page.cleanup();
          }
        } finally {
          await pdf.destroy();
        }

        sections.push({
          title: input.name,
          lines: [
            `Pages totales : ${rawDoc.getPageCount()} (${pagesWithText}/${samplePages} page(s) testée(s) avec texte sélectionnable)`,
          ],
          table: [
            ['Critère technique', 'État constaté', 'Observation'],
            ['Titre du document', title ? 'Présent' : 'Absent', title || 'Renseignez un titre explicite dans les métadonnées PDF.'],
            ['Langue principale (/Lang)', lang ? 'Déclarée' : 'Non déclarée', lang || 'Indispensable aux lecteurs d’écran pour choisir la synthèse vocale.'],
            ['Balisage structurel (Tagged PDF)', hasStructTree || hasMarkInfo ? 'Détecté' : 'Absent', hasStructTree ? 'Arbre `StructTreeRoot` présent.' : 'Sans balises, l’ordre de lecture assisté repose sur des heuristiques.'],
            ['Texte sélectionnable', pagesWithText === samplePages ? 'Oui' : pagesWithText > 0 ? 'Partiel' : 'Aucun', pagesWithText === 0 ? 'PDF probablement numérisé sans couche OCR.' : `${pagesWithText}/${samplePages} page(s) avec texte.`],
            ['Table des matières (signets)', outlineCount > 0 ? 'Présente' : 'Absente', outlineCount > 0 ? `${outlineCount} entrée(s) racine.` : 'Utile dès que le document dépasse quelques pages.'],
          ],
        });
      }

      context.progress({ value: 1, label: 'Diagnostic terminé' });
      return {
        outputs: [],
        warnings: [
          'Contrôle structurel de premier niveau uniquement : ne certifie pas la conformité PDF/UA ni la pertinence éditoriale des balises.',
        ],
        report: {
          title: 'Diagnostic d’accessibilité PDF de base',
          summary: `${inputs.length} document(s) PDF inspecté(s).`,
          sections,
        },
      };
    },
  },
];
