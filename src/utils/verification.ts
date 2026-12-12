import QRCode from 'qrcode';
import { ComputedMarksheetSummary, MarksheetRecord } from '../types/marksheet';
import { computeMarksheetSummary } from './calculations';

export interface CertificateVerificationDoc {
  certId: string;
  rollNo: string;
  academicSession: string;
  className: string;
  section: string;
  maxMarks: number;
  obtainedMarks: number;
  overallGrade: string;
  digest: string;
  status: 'draft' | 'finalized';
  updatedBy?: string;
  updatedAt?: unknown;
}

function fnvMix(input: string, seed: number): number {
  let h = seed >>> 0;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b) >>> 0;
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35) >>> 0;
  h ^= h >>> 16;
  return h >>> 0;
}

export function computeCertificateDigest(
  marksheet: Pick<
    MarksheetRecord,
    | 'id'
    | 'studentId'
    | 'rollNo'
    | 'apaarId'
    | 'studentName'
    | 'academicSession'
    | 'className'
    | 'section'
    | 'issueDate'
  >,
  summary?: ComputedMarksheetSummary
): string {
  const s =
    summary ??
    computeMarksheetSummary(marksheet as unknown as MarksheetRecord);
  const canonical = [
    marksheet.id.trim(),
    marksheet.studentId.trim(),
    marksheet.rollNo.trim().toUpperCase(),
    marksheet.apaarId.trim().toUpperCase(),
    marksheet.studentName.trim().toUpperCase(),
    marksheet.academicSession.trim(),
    marksheet.className.trim().toUpperCase(),
    marksheet.section.trim().toUpperCase(),
    String(s.obtainedMarks),
    String(s.maxMarks),
    s.overallGrade.trim().toUpperCase(),
    marksheet.issueDate.trim(),
  ].join('|');

  const p1 = fnvMix(canonical, 0x811c9dc5).toString(16).padStart(8, '0').toUpperCase();
  const p2 = fnvMix(`${canonical}#NVS`, 0x9e3779b9)
    .toString(16)
    .padStart(8, '0')
    .toUpperCase()
    .slice(0, 4);
  return `NV-${p1}${p2}`;
}

export function buildCertificateQrUrl(
  marksheet: MarksheetRecord,
  summary: ComputedMarksheetSummary
): string {
  const origin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'https://navodaya-ledger.app';
  const digest = computeCertificateDigest(marksheet, summary);
  const params = new URLSearchParams({
    verify: marksheet.id,
    code: digest,
  });
  return `${origin}/?${params.toString()}`;
}

export async function generateQrSvgMarkup(payload: string): Promise<string> {
  return QRCode.toString(payload, {
    type: 'svg',
    margin: 1,
    width: 96,
    errorCorrectionLevel: 'M',
    color: {
      dark: '#000000',
      light: '#ffffff',
    },
  });
}

export async function generateQrDataUrl(payload: string): Promise<string> {
  return QRCode.toDataURL(payload, {
    margin: 1,
    width: 140,
    errorCorrectionLevel: 'M',
    color: {
      dark: '#000000',
      light: '#ffffff',
    },
  });
}

export function parseVerificationInput(raw: string): {
  certId: string;
  code: string;
} {
  const trimmed = raw.trim();
  if (!trimmed) return { certId: '', code: '' };

  // Check if user pasted a full QR URL or query string
  if (trimmed.includes('verify=') || trimmed.startsWith('http')) {
    try {
      const url = trimmed.startsWith('http')
        ? new URL(trimmed)
        : new URL(trimmed, 'https://placeholder.local');
      const certId = (url.searchParams.get('verify') || '').trim();
      const code = (url.searchParams.get('code') || '').trim().toUpperCase();
      if (certId) return { certId, code };
    } catch {
      // Fall through to plain ID check
    }
  }

  // Check if user pasted "ms_xxx | NV-YYYY" or "ms_xxx NV-YYYY"
  const parts = trimmed.split(/[\s|,]+/).filter(Boolean);
  if (parts.length >= 2 && parts[1].toUpperCase().startsWith('NV-')) {
    return { certId: parts[0], code: parts[1].toUpperCase() };
  }

  return { certId: trimmed, code: '' };
}
