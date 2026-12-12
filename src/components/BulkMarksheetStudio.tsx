import React, { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  ExternalLink,
  FileSpreadsheet,
  FolderOpen,
  Lock,
  Plus,
  Save,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  AcademicWing,
  CoScholasticGrade,
  MarksheetRecord,
  MathsLevel,
  SchoolSettings,
  StudentArea,
  StudentCategory,
  StudentGender,
  StudentRecord,
  UserRole,
} from '../types/marksheet';
import {
  SECTION_OPTIONS,
  HOUSE_OPTIONS,
  clampNum,
  computeMarksheetSummary,
  createBlankMarksheet,
  getClassPreset,
  getClassesForWing,
  getWingForClass,
  getWingLabel,
} from '../utils/calculations';
import {
  BulkImportMode,
  exportRowsToMasterCsv,
  getTemplateSpec,
  previewAndApplyBulkImport,
} from '../utils/bulkImport';
import { exportBulkMarksheetsPdf } from '../utils/pdfExport';
import { PrintableMarksheet } from './PrintableMarksheet';

interface BulkMarksheetStudioProps {
  marksheets: MarksheetRecord[];
  students: StudentRecord[];
  schoolSettings: SchoolSettings;
  userUid: string;
  userRole: UserRole;
  assignedClass?: string;
  assignedSection?: string;
  defaultWing: AcademicWing;
  onSaveBulk: (records: MarksheetRecord[]) => Promise<MarksheetRecord[]>;
  onOpenMarksheet: (record: MarksheetRecord) => void;
}

type BulkSheetTab = 'biodata' | 'term1' | 'term2' | 'coscholastic';

function makeEmptyBatch(
  count: number,
  uid: string,
  session: string,
  className: string,
  section: string
): MarksheetRecord[] {
  return Array.from({ length: count }, () =>
    createBlankMarksheet(uid, session, className, section)
  );
}

export const BulkMarksheetStudio: React.FC<BulkMarksheetStudioProps> = ({
  marksheets,
  students,
  schoolSettings,
  userUid,
  userRole,
  assignedClass = '',
  assignedSection = 'ALL',
  defaultWing,
  onSaveBulk,
  onOpenMarksheet,
}) => {
  const isClassLocked = userRole === 'teacher';
  const isSectionLocked =
    userRole === 'teacher' && Boolean(assignedSection) && assignedSection !== 'ALL';
  const isTeacherUnassigned = userRole === 'teacher' && !assignedClass;

  const initialClass = isClassLocked
    ? assignedClass || 'VIII'
    : getClassesForWing(defaultWing)[0] || 'VIII';
  const initialSection = isSectionLocked ? assignedSection : 'A';

  const [wing, setWing] = useState<AcademicWing>(() => getWingForClass(initialClass));
  const [className, setClassName] = useState<string>(initialClass);
  const [section, setSection] = useState<string>(initialSection);
  const [session, setSession] = useState<string>(schoolSettings.defaultSession || '2025-26');
  const [issueDate, setIssueDate] = useState<string>('30.03.2026');
  const [t1WorkingDays, setT1WorkingDays] = useState<number>(105);
  const [t2WorkingDays, setT2WorkingDays] = useState<number>(121);

  const [rows, setRows] = useState<MarksheetRecord[]>(() =>
    makeEmptyBatch(5, userUid, schoolSettings.defaultSession || '2025-26', initialClass, initialSection)
  );
  const [activeTab, setActiveTab] = useState<BulkSheetTab>('biodata');
  const [selectedSubjectIdx, setSelectedSubjectIdx] = useState<number>(0);
  const [selectedActivityIdx, setSelectedActivityIdx] = useState<number>(0);

  const [savingBulk, setSavingBulk] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [showImportModal, setShowImportModal] = useState(false);
  const [importMode, setImportMode] = useState<BulkImportMode>('master');
  const [importSubjectIdx, setImportSubjectIdx] = useState<number>(0);
  const [allowCreateMissing, setAllowCreateMissing] = useState<boolean>(true);
  const [importText, setImportText] = useState('');
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const bulkPrintContainerRef = useRef<HTMLDivElement | null>(null);
  const csvFileInputRef = useRef<HTMLInputElement | null>(null);

  const notify = (type: 'ok' | 'err', text: string) => {
    setFeedback({ type, text });
    window.setTimeout(() => setFeedback(null), 5000);
  };

  const activeWing: AcademicWing = isClassLocked ? getWingForClass(className) : wing;
  const preset = useMemo(() => getClassPreset(className), [className]);
  const subjectTemplates = rows[0]?.scholasticSubjects ?? [];
  const activityTemplates = rows[0]?.activitySubjects ?? [];

  const handleWingChange = (nextWing: AcademicWing) => {
    if (isClassLocked) return;
    const classes = getClassesForWing(nextWing);
    const nextClass = classes[0];
    setWing(nextWing);
    setClassName(nextClass);
    setSelectedSubjectIdx(0);
    setSelectedActivityIdx(0);
    setRows(makeEmptyBatch(5, userUid, session, nextClass, section));
  };

  const handleClassChange = (nextClass: string) => {
    if (isClassLocked) return;
    const nextWing = getWingForClass(nextClass);
    setWing(nextWing);
    setClassName(nextClass);
    setSelectedSubjectIdx(0);
    setSelectedActivityIdx(0);
    setRows(makeEmptyBatch(5, userUid, session, nextClass, section));
  };

  const handleLoadSavedClass = () => {
    const existingMs = marksheets
      .filter(
        (m) =>
          m.className === className &&
          m.section === section &&
          m.academicSession === session
      )
      .sort((a, b) => a.rollNo.localeCompare(b.rollNo, undefined, { numeric: true }));

    if (existingMs.length > 0) {
      setRows(existingMs);
      setSelectedSubjectIdx(0);
      notify(
        'ok',
        `Loaded ${existingMs.length} saved marksheet${existingMs.length === 1 ? '' : 's'} for Class ${className}-${section} (${session}).`
      );
      return;
    }

    // Fallback: populate blank marksheets from Student directory for that class/section
    const classStudents = students
      .filter((s) => s.currentClass === className && s.section === section)
      .sort((a, b) => a.rollNo.localeCompare(b.rollNo, undefined, { numeric: true }));

    if (classStudents.length > 0) {
      const built: MarksheetRecord[] = classStudents.map((stu): MarksheetRecord => {
        const blank = createBlankMarksheet(userUid, session, className, section);
        return {
          ...blank,
          studentId: stu.id,
          rollNo: stu.rollNo,
          apaarId: stu.apaarId,
          studentName: stu.studentName,
          motherName: stu.motherName,
          fatherName: stu.fatherName,
          dob: stu.dob,
          gender: (stu.gender || '') as StudentGender,
          area: (stu.area || '') as StudentArea,
          category: (stu.category || '') as StudentCategory,
          bloodGroup: stu.bloodGroup || '',
          contactNo: stu.contactNo || '',
          address: stu.address || '',
          houseName: stu.houseName || 'Aravali',
          photoDataUrl: stu.photoDataUrl || '',
          issueDate,
          attendance: {
            ...blank.attendance,
            term1WorkingDays: t1WorkingDays,
            term2WorkingDays: t2WorkingDays,
          },
        };
      });
      setRows(built);
      notify(
        'ok',
        `Pre-populated ${built.length} student profiles from Student Directory for Class ${className}-${section}.`
      );
      return;
    }

    notify(
      'err',
      `No saved marksheets or registered students found for Class ${className}-${section} (${session}). Add rows below or import CSV/Excel.`
    );
  };

  const addRows = (count: number) => {
    const added = makeEmptyBatch(count, userUid, session, className, section).map((r) => ({
      ...r,
      issueDate,
      attendance: {
        ...r.attendance,
        term1WorkingDays: t1WorkingDays,
        term2WorkingDays: t2WorkingDays,
      },
    }));
    setRows((prev) => [...prev, ...added]);
  };

  const removeRow = (idx: number) => {
    setRows((prev) => {
      if (prev.length <= 1) return prev;
      return prev.filter((_, i) => i !== idx);
    });
  };

  const updateRow = (idx: number, updater: (rec: MarksheetRecord) => MarksheetRecord) => {
    setRows((prev) => prev.map((r, i) => (i === idx ? updater(r) : r)));
  };

  const applyAttendanceAndDateToAll = () => {
    setRows((prev) =>
      prev.map((r) => ({
        ...r,
        issueDate,
        academicSession: session,
        className,
        section,
        wing: activeWing,
        stream: preset.stream,
        attendance: {
          ...r.attendance,
          term1WorkingDays: t1WorkingDays,
          term2WorkingDays: t2WorkingDays,
        },
      }))
    );
    notify('ok', `Applied session, class, issue date (${issueDate}), and working days to all rows.`);
  };

  const templateSpec = useMemo(
    () =>
      getTemplateSpec(
        importMode,
        className,
        subjectTemplates,
        activityTemplates,
        importSubjectIdx
      ),
    [importMode, className, subjectTemplates, activityTemplates, importSubjectIdx]
  );

  const importPreview = useMemo(() => {
    if (!showImportModal || !importText.trim()) return null;
    return previewAndApplyBulkImport(importText, rows, {
      mode: importMode,
      className,
      section,
      session,
      issueDate,
      t1WorkingDays,
      t2WorkingDays,
      userUid,
      subjectIndex: importSubjectIdx,
      subjectTemplates,
      activityTemplates,
      allowCreateMissingInMarksMode: allowCreateMissing,
    });
  }, [
    showImportModal,
    importText,
    rows,
    importMode,
    className,
    section,
    session,
    issueDate,
    t1WorkingDays,
    t2WorkingDays,
    userUid,
    importSubjectIdx,
    subjectTemplates,
    activityTemplates,
    allowCreateMissing,
  ]);

  const handleDownloadCsvTemplate = () => {
    const escapeCsv = (v: unknown) => {
      const s = String(v ?? '');
      if (s.includes(',') || s.includes('"') || s.includes('\n')) {
        return `"${s.replace(/"/g, '""')}"`;
      }
      return s;
    };
    const csv = [
      templateSpec.headers.map(escapeCsv).join(','),
      templateSpec.sampleRow.map(escapeCsv).join(','),
    ].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const subTag =
      importMode === 'term1' || importMode === 'term2'
        ? `_${(subjectTemplates[importSubjectIdx]?.name || 'Subject').replace(/\s+/g, '_')}`
        : '';
    a.download = `JNV_Narmada_Class_${className}_${importMode.toUpperCase()}${subTag}_Template.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleOpenImportModal = () => {
    if (activeTab === 'term1' || activeTab === 'term2' || activeTab === 'coscholastic' || activeTab === 'biodata') {
      // Keep current tab context handy or default to master if roster is empty
      const hasRoster = rows.some((r) => r.rollNo.trim() || r.studentName.trim());
      setImportMode(hasRoster ? activeTab : 'master');
      setImportSubjectIdx(selectedSubjectIdx);
      setAllowCreateMissing(!hasRoster);
    } else {
      setImportMode('master');
    }
    setShowImportModal(true);
  };

  const handleUploadCsvFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setImportText(String(reader.result || ''));
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleImportPaste = () => {
    if (!importText.trim() || !importPreview) {
      notify('err', 'Paste Excel rows or upload a CSV file first.');
      return;
    }
    if (importPreview.updatedCount === 0 && importPreview.createdCount === 0) {
      notify(
        'err',
        importPreview.errorCount > 0
          ? 'Fix duplicate or missing Roll Numbers before importing.'
          : 'No matching rows to apply. Check Roll Numbers or enable creating missing rows.'
      );
      return;
    }

    setRows(importPreview.nextRows);
    setShowImportModal(false);
    setImportText('');

    const parts: string[] = [];
    if (importPreview.updatedCount > 0) parts.push(`${importPreview.updatedCount} updated`);
    if (importPreview.createdCount > 0) parts.push(`${importPreview.createdCount} added`);
    if (importPreview.warningCount > 0) parts.push(`${importPreview.warningCount} name warnings`);
    if (importPreview.errorCount > 0) parts.push(`${importPreview.errorCount} skipped`);

    notify('ok', `Bulk import applied (${parts.join(' · ')}). Click Save Drafts / Finalize to persist.`);
  };

  const validRows = useMemo(
    () => rows.filter((r) => r.studentName.trim().length > 0 && r.rollNo.trim().length > 0),
    [rows]
  );

  const handleBulkSave = async (targetStatus: 'draft' | 'finalized') => {
    if (validRows.length === 0) {
      notify('err', 'Enter at least one student with Roll No and Student Name before saving.');
      return;
    }

    setSavingBulk(true);
    try {
      const prepared: MarksheetRecord[] = validRows.map((rec) => {
        const s = computeMarksheetSummary({ ...rec, wing: activeWing });
        return {
          ...rec,
          rollNo: rec.rollNo.trim(),
          studentName: rec.studentName.trim(),
          academicSession: session,
          className,
          section,
          wing: activeWing,
          stream: preset.stream,
          activitySubjects: activeWing === 'middle' ? rec.activitySubjects : [],
          status: targetStatus,
          maxMarks: s.maxMarks,
          obtainedMarks: s.obtainedMarks,
          overallPercentage: s.overallPercentage,
          overallGrade: s.overallGrade,
          resultText: s.recommendedResultText,
        };
      });

      const saved = await onSaveBulk(prepared);
      // Merge saved back into rows state by normalized Roll No + Name
      const savedMap = new Map(
        saved.map((item) => [`${item.rollNo.trim().toUpperCase()}_${item.studentName.trim().toUpperCase()}`, item])
      );
      setRows((prev) =>
        prev.map(
          (r) =>
            savedMap.get(`${r.rollNo.trim().toUpperCase()}_${r.studentName.trim().toUpperCase()}`) || r
        )
      );

      notify(
        'ok',
        `${targetStatus === 'finalized' ? 'Finalized & saved' : 'Saved'} ${saved.length} marksheet${
          saved.length === 1 ? '' : 's'
        } for Class ${className}-${section} (${session}) to Firestore.`
      );
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Bulk save failed.');
    } finally {
      setSavingBulk(false);
    }
  };

  const handleExportBulkPdf = async () => {
    if (validRows.length === 0) {
      notify('err', 'Add student names and roll numbers before exporting Bulk PDF.');
      return;
    }
    setExportingPdf(true);
    window.setTimeout(async () => {
      try {
        const container = bulkPrintContainerRef.current;
        if (!container) return;
        const nodes = Array.from(
          container.querySelectorAll<HTMLElement>('.marksheet-sheet')
        );
        if (nodes.length === 0) return;
        const fileName = `JNV_Narmada_Class_${className}-${section}_${session}_Booklet.pdf`;
        await exportBulkMarksheetsPdf(nodes, fileName);
        notify('ok', `Downloaded ${nodes.length}-page A4 Booklet (${fileName}).`);
      } catch (err) {
        notify('err', err instanceof Error ? err.message : 'Bulk PDF generation failed.');
      } finally {
        setExportingPdf(false);
      }
    }, 180);
  };

  const currentSubject = subjectTemplates[selectedSubjectIdx] || subjectTemplates[0];
  const currentActivity = activityTemplates[selectedActivityIdx] || activityTemplates[0];

  return (
    <div className="space-y-4">
      {/* Header & Class Scope Bar */}
      <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-slate-900">
              Bulk Marksheet Entry &amp; Booklet Generator
            </h2>
            <p className="text-xs text-slate-500">
              Spreadsheet-grade class entry modeled on NVS PAP 2025-26 workbooks. All rows save directly to the school ledger.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleOpenImportModal}
              disabled={isTeacherUnassigned}
              className="px-3 py-1.5 text-xs font-semibold text-white bg-indigo-700 rounded-md hover:bg-indigo-800 disabled:opacity-50 flex items-center gap-1.5 whitespace-nowrap"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Bulk Upload (Excel / CSV)</span>
            </button>
            <button
              type="button"
              onClick={() => exportRowsToMasterCsv(rows, className, section, session)}
              disabled={validRows.length === 0}
              className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 disabled:opacity-50 flex items-center gap-1.5 whitespace-nowrap"
              title="Export entire class Bio-Data + All Marks + Co-Scholastic to CSV"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" />
              <span>Export Master CSV</span>
            </button>
            <button
              type="button"
              onClick={handleLoadSavedClass}
              disabled={isTeacherUnassigned}
              className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 disabled:opacity-50 flex items-center gap-1.5 whitespace-nowrap"
            >
              <FolderOpen className="w-3.5 h-3.5" />
              <span>Load Class Roster</span>
            </button>
            <button
              type="button"
              onClick={() => handleBulkSave('draft')}
              disabled={savingBulk || isTeacherUnassigned}
              className="px-3 py-1.5 text-xs font-medium text-slate-800 bg-slate-100 border border-slate-300 rounded-md hover:bg-slate-200 disabled:opacity-50 flex items-center gap-1.5 whitespace-nowrap"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{savingBulk ? 'Saving...' : `Save Drafts (${validRows.length})`}</span>
            </button>
            <button
              type="button"
              onClick={() => handleBulkSave('finalized')}
              disabled={savingBulk || isTeacherUnassigned}
              className="px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 rounded-md hover:bg-slate-800 disabled:opacity-50 flex items-center gap-1.5 whitespace-nowrap"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Finalize &amp; Save All</span>
            </button>
            <button
              type="button"
              onClick={handleExportBulkPdf}
              disabled={exportingPdf || validRows.length === 0}
              className="px-3 py-1.5 text-xs font-semibold text-white bg-emerald-700 rounded-md hover:bg-emerald-800 disabled:opacity-50 flex items-center gap-1.5 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>
                {exportingPdf ? 'Building Booklet...' : `Bulk PDF Booklet (${validRows.length})`}
              </span>
            </button>
          </div>
        </div>

        {/* Wing / Class / Section / Defaults Strip */}
        <div className="pt-3 border-t border-slate-100 flex flex-wrap items-end gap-3">
          {!isClassLocked && (
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">Academic Wing</label>
              <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-md">
                {(
                  [
                    ['middle', 'VI–VIII'],
                    ['secondary', 'IX–X'],
                    ['senior_secondary', 'XI–XII'],
                  ] as [AcademicWing, string][]
                ).map(([w, lbl]) => (
                  <button
                    key={w}
                    type="button"
                    onClick={() => handleWingChange(w)}
                    className={`px-2.5 py-1 text-xs font-semibold rounded transition-colors whitespace-nowrap ${
                      activeWing === w
                        ? 'bg-slate-900 text-white'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">
              Class {isClassLocked ? '(Allotted)' : ''}
            </label>
            <select
              value={className}
              disabled={isClassLocked}
              onChange={(e) => handleClassChange(e.target.value)}
              className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white disabled:bg-slate-100"
            >
              {getClassesForWing(activeWing).map((cls) => (
                <option key={cls} value={cls}>
                  Class {cls}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">
              Section {isSectionLocked ? '(Locked)' : ''}
            </label>
            <select
              value={section}
              disabled={isSectionLocked}
              onChange={(e) => setSection(e.target.value)}
              className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white disabled:bg-slate-100"
            >
              {SECTION_OPTIONS.map((sec) => (
                <option key={sec} value={sec}>
                  Sec {sec}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">Session</label>
            <input
              type="text"
              value={session}
              onChange={(e) => setSession(e.target.value)}
              className="w-24 px-2.5 py-1.5 text-xs font-mono-tabular border border-slate-300 rounded-md"
            />
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">Issue Date</label>
            <input
              type="text"
              value={issueDate}
              onChange={(e) => setIssueDate(e.target.value)}
              className="w-28 px-2.5 py-1.5 text-xs font-mono-tabular border border-slate-300 rounded-md"
            />
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">T-1 Work Days</label>
            <input
              type="number"
              min={0}
              max={366}
              value={t1WorkingDays}
              onChange={(e) => setT1WorkingDays(clampNum(Number(e.target.value), 0, 366))}
              className="w-20 px-2 py-1.5 text-xs font-mono-tabular border border-slate-300 rounded-md"
            />
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">T-2 Work Days</label>
            <input
              type="number"
              min={0}
              max={366}
              value={t2WorkingDays}
              onChange={(e) => setT2WorkingDays(clampNum(Number(e.target.value), 0, 366))}
              className="w-20 px-2 py-1.5 text-xs font-mono-tabular border border-slate-300 rounded-md"
            />
          </div>

          <button
            type="button"
            onClick={applyAttendanceAndDateToAll}
            className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-50 border border-slate-300 rounded-md hover:bg-slate-100 whitespace-nowrap"
          >
            Sync Defaults to All Rows
          </button>
        </div>

        {/* Sheet Tabs */}
        <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1">
            {(
              [
                ['biodata', '1. Bio-Data & Demographics'],
                ['term1', '2. Term-1 Marks'],
                ['term2', '3. Term-2 Marks'],
                [
                  'coscholastic',
                  activeWing === 'middle'
                    ? '4. Activities, Co-Scholastic & Attendance'
                    : '4. Co-Scholastic, Bagless & Attendance',
                ],
              ] as [BulkSheetTab, string][]
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  activeTab === id
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5 text-xs">
            <span className="text-slate-500">Rows: {rows.length}</span>
            <button
              type="button"
              onClick={() => addRows(1)}
              className="px-2 py-1 text-xs font-medium bg-white border border-slate-300 rounded hover:bg-slate-50"
            >
              +1
            </button>
            <button
              type="button"
              onClick={() => addRows(5)}
              className="px-2 py-1 text-xs font-medium bg-white border border-slate-300 rounded hover:bg-slate-50"
            >
              +5
            </button>
            <button
              type="button"
              onClick={() => addRows(10)}
              className="px-2 py-1 text-xs font-medium bg-white border border-slate-300 rounded hover:bg-slate-50"
            >
              +10
            </button>
          </div>
        </div>
      </div>

      {isTeacherUnassigned && (
        <div className="px-4 py-2.5 rounded-md border border-red-200 bg-red-50 text-xs text-red-800 flex items-center gap-2">
          <Lock className="w-3.5 h-3.5 shrink-0" />
          <span>No class has been allotted to your account yet. Contact your Principal/Admin.</span>
        </div>
      )}

      {feedback && (
        <div
          className={`px-4 py-2.5 rounded-md border text-xs font-medium ${
            feedback.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-800'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Subject Switcher when on Term-1 or Term-2 */}
      {(activeTab === 'term1' || activeTab === 'term2') && subjectTemplates.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-lg px-4 py-2.5 flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold text-slate-700 mr-1">
            Select Subject Sheet ({getWingLabel(activeWing)}):
          </span>
          {subjectTemplates.map((sub, i) => (
            <button
              key={i}
              type="button"
              onClick={() => setSelectedSubjectIdx(i)}
              className={`px-2.5 py-1 text-xs font-medium rounded border transition-colors whitespace-nowrap ${
                selectedSubjectIdx === i
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-slate-50 text-slate-700 border-slate-300 hover:bg-slate-100'
              }`}
            >
              {sub.name}
              {sub.subjectType === 'skill' ? ' (Skill)' : ''}
              {sub.subjectType === 'additional' ? ' (Addl)' : ''}
              {sub.subjectType === 'fourth_lang' ? ' (4th)' : ''}
            </button>
          ))}
        </div>
      )}

      {/* Activity Switcher when on Co-Scholastic in Wing 1 */}
      {activeTab === 'coscholastic' && activeWing === 'middle' && activityTemplates.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-lg px-4 py-2.5 flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold text-slate-700 mr-1">Activity Area:</span>
          {activityTemplates.map((act, i) => (
            <button
              key={i}
              type="button"
              onClick={() => setSelectedActivityIdx(i)}
              className={`px-2.5 py-1 text-xs font-medium rounded border transition-colors whitespace-nowrap ${
                selectedActivityIdx === i
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-slate-50 text-slate-700 border-slate-300 hover:bg-slate-100'
              }`}
            >
              {act.name}
            </button>
          ))}
        </div>
      )}

      {/* Bulk Spreadsheet Grid */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold text-slate-600">
                <th className="py-2.5 px-2 text-center w-9">#</th>
                <th className="py-2.5 px-2 w-20">Roll No *</th>
                <th className="py-2.5 px-2 min-w-[160px]">Student Name *</th>

                {activeTab === 'biodata' && (
                  <>
                    <th className="py-2.5 px-2 w-28">APAAR ID</th>
                    <th className="py-2.5 px-2 min-w-[130px]">Father Name</th>
                    <th className="py-2.5 px-2 min-w-[130px]">Mother Name</th>
                    <th className="py-2.5 px-2 w-24">DOB</th>
                    <th className="py-2.5 px-2 w-20">Gender</th>
                    <th className="py-2.5 px-2 w-20">Cat.</th>
                    <th className="py-2.5 px-2 w-24">Area</th>
                    <th className="py-2.5 px-2 w-24">House</th>
                    {activeWing === 'secondary' && <th className="py-2.5 px-2 w-24">Maths</th>}
                  </>
                )}

                {activeTab === 'term1' && currentSubject && (
                  <>
                    {activeWing === 'middle' && (
                      <>
                        <th className="py-2.5 px-1.5 text-center w-20">PWT-1 (40)</th>
                        <th className="py-2.5 px-1.5 text-center w-20">PWT-2 (40)</th>
                        <th className="py-2.5 px-1.5 text-center w-16">Avg (20)</th>
                        <th className="py-2.5 px-1.5 text-center w-16">Mult (10)</th>
                        <th className="py-2.5 px-1.5 text-center w-16">Port (10)</th>
                        <th className="py-2.5 px-1.5 text-center w-16">Enr (10)</th>
                        <th className="py-2.5 px-1.5 text-center w-20">HY (80)</th>
                        <th className="py-2.5 px-1.5 text-center w-16">HY (50)</th>
                        <th className="py-2.5 px-1.5 text-center w-16">T1 Total</th>
                      </>
                    )}
                    {activeWing === 'secondary' && currentSubject.subjectType === 'skill' && (
                      <>
                        <th className="py-2.5 px-2 text-center w-24">Theory (50)</th>
                        <th className="py-2.5 px-2 text-center w-24">Practical (50)</th>
                        <th className="py-2.5 px-2 text-center w-20">T1 Total (100)</th>
                      </>
                    )}
                    {activeWing === 'secondary' && currentSubject.subjectType !== 'skill' && (
                      <>
                        <th className="py-2.5 px-1.5 text-center w-20">PWT-1 (40)</th>
                        <th className="py-2.5 px-1.5 text-center w-20">PWT-2 (40)</th>
                        <th className="py-2.5 px-1.5 text-center w-16">Best (5)</th>
                        <th className="py-2.5 px-1.5 text-center w-16">MA (5)</th>
                        <th className="py-2.5 px-1.5 text-center w-16">PF (5)</th>
                        <th className="py-2.5 px-1.5 text-center w-16">SEA (5)</th>
                        <th className="py-2.5 px-1.5 text-center w-20">HY (80)</th>
                        <th className="py-2.5 px-1.5 text-center w-16">T1 Total</th>
                      </>
                    )}
                    {activeWing === 'senior_secondary' && (
                      <>
                        <th className="py-2.5 px-1.5 text-center w-20">UT-1 (40)</th>
                        <th className="py-2.5 px-1.5 text-center w-20">UT-2 (40)</th>
                        <th className="py-2.5 px-1.5 text-center w-16">Best UT</th>
                        <th className="py-2.5 px-1.5 text-center w-20">
                          HY Th ({currentSubject.maxTheory ?? 80})
                        </th>
                        <th className="py-2.5 px-1.5 text-center w-20">
                          HY Pr ({currentSubject.maxPractical ?? 0})
                        </th>
                        <th className="py-2.5 px-1.5 text-center w-16">G (HY+UT)</th>
                        <th className="py-2.5 px-1.5 text-center w-16">H (%)</th>
                        <th className="py-2.5 px-1.5 text-center w-16">I (40%)</th>
                      </>
                    )}
                  </>
                )}

                {activeTab === 'term2' && currentSubject && (
                  <>
                    {activeWing === 'middle' && (
                      <>
                        <th className="py-2.5 px-1.5 text-center w-20">PWT-3 (40)</th>
                        <th className="py-2.5 px-1.5 text-center w-20">PWT-4 (40)</th>
                        <th className="py-2.5 px-1.5 text-center w-16">Avg (20)</th>
                        <th className="py-2.5 px-1.5 text-center w-16">Mult (10)</th>
                        <th className="py-2.5 px-1.5 text-center w-16">Port (10)</th>
                        <th className="py-2.5 px-1.5 text-center w-16">Enr (10)</th>
                        <th className="py-2.5 px-1.5 text-center w-20">Yrly (80)</th>
                        <th className="py-2.5 px-1.5 text-center w-16">T2 Total</th>
                        <th className="py-2.5 px-1.5 text-center w-16">Subj Overall</th>
                      </>
                    )}
                    {activeWing === 'secondary' && currentSubject.subjectType === 'skill' && (
                      <>
                        <th className="py-2.5 px-2 text-center w-24">Theory (50)</th>
                        <th className="py-2.5 px-2 text-center w-24">Practical (50)</th>
                        <th className="py-2.5 px-2 text-center w-20">T2 Total</th>
                        <th className="py-2.5 px-2 text-center w-20">Subj Overall</th>
                      </>
                    )}
                    {activeWing === 'secondary' && currentSubject.subjectType !== 'skill' && (
                      <>
                        <th className="py-2.5 px-1.5 text-center w-20">PWT-3 (40)</th>
                        <th className="py-2.5 px-1.5 text-center w-20">PWT-4 (40)</th>
                        <th className="py-2.5 px-1.5 text-center w-16">Best (5)</th>
                        <th className="py-2.5 px-1.5 text-center w-16">MA (5)</th>
                        <th className="py-2.5 px-1.5 text-center w-16">PF (5)</th>
                        <th className="py-2.5 px-1.5 text-center w-16">SEA (5)</th>
                        <th className="py-2.5 px-1.5 text-center w-20">Yrly (80)</th>
                        <th className="py-2.5 px-1.5 text-center w-16">T2 Total</th>
                        <th className="py-2.5 px-1.5 text-center w-16">Subj Overall</th>
                      </>
                    )}
                    {activeWing === 'senior_secondary' && (
                      <>
                        <th className="py-2.5 px-1.5 text-center w-20">UT-3 (40)</th>
                        <th className="py-2.5 px-1.5 text-center w-20">UT-4 (40)</th>
                        <th className="py-2.5 px-1.5 text-center w-20">
                          Ann Th ({currentSubject.maxTheory ?? 80})
                        </th>
                        <th className="py-2.5 px-1.5 text-center w-20">
                          Ann Pr ({currentSubject.maxPractical ?? 0})
                        </th>
                        <th className="py-2.5 px-1.5 text-center w-16">Q (60%)</th>
                        <th className="py-2.5 px-1.5 text-center w-16">S (Th)</th>
                        <th className="py-2.5 px-1.5 text-center w-16">T (Pr)</th>
                        <th className="py-2.5 px-1.5 text-center w-16">U (100)</th>
                      </>
                    )}
                  </>
                )}

                {activeTab === 'coscholastic' && (
                  <>
                    {activeWing === 'middle' && currentActivity && (
                      <>
                        <th className="py-2.5 px-1 text-center w-14">T1 Note</th>
                        <th className="py-2.5 px-1 text-center w-14">T1 Port</th>
                        <th className="py-2.5 px-1 text-center w-14">T1 Proj</th>
                        <th className="py-2.5 px-1 text-center w-14">T1 Demo</th>
                        <th className="py-2.5 px-1 text-center w-14">T1 Oral</th>
                        <th className="py-2.5 px-1 text-center w-14">T1 HY(50)</th>
                        <th className="py-2.5 px-1 text-center w-14">T2 Note</th>
                        <th className="py-2.5 px-1 text-center w-14">T2 Port</th>
                        <th className="py-2.5 px-1 text-center w-14">T2 Proj</th>
                        <th className="py-2.5 px-1 text-center w-14">T2 Demo</th>
                        <th className="py-2.5 px-1 text-center w-14">T2 Oral</th>
                        <th className="py-2.5 px-1 text-center w-14">T2 Yr(50)</th>
                        <th className="py-2.5 px-1.5 text-center w-20">Comm T1/T2</th>
                      </>
                    )}
                    {activeWing !== 'middle' && (
                      <>
                        <th className="py-2.5 px-1.5 text-center w-24">SEWA T1/T2</th>
                        <th className="py-2.5 px-1.5 text-center w-24">HPE T1/T2</th>
                        {activeWing === 'secondary' && (
                          <th className="py-2.5 px-1.5 text-center w-24">Art T1/T2</th>
                        )}
                        {activeWing === 'senior_secondary' && (
                          <th className="py-2.5 px-1.5 text-center w-20">Gen. St.</th>
                        )}
                        <th className="py-2.5 px-1.5 text-center w-24">Bagless V/S</th>
                      </>
                    )}
                    <th className="py-2.5 px-1.5 text-center w-24">Disc T1/T2</th>
                    <th className="py-2.5 px-1.5 text-center w-16">T1 Att</th>
                    <th className="py-2.5 px-1.5 text-center w-16">T2 Att</th>
                    <th className="py-2.5 px-1.5 min-w-[140px]">Achievement</th>
                  </>
                )}

                <th className="py-2.5 px-2 text-right w-24">Grand Total</th>
                <th className="py-2.5 px-2 text-center w-28">Result</th>
                <th className="py-2.5 px-2 text-right w-20">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {rows.map((rec, idx) => {
                const summary = computeMarksheetSummary({ ...rec, wing: activeWing });
                const sub = rec.scholasticSubjects[selectedSubjectIdx] || rec.scholasticSubjects[0];
                const subRow = summary.scholasticRows[selectedSubjectIdx] || summary.scholasticRows[0];
                const act = rec.activitySubjects[selectedActivityIdx];

                return (
                  <tr key={rec.id + '_' + idx} className="hover:bg-slate-50">
                    <td className="py-1.5 px-2 text-center font-mono-tabular text-slate-400">
                      {idx + 1}
                    </td>
                    <td className="py-1.5 px-2">
                      <input
                        type="text"
                        value={rec.rollNo}
                        onChange={(e) =>
                          updateRow(idx, (r) => ({ ...r, rollNo: e.target.value }))
                        }
                        placeholder="Roll"
                        className="w-full px-1.5 py-1 text-xs font-mono-tabular border border-slate-300 rounded"
                      />
                    </td>
                    <td className="py-1.5 px-2">
                      <input
                        type="text"
                        value={rec.studentName}
                        onChange={(e) =>
                          updateRow(idx, (r) => ({ ...r, studentName: e.target.value }))
                        }
                        placeholder="Student Name"
                        className="w-full px-1.5 py-1 text-xs font-medium border border-slate-300 rounded"
                      />
                    </td>

                    {activeTab === 'biodata' && (
                      <>
                        <td className="py-1.5 px-2">
                          <input
                            type="text"
                            value={rec.apaarId}
                            onChange={(e) =>
                              updateRow(idx, (r) => ({ ...r, apaarId: e.target.value }))
                            }
                            className="w-full px-1.5 py-1 text-xs font-mono-tabular border border-slate-300 rounded"
                          />
                        </td>
                        <td className="py-1.5 px-2">
                          <input
                            type="text"
                            value={rec.fatherName}
                            onChange={(e) =>
                              updateRow(idx, (r) => ({ ...r, fatherName: e.target.value }))
                            }
                            className="w-full px-1.5 py-1 text-xs border border-slate-300 rounded"
                          />
                        </td>
                        <td className="py-1.5 px-2">
                          <input
                            type="text"
                            value={rec.motherName}
                            onChange={(e) =>
                              updateRow(idx, (r) => ({ ...r, motherName: e.target.value }))
                            }
                            className="w-full px-1.5 py-1 text-xs border border-slate-300 rounded"
                          />
                        </td>
                        <td className="py-1.5 px-2">
                          <input
                            type="text"
                            value={rec.dob}
                            onChange={(e) =>
                              updateRow(idx, (r) => ({ ...r, dob: e.target.value }))
                            }
                            placeholder="DD.MM.YYYY"
                            className="w-full px-1.5 py-1 text-xs font-mono-tabular border border-slate-300 rounded"
                          />
                        </td>
                        <td className="py-1.5 px-2">
                          <select
                            value={rec.gender || ''}
                            onChange={(e) =>
                              updateRow(idx, (r) => ({
                                ...r,
                                gender: e.target.value as StudentGender,
                              }))
                            }
                            className="w-full px-1 py-1 text-xs border border-slate-300 rounded bg-white"
                          >
                            <option value="">—</option>
                            <option value="Male">Boy</option>
                            <option value="Female">Girl</option>
                          </select>
                        </td>
                        <td className="py-1.5 px-2">
                          <select
                            value={rec.category || ''}
                            onChange={(e) =>
                              updateRow(idx, (r) => ({
                                ...r,
                                category: e.target.value as StudentCategory,
                              }))
                            }
                            className="w-full px-1 py-1 text-xs border border-slate-300 rounded bg-white"
                          >
                            <option value="">—</option>
                            <option value="GEN">GEN</option>
                            <option value="OBC">OBC</option>
                            <option value="SC">SC</option>
                            <option value="ST">ST</option>
                          </select>
                        </td>
                        <td className="py-1.5 px-2">
                          <select
                            value={rec.area || ''}
                            onChange={(e) =>
                              updateRow(idx, (r) => ({
                                ...r,
                                area: e.target.value as StudentArea,
                              }))
                            }
                            className="w-full px-1 py-1 text-xs border border-slate-300 rounded bg-white"
                          >
                            <option value="">—</option>
                            <option value="RURAL">RURAL</option>
                            <option value="URBAN">URBAN</option>
                          </select>
                        </td>
                        <td className="py-1.5 px-2">
                          <select
                            value={rec.houseName || 'Aravali'}
                            onChange={(e) =>
                              updateRow(idx, (r) => ({ ...r, houseName: e.target.value }))
                            }
                            className="w-full px-1 py-1 text-xs border border-slate-300 rounded bg-white"
                          >
                            {HOUSE_OPTIONS.map((h) => (
                              <option key={h} value={h}>
                                {h}
                              </option>
                            ))}
                          </select>
                        </td>
                        {activeWing === 'secondary' && (
                          <td className="py-1.5 px-2">
                            <select
                              value={rec.wingExtras?.mathsLevel || 'STANDARD'}
                              onChange={(e) =>
                                updateRow(idx, (r) => ({
                                  ...r,
                                  wingExtras: {
                                    ...r.wingExtras,
                                    mathsLevel: e.target.value as MathsLevel,
                                  },
                                }))
                              }
                              className="w-full px-1 py-1 text-xs border border-slate-300 rounded bg-white"
                            >
                              <option value="STANDARD">STD</option>
                              <option value="BASIC">BASIC</option>
                            </select>
                          </td>
                        )}
                      </>
                    )}

                    {activeTab === 'term1' && sub && subRow && (
                      <>
                        {activeWing === 'middle' && (
                          <>
                            {(
                              [
                                ['pwt1', 40],
                                ['pwt2', 40],
                              ] as const
                            ).map(([k, mx]) => (
                              <td key={k} className="py-1.5 px-1">
                                <input
                                  type="number"
                                  min={0}
                                  max={mx}
                                  step="0.5"
                                  value={sub.term1[k]}
                                  onChange={(e) =>
                                    updateRow(idx, (r) => ({
                                      ...r,
                                      scholasticSubjects: r.scholasticSubjects.map((s, si) =>
                                        si === selectedSubjectIdx
                                          ? {
                                              ...s,
                                              term1: {
                                                ...s.term1,
                                                [k]: clampNum(Number(e.target.value), 0, mx),
                                              },
                                            }
                                          : s
                                      ),
                                    }))
                                  }
                                  className="w-full px-1 py-1 text-xs text-center font-mono-tabular border border-slate-300 rounded"
                                />
                              </td>
                            ))}
                            <td className="py-1.5 px-1 text-center font-mono-tabular text-slate-500">
                              {subRow.t1AvgPwt}
                            </td>
                            {(
                              [
                                ['multiple', 10],
                                ['portfolio', 10],
                                ['enrichment', 10],
                                ['halfYearly80', 80],
                              ] as const
                            ).map(([k, mx]) => (
                              <td key={k} className="py-1.5 px-1">
                                <input
                                  type="number"
                                  min={0}
                                  max={mx}
                                  step="0.5"
                                  value={sub.term1[k]}
                                  onChange={(e) =>
                                    updateRow(idx, (r) => ({
                                      ...r,
                                      scholasticSubjects: r.scholasticSubjects.map((s, si) =>
                                        si === selectedSubjectIdx
                                          ? {
                                              ...s,
                                              term1: {
                                                ...s.term1,
                                                [k]: clampNum(Number(e.target.value), 0, mx),
                                              },
                                            }
                                          : s
                                      ),
                                    }))
                                  }
                                  className="w-full px-1 py-1 text-xs text-center font-mono-tabular border border-slate-300 rounded"
                                />
                              </td>
                            ))}
                            <td className="py-1.5 px-1 text-center font-mono-tabular text-slate-500">
                              {subRow.t1HalfYearly50}
                            </td>
                            <td className="py-1.5 px-1 text-center font-mono-tabular font-bold text-slate-900">
                              {subRow.t1Total}
                            </td>
                          </>
                        )}

                        {activeWing === 'secondary' && sub.subjectType === 'skill' && (
                          <>
                            <td className="py-1.5 px-1">
                              <input
                                type="number"
                                min={0}
                                max={50}
                                step="0.5"
                                value={sub.term1.halfYearly80}
                                onChange={(e) =>
                                  updateRow(idx, (r) => ({
                                    ...r,
                                    scholasticSubjects: r.scholasticSubjects.map((s, si) =>
                                      si === selectedSubjectIdx
                                        ? {
                                            ...s,
                                            term1: {
                                              ...s.term1,
                                              halfYearly80: clampNum(Number(e.target.value), 0, 50),
                                            },
                                          }
                                        : s
                                    ),
                                  }))
                                }
                                className="w-full px-1 py-1 text-xs text-center font-mono-tabular border border-slate-300 rounded"
                              />
                            </td>
                            <td className="py-1.5 px-1">
                              <input
                                type="number"
                                min={0}
                                max={50}
                                step="0.5"
                                value={sub.term1.practical ?? 0}
                                onChange={(e) =>
                                  updateRow(idx, (r) => ({
                                    ...r,
                                    scholasticSubjects: r.scholasticSubjects.map((s, si) =>
                                      si === selectedSubjectIdx
                                        ? {
                                            ...s,
                                            term1: {
                                              ...s.term1,
                                              practical: clampNum(Number(e.target.value), 0, 50),
                                            },
                                          }
                                        : s
                                    ),
                                  }))
                                }
                                className="w-full px-1 py-1 text-xs text-center font-mono-tabular border border-slate-300 rounded"
                              />
                            </td>
                            <td className="py-1.5 px-1 text-center font-mono-tabular font-bold text-slate-900">
                              {subRow.t1Total}
                            </td>
                          </>
                        )}

                        {activeWing === 'secondary' && sub.subjectType !== 'skill' && (
                          <>
                            {(
                              [
                                ['pwt1', 40],
                                ['pwt2', 40],
                              ] as const
                            ).map(([k, mx]) => (
                              <td key={k} className="py-1.5 px-1">
                                <input
                                  type="number"
                                  min={0}
                                  max={mx}
                                  step="0.5"
                                  value={sub.term1[k]}
                                  onChange={(e) =>
                                    updateRow(idx, (r) => ({
                                      ...r,
                                      scholasticSubjects: r.scholasticSubjects.map((s, si) =>
                                        si === selectedSubjectIdx
                                          ? {
                                              ...s,
                                              term1: {
                                                ...s.term1,
                                                [k]: clampNum(Number(e.target.value), 0, mx),
                                              },
                                            }
                                          : s
                                      ),
                                    }))
                                  }
                                  className="w-full px-1 py-1 text-xs text-center font-mono-tabular border border-slate-300 rounded"
                                />
                              </td>
                            ))}
                            <td className="py-1.5 px-1 text-center font-mono-tabular text-slate-500">
                              {subRow.t1AvgPwt}
                            </td>
                            {(
                              [
                                ['multiple', 5],
                                ['portfolio', 5],
                                ['enrichment', 5],
                                ['halfYearly80', 80],
                              ] as const
                            ).map(([k, mx]) => (
                              <td key={k} className="py-1.5 px-1">
                                <input
                                  type="number"
                                  min={0}
                                  max={mx}
                                  step="0.5"
                                  value={sub.term1[k]}
                                  onChange={(e) =>
                                    updateRow(idx, (r) => ({
                                      ...r,
                                      scholasticSubjects: r.scholasticSubjects.map((s, si) =>
                                        si === selectedSubjectIdx
                                          ? {
                                              ...s,
                                              term1: {
                                                ...s.term1,
                                                [k]: clampNum(Number(e.target.value), 0, mx),
                                              },
                                            }
                                          : s
                                      ),
                                    }))
                                  }
                                  className="w-full px-1 py-1 text-xs text-center font-mono-tabular border border-slate-300 rounded"
                                />
                              </td>
                            ))}
                            <td className="py-1.5 px-1 text-center font-mono-tabular font-bold text-slate-900">
                              {subRow.t1Total}
                            </td>
                          </>
                        )}

                        {activeWing === 'senior_secondary' && (
                          <>
                            <td className="py-1.5 px-1">
                              <input
                                type="number"
                                min={0}
                                max={40}
                                step="0.5"
                                value={sub.term1.pwt1}
                                onChange={(e) =>
                                  updateRow(idx, (r) => ({
                                    ...r,
                                    scholasticSubjects: r.scholasticSubjects.map((s, si) =>
                                      si === selectedSubjectIdx
                                        ? {
                                            ...s,
                                            term1: {
                                              ...s.term1,
                                              pwt1: clampNum(Number(e.target.value), 0, 40),
                                            },
                                          }
                                        : s
                                    ),
                                  }))
                                }
                                className="w-full px-1 py-1 text-xs text-center font-mono-tabular border border-slate-300 rounded"
                              />
                            </td>
                            <td className="py-1.5 px-1">
                              <input
                                type="number"
                                min={0}
                                max={40}
                                step="0.5"
                                value={sub.term1.pwt2}
                                onChange={(e) =>
                                  updateRow(idx, (r) => ({
                                    ...r,
                                    scholasticSubjects: r.scholasticSubjects.map((s, si) =>
                                      si === selectedSubjectIdx
                                        ? {
                                            ...s,
                                            term1: {
                                              ...s.term1,
                                              pwt2: clampNum(Number(e.target.value), 0, 40),
                                            },
                                          }
                                        : s
                                    ),
                                  }))
                                }
                                className="w-full px-1 py-1 text-xs text-center font-mono-tabular border border-slate-300 rounded"
                              />
                            </td>
                            <td className="py-1.5 px-1 text-center font-mono-tabular text-slate-500">
                              {subRow.t1AvgPwt}
                            </td>
                            <td className="py-1.5 px-1">
                              <input
                                type="number"
                                min={0}
                                max={subRow.maxTheory}
                                step="0.5"
                                value={sub.term1.halfYearly80}
                                onChange={(e) =>
                                  updateRow(idx, (r) => ({
                                    ...r,
                                    scholasticSubjects: r.scholasticSubjects.map((s, si) =>
                                      si === selectedSubjectIdx
                                        ? {
                                            ...s,
                                            term1: {
                                              ...s.term1,
                                              halfYearly80: clampNum(
                                                Number(e.target.value),
                                                0,
                                                subRow.maxTheory
                                              ),
                                            },
                                          }
                                        : s
                                    ),
                                  }))
                                }
                                className="w-full px-1 py-1 text-xs text-center font-mono-tabular border border-slate-300 rounded"
                              />
                            </td>
                            <td className="py-1.5 px-1">
                              <input
                                type="number"
                                min={0}
                                max={subRow.maxPractical}
                                step="0.5"
                                disabled={subRow.maxPractical === 0}
                                value={sub.term1.practical ?? 0}
                                onChange={(e) =>
                                  updateRow(idx, (r) => ({
                                    ...r,
                                    scholasticSubjects: r.scholasticSubjects.map((s, si) =>
                                      si === selectedSubjectIdx
                                        ? {
                                            ...s,
                                            term1: {
                                              ...s.term1,
                                              practical: clampNum(
                                                Number(e.target.value),
                                                0,
                                                subRow.maxPractical
                                              ),
                                            },
                                          }
                                        : s
                                    ),
                                  }))
                                }
                                className="w-full px-1 py-1 text-xs text-center font-mono-tabular border border-slate-300 rounded disabled:bg-slate-100"
                              />
                            </td>
                            <td className="py-1.5 px-1 text-center font-mono-tabular text-slate-600">
                              {subRow.t1TheoryCombined}
                            </td>
                            <td className="py-1.5 px-1 text-center font-mono-tabular text-slate-600">
                              {subRow.t1TheoryPct}%
                            </td>
                            <td className="py-1.5 px-1 text-center font-mono-tabular font-bold text-slate-900">
                              {subRow.weight40}
                            </td>
                          </>
                        )}
                      </>
                    )}

                    {activeTab === 'term2' && sub && subRow && (
                      <>
                        {activeWing === 'middle' && (
                          <>
                            {(
                              [
                                ['pwt3', 40],
                                ['pwt4', 40],
                              ] as const
                            ).map(([k, mx]) => (
                              <td key={k} className="py-1.5 px-1">
                                <input
                                  type="number"
                                  min={0}
                                  max={mx}
                                  step="0.5"
                                  value={sub.term2[k]}
                                  onChange={(e) =>
                                    updateRow(idx, (r) => ({
                                      ...r,
                                      scholasticSubjects: r.scholasticSubjects.map((s, si) =>
                                        si === selectedSubjectIdx
                                          ? {
                                              ...s,
                                              term2: {
                                                ...s.term2,
                                                [k]: clampNum(Number(e.target.value), 0, mx),
                                              },
                                            }
                                          : s
                                      ),
                                    }))
                                  }
                                  className="w-full px-1 py-1 text-xs text-center font-mono-tabular border border-slate-300 rounded"
                                />
                              </td>
                            ))}
                            <td className="py-1.5 px-1 text-center font-mono-tabular text-slate-500">
                              {subRow.t2AvgPwt}
                            </td>
                            {(
                              [
                                ['multiple', 10],
                                ['portfolio', 10],
                                ['enrichment', 10],
                                ['yearly80', 80],
                              ] as const
                            ).map(([k, mx]) => (
                              <td key={k} className="py-1.5 px-1">
                                <input
                                  type="number"
                                  min={0}
                                  max={mx}
                                  step="0.5"
                                  value={sub.term2[k]}
                                  onChange={(e) =>
                                    updateRow(idx, (r) => ({
                                      ...r,
                                      scholasticSubjects: r.scholasticSubjects.map((s, si) =>
                                        si === selectedSubjectIdx
                                          ? {
                                              ...s,
                                              term2: {
                                                ...s.term2,
                                                [k]: clampNum(Number(e.target.value), 0, mx),
                                              },
                                            }
                                          : s
                                      ),
                                    }))
                                  }
                                  className="w-full px-1 py-1 text-xs text-center font-mono-tabular border border-slate-300 rounded"
                                />
                              </td>
                            ))}
                            <td className="py-1.5 px-1 text-center font-mono-tabular font-semibold text-slate-700">
                              {subRow.t2Total}
                            </td>
                            <td className="py-1.5 px-1 text-center font-mono-tabular font-bold text-slate-900">
                              {subRow.overallMarks} ({subRow.overallGrade})
                            </td>
                          </>
                        )}

                        {activeWing === 'secondary' && sub.subjectType === 'skill' && (
                          <>
                            <td className="py-1.5 px-1">
                              <input
                                type="number"
                                min={0}
                                max={50}
                                step="0.5"
                                value={sub.term2.yearly80}
                                onChange={(e) =>
                                  updateRow(idx, (r) => ({
                                    ...r,
                                    scholasticSubjects: r.scholasticSubjects.map((s, si) =>
                                      si === selectedSubjectIdx
                                        ? {
                                            ...s,
                                            term2: {
                                              ...s.term2,
                                              yearly80: clampNum(Number(e.target.value), 0, 50),
                                            },
                                          }
                                        : s
                                    ),
                                  }))
                                }
                                className="w-full px-1 py-1 text-xs text-center font-mono-tabular border border-slate-300 rounded"
                              />
                            </td>
                            <td className="py-1.5 px-1">
                              <input
                                type="number"
                                min={0}
                                max={50}
                                step="0.5"
                                value={sub.term2.practical ?? 0}
                                onChange={(e) =>
                                  updateRow(idx, (r) => ({
                                    ...r,
                                    scholasticSubjects: r.scholasticSubjects.map((s, si) =>
                                      si === selectedSubjectIdx
                                        ? {
                                            ...s,
                                            term2: {
                                              ...s.term2,
                                              practical: clampNum(Number(e.target.value), 0, 50),
                                            },
                                          }
                                        : s
                                    ),
                                  }))
                                }
                                className="w-full px-1 py-1 text-xs text-center font-mono-tabular border border-slate-300 rounded"
                              />
                            </td>
                            <td className="py-1.5 px-1 text-center font-mono-tabular font-semibold text-slate-700">
                              {subRow.t2Total}
                            </td>
                            <td className="py-1.5 px-1 text-center font-mono-tabular font-bold text-slate-900">
                              {subRow.overallMarks} ({subRow.overallGrade})
                            </td>
                          </>
                        )}

                        {activeWing === 'secondary' && sub.subjectType !== 'skill' && (
                          <>
                            {(
                              [
                                ['pwt3', 40],
                                ['pwt4', 40],
                              ] as const
                            ).map(([k, mx]) => (
                              <td key={k} className="py-1.5 px-1">
                                <input
                                  type="number"
                                  min={0}
                                  max={mx}
                                  step="0.5"
                                  value={sub.term2[k]}
                                  onChange={(e) =>
                                    updateRow(idx, (r) => ({
                                      ...r,
                                      scholasticSubjects: r.scholasticSubjects.map((s, si) =>
                                        si === selectedSubjectIdx
                                          ? {
                                              ...s,
                                              term2: {
                                                ...s.term2,
                                                [k]: clampNum(Number(e.target.value), 0, mx),
                                              },
                                            }
                                          : s
                                      ),
                                    }))
                                  }
                                  className="w-full px-1 py-1 text-xs text-center font-mono-tabular border border-slate-300 rounded"
                                />
                              </td>
                            ))}
                            <td className="py-1.5 px-1 text-center font-mono-tabular text-slate-500">
                              {subRow.t2AvgPwt}
                            </td>
                            {(
                              [
                                ['multiple', 5],
                                ['portfolio', 5],
                                ['enrichment', 5],
                                ['yearly80', 80],
                              ] as const
                            ).map(([k, mx]) => (
                              <td key={k} className="py-1.5 px-1">
                                <input
                                  type="number"
                                  min={0}
                                  max={mx}
                                  step="0.5"
                                  value={sub.term2[k]}
                                  onChange={(e) =>
                                    updateRow(idx, (r) => ({
                                      ...r,
                                      scholasticSubjects: r.scholasticSubjects.map((s, si) =>
                                        si === selectedSubjectIdx
                                          ? {
                                              ...s,
                                              term2: {
                                                ...s.term2,
                                                [k]: clampNum(Number(e.target.value), 0, mx),
                                              },
                                            }
                                          : s
                                      ),
                                    }))
                                  }
                                  className="w-full px-1 py-1 text-xs text-center font-mono-tabular border border-slate-300 rounded"
                                />
                              </td>
                            ))}
                            <td className="py-1.5 px-1 text-center font-mono-tabular font-semibold text-slate-700">
                              {subRow.t2Total}
                            </td>
                            <td className="py-1.5 px-1 text-center font-mono-tabular font-bold text-slate-900">
                              {subRow.overallMarks} ({subRow.overallGrade})
                            </td>
                          </>
                        )}

                        {activeWing === 'senior_secondary' && (
                          <>
                            <td className="py-1.5 px-1">
                              <input
                                type="number"
                                min={0}
                                max={40}
                                step="0.5"
                                value={sub.term2.pwt3}
                                onChange={(e) =>
                                  updateRow(idx, (r) => ({
                                    ...r,
                                    scholasticSubjects: r.scholasticSubjects.map((s, si) =>
                                      si === selectedSubjectIdx
                                        ? {
                                            ...s,
                                            term2: {
                                              ...s.term2,
                                              pwt3: clampNum(Number(e.target.value), 0, 40),
                                            },
                                          }
                                        : s
                                    ),
                                  }))
                                }
                                className="w-full px-1 py-1 text-xs text-center font-mono-tabular border border-slate-300 rounded"
                              />
                            </td>
                            <td className="py-1.5 px-1">
                              <input
                                type="number"
                                min={0}
                                max={40}
                                step="0.5"
                                value={sub.term2.pwt4}
                                onChange={(e) =>
                                  updateRow(idx, (r) => ({
                                    ...r,
                                    scholasticSubjects: r.scholasticSubjects.map((s, si) =>
                                      si === selectedSubjectIdx
                                        ? {
                                            ...s,
                                            term2: {
                                              ...s.term2,
                                              pwt4: clampNum(Number(e.target.value), 0, 40),
                                            },
                                          }
                                        : s
                                    ),
                                  }))
                                }
                                className="w-full px-1 py-1 text-xs text-center font-mono-tabular border border-slate-300 rounded"
                              />
                            </td>
                            <td className="py-1.5 px-1">
                              <input
                                type="number"
                                min={0}
                                max={subRow.maxTheory}
                                step="0.5"
                                value={sub.term2.yearly80}
                                onChange={(e) =>
                                  updateRow(idx, (r) => ({
                                    ...r,
                                    scholasticSubjects: r.scholasticSubjects.map((s, si) =>
                                      si === selectedSubjectIdx
                                        ? {
                                            ...s,
                                            term2: {
                                              ...s.term2,
                                              yearly80: clampNum(
                                                Number(e.target.value),
                                                0,
                                                subRow.maxTheory
                                              ),
                                            },
                                          }
                                        : s
                                    ),
                                  }))
                                }
                                className="w-full px-1 py-1 text-xs text-center font-mono-tabular border border-slate-300 rounded"
                              />
                            </td>
                            <td className="py-1.5 px-1">
                              <input
                                type="number"
                                min={0}
                                max={subRow.maxPractical}
                                step="0.5"
                                disabled={subRow.maxPractical === 0}
                                value={sub.term2.practical ?? 0}
                                onChange={(e) =>
                                  updateRow(idx, (r) => ({
                                    ...r,
                                    scholasticSubjects: r.scholasticSubjects.map((s, si) =>
                                      si === selectedSubjectIdx
                                        ? {
                                            ...s,
                                            term2: {
                                              ...s.term2,
                                              practical: clampNum(
                                                Number(e.target.value),
                                                0,
                                                subRow.maxPractical
                                              ),
                                            },
                                          }
                                        : s
                                    ),
                                  }))
                                }
                                className="w-full px-1 py-1 text-xs text-center font-mono-tabular border border-slate-300 rounded disabled:bg-slate-100"
                              />
                            </td>
                            <td className="py-1.5 px-1 text-center font-mono-tabular text-slate-600">
                              {subRow.weight60}
                            </td>
                            <td className="py-1.5 px-1 text-center font-mono-tabular text-slate-700">
                              {subRow.overallTheoryMarks}
                            </td>
                            <td className="py-1.5 px-1 text-center font-mono-tabular text-slate-700">
                              {subRow.overallPracticalMarks}
                            </td>
                            <td className="py-1.5 px-1 text-center font-mono-tabular font-bold text-slate-900">
                              {subRow.overallMarks} ({subRow.overallGrade})
                            </td>
                          </>
                        )}
                      </>
                    )}

                    {activeTab === 'coscholastic' && (
                      <>
                        {activeWing === 'middle' && act && (
                          <>
                            {(
                              [
                                ['activityNotebook', 10],
                                ['portfolio', 10],
                                ['project', 10],
                                ['demonstration', 10],
                                ['oral', 10],
                                ['halfYearly50', 50],
                              ] as const
                            ).map(([k, mx]) => (
                              <td key={`t1_${k}`} className="py-1.5 px-1">
                                <input
                                  type="number"
                                  min={0}
                                  max={mx}
                                  step="0.5"
                                  value={act.term1[k]}
                                  onChange={(e) =>
                                    updateRow(idx, (r) => ({
                                      ...r,
                                      activitySubjects: r.activitySubjects.map((a, ai) =>
                                        ai === selectedActivityIdx
                                          ? {
                                              ...a,
                                              term1: {
                                                ...a.term1,
                                                [k]: clampNum(Number(e.target.value), 0, mx),
                                              },
                                            }
                                          : a
                                      ),
                                    }))
                                  }
                                  className="w-full px-1 py-1 text-xs text-center font-mono-tabular border border-slate-300 rounded"
                                />
                              </td>
                            ))}
                            {(
                              [
                                ['activityNotebook', 10],
                                ['portfolio', 10],
                                ['project', 10],
                                ['demonstration', 10],
                                ['oral', 10],
                                ['yearly50', 50],
                              ] as const
                            ).map(([k, mx]) => (
                              <td key={`t2_${k}`} className="py-1.5 px-1">
                                <input
                                  type="number"
                                  min={0}
                                  max={mx}
                                  step="0.5"
                                  value={act.term2[k]}
                                  onChange={(e) =>
                                    updateRow(idx, (r) => ({
                                      ...r,
                                      activitySubjects: r.activitySubjects.map((a, ai) =>
                                        ai === selectedActivityIdx
                                          ? {
                                              ...a,
                                              term2: {
                                                ...a.term2,
                                                [k]: clampNum(Number(e.target.value), 0, mx),
                                              },
                                            }
                                          : a
                                      ),
                                    }))
                                  }
                                  className="w-full px-1 py-1 text-xs text-center font-mono-tabular border border-slate-300 rounded"
                                />
                              </td>
                            ))}
                            <td className="py-1.5 px-1">
                              <div className="flex gap-1">
                                <select
                                  value={rec.coScholastic.term1Community}
                                  onChange={(e) =>
                                    updateRow(idx, (r) => ({
                                      ...r,
                                      coScholastic: {
                                        ...r.coScholastic,
                                        term1Community: e.target.value as CoScholasticGrade,
                                      },
                                    }))
                                  }
                                  className="w-full px-0.5 py-1 text-xs border border-slate-300 rounded bg-white"
                                >
                                  <option value="A">A</option>
                                  <option value="B">B</option>
                                  <option value="C">C</option>
                                </select>
                                <select
                                  value={rec.coScholastic.term2Community}
                                  onChange={(e) =>
                                    updateRow(idx, (r) => ({
                                      ...r,
                                      coScholastic: {
                                        ...r.coScholastic,
                                        term2Community: e.target.value as CoScholasticGrade,
                                      },
                                    }))
                                  }
                                  className="w-full px-0.5 py-1 text-xs border border-slate-300 rounded bg-white"
                                >
                                  <option value="A">A</option>
                                  <option value="B">B</option>
                                  <option value="C">C</option>
                                </select>
                              </div>
                            </td>
                          </>
                        )}

                        {activeWing !== 'middle' && (
                          <>
                            <td className="py-1.5 px-1">
                              <div className="flex gap-1">
                                <input
                                  type="text"
                                  value={rec.wingExtras?.sewaT1 || 'A'}
                                  onChange={(e) =>
                                    updateRow(idx, (r) => ({
                                      ...r,
                                      wingExtras: { ...r.wingExtras, sewaT1: e.target.value },
                                    }))
                                  }
                                  className="w-10 px-1 py-1 text-xs text-center border border-slate-300 rounded"
                                />
                                <input
                                  type="text"
                                  value={rec.wingExtras?.sewaT2 || 'A'}
                                  onChange={(e) =>
                                    updateRow(idx, (r) => ({
                                      ...r,
                                      wingExtras: { ...r.wingExtras, sewaT2: e.target.value },
                                    }))
                                  }
                                  className="w-10 px-1 py-1 text-xs text-center border border-slate-300 rounded"
                                />
                              </div>
                            </td>
                            <td className="py-1.5 px-1">
                              <div className="flex gap-1">
                                <input
                                  type="text"
                                  value={rec.wingExtras?.hpeT1 || 'A'}
                                  onChange={(e) =>
                                    updateRow(idx, (r) => ({
                                      ...r,
                                      wingExtras: { ...r.wingExtras, hpeT1: e.target.value },
                                    }))
                                  }
                                  className="w-10 px-1 py-1 text-xs text-center border border-slate-300 rounded"
                                />
                                <input
                                  type="text"
                                  value={rec.wingExtras?.hpeT2 || 'A'}
                                  onChange={(e) =>
                                    updateRow(idx, (r) => ({
                                      ...r,
                                      wingExtras: { ...r.wingExtras, hpeT2: e.target.value },
                                    }))
                                  }
                                  className="w-10 px-1 py-1 text-xs text-center border border-slate-300 rounded"
                                />
                              </div>
                            </td>
                            {activeWing === 'secondary' && (
                              <td className="py-1.5 px-1">
                                <div className="flex gap-1">
                                  <input
                                    type="text"
                                    value={rec.wingExtras?.artT1 || 'A'}
                                    onChange={(e) =>
                                      updateRow(idx, (r) => ({
                                        ...r,
                                        wingExtras: { ...r.wingExtras, artT1: e.target.value },
                                      }))
                                    }
                                    className="w-10 px-1 py-1 text-xs text-center border border-slate-300 rounded"
                                  />
                                  <input
                                    type="text"
                                    value={rec.wingExtras?.artT2 || 'A'}
                                    onChange={(e) =>
                                      updateRow(idx, (r) => ({
                                        ...r,
                                        wingExtras: { ...r.wingExtras, artT2: e.target.value },
                                      }))
                                    }
                                    className="w-10 px-1 py-1 text-xs text-center border border-slate-300 rounded"
                                  />
                                </div>
                              </td>
                            )}
                            {activeWing === 'senior_secondary' && (
                              <td className="py-1.5 px-1">
                                <input
                                  type="text"
                                  value={rec.wingExtras?.generalStudiesGrade || 'A1'}
                                  onChange={(e) =>
                                    updateRow(idx, (r) => ({
                                      ...r,
                                      wingExtras: {
                                        ...r.wingExtras,
                                        generalStudiesGrade: e.target.value,
                                      },
                                    }))
                                  }
                                  className="w-full px-1 py-1 text-xs text-center border border-slate-300 rounded"
                                />
                              </td>
                            )}
                            <td className="py-1.5 px-1">
                              <div className="flex gap-1">
                                <select
                                  value={rec.wingExtras?.baglessVacation || 'YES'}
                                  onChange={(e) =>
                                    updateRow(idx, (r) => ({
                                      ...r,
                                      wingExtras: {
                                        ...r.wingExtras,
                                        baglessVacation: e.target.value as 'YES' | 'NO',
                                      },
                                    }))
                                  }
                                  className="w-11 px-0.5 py-1 text-[11px] border border-slate-300 rounded bg-white"
                                >
                                  <option value="YES">Y</option>
                                  <option value="NO">N</option>
                                </select>
                                <select
                                  value={rec.wingExtras?.baglessSchool || 'YES'}
                                  onChange={(e) =>
                                    updateRow(idx, (r) => ({
                                      ...r,
                                      wingExtras: {
                                        ...r.wingExtras,
                                        baglessSchool: e.target.value as 'YES' | 'NO',
                                      },
                                    }))
                                  }
                                  className="w-11 px-0.5 py-1 text-[11px] border border-slate-300 rounded bg-white"
                                >
                                  <option value="YES">Y</option>
                                  <option value="NO">N</option>
                                </select>
                              </div>
                            </td>
                          </>
                        )}

                        <td className="py-1.5 px-1">
                          <div className="flex gap-1">
                            <select
                              value={rec.coScholastic.term1Discipline}
                              onChange={(e) =>
                                updateRow(idx, (r) => ({
                                  ...r,
                                  coScholastic: {
                                    ...r.coScholastic,
                                    term1Discipline: e.target.value as CoScholasticGrade,
                                  },
                                }))
                              }
                              className="w-full px-0.5 py-1 text-xs border border-slate-300 rounded bg-white"
                            >
                              <option value="A">A</option>
                              <option value="B">B</option>
                              <option value="C">C</option>
                            </select>
                            <select
                              value={rec.coScholastic.term2Discipline}
                              onChange={(e) =>
                                updateRow(idx, (r) => ({
                                  ...r,
                                  coScholastic: {
                                    ...r.coScholastic,
                                    term2Discipline: e.target.value as CoScholasticGrade,
                                  },
                                }))
                              }
                              className="w-full px-0.5 py-1 text-xs border border-slate-300 rounded bg-white"
                            >
                              <option value="A">A</option>
                              <option value="B">B</option>
                              <option value="C">C</option>
                            </select>
                          </div>
                        </td>
                        <td className="py-1.5 px-1">
                          <input
                            type="number"
                            min={0}
                            max={t1WorkingDays || 366}
                            value={rec.attendance.term1Attended}
                            onChange={(e) =>
                              updateRow(idx, (r) => ({
                                ...r,
                                attendance: {
                                  ...r.attendance,
                                  term1Attended: clampNum(
                                    Number(e.target.value),
                                    0,
                                    t1WorkingDays || 366
                                  ),
                                },
                              }))
                            }
                            className="w-full px-1 py-1 text-xs text-center font-mono-tabular border border-slate-300 rounded"
                          />
                        </td>
                        <td className="py-1.5 px-1">
                          <input
                            type="number"
                            min={0}
                            max={t2WorkingDays || 366}
                            value={rec.attendance.term2Attended}
                            onChange={(e) =>
                              updateRow(idx, (r) => ({
                                ...r,
                                attendance: {
                                  ...r.attendance,
                                  term2Attended: clampNum(
                                    Number(e.target.value),
                                    0,
                                    t2WorkingDays || 366
                                  ),
                                },
                              }))
                            }
                            className="w-full px-1 py-1 text-xs text-center font-mono-tabular border border-slate-300 rounded"
                          />
                        </td>
                        <td className="py-1.5 px-1">
                          <input
                            type="text"
                            value={rec.outstandingAchievement}
                            onChange={(e) =>
                              updateRow(idx, (r) => ({
                                ...r,
                                outstandingAchievement: e.target.value,
                              }))
                            }
                            placeholder="Optional achievement..."
                            className="w-full px-1.5 py-1 text-xs border border-slate-300 rounded"
                          />
                        </td>
                      </>
                    )}

                    <td className="py-1.5 px-2 text-right font-mono-tabular font-semibold text-slate-900">
                      <div>
                        {summary.obtainedMarks}/{summary.maxMarks}
                      </div>
                      <div className="text-[10.5px] text-slate-500">
                        {summary.overallPercentage.toFixed(1)}% · {summary.overallGrade}
                      </div>
                    </td>

                    <td className="py-1.5 px-2 text-center">
                      <span
                        className={`inline-block px-2 py-0.5 rounded text-[10.5px] font-semibold ${
                          summary.isPass
                            ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                            : 'bg-red-50 text-red-700 border border-red-200'
                        }`}
                      >
                        {summary.resultCategory}
                      </span>
                    </td>

                    <td className="py-1.5 px-2">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => onOpenMarksheet({ ...rec, wing: activeWing })}
                          className="p-1 text-slate-500 hover:text-slate-900 rounded hover:bg-slate-100"
                          title="Inspect / Print Single A4 in Studio"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => removeRow(idx)}
                          className="p-1 text-slate-400 hover:text-red-600 rounded hover:bg-red-50"
                          title="Remove Row"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Multi-Mode Excel / CSV Bulk Import Modal */}
      {showImportModal && (
        <div className="fixed inset-0 bg-slate-900/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-lg max-w-4xl w-full max-h-[92vh] flex flex-col overflow-hidden">
            {/* Modal Header */}
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3.5 shrink-0">
              <div className="flex items-center gap-2">
                <FileSpreadsheet className="w-4 h-4 text-slate-800" />
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Bulk Upload from Excel / CSV · Class {className}-{section} ({getWingLabel(activeWing)})
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    All sections strictly match &amp; sync by Roll No with Student Name cross-checking.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowImportModal(false)}
                className="p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-5 space-y-4 overflow-y-auto flex-1">
              {/* Mode Selector */}
              <div className="space-y-1.5">
                <label className="block text-[11px] font-semibold text-slate-600 uppercase tracking-wide">
                  1. Choose What to Upload
                </label>
                <div className="flex flex-wrap items-center gap-1.5 bg-slate-100 p-1 rounded-md">
                  {(
                    [
                      ['master', 'All-in-One Master Sheet (Full Class)'],
                      ['biodata', '1. Bio-Data Only'],
                      ['term1', '2. Term-1 Marks (Subject)'],
                      ['term2', '3. Term-2 Marks (Subject)'],
                      ['coscholastic', '4. Activities / Co-Scholastic & Attendance'],
                    ] as [BulkImportMode, string][]
                  ).map(([mId, mLabel]) => (
                    <button
                      key={mId}
                      type="button"
                      onClick={() => setImportMode(mId)}
                      className={`px-2.5 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap ${
                        importMode === mId
                          ? 'bg-slate-900 text-white'
                          : 'text-slate-700 hover:bg-white'
                      }`}
                    >
                      {mLabel}
                    </button>
                  ))}
                </div>
              </div>

              {/* Subject Picker for Term-1 / Term-2 Mode */}
              {(importMode === 'term1' || importMode === 'term2') && subjectTemplates.length > 0 && (
                <div className="flex flex-wrap items-center gap-2 bg-slate-50 border border-slate-200 rounded-md px-3 py-2">
                  <span className="text-xs font-semibold text-slate-700">Target Subject:</span>
                  {subjectTemplates.map((sub, si) => (
                    <button
                      key={si}
                      type="button"
                      onClick={() => setImportSubjectIdx(si)}
                      className={`px-2.5 py-1 text-xs font-medium rounded border transition-colors whitespace-nowrap ${
                        importSubjectIdx === si
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                      }`}
                    >
                      {sub.name}
                    </button>
                  ))}
                </div>
              )}

              {/* Column Format & Template Downloads */}
              <div className="bg-slate-50 border border-slate-200 rounded-md p-3 space-y-2">
                <div className="text-xs text-slate-700">{templateSpec.description}</div>
                <div className="text-[11px] font-mono-tabular text-slate-800 bg-white border border-slate-200 rounded px-2.5 py-1.5 overflow-x-auto whitespace-nowrap">
                  {templateSpec.headers.join('  |  ')}
                </div>
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={handleDownloadCsvTemplate}
                    className="px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded hover:bg-slate-100 inline-flex items-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download Template CSV</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => exportRowsToMasterCsv(rows, className, section, session)}
                    disabled={validRows.length === 0}
                    className="px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded hover:bg-slate-100 disabled:opacity-50 inline-flex items-center gap-1.5"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5" />
                    <span>Export Current Class to Master CSV</span>
                  </button>
                  <input
                    ref={csvFileInputRef}
                    type="file"
                    accept=".csv,.tsv,.txt"
                    onChange={handleUploadCsvFile}
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => csvFileInputRef.current?.click()}
                    className="px-2.5 py-1.5 text-xs font-semibold text-indigo-700 bg-indigo-50 border border-indigo-200 rounded hover:bg-indigo-100 inline-flex items-center gap-1.5"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>Upload .CSV / .TSV File</span>
                  </button>
                </div>
              </div>

              {/* Paste Textarea */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-[11px] font-semibold text-slate-600 uppercase tracking-wide">
                    2. Paste Excel Rows (Ctrl+V) or Upload CSV Above
                  </label>
                  {(importMode === 'term1' || importMode === 'term2' || importMode === 'coscholastic') && (
                    <label className="flex items-center gap-1.5 text-xs text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={allowCreateMissing}
                        onChange={(e) => setAllowCreateMissing(e.target.checked)}
                        className="rounded border-slate-300"
                      />
                      <span>Create new rows if Roll No is not in current table</span>
                    </label>
                  )}
                </div>
                <textarea
                  rows={6}
                  value={importText}
                  onChange={(e) => setImportText(e.target.value)}
                  placeholder={`${templateSpec.headers.join('\t')}\n${templateSpec.sampleRow.join('\t')}`}
                  className="w-full p-3 text-xs font-mono-tabular border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-slate-900 whitespace-pre overflow-x-auto"
                />
              </div>

              {/* Live Roll No & Name Verification Preview */}
              {importPreview && (
                <div className="border border-slate-200 rounded-md overflow-hidden">
                  <div className="bg-slate-50 px-3 py-2 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-slate-800">
                      3. Live Roll-No Match &amp; Verification Preview
                    </span>
                    <div className="flex flex-wrap items-center gap-2 font-mono-tabular text-[11px]">
                      <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">
                        Update: {importPreview.updatedCount}
                      </span>
                      <span className="px-2 py-0.5 rounded bg-sky-50 text-sky-700 border border-sky-200">
                        New: {importPreview.createdCount}
                      </span>
                      {importPreview.warningCount > 0 && (
                        <span className="px-2 py-0.5 rounded bg-amber-50 text-amber-800 border border-amber-200 flex items-center gap-1">
                          <AlertTriangle className="w-3 h-3" />
                          Warnings: {importPreview.warningCount}
                        </span>
                      )}
                      {importPreview.errorCount > 0 && (
                        <span className="px-2 py-0.5 rounded bg-red-50 text-red-700 border border-red-200">
                          Errors: {importPreview.errorCount}
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="max-h-40 overflow-y-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 bg-white text-[11px] text-slate-500">
                          <th className="py-1.5 px-3 w-14">Line</th>
                          <th className="py-1.5 px-3 w-24">Roll No</th>
                          <th className="py-1.5 px-3">Student Name</th>
                          <th className="py-1.5 px-3 w-28">Action</th>
                          <th className="py-1.5 px-3">Verification Note</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {importPreview.previewRows.map((pr, pi) => (
                          <tr key={pi} className="bg-white">
                            <td className="py-1.5 px-3 font-mono-tabular text-slate-400">
                              #{pr.lineNumber}
                            </td>
                            <td className="py-1.5 px-3 font-mono-tabular font-semibold text-slate-900">
                              {pr.rollNo}
                            </td>
                            <td className="py-1.5 px-3 text-slate-800">{pr.studentName}</td>
                            <td className="py-1.5 px-3">
                              <span
                                className={`inline-block px-1.5 py-0.5 text-[10px] font-semibold rounded border ${
                                  pr.status === 'update'
                                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                    : pr.status === 'create'
                                    ? 'bg-sky-50 text-sky-700 border-sky-200'
                                    : pr.status === 'unmatched'
                                    ? 'bg-amber-50 text-amber-800 border-amber-200'
                                    : 'bg-red-50 text-red-700 border-red-200'
                                }`}
                              >
                                {pr.status === 'update'
                                  ? 'MATCHED'
                                  : pr.status === 'create'
                                  ? 'NEW ROW'
                                  : pr.status === 'unmatched'
                                  ? 'UNMATCHED'
                                  : 'ERROR'}
                              </span>
                            </td>
                            <td className="py-1.5 px-3 text-[11px] text-slate-600">
                              {pr.error ? (
                                <span className="text-red-700 font-medium">{pr.error}</span>
                              ) : pr.warning ? (
                                <span className="text-amber-700 font-medium">{pr.warning}</span>
                              ) : (
                                <span className="text-slate-400">Ready — formula auto-computed</span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="flex items-center justify-between border-t border-slate-200 px-5 py-3 bg-slate-50 shrink-0">
              <div className="text-[11px] text-slate-500">
                PWT/Avg/Best, HY(50), 40%+60%, Grades &amp; Pass/Re-Test status recalculate automatically.
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowImportModal(false)}
                  className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleImportPaste}
                  disabled={
                    !importPreview ||
                    (importPreview.updatedCount === 0 && importPreview.createdCount === 0)
                  }
                  className="px-4 py-1.5 text-xs font-semibold text-white bg-slate-900 rounded-md hover:bg-slate-800 disabled:opacity-50 flex items-center gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>
                    Apply to Class Sheet (
                    {(importPreview?.updatedCount ?? 0) + (importPreview?.createdCount ?? 0)} Rows)
                  </span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Off-screen Booklet Node Container */}
      {exportingPdf && (
        <div
          ref={bulkPrintContainerRef}
          style={{ position: 'fixed', left: '-9999px', top: 0 }}
        >
          {validRows.map((rec, i) => (
            <div key={rec.id + '_pdf_' + i}>
              <PrintableMarksheet
                marksheet={{ ...rec, wing: activeWing }}
                schoolSettings={schoolSettings}
              />
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
