import { toPng } from 'html-to-image';
import { jsPDF } from 'jspdf';
import { MarksheetRecord } from '../types/marksheet';
import { computeMarksheetSummary, getWingLabel } from './calculations';

const GOOGLE_FONTS_CSS_URL =
  'https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500;600&family=Noto+Sans+Devanagari:wght@400;600;700&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap';

let cachedFontEmbedCss: string | null = null;

async function getSafeFontEmbedCss(): Promise<string> {
  if (cachedFontEmbedCss !== null) return cachedFontEmbedCss;
  try {
    const res = await fetch(GOOGLE_FONTS_CSS_URL, { mode: 'cors' });
    if (!res.ok) {
      cachedFontEmbedCss = '';
      return '';
    }
    let cssText = await res.text();
    const urls = Array.from(
      new Set(cssText.match(/https:\/\/fonts\.gstatic\.com\/[^)"']+/g) || [])
    );
    const replacements = await Promise.all(
      urls.map(async (url) => {
        try {
          const fontRes = await fetch(url, { mode: 'cors' });
          if (!fontRes.ok) return [url, url] as const;
          const blob = await fontRes.blob();
          const dataUrl = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onloadend = () => resolve(String(reader.result || url));
            reader.onerror = () => reject(new Error('Failed reading font blob'));
            reader.readAsDataURL(blob);
          });
          return [url, dataUrl] as const;
        } catch {
          return [url, url] as const;
        }
      })
    );
    for (const [original, inlined] of replacements) {
      cssText = cssText.split(original).join(inlined);
    }
    cachedFontEmbedCss = cssText;
    return cssText;
  } catch {
    cachedFontEmbedCss = '';
    return '';
  }
}

export async function exportMarksheetPdf(
  element: HTMLElement,
  filename: string
): Promise<void> {
  const fontEmbedCSS = await getSafeFontEmbedCss();
  const dataUrl = await toPng(element, {
    cacheBust: true,
    pixelRatio: 2.5,
    backgroundColor: '#ffffff',
    fontEmbedCSS,
  });

  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const margin = 5;
  const usableW = pageWidth - margin * 2;
  const usableH = pageHeight - margin * 2;

  const imgProps = pdf.getImageProperties(dataUrl);
  const ratio = Math.min(usableW / imgProps.width, usableH / imgProps.height);
  const renderW = imgProps.width * ratio;
  const renderH = imgProps.height * ratio;
  const offsetX = (pageWidth - renderW) / 2;
  const offsetY = margin;

  pdf.addImage(dataUrl, 'PNG', offsetX, offsetY, renderW, renderH, undefined, 'FAST');
  pdf.save(filename);
}

export async function exportBulkMarksheetsPdf(
  elements: HTMLElement[],
  filename: string
): Promise<void> {
  if (elements.length === 0) return;
  const fontEmbedCSS = await getSafeFontEmbedCss();
  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const margin = 5;
  const usableW = pageWidth - margin * 2;
  const usableH = pageHeight - margin * 2;

  for (let i = 0; i < elements.length; i++) {
    if (i > 0) pdf.addPage();
    const dataUrl = await toPng(elements[i], {
      cacheBust: true,
      pixelRatio: 2.0,
      backgroundColor: '#ffffff',
      fontEmbedCSS,
    });
    const imgProps = pdf.getImageProperties(dataUrl);
    const ratio = Math.min(usableW / imgProps.width, usableH / imgProps.height);
    const renderW = imgProps.width * ratio;
    const renderH = imgProps.height * ratio;
    const offsetX = (pageWidth - renderW) / 2;
    const offsetY = margin;
    pdf.addImage(dataUrl, 'PNG', offsetX, offsetY, renderW, renderH, undefined, 'FAST');
  }

  pdf.save(filename);
}

export function exportMarksheetsCsv(records: MarksheetRecord[]): void {
  const headers = [
    'Academic Session',
    'Wing',
    'Class',
    'Section',
    'Roll No',
    'APAAR ID',
    'Student Name',
    'Gender',
    'Category',
    'Area',
    'Father Name',
    'Mother Name',
    'DOB',
    'House',
    'Max Marks',
    'Obtained Marks',
    'Overall %',
    'Overall Grade',
    'Result Status',
    'Result Text',
    'Save Status',
  ];

  const escapeCsv = (v: unknown) => {
    const s = String(v ?? '');
    if (s.includes(',') || s.includes('"') || s.includes('\n')) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };

  const rows = records.map((r) => {
    const s = computeMarksheetSummary(r);
    return [
      r.academicSession,
      getWingLabel(s.wing),
      r.className,
      r.section,
      r.rollNo,
      r.apaarId,
      r.studentName,
      r.gender || '',
      r.category || '',
      r.area || '',
      r.fatherName,
      r.motherName,
      r.dob,
      r.houseName,
      s.maxMarks,
      s.obtainedMarks,
      s.overallPercentage,
      s.overallGrade,
      s.resultCategory,
      r.resultText,
      r.status,
    ];
  });

  const csvContent = [headers, ...rows].map((row) => row.map(escapeCsv).join(',')).join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `jnv-narmada-ledger-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
