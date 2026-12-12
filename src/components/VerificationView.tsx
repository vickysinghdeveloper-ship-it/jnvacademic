import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  QrCode,
  Search,
  ShieldAlert,
  ShieldCheck,
  Upload,
} from 'lucide-react';
import {
  fetchCertificateVerification,
  fetchMarksheetById,
} from '../services/firestoreService';
import { MarksheetRecord } from '../types/marksheet';
import { computeMarksheetSummary } from '../utils/calculations';
import {
  buildCertificateQrUrl,
  CertificateVerificationDoc,
  computeCertificateDigest,
  parseVerificationInput,
} from '../utils/verification';
import { CertificateQrCode } from './CertificateQrCode';

interface VerificationViewProps {
  marksheets: MarksheetRecord[];
  isAuthenticatedTeacher: boolean;
  initialVerifyId?: string;
  initialVerifyCode?: string;
  onOpenMarksheet?: (record: MarksheetRecord) => void;
  onRequestSignIn?: () => void;
}

type VerificationOutcome =
  | { status: 'idle' }
  | { status: 'loading' }
  | {
      status: 'verified_finalized' | 'verified_draft' | 'mismatch';
      verification: CertificateVerificationDoc;
      fullRecord: MarksheetRecord | null;
      expectedDigest: string;
      providedCode: string;
    }
  | { status: 'not_found'; searchedId: string };

export const VerificationView: React.FC<VerificationViewProps> = ({
  marksheets,
  isAuthenticatedTeacher,
  initialVerifyId = '',
  initialVerifyCode = '',
  onOpenMarksheet,
  onRequestSignIn,
}) => {
  const [certInput, setCertInput] = useState(initialVerifyId);
  const [codeInput, setCodeInput] = useState(initialVerifyCode);
  const [studentQuery, setStudentQuery] = useState('');
  const [scanError, setScanError] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<VerificationOutcome>({ status: 'idle' });

  const runVerification = async (rawCert: string, rawCode: string) => {
    const parsed = parseVerificationInput(rawCert);
    const targetId = parsed.certId;
    const providedCode = (rawCode.trim() || parsed.code).toUpperCase();

    if (!targetId) return;
    setCertInput(targetId);
    if (providedCode) setCodeInput(providedCode);
    setOutcome({ status: 'loading' });
    setScanError(null);

    try {
      const [verDoc, fullDoc] = await Promise.all([
        fetchCertificateVerification(targetId),
        isAuthenticatedTeacher
          ? fetchMarksheetById(targetId).catch(() => null)
          : Promise.resolve(null),
      ]);

      if (!verDoc && !fullDoc) {
        setOutcome({ status: 'not_found', searchedId: targetId });
        return;
      }

      const fallbackVer: CertificateVerificationDoc | null =
        verDoc ||
        (fullDoc
          ? {
              certId: fullDoc.id,
              rollNo: fullDoc.rollNo,
              academicSession: fullDoc.academicSession,
              className: fullDoc.className,
              section: fullDoc.section,
              maxMarks: fullDoc.maxMarks,
              obtainedMarks: fullDoc.obtainedMarks,
              overallGrade: fullDoc.overallGrade,
              digest: computeCertificateDigest(fullDoc),
              status: fullDoc.status,
            }
          : null);

      if (!fallbackVer) {
        setOutcome({ status: 'not_found', searchedId: targetId });
        return;
      }

      const expectedDigest = fullDoc
        ? computeCertificateDigest(fullDoc)
        : fallbackVer.digest;

      const digestMatches =
        !providedCode || providedCode === expectedDigest.toUpperCase();

      if (!digestMatches) {
        setOutcome({
          status: 'mismatch',
          verification: fallbackVer,
          fullRecord: fullDoc,
          expectedDigest,
          providedCode,
        });
        return;
      }

      setOutcome({
        status: fallbackVer.status === 'finalized' ? 'verified_finalized' : 'verified_draft',
        verification: fallbackVer,
        fullRecord: fullDoc,
        expectedDigest,
        providedCode,
      });
    } catch (err) {
      setScanError(err instanceof Error ? err.message : 'Verification lookup failed.');
      setOutcome({ status: 'idle' });
    }
  };

  useEffect(() => {
    if (initialVerifyId) {
      runVerification(initialVerifyId, initialVerifyCode);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialVerifyId, initialVerifyCode]);

  const handleQrImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setScanError(null);

    const DetectorCtor = (
      window as unknown as {
        BarcodeDetector?: new (opts: { formats: string[] }) => {
          detect: (img: ImageBitmap) => Promise<{ rawValue: string }[]>;
        };
      }
    ).BarcodeDetector;

    if (!DetectorCtor) {
      setScanError(
        'In-browser QR image decoding is not supported in this browser. Paste the scanned QR URL or enter the Certificate ID directly.'
      );
      return;
    }

    try {
      const bitmap = await createImageBitmap(file);
      const detector = new DetectorCtor({ formats: ['qr_code'] });
      const results = await detector.detect(bitmap);
      if (!results.length || !results[0].rawValue) {
        setScanError('No QR code detected in the uploaded image.');
        return;
      }
      const parsed = parseVerificationInput(results[0].rawValue);
      await runVerification(parsed.certId, parsed.code);
    } catch {
      setScanError('Unable to decode QR image. Enter the Certificate ID and Verify Code manually.');
    }
  };

  const matchingMarksheets = useMemo(() => {
    const q = studentQuery.trim().toLowerCase();
    if (!q) return marksheets.slice(0, 8);
    return marksheets
      .filter(
        (m) =>
          m.studentName.toLowerCase().includes(q) ||
          m.rollNo.toLowerCase().includes(q) ||
          m.apaarId.toLowerCase().includes(q) ||
          m.id.toLowerCase().includes(q)
      )
      .slice(0, 12);
  }, [marksheets, studentQuery]);

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-lg p-6">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-200 pb-4 mb-5">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              Self-Certificate QR &amp; Academic Record Verification
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              Verify authenticity of any printed report card using its Certificate ID, Verify Code,
              or scanned QR payload.
            </p>
          </div>
          <label className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer flex items-center gap-1.5 whitespace-nowrap shrink-0">
            <Upload className="w-3.5 h-3.5" />
            <span>Scan QR Image</span>
            <input
              type="file"
              accept="image/*"
              onChange={handleQrImageUpload}
              className="hidden"
            />
          </label>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            runVerification(certInput, codeInput);
          }}
          className="grid grid-cols-1 md:grid-cols-[1fr_240px_auto] gap-3 items-end"
        >
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Certificate ID or Scanned QR Link
            </label>
            <input
              type="text"
              value={certInput}
              onChange={(e) => setCertInput(e.target.value)}
              placeholder="e.g. ms_1742081234567 or paste full QR URL"
              className="w-full px-3 py-2 text-xs font-mono-tabular border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-slate-900"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Verify Code (Optional Checksum)
            </label>
            <input
              type="text"
              value={codeInput}
              onChange={(e) => setCodeInput(e.target.value)}
              placeholder="e.g. NV-A4F9C21E12B0"
              className="w-full px-3 py-2 text-xs font-mono-tabular uppercase border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-slate-900"
            />
          </div>
          <button
            type="submit"
            disabled={!certInput.trim()}
            className="px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-md hover:bg-slate-800 disabled:opacity-50 flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <QrCode className="w-3.5 h-3.5" />
            <span>Verify Certificate</span>
          </button>
        </form>

        {scanError && (
          <div className="mt-3 px-3 py-2 bg-amber-50 border border-amber-200 rounded text-xs text-amber-800">
            {scanError}
          </div>
        )}
      </div>

      {/* Verification Result Output */}
      {outcome.status === 'loading' && (
        <div className="bg-white border border-slate-200 rounded-lg p-6 text-xs text-slate-600">
          Checking academic ledger and cryptographic verification digest...
        </div>
      )}

      {outcome.status === 'not_found' && (
        <div className="bg-white border border-red-200 rounded-lg p-6 flex items-start gap-3">
          <ShieldAlert className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
          <div>
            <h3 className="text-sm font-bold text-red-800">Certificate Not Found</h3>
            <p className="mt-1 text-xs text-red-700 leading-relaxed">
              No saved certificate record matches ID{' '}
              <span className="font-mono-tabular font-semibold">{outcome.searchedId}</span>. Ensure
              the marksheet was saved to the academic ledger before printing, or verify the ID for
              typos.
            </p>
          </div>
        </div>
      )}

      {(outcome.status === 'verified_finalized' ||
        outcome.status === 'verified_draft' ||
        outcome.status === 'mismatch') && (
        <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-5">
          {/* Status Banner */}
          {outcome.status === 'verified_finalized' && (
            <div className="p-4 rounded-md bg-emerald-50 border border-emerald-200 flex items-start justify-between gap-4">
              <div className="flex items-start gap-3">
                <ShieldCheck className="w-5 h-5 text-emerald-700 shrink-0 mt-0.5" />
                <div>
                  <div className="text-sm font-bold text-emerald-900">
                    VERIFIED AUTHENTIC CERTIFICATE
                  </div>
                  <div className="text-xs text-emerald-800 mt-0.5">
                    Matches finalized institutional ledger record and verification digest{' '}
                    <span className="font-mono-tabular font-semibold">{outcome.expectedDigest}</span>.
                  </div>
                </div>
              </div>
              {outcome.fullRecord && onOpenMarksheet && (
                <button
                  type="button"
                  onClick={() => onOpenMarksheet(outcome.fullRecord!)}
                  className="px-3 py-1.5 text-xs font-medium text-emerald-900 bg-white border border-emerald-300 rounded-md hover:bg-emerald-100 flex items-center gap-1.5 whitespace-nowrap shrink-0"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Open Report Card</span>
                </button>
              )}
            </div>
          )}

          {outcome.status === 'verified_draft' && (
            <div className="p-4 rounded-md bg-amber-50 border border-amber-200 flex items-start justify-between gap-4">
              <div className="flex items-start gap-3">
                <CheckCircle2 className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
                <div>
                  <div className="text-sm font-bold text-amber-900">
                    PROVISIONAL DRAFT RECORD (NOT FINALIZED)
                  </div>
                  <div className="text-xs text-amber-800 mt-0.5">
                    Record exists with matching digest{' '}
                    <span className="font-mono-tabular font-semibold">{outcome.expectedDigest}</span>,
                    but marksheet status is still Draft and pending final faculty lock.
                  </div>
                </div>
              </div>
              {outcome.fullRecord && onOpenMarksheet && (
                <button
                  type="button"
                  onClick={() => onOpenMarksheet(outcome.fullRecord!)}
                  className="px-3 py-1.5 text-xs font-medium text-amber-900 bg-white border border-amber-300 rounded-md hover:bg-amber-100 flex items-center gap-1.5 whitespace-nowrap shrink-0"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>Open Draft</span>
                </button>
              )}
            </div>
          )}

          {outcome.status === 'mismatch' && (
            <div className="p-4 rounded-md bg-red-50 border border-red-200 flex items-start gap-3">
              <AlertTriangle className="w-5 h-5 text-red-700 shrink-0 mt-0.5" />
              <div>
                <div className="text-sm font-bold text-red-900">
                  VERIFICATION CODE MISMATCH (POSSIBLE TAMPERING)
                </div>
                <div className="text-xs text-red-800 mt-0.5">
                  Provided code{' '}
                  <span className="font-mono-tabular font-semibold">{outcome.providedCode}</span>{' '}
                  does not match official ledger digest{' '}
                  <span className="font-mono-tabular font-semibold">{outcome.expectedDigest}</span>.
                </div>
              </div>
            </div>
          )}

          {/* Verified Metadata + Self QR Preview */}
          <div className="grid grid-cols-1 md:grid-cols-[1fr_180px] gap-6 items-start">
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 text-xs">
              <div>
                <div className="text-slate-500">Certificate ID</div>
                <div className="font-mono-tabular font-semibold text-slate-900 mt-0.5">
                  {outcome.verification.certId}
                </div>
              </div>
              <div>
                <div className="text-slate-500">Verification Digest</div>
                <div className="font-mono-tabular font-semibold text-slate-900 mt-0.5">
                  {outcome.expectedDigest}
                </div>
              </div>
              <div>
                <div className="text-slate-500">Academic Session</div>
                <div className="font-mono-tabular font-semibold text-slate-900 mt-0.5">
                  {outcome.verification.academicSession}
                </div>
              </div>
              <div>
                <div className="text-slate-500">Class &amp; Section</div>
                <div className="font-semibold text-slate-900 mt-0.5">
                  Class {outcome.verification.className} - {outcome.verification.section}
                </div>
              </div>
              <div>
                <div className="text-slate-500">Roll Number</div>
                <div className="font-mono-tabular font-semibold text-slate-900 mt-0.5">
                  {outcome.verification.rollNo}
                </div>
              </div>
              <div>
                <div className="text-slate-500">Marks &amp; Grade</div>
                <div className="font-mono-tabular font-bold text-slate-900 mt-0.5">
                  {outcome.verification.obtainedMarks}/{outcome.verification.maxMarks} · Grade{' '}
                  {outcome.verification.overallGrade}
                </div>
              </div>

              {outcome.fullRecord && (
                <>
                  <div>
                    <div className="text-slate-500">Student Name</div>
                    <div className="font-semibold text-slate-900 mt-0.5 uppercase">
                      {outcome.fullRecord.studentName}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500">APAAR ID</div>
                    <div className="font-mono-tabular text-slate-900 mt-0.5">
                      {outcome.fullRecord.apaarId || '—'}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-500">Result &amp; Issue Date</div>
                    <div className="text-slate-900 mt-0.5">
                      {outcome.fullRecord.resultText} · {outcome.fullRecord.issueDate}
                    </div>
                  </div>
                </>
              )}
            </div>

            {outcome.fullRecord ? (
              <div className="border border-slate-200 rounded-md p-3 flex flex-col items-center text-center bg-slate-50">
                <CertificateQrCode
                  value={buildCertificateQrUrl(
                    outcome.fullRecord,
                    computeMarksheetSummary(outcome.fullRecord)
                  )}
                  size={104}
                />
                <div className="mt-2 text-[10px] font-mono-tabular text-slate-600">
                  {outcome.expectedDigest}
                </div>
              </div>
            ) : (
              !isAuthenticatedTeacher &&
              onRequestSignIn && (
                <div className="border border-slate-200 rounded-md p-3 text-xs text-slate-600 space-y-2">
                  <div>
                    Sign in as authorized faculty to view full student profile &amp; subject-wise
                    marks.
                  </div>
                  <button
                    type="button"
                    onClick={onRequestSignIn}
                    className="w-full px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 rounded hover:bg-slate-800"
                  >
                    Faculty Sign In
                  </button>
                </div>
              )
            )}
          </div>
        </div>
      )}

      {/* Faculty Quick-Verify Ledger List */}
      {isAuthenticatedTeacher && marksheets.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Saved Certificates &amp; Self-QR Directory
              </h3>
              <p className="text-xs text-slate-500">
                Select any stored student marksheet to verify its digest or inspect its QR code.
              </p>
            </div>
            <div className="relative w-64">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={studentQuery}
                onChange={(e) => setStudentQuery(e.target.value)}
                placeholder="Filter by name, Roll No, ID..."
                className="w-full pl-8 pr-3 py-1.5 text-xs border border-slate-300 rounded-md"
              />
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2 pr-3">Certificate ID</th>
                  <th className="py-2 px-3">Student</th>
                  <th className="py-2 px-3">Class / Session</th>
                  <th className="py-2 px-3">Verify Code</th>
                  <th className="py-2 px-3 text-right">Marks</th>
                  <th className="py-2 pl-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {matchingMarksheets.map((m) => {
                  const digest = computeCertificateDigest(m);
                  return (
                    <tr key={m.id} className="hover:bg-slate-50">
                      <td className="py-2 pr-3 font-mono-tabular text-[11px] text-slate-600">
                        {m.id}
                      </td>
                      <td className="py-2 px-3">
                        <span className="font-semibold text-slate-900">{m.studentName}</span>
                        <span className="text-slate-400 mx-1.5">·</span>
                        <span className="font-mono-tabular text-slate-500">Roll {m.rollNo}</span>
                      </td>
                      <td className="py-2 px-3 text-slate-600">
                        {m.className}-{m.section} · {m.academicSession}
                      </td>
                      <td className="py-2 px-3 font-mono-tabular font-medium text-slate-800">
                        {digest}
                      </td>
                      <td className="py-2 px-3 text-right font-mono-tabular font-semibold">
                        {m.obtainedMarks}/{m.maxMarks} ({m.overallGrade})
                      </td>
                      <td className="py-2 pl-3 text-right">
                        <button
                          type="button"
                          onClick={() => runVerification(m.id, digest)}
                          className="px-2.5 py-1 text-xs font-medium text-slate-800 bg-slate-100 border border-slate-300 rounded hover:bg-slate-200 whitespace-nowrap"
                        >
                          Verify
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
