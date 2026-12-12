import React, { useMemo, useRef, useState } from 'react';
import {
  Download,
  ExternalLink,
  Files,
  History,
  Search,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import { AcademicWing, MarksheetRecord, SchoolSettings, UserRole } from '../types/marksheet';
import {
  SECTION_OPTIONS,
  computeMarksheetSummary,
  getClassesForWing,
  getWingForClass,
} from '../utils/calculations';
import {
  exportBulkMarksheetsPdf,
  exportMarksheetPdf,
  exportMarksheetsCsv,
} from '../utils/pdfExport';
import { PrintableMarksheet } from './PrintableMarksheet';

interface StudentRecordsViewProps {
  marksheets: MarksheetRecord[];
  schoolSettings: SchoolSettings;
  userUid: string;
  userRole: UserRole;
  assignedClass?: string;
  assignedSection?: string;
  selectedWing?: 'ALL' | AcademicWing;
  onSelectWing?: (wing: 'ALL' | AcademicWing) => void;
  loading: boolean;
  onOpenMarksheet: (record: MarksheetRecord) => void;
  onDeleteMarksheet: (id: string) => Promise<void>;
}

function getShortWingBadge(wing: AcademicWing): { label: string; cls: string } {
  if (wing === 'middle') {
    return { label: 'VI–VIII', cls: 'bg-sky-50 text-sky-700 border-sky-200' };
  }
  if (wing === 'secondary') {
    return { label: 'IX–X', cls: 'bg-indigo-50 text-indigo-700 border-indigo-200' };
  }
  return { label: 'XI–XII', cls: 'bg-purple-50 text-purple-700 border-purple-200' };
}

function getResultBadge(
  category: ReturnType<typeof computeMarksheetSummary>['resultCategory']
): { label: string; cls: string } {
  if (category === 'PASS') {
    return { label: 'PASS', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' };
  }
  if (category === 'RE-TEST') {
    return { label: 'RE-TEST', cls: 'bg-amber-50 text-amber-700 border-amber-200' };
  }
  if (category === 'NEEDS IMPROVEMENT') {
    return { label: 'NI', cls: 'bg-orange-50 text-orange-700 border-orange-200' };
  }
  return { label: 'ER', cls: 'bg-red-50 text-red-700 border-red-200' };
}

export const StudentRecordsView: React.FC<StudentRecordsViewProps> = ({
  marksheets,
  schoolSettings,
  userUid,
  userRole,
  assignedClass = '',
  assignedSection = 'ALL',
  selectedWing,
  onSelectWing,
  loading,
  onOpenMarksheet,
  onDeleteMarksheet,
}) => {
  const [search, setSearch] = useState('');
  const [localWing, setLocalWing] = useState<'ALL' | AcademicWing>('ALL');
  const [sessionFilter, setSessionFilter] = useState('ALL');
  const [classFilter, setClassFilter] = useState('ALL');
  const [sectionFilter, setSectionFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'draft' | 'finalized'>('ALL');
  const [historyStudentKey, setHistoryStudentKey] = useState<string | null>(null);
  const [exportTarget, setExportTarget] = useState<MarksheetRecord | null>(null);
  const [exportingBooklet, setExportingBooklet] = useState(false);
  const hiddenSheetRef = useRef<HTMLDivElement | null>(null);
  const bookletContainerRef = useRef<HTMLDivElement | null>(null);

  const activeWingFilter: 'ALL' | AcademicWing =
    userRole === 'admin' ? selectedWing ?? localWing : 'ALL';

  const handleWingFilterChange = (next: 'ALL' | AcademicWing) => {
    if (onSelectWing) {
      onSelectWing(next);
    } else {
      setLocalWing(next);
    }
    if (next !== 'ALL' && classFilter !== 'ALL' && !getClassesForWing(next).includes(classFilter)) {
      setClassFilter('ALL');
    }
  };

  const effectiveClassFilter = useMemo(() => {
    if (classFilter === 'ALL') return 'ALL';
    if (activeWingFilter !== 'ALL' && !getClassesForWing(activeWingFilter).includes(classFilter)) {
      return 'ALL';
    }
    return classFilter;
  }, [activeWingFilter, classFilter]);

  const sessions = useMemo(
    () => Array.from(new Set(marksheets.map((m) => m.academicSession))).sort().reverse(),
    [marksheets]
  );

  const classes = useMemo(() => {
    const scoped = marksheets.filter((m) => {
      if (activeWingFilter === 'ALL') return true;
      return (m.wing ?? getWingForClass(m.className)) === activeWingFilter;
    });
    return Array.from(new Set(scoped.map((m) => m.className))).sort();
  }, [marksheets, activeWingFilter]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return marksheets.filter((m) => {
      const wing = m.wing ?? getWingForClass(m.className);
      if (activeWingFilter !== 'ALL' && wing !== activeWingFilter) return false;
      if (sessionFilter !== 'ALL' && m.academicSession !== sessionFilter) return false;
      if (effectiveClassFilter !== 'ALL' && m.className !== effectiveClassFilter) return false;
      if (sectionFilter !== 'ALL' && m.section !== sectionFilter) return false;
      if (statusFilter !== 'ALL' && m.status !== statusFilter) return false;
      if (!q) return true;
      return (
        m.studentName.toLowerCase().includes(q) ||
        m.rollNo.toLowerCase().includes(q) ||
        m.apaarId.toLowerCase().includes(q) ||
        m.houseName.toLowerCase().includes(q) ||
        (m.category || '').toLowerCase().includes(q)
      );
    });
  }, [
    marksheets,
    search,
    activeWingFilter,
    sessionFilter,
    effectiveClassFilter,
    sectionFilter,
    statusFilter,
  ]);

  const studentHistoryRecords = useMemo(() => {
    if (!historyStudentKey) return [];
    return marksheets
      .filter((m) => m.studentId === historyStudentKey || m.apaarId === historyStudentKey)
      .sort((a, b) => a.academicSession.localeCompare(b.academicSession));
  }, [marksheets, historyStudentKey]);

  const handleDirectPdf = async (record: MarksheetRecord) => {
    setExportTarget(record);
    window.setTimeout(async () => {
      if (hiddenSheetRef.current) {
        const safeName = record.studentName.replace(/[^a-zA-Z0-9_-]/g, '_');
        await exportMarksheetPdf(
          hiddenSheetRef.current,
          `${safeName}_${record.className}_${record.academicSession}.pdf`
        );
      }
      setExportTarget(null);
    }, 120);
  };

  const handleExportBookletPdf = () => {
    if (filtered.length === 0 || exportingBooklet) return;
    setExportingBooklet(true);
    window.setTimeout(async () => {
      try {
        if (bookletContainerRef.current) {
          const nodes = Array.from(
            bookletContainerRef.current.querySelectorAll('.marksheet-sheet')
          ) as HTMLElement[];
          if (nodes.length > 0) {
            const wingSlug =
              activeWingFilter === 'ALL' ? 'ALL_WINGS' : activeWingFilter.toUpperCase();
            const clsSlug =
              effectiveClassFilter === 'ALL'
                ? ''
                : `_${effectiveClassFilter.replace(/\s+/g, '_')}`;
            await exportBulkMarksheetsPdf(
              nodes,
              `JNV_Narmada_Booklet_${wingSlug}${clsSlug}.pdf`
            );
          }
        }
      } finally {
        setExportingBooklet(false);
      }
    }, 150);
  };

  return (
    <div className="space-y-4">
      {/* Filter & Search Bar */}
      <div className="bg-white border border-slate-200 rounded-lg p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 flex-1">
          <div className="relative min-w-[220px] flex-1 max-w-xs">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, Roll No, APAAR ID, house..."
              className="w-full pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-slate-900"
            />
          </div>

          {userRole === 'admin' && (
            <select
              value={activeWingFilter}
              onChange={(e) => handleWingFilterChange(e.target.value as 'ALL' | AcademicWing)}
              className="px-3 py-2 text-xs font-medium border border-slate-300 rounded-md bg-white text-slate-800"
            >
              <option value="ALL">All Wings (Principal)</option>
              <option value="middle">Wing 1: VI–VIII</option>
              <option value="secondary">Wing 2: IX–X</option>
              <option value="senior_secondary">Wing 3: XI–XII</option>
            </select>
          )}

          <select
            value={sessionFilter}
            onChange={(e) => setSessionFilter(e.target.value)}
            className="px-3 py-2 text-xs border border-slate-300 rounded-md bg-white"
          >
            <option value="ALL">All Sessions</option>
            {sessions.map((s) => (
              <option key={s} value={s}>
                Session {s}
              </option>
            ))}
          </select>

          {userRole === 'admin' ? (
            <select
              value={effectiveClassFilter}
              onChange={(e) => setClassFilter(e.target.value)}
              className="px-3 py-2 text-xs border border-slate-300 rounded-md bg-white"
            >
              <option value="ALL">All Classes</option>
              {classes.map((c) => (
                <option key={c} value={c}>
                  Class {c}
                </option>
              ))}
            </select>
          ) : (
            <div className="px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 border border-slate-200 rounded-md whitespace-nowrap">
              Allotted: {assignedClass ? `Class ${assignedClass}${assignedSection !== 'ALL' ? `-${assignedSection}` : ''}` : 'None'}
            </div>
          )}

          {(userRole === 'admin' || !assignedSection || assignedSection === 'ALL') && (
            <select
              value={sectionFilter}
              onChange={(e) => setSectionFilter(e.target.value)}
              className="px-3 py-2 text-xs border border-slate-300 rounded-md bg-white"
            >
              <option value="ALL">All Sections</option>
              {SECTION_OPTIONS.map((sec) => (
                <option key={sec} value={sec}>
                  Section {sec}
                </option>
              ))}
            </select>
          )}

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-md">
            {(['ALL', 'draft', 'finalized'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap shrink-0 ${
                  statusFilter === st
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {st === 'ALL' ? 'All' : st === 'draft' ? 'Drafts' : 'Finalized'}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleExportBookletPdf}
            disabled={filtered.length === 0 || exportingBooklet}
            className="px-3 py-2 text-xs font-semibold text-white bg-slate-900 rounded-md hover:bg-slate-800 disabled:opacity-50 flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Files className="w-3.5 h-3.5" />
            <span>
              {exportingBooklet
                ? `Rendering ${filtered.length} Pages...`
                : `Export Booklet PDF (${filtered.length})`}
            </span>
          </button>

          <button
            type="button"
            onClick={() => exportMarksheetsCsv(filtered)}
            disabled={filtered.length === 0}
            className="px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 disabled:opacity-50 flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV Register</span>
          </button>
        </div>
      </div>

      {/* Records Table */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        {loading ? (
          <div className="p-8 space-y-3">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="h-10 bg-slate-100 rounded animate-pulse" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="p-12 text-center">
            <UserCheck className="w-8 h-8 text-slate-400 mx-auto mb-3" />
            <h3 className="text-sm font-semibold text-slate-900">No Student Marksheets Found</h3>
            <p className="mt-1 text-xs text-slate-500 max-w-md mx-auto">
              Create and save student report cards in Marksheet Studio or Bulk Entry to build your
              persistent NVS academic ledger.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                  <th className="py-2.5 px-4">Roll No</th>
                  <th className="py-2.5 px-4">Student Name</th>
                  <th className="py-2.5 px-4">Session</th>
                  <th className="py-2.5 px-4">Wing · Class / House</th>
                  <th className="py-2.5 px-4 text-right">Marks</th>
                  <th className="py-2.5 px-4 text-right">Overall %</th>
                  <th className="py-2.5 px-4 text-center">Grade</th>
                  <th className="py-2.5 px-4">Result / Status</th>
                  <th className="py-2.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-xs">
                {filtered.map((rec) => {
                  const canDelete =
                    userRole === 'admin' ||
                    (rec.status === 'draft' && rec.createdBy === userUid);
                  const wing = rec.wing ?? getWingForClass(rec.className);
                  const wingBadge = getShortWingBadge(wing);
                  const summary = computeMarksheetSummary({ ...rec, wing });
                  const resultBadge = getResultBadge(summary.resultCategory);

                  return (
                    <tr key={rec.id} className="hover:bg-slate-50 transition-colors">
                      <td className="py-2.5 px-4 font-mono-tabular font-medium text-slate-900">
                        {rec.rollNo}
                      </td>
                      <td className="py-2.5 px-4">
                        <div className="font-semibold text-slate-900">{rec.studentName}</div>
                        <div className="text-[11px] text-slate-500 font-mono-tabular flex flex-wrap items-center gap-1.5">
                          <span>APAAR: {rec.apaarId || '—'}</span>
                          {rec.gender ? (
                            <span>· {rec.gender === 'Male' ? 'Boy' : 'Girl'}</span>
                          ) : null}
                          {rec.category ? <span>· {rec.category}</span> : null}
                          {rec.area ? <span>· {rec.area}</span> : null}
                        </div>
                      </td>
                      <td className="py-2.5 px-4 font-mono-tabular text-slate-700">
                        {rec.academicSession}
                      </td>
                      <td className="py-2.5 px-4 text-slate-700">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span
                            className={`px-1.5 py-0.5 text-[10px] font-semibold border rounded ${wingBadge.cls}`}
                          >
                            {wingBadge.label}
                          </span>
                          <span className="font-medium text-slate-900">
                            {rec.className}-{rec.section}
                          </span>
                          <span className="text-slate-300">·</span>
                          <span className="text-slate-500">{rec.houseName || '—'}</span>
                        </div>
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono-tabular text-slate-900">
                        {summary.obtainedMarks}/{summary.maxMarks}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono-tabular font-semibold text-slate-900">
                        {summary.overallPercentage.toFixed(2)}%
                      </td>
                      <td className="py-2.5 px-4 text-center font-mono-tabular font-bold text-slate-900">
                        {summary.overallGrade}
                      </td>
                      <td className="py-2.5 px-4">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span
                            className={`px-1.5 py-0.5 text-[10px] font-semibold border rounded ${resultBadge.cls}`}
                            title={summary.recommendedResultText}
                          >
                            {resultBadge.label}
                          </span>
                          <span
                            className={
                              rec.status === 'finalized'
                                ? 'text-emerald-700 font-medium text-[11px]'
                                : 'text-amber-700 font-medium text-[11px]'
                            }
                          >
                            {rec.status === 'finalized' ? 'Finalized' : 'Draft'}
                          </span>
                        </div>
                      </td>
                      <td className="py-2.5 px-4">
                        <div className="flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => onOpenMarksheet(rec)}
                            className="px-2.5 py-1 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded hover:bg-slate-50 flex items-center gap-1 whitespace-nowrap"
                          >
                            <ExternalLink className="w-3 h-3" />
                            <span>Open</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDirectPdf(rec)}
                            className="px-2.5 py-1 text-xs font-medium text-emerald-700 bg-white border border-emerald-200 rounded hover:bg-emerald-50 flex items-center gap-1 whitespace-nowrap"
                          >
                            <Download className="w-3 h-3" />
                            <span>PDF</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setHistoryStudentKey(rec.studentId)}
                            className="p-1.5 text-slate-500 hover:text-slate-900 rounded hover:bg-slate-100"
                            title="View Longitudinal History"
                          >
                            <History className="w-3.5 h-3.5" />
                          </button>
                          {canDelete && (
                            <button
                              type="button"
                              onClick={() => onDeleteMarksheet(rec.id)}
                              className="p-1.5 text-slate-400 hover:text-red-600 rounded hover:bg-red-50"
                              title="Delete Marksheet"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Longitudinal Student History Modal */}
      {historyStudentKey && (
        <div className="fixed inset-0 bg-slate-900/40 z-50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-lg max-w-2xl w-full p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <h3 className="text-base font-bold text-slate-900">
                  Longitudinal Academic Progression
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {studentHistoryRecords[0]?.studentName} · APAAR{' '}
                  {studentHistoryRecords[0]?.apaarId || '—'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setHistoryStudentKey(null)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="py-2 pr-3">Session</th>
                    <th className="py-2 px-3">Class</th>
                    <th className="py-2 px-3 text-right">Obtained</th>
                    <th className="py-2 px-3 text-right">Overall %</th>
                    <th className="py-2 px-3 text-center">Grade</th>
                    <th className="py-2 pl-3">Result</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {studentHistoryRecords.map((item) => (
                    <tr key={item.id}>
                      <td className="py-2 pr-3 font-mono-tabular font-medium">
                        {item.academicSession}
                      </td>
                      <td className="py-2 px-3">
                        {item.className}-{item.section}
                      </td>
                      <td className="py-2 px-3 text-right font-mono-tabular">
                        {item.obtainedMarks}/{item.maxMarks}
                      </td>
                      <td className="py-2 px-3 text-right font-mono-tabular font-semibold">
                        {item.overallPercentage.toFixed(2)}%
                      </td>
                      <td className="py-2 px-3 text-center font-bold">{item.overallGrade}</td>
                      <td className="py-2 pl-3 text-slate-600">{item.resultText}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* Off-screen Printable Node for 1-Click PDF Export */}
      {exportTarget && (
        <div style={{ position: 'fixed', left: '-9999px', top: 0 }}>
          <PrintableMarksheet
            marksheet={exportTarget}
            schoolSettings={schoolSettings}
            sheetRef={hiddenSheetRef}
          />
        </div>
      )}

      {/* Off-screen Printable Nodes for Filtered Booklet PDF Export */}
      {exportingBooklet && (
        <div ref={bookletContainerRef} style={{ position: 'fixed', left: '-9999px', top: 0 }}>
          {filtered.map((rec) => (
            <div key={rec.id + '_booklet'}>
              <PrintableMarksheet marksheet={rec} schoolSettings={schoolSettings} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
