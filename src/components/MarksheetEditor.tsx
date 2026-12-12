import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  CheckCircle2,
  Download,
  FilePlus2,
  Lock,
  Plus,
  Printer,
  Save,
  Sparkles,
  Trash2,
  Upload,
  Wand2,
} from 'lucide-react';
import {
  AcademicWing,
  ActivitySubjectInput,
  CoScholasticGrade,
  FIELD_LIMITS,
  MarksheetRecord,
  MathsLevel,
  SchoolSettings,
  ScholasticSubjectInput,
  StudentArea,
  StudentCategory,
  StudentGender,
  StudentRecord,
  SubjectRoleType,
  UserRole,
} from '../types/marksheet';
import {
  ALL_ACTIVITY_SUBJECT_OPTIONS,
  ALL_SCHOLASTIC_SUBJECT_OPTIONS,
  CLASS_OPTIONS,
  HOUSE_OPTIONS,
  SECTION_OPTIONS,
  SKILL_SUBJECT_OPTIONS,
  clampNum,
  computeMarksheetSummary,
  createActivitySubject,
  createBlankMarksheet,
  createSampleMarksheet,
  createScholasticSubject,
  getClassPreset,
  getClassesForWing,
  getWingForClass,
  getWingLabel,
} from '../utils/calculations';
import { compressImageToDataUrl } from '../services/firestoreService';
import { exportMarksheetPdf } from '../utils/pdfExport';
import { PrintableMarksheet } from './PrintableMarksheet';

interface MarksheetEditorProps {
  marksheet: MarksheetRecord;
  onChange: (next: MarksheetRecord) => void;
  onSave: (record: MarksheetRecord) => Promise<void>;
  students: StudentRecord[];
  schoolSettings: SchoolSettings;
  userUid: string;
  userRole: UserRole;
  assignedClass?: string;
  assignedSection?: string;
  saving: boolean;
}

type EditorTab = 'profile' | 'scholastic' | 'activities' | 'coscholastic' | 'attendance';

const FIVE_PT_GRADES = ['A', 'B', 'C', 'D', 'E'] as const;
const EIGHT_PT_GRADES = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2', 'D', 'E'] as const;
const TH_PR_SPLITS: { label: string; th: number; pr: number }[] = [
  { label: '80 Th / 20 Pr', th: 80, pr: 20 },
  { label: '70 Th / 30 Pr', th: 70, pr: 30 },
  { label: '60 Th / 40 Pr', th: 60, pr: 40 },
  { label: '50 Th / 50 Pr', th: 50, pr: 50 },
  { label: '100 Th / 0 Pr', th: 100, pr: 0 },
];

export const MarksheetEditor: React.FC<MarksheetEditorProps> = ({
  marksheet,
  onChange,
  onSave,
  students,
  schoolSettings,
  userUid,
  userRole,
  assignedClass = '',
  assignedSection = 'ALL',
  saving,
}) => {
  const [activeTab, setActiveTab] = useState<EditorTab>('profile');
  const [exportingPdf, setExportingPdf] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [previewScale, setPreviewScale] = useState<number>(0.78);
  const [customScholasticName, setCustomScholasticName] = useState('');
  const [customActivityName, setCustomActivityName] = useState('');
  const [printScale, setPrintScale] = useState<number>(0.975);
  const sheetRef = useRef<HTMLDivElement | null>(null);

  const activeWing: AcademicWing = marksheet.wing ?? getWingForClass(marksheet.className);

  useEffect(() => {
    if (activeWing !== 'middle' && activeTab === 'activities') {
      setActiveTab('scholastic');
    }
  }, [activeWing, activeTab]);

  const computePrintScale = useCallback(() => {
    const el = sheetRef.current;
    if (!el) return;
    const h = Math.max(1123, el.scrollHeight);
    const w = Math.max(794, el.scrollWidth);
    const nextScale = Math.min(778 / w, 1102 / h, 0.985);
    setPrintScale(Number(nextScale.toFixed(4)));
  }, []);

  useEffect(() => {
    computePrintScale();
    window.addEventListener('beforeprint', computePrintScale);
    return () => window.removeEventListener('beforeprint', computePrintScale);
  }, [computePrintScale, marksheet, schoolSettings]);

  const summary = computeMarksheetSummary({ ...marksheet, wing: activeWing });
  const isClassLocked = userRole === 'teacher';
  const isSectionLocked =
    userRole === 'teacher' && Boolean(assignedSection) && assignedSection !== 'ALL';
  const isTeacherUnassigned = userRole === 'teacher' && !assignedClass;
  const isLockedForTeacher =
    isTeacherUnassigned || (marksheet.status === 'finalized' && userRole !== 'admin');

  const notify = (type: 'ok' | 'err', text: string) => {
    setFeedback({ type, text });
    window.setTimeout(() => setFeedback(null), 4500);
  };

  const handleSelectExistingStudent = (studentId: string) => {
    if (!studentId) return;
    const found = students.find((s) => s.id === studentId);
    if (!found) return;
    const targetClass = isClassLocked && assignedClass ? assignedClass : found.currentClass;
    const targetWing = getWingForClass(targetClass);
    onChange({
      ...marksheet,
      studentId: found.id,
      rollNo: found.rollNo,
      apaarId: found.apaarId,
      studentName: found.studentName,
      motherName: found.motherName,
      fatherName: found.fatherName,
      dob: found.dob,
      gender: found.gender || '',
      area: found.area || '',
      category: found.category || '',
      bloodGroup: found.bloodGroup || '',
      contactNo: found.contactNo || '',
      address: found.address || '',
      houseName: found.houseName,
      className: targetClass,
      wing: targetWing,
      stream: found.stream || getClassPreset(targetClass).stream,
      section: isSectionLocked ? assignedSection : found.section,
      photoDataUrl: found.photoDataUrl,
    });
    notify('ok', `Loaded profile for ${found.studentName}`);
  };

  const handleUploadImage = async (
    e: React.ChangeEvent<HTMLInputElement>,
    field: 'photoDataUrl' | 'teacherSignatureUrl' | 'principalSignatureUrl'
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const maxWidth = field === 'photoDataUrl' ? 240 : 280;
      const maxChars =
        field === 'photoDataUrl' ? FIELD_LIMITS.MAX_PHOTO_LEN : FIELD_LIMITS.MAX_SIG_LEN;
      const dataUrl = await compressImageToDataUrl(file, maxWidth, maxChars);
      onChange({ ...marksheet, [field]: dataUrl });
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Failed to process image.');
    } finally {
      e.target.value = '';
    }
  };

  const updateScholastic = (
    idx: number,
    updater: (row: ScholasticSubjectInput) => ScholasticSubjectInput
  ) => {
    const next = marksheet.scholasticSubjects.map((item, i) => (i === idx ? updater(item) : item));
    onChange({ ...marksheet, scholasticSubjects: next });
  };

  const updateActivity = (
    idx: number,
    updater: (row: ActivitySubjectInput) => ActivitySubjectInput
  ) => {
    const next = marksheet.activitySubjects.map((item, i) => (i === idx ? updater(item) : item));
    onChange({ ...marksheet, activitySubjects: next });
  };

  const handleWingSwitch = (nextWing: AcademicWing) => {
    if (isClassLocked) return;
    const classes = getClassesForWing(nextWing);
    const defaultClass = classes[0] || 'VIII';
    handleClassChange(defaultClass, true);
  };

  const handleClassChange = (nextClass: string, forcePreset = false) => {
    const preset = getClassPreset(nextClass);
    const hasEnteredExamMarks = marksheet.scholasticSubjects.some(
      (s) =>
        s.term1.pwt1 > 0 ||
        s.term1.pwt2 > 0 ||
        s.term1.halfYearly80 > 0 ||
        (s.term1.practical ?? 0) > 0 ||
        s.term2.pwt3 > 0 ||
        s.term2.pwt4 > 0 ||
        s.term2.yearly80 > 0 ||
        (s.term2.practical ?? 0) > 0
    );

    if (forcePreset || !hasEnteredExamMarks || preset.wing !== activeWing) {
      onChange({
        ...marksheet,
        wing: preset.wing,
        stream: preset.stream,
        className: nextClass,
        resultText: preset.resultText,
        scholasticSubjects: preset.scholastic.map((s) =>
          createScholasticSubject(s.name, preset.wing, s.subjectType)
        ),
        activitySubjects: preset.activities.map(createActivitySubject),
      });
      notify('ok', `Loaded Class ${nextClass} (${getWingLabel(preset.wing)})`);
    } else {
      onChange({
        ...marksheet,
        wing: preset.wing,
        stream: preset.stream,
        className: nextClass,
      });
    }
  };

  const applyClassSubjectPreset = (targetClass: string) => {
    const preset = getClassPreset(targetClass);
    const existingByName = new Map(
      marksheet.scholasticSubjects.map((s) => [s.name.toLowerCase(), s])
    );
    const existingActByName = new Map(
      marksheet.activitySubjects.map((a) => [a.name.toLowerCase(), a])
    );

    onChange({
      ...marksheet,
      wing: preset.wing,
      stream: preset.stream,
      resultText: preset.resultText,
      scholasticSubjects: preset.scholastic.map(
        (s) =>
          existingByName.get(s.name.toLowerCase()) ||
          createScholasticSubject(s.name, preset.wing, s.subjectType)
      ),
      activitySubjects: preset.activities.map(
        (name) => existingActByName.get(name.toLowerCase()) || createActivitySubject(name)
      ),
    });
    notify('ok', `Applied ${targetClass} subject list`);
  };

  const toggleScholasticOption = (
    subjectName: string,
    subjectType: SubjectRoleType = 'main'
  ) => {
    const existsIdx = marksheet.scholasticSubjects.findIndex(
      (s) => s.name.toLowerCase() === subjectName.toLowerCase()
    );
    if (existsIdx >= 0) {
      if (marksheet.scholasticSubjects.length <= 1) {
        notify('err', 'At least one scholastic subject is required.');
        return;
      }
      onChange({
        ...marksheet,
        scholasticSubjects: marksheet.scholasticSubjects.filter((_, i) => i !== existsIdx),
      });
    } else {
      if (marksheet.scholasticSubjects.length >= FIELD_LIMITS.MAX_SCHOLASTIC_SUBJECTS) {
        notify('err', `Maximum ${FIELD_LIMITS.MAX_SCHOLASTIC_SUBJECTS} scholastic subjects allowed.`);
        return;
      }
      onChange({
        ...marksheet,
        scholasticSubjects: [
          ...marksheet.scholasticSubjects,
          createScholasticSubject(subjectName, activeWing, subjectType),
        ],
      });
    }
  };

  const addCustomScholasticSubject = () => {
    const name = customScholasticName.trim();
    if (!name) return;
    if (marksheet.scholasticSubjects.length >= FIELD_LIMITS.MAX_SCHOLASTIC_SUBJECTS) {
      notify('err', `Maximum ${FIELD_LIMITS.MAX_SCHOLASTIC_SUBJECTS} scholastic subjects allowed.`);
      return;
    }
    if (marksheet.scholasticSubjects.some((s) => s.name.toLowerCase() === name.toLowerCase())) {
      notify('err', `${name} is already added.`);
      return;
    }
    onChange({
      ...marksheet,
      scholasticSubjects: [
        ...marksheet.scholasticSubjects,
        createScholasticSubject(name, activeWing, 'main'),
      ],
    });
    setCustomScholasticName('');
  };

  const removeScholasticSubject = (idx: number) => {
    if (marksheet.scholasticSubjects.length <= 1) {
      notify('err', 'At least one scholastic subject is required.');
      return;
    }
    onChange({
      ...marksheet,
      scholasticSubjects: marksheet.scholasticSubjects.filter((_, i) => i !== idx),
    });
  };

  const toggleActivityOption = (activityName: string) => {
    const existsIdx = marksheet.activitySubjects.findIndex(
      (a) => a.name.toLowerCase() === activityName.toLowerCase()
    );
    if (existsIdx >= 0) {
      onChange({
        ...marksheet,
        activitySubjects: marksheet.activitySubjects.filter((_, i) => i !== existsIdx),
      });
    } else {
      if (marksheet.activitySubjects.length >= FIELD_LIMITS.MAX_ACTIVITY_SUBJECTS) {
        notify('err', `Maximum ${FIELD_LIMITS.MAX_ACTIVITY_SUBJECTS} activity subjects allowed.`);
        return;
      }
      onChange({
        ...marksheet,
        activitySubjects: [...marksheet.activitySubjects, createActivitySubject(activityName)],
      });
    }
  };

  const addCustomActivitySubject = () => {
    const name = customActivityName.trim();
    if (!name) return;
    if (marksheet.activitySubjects.length >= FIELD_LIMITS.MAX_ACTIVITY_SUBJECTS) {
      notify('err', `Maximum ${FIELD_LIMITS.MAX_ACTIVITY_SUBJECTS} activity subjects allowed.`);
      return;
    }
    if (marksheet.activitySubjects.some((a) => a.name.toLowerCase() === name.toLowerCase())) {
      notify('err', `${name} is already added.`);
      return;
    }
    onChange({
      ...marksheet,
      activitySubjects: [...marksheet.activitySubjects, createActivitySubject(name)],
    });
    setCustomActivityName('');
  };

  const removeActivitySubject = (idx: number) => {
    onChange({
      ...marksheet,
      activitySubjects: marksheet.activitySubjects.filter((_, i) => i !== idx),
    });
  };

  const handleSaveRecord = async (targetStatus: 'draft' | 'finalized') => {
    if (!marksheet.studentName.trim() || !marksheet.rollNo.trim()) {
      notify('err', 'Student Name and Roll Number are required before saving.');
      setActiveTab('profile');
      return;
    }
    try {
      const payload: MarksheetRecord = {
        ...marksheet,
        wing: activeWing,
        activitySubjects: activeWing === 'middle' ? marksheet.activitySubjects : [],
        status: targetStatus,
        maxMarks: summary.maxMarks,
        obtainedMarks: summary.obtainedMarks,
        overallPercentage: summary.overallPercentage,
        overallGrade: summary.overallGrade,
        resultText: marksheet.resultText.trim() || summary.recommendedResultText,
      };
      await onSave(payload);
      onChange(payload);
      notify(
        'ok',
        targetStatus === 'finalized'
          ? 'Marksheet finalized and archived to student records.'
          : 'Draft saved to student records.'
      );
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'Unable to save marksheet.');
    }
  };

  const handleExportPdf = async () => {
    if (!sheetRef.current) return;
    setExportingPdf(true);
    try {
      const safeName = (marksheet.studentName || 'Marksheet').replace(/[^a-zA-Z0-9_-]/g, '_');
      const fileName = `${safeName}_${marksheet.className}_${marksheet.academicSession}.pdf`;
      await exportMarksheetPdf(sheetRef.current, fileName);
      notify('ok', `Exported ${fileName}`);
    } catch (err) {
      notify('err', err instanceof Error ? err.message : 'PDF export failed.');
    } finally {
      setExportingPdf(false);
    }
  };

  const handlePrintA4 = () => {
    computePrintScale();
    let printStarted = false;
    const onBeforePrint = () => {
      printStarted = true;
    };
    window.addEventListener('beforeprint', onBeforePrint, { once: true });

    try {
      window.focus();
      window.print();
    } catch {
      window.removeEventListener('beforeprint', onBeforePrint);
      void handleExportPdf();
      return;
    }

    window.setTimeout(() => {
      window.removeEventListener('beforeprint', onBeforePrint);
      if (!printStarted) {
        notify('ok', 'Print dialog blocked in frame — downloading A4 PDF instead.');
        void handleExportPdf();
      }
    }, 300);
  };

  const tabs: [EditorTab, string][] = [
    ['profile', 'Student Info'],
    ['scholastic', 'Part A: Scholastic'],
    ...(activeWing === 'middle' ? ([['activities', 'Activities']] as [EditorTab, string][]) : []),
    ['coscholastic', activeWing === 'middle' ? 'Part B & C' : 'Part B–F & Result'],
    ['attendance', 'Attendance & Sign'],
  ];

  const wingClassChoices = isClassLocked
    ? CLASS_OPTIONS
    : getClassesForWing(activeWing);

  return (
    <div className="space-y-4">
      {/* Studio Action Toolbar */}
      <div className="no-print bg-white border border-slate-200 rounded-lg px-4 py-3 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2.5 text-xs text-slate-600">
          <span className="px-2 py-0.5 rounded bg-slate-100 border border-slate-200 font-semibold text-slate-800">
            {getWingLabel(activeWing)}
          </span>
          <span className="font-semibold text-slate-900">
            {marksheet.studentName || 'Untitled Report Card'}
          </span>
          <span aria-hidden="true">·</span>
          <span className="font-mono-tabular">
            Class {marksheet.className}-{marksheet.section}
          </span>
          <span aria-hidden="true">·</span>
          <span className="font-mono-tabular">Session {marksheet.academicSession}</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono-tabular font-semibold text-slate-900">
            {summary.obtainedMarks}/{summary.maxMarks} ({summary.overallPercentage.toFixed(1)}% · Grade{' '}
            {summary.overallGrade})
          </span>
          <span
            className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
              summary.isPass
                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                : 'bg-red-50 text-red-700 border border-red-200'
            }`}
          >
            {summary.resultCategory}
          </span>
          <span
            className={
              marksheet.status === 'finalized'
                ? 'text-emerald-700 font-medium'
                : 'text-amber-700 font-medium'
            }
          >
            {marksheet.status === 'finalized' ? 'Finalized' : 'Draft'}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() =>
              onChange(
                createSampleMarksheet(
                  userUid,
                  isClassLocked && assignedClass ? assignedClass : marksheet.className || 'VIII',
                  isSectionLocked ? assignedSection : marksheet.section || 'A'
                )
              )
            }
            disabled={isTeacherUnassigned}
            className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 disabled:opacity-50 transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>Load Sample</span>
          </button>
          <button
            type="button"
            onClick={() =>
              onChange(
                createBlankMarksheet(
                  userUid,
                  schoolSettings.defaultSession,
                  isClassLocked && assignedClass ? assignedClass : marksheet.className || 'VIII',
                  isSectionLocked ? assignedSection : marksheet.section || 'A'
                )
              )
            }
            disabled={isTeacherUnassigned}
            className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 disabled:opacity-50 transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <FilePlus2 className="w-3.5 h-3.5" />
            <span>New Blank</span>
          </button>
          <button
            type="button"
            onClick={() => handleSaveRecord('draft')}
            disabled={saving || isLockedForTeacher}
            className="px-3 py-1.5 text-xs font-medium text-slate-800 bg-slate-100 border border-slate-300 rounded-md hover:bg-slate-200 disabled:opacity-50 transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{saving ? 'Saving...' : 'Save Draft'}</span>
          </button>
          <button
            type="button"
            onClick={() => handleSaveRecord('finalized')}
            disabled={saving || isLockedForTeacher}
            className="px-3 py-1.5 text-xs font-semibold text-white bg-slate-900 rounded-md hover:bg-slate-800 disabled:opacity-50 transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>Finalize &amp; Save</span>
          </button>
          <button
            type="button"
            onClick={handleExportPdf}
            disabled={exportingPdf}
            className="px-3 py-1.5 text-xs font-semibold text-white bg-emerald-700 rounded-md hover:bg-emerald-800 disabled:opacity-50 transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{exportingPdf ? 'Generating PDF...' : 'Export PDF'}</span>
          </button>
          <button
            type="button"
            onClick={handlePrintA4}
            className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print A4</span>
          </button>
        </div>
      </div>

      {feedback && (
        <div
          className={`no-print px-4 py-2.5 rounded-md border text-xs font-medium ${
            feedback.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-800'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {isTeacherUnassigned && (
        <div className="no-print px-4 py-2.5 rounded-md border border-red-200 bg-red-50 text-xs text-red-800 flex items-center gap-2">
          <Lock className="w-3.5 h-3.5 shrink-0" />
          <span>
            No class has been allotted to your account yet. Contact your central school
            administrator to assign your class before creating or editing marksheets.
          </span>
        </div>
      )}

      {!isTeacherUnassigned && isLockedForTeacher && (
        <div className="no-print px-4 py-2.5 rounded-md border border-amber-200 bg-amber-50 text-xs text-amber-800 flex items-center gap-2">
          <Lock className="w-3.5 h-3.5 shrink-0" />
          <span>
            This marksheet is finalized and locked for standard teachers. An administrator can edit
            or reopen it, or you can export/print the official PDF.
          </span>
        </div>
      )}

      {/* Split Workspace: Left Form + Right Live A4 Preview */}
      <div className="grid grid-cols-1 xl:grid-cols-[540px_1fr] gap-5 items-start">
        {/* Left Data Entry Panel */}
        <div className="no-print bg-white border border-slate-200 rounded-lg overflow-hidden">
          {/* Section / Wing Switcher for Admins */}
          {!isClassLocked && (
            <div className="border-b border-slate-200 bg-slate-100/70 px-3 py-2 flex items-center gap-1.5">
              <span className="text-[11px] font-semibold text-slate-600 mr-1 shrink-0">Wing:</span>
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
                  onClick={() => handleWingSwitch(w)}
                  className={`flex-1 py-1 px-2 text-xs font-semibold rounded transition-colors whitespace-nowrap ${
                    activeWing === w
                      ? 'bg-slate-900 text-white shadow-xs'
                      : 'bg-white text-slate-700 border border-slate-300 hover:bg-slate-50'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
          )}

          <div className="border-b border-slate-200 bg-slate-50 px-3 py-2 flex items-center gap-1 overflow-x-auto">
            {tabs.map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  activeTab === id
                    ? 'bg-white text-slate-900 border border-slate-200 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <fieldset disabled={isLockedForTeacher} className="p-4 space-y-4 disabled:opacity-75">
            {activeTab === 'profile' && (
              <div className="space-y-4">
                {students.length > 0 && (
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Autofill from Existing Student Record
                    </label>
                    <select
                      value=""
                      onChange={(e) => handleSelectExistingStudent(e.target.value)}
                      className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-slate-900"
                    >
                      <option value="">Select saved student to populate profile...</option>
                      {students.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.rollNo} — {s.studentName} (Class {s.currentClass}-{s.section})
                        </option>
                      ))}
                    </select>
                  </div>
                )}

                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Academic Session
                    </label>
                    <input
                      type="text"
                      value={marksheet.academicSession}
                      onChange={(e) =>
                        onChange({ ...marksheet, academicSession: e.target.value })
                      }
                      placeholder="2025-26"
                      className="w-full px-2.5 py-1.5 text-xs font-mono-tabular border border-slate-300 rounded-md"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Class {isClassLocked ? '(Allotted)' : ''}
                    </label>
                    <select
                      value={marksheet.className}
                      disabled={isClassLocked}
                      onChange={(e) => handleClassChange(e.target.value)}
                      className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white disabled:bg-slate-100 disabled:text-slate-700"
                    >
                      {wingClassChoices.map((cls) => (
                        <option key={cls} value={cls}>
                          Class {cls}
                        </option>
                      ))}
                      {!wingClassChoices.includes(
                        marksheet.className as (typeof CLASS_OPTIONS)[number]
                      ) &&
                        marksheet.className && (
                          <option value={marksheet.className}>
                            Class {marksheet.className}
                          </option>
                        )}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Section {isSectionLocked ? '(Locked)' : ''}
                    </label>
                    <select
                      value={marksheet.section}
                      disabled={isSectionLocked}
                      onChange={(e) => onChange({ ...marksheet, section: e.target.value })}
                      className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white disabled:bg-slate-100 disabled:text-slate-700"
                    >
                      {SECTION_OPTIONS.map((sec) => (
                        <option key={sec} value={sec}>
                          Section {sec}
                        </option>
                      ))}
                      {!SECTION_OPTIONS.includes(
                        marksheet.section as (typeof SECTION_OPTIONS)[number]
                      ) &&
                        marksheet.section && (
                          <option value={marksheet.section}>
                            Section {marksheet.section}
                          </option>
                        )}
                    </select>
                  </div>
                </div>

                {activeWing === 'secondary' && (
                  <div className="flex items-center justify-between bg-slate-50 border border-slate-200 rounded-md px-3 py-2 text-xs">
                    <span className="font-medium text-slate-700">
                      Mathematics Course Level (CBSE Class IX–X)
                    </span>
                    <select
                      value={marksheet.wingExtras?.mathsLevel || 'STANDARD'}
                      onChange={(e) =>
                        onChange({
                          ...marksheet,
                          wingExtras: {
                            ...marksheet.wingExtras,
                            mathsLevel: e.target.value as MathsLevel,
                          },
                        })
                      }
                      className="px-2.5 py-1 text-xs border border-slate-300 rounded bg-white font-semibold"
                    >
                      <option value="STANDARD">STANDARD</option>
                      <option value="BASIC">BASIC</option>
                    </select>
                  </div>
                )}

                <div className="flex items-center justify-between bg-slate-50 border border-slate-200 rounded-md px-3 py-2 text-xs">
                  <span className="text-slate-600">
                    Load recommended subjects for{' '}
                    <strong className="text-slate-900">Class {marksheet.className}</strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => applyClassSubjectPreset(marksheet.className)}
                    className="px-2.5 py-1 text-xs font-medium text-slate-900 bg-white border border-slate-300 rounded hover:bg-slate-100 whitespace-nowrap shrink-0"
                  >
                    Apply Class Subjects
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Roll No. *
                    </label>
                    <input
                      type="text"
                      value={marksheet.rollNo}
                      onChange={(e) => onChange({ ...marksheet, rollNo: e.target.value })}
                      placeholder="826"
                      className="w-full px-2.5 py-1.5 text-xs font-mono-tabular border border-slate-300 rounded-md"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      APAAR ID
                    </label>
                    <input
                      type="text"
                      value={marksheet.apaarId}
                      onChange={(e) => onChange({ ...marksheet, apaarId: e.target.value })}
                      placeholder="181410848240"
                      className="w-full px-2.5 py-1.5 text-xs font-mono-tabular border border-slate-300 rounded-md"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Student&apos;s Name *
                  </label>
                  <input
                    type="text"
                    value={marksheet.studentName}
                    onChange={(e) => onChange({ ...marksheet, studentName: e.target.value })}
                    placeholder="JAY VASAVA"
                    className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-md"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Mother&apos;s Name
                    </label>
                    <input
                      type="text"
                      value={marksheet.motherName}
                      onChange={(e) => onChange({ ...marksheet, motherName: e.target.value })}
                      placeholder="JASUMATIBEN"
                      className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-md"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Father&apos;s Name
                    </label>
                    <input
                      type="text"
                      value={marksheet.fatherName}
                      onChange={(e) => onChange({ ...marksheet, fatherName: e.target.value })}
                      placeholder="BHANGAD BHAI"
                      className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-md"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Date of Birth
                    </label>
                    <input
                      type="text"
                      value={marksheet.dob}
                      onChange={(e) => onChange({ ...marksheet, dob: e.target.value })}
                      placeholder="01.08.2012"
                      className="w-full px-2.5 py-1.5 text-xs font-mono-tabular border border-slate-300 rounded-md"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Gender (NVS Analysis)
                    </label>
                    <select
                      value={marksheet.gender || ''}
                      onChange={(e) =>
                        onChange({ ...marksheet, gender: e.target.value as StudentGender })
                      }
                      className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
                    >
                      <option value="">Select...</option>
                      <option value="Male">Boy (Male)</option>
                      <option value="Female">Girl (Female)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Name of House
                    </label>
                    <select
                      value={
                        HOUSE_OPTIONS.find(
                          (h) => h.toLowerCase() === (marksheet.houseName || '').toLowerCase()
                        ) ||
                        (marksheet.houseName.toUpperCase() === 'ARAWALI'
                          ? 'Aravali'
                          : marksheet.houseName || 'Aravali')
                      }
                      onChange={(e) => onChange({ ...marksheet, houseName: e.target.value })}
                      className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
                    >
                      {HOUSE_OPTIONS.map((house) => (
                        <option key={house} value={house}>
                          {house}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* NVS Format Demographics Row */}
                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Category (NVS Format)
                    </label>
                    <select
                      value={marksheet.category || ''}
                      onChange={(e) =>
                        onChange({ ...marksheet, category: e.target.value as StudentCategory })
                      }
                      className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
                    >
                      <option value="">Select...</option>
                      <option value="GEN">GEN</option>
                      <option value="OBC">OBC</option>
                      <option value="SC">SC</option>
                      <option value="ST">ST</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Area (Rural / Urban)
                    </label>
                    <select
                      value={marksheet.area || ''}
                      onChange={(e) =>
                        onChange({ ...marksheet, area: e.target.value as StudentArea })
                      }
                      className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
                    >
                      <option value="">Select...</option>
                      <option value="RURAL">RURAL</option>
                      <option value="URBAN">URBAN</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Contact No.
                    </label>
                    <input
                      type="text"
                      value={marksheet.contactNo || ''}
                      onChange={(e) => onChange({ ...marksheet, contactNo: e.target.value })}
                      placeholder="Parent mobile"
                      className="w-full px-2.5 py-1.5 text-xs font-mono-tabular border border-slate-300 rounded-md"
                    />
                  </div>
                </div>

                <div className="pt-2 border-t border-slate-200 flex items-center justify-between gap-3">
                  <div>
                    <div className="text-xs font-medium text-slate-700">Student Photograph</div>
                    <div className="text-[11px] text-slate-500">
                      Auto-resized passport photo for report card header
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <label className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 cursor-pointer flex items-center gap-1.5 whitespace-nowrap">
                      <Upload className="w-3.5 h-3.5" />
                      <span>Upload Photo</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => handleUploadImage(e, 'photoDataUrl')}
                        className="hidden"
                      />
                    </label>
                    {marksheet.photoDataUrl && (
                      <button
                        type="button"
                        onClick={() => onChange({ ...marksheet, photoDataUrl: '' })}
                        className="px-2 py-1.5 text-xs text-red-600 hover:text-red-700"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'scholastic' && (
              <div className="space-y-3">
                {/* Flexible Class Subject Selector */}
                <div className="border border-slate-200 rounded-md p-3 bg-slate-50 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-800">
                      Subjects for Class {marksheet.className} ({marksheet.scholasticSubjects.length}/
                      {FIELD_LIMITS.MAX_SCHOLASTIC_SUBJECTS})
                    </span>
                    <button
                      type="button"
                      onClick={() => applyClassSubjectPreset(marksheet.className)}
                      className="text-[11px] font-medium text-slate-700 underline hover:text-slate-900 whitespace-nowrap"
                    >
                      Reset to {marksheet.className} Preset
                    </button>
                  </div>

                  <div className="grid grid-cols-3 gap-1.5">
                    {ALL_SCHOLASTIC_SUBJECT_OPTIONS.map((subj) => {
                      const active = marksheet.scholasticSubjects.some(
                        (s) => s.name.toLowerCase() === subj.toLowerCase()
                      );
                      return (
                        <button
                          key={subj}
                          type="button"
                          onClick={() => toggleScholasticOption(subj, 'main')}
                          className={`px-2 py-1 text-[11px] font-medium rounded border text-left truncate transition-colors ${
                            active
                              ? 'bg-slate-900 text-white border-slate-900'
                              : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                          }`}
                        >
                          {active ? '✓ ' : '+ '}
                          {subj}
                        </button>
                      );
                    })}
                  </div>

                  {activeWing === 'secondary' && (
                    <div className="pt-1 border-t border-slate-200">
                      <div className="text-[11px] font-semibold text-slate-600 mb-1">
                        Skill Subjects (Theory 50 + Practical 50)
                      </div>
                      <div className="grid grid-cols-3 gap-1.5">
                        {SKILL_SUBJECT_OPTIONS.map((skillName) => {
                          const active = marksheet.scholasticSubjects.some(
                            (s) => s.name.toLowerCase() === skillName.toLowerCase()
                          );
                          return (
                            <button
                              key={skillName}
                              type="button"
                              onClick={() => toggleScholasticOption(skillName, 'skill')}
                              className={`px-2 py-1 text-[11px] font-medium rounded border text-left truncate transition-colors ${
                                active
                                  ? 'bg-emerald-800 text-white border-emerald-800'
                                  : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                              }`}
                            >
                              {active ? '✓ ' : '+ '}
                              {skillName}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  <div className="flex items-center gap-2 pt-1">
                    <input
                      type="text"
                      value={customScholasticName}
                      onChange={(e) => setCustomScholasticName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          addCustomScholasticSubject();
                        }
                      }}
                      placeholder="Add another subject..."
                      className="flex-1 px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md"
                    />
                    <button
                      type="button"
                      onClick={addCustomScholasticSubject}
                      className="px-3 py-1.5 text-xs font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800 flex items-center gap-1 whitespace-nowrap shrink-0"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add Column</span>
                    </button>
                  </div>
                </div>

                {/* Subject Marks Cards (Adapted cleanly to Wing 1, Wing 2, Wing 3) */}
                <div className="space-y-3 max-h-[520px] overflow-y-auto pr-1">
                  {marksheet.scholasticSubjects.map((sub, idx) => {
                    const row = summary.scholasticRows[idx];
                    const subjType: SubjectRoleType = sub.subjectType ?? 'main';

                    return (
                      <div key={idx} className="border border-slate-200 rounded-md p-3 space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-1.5">
                            <input
                              type="text"
                              value={sub.name}
                              onChange={(e) =>
                                updateScholastic(idx, (s) => ({ ...s, name: e.target.value }))
                              }
                              className="px-2 py-1 text-xs font-semibold text-slate-900 border border-slate-300 rounded w-36"
                            />
                            <select
                              value={subjType}
                              onChange={(e) => {
                                const nextType = e.target.value as SubjectRoleType;
                                updateScholastic(idx, (s) => ({
                                  ...s,
                                  subjectType: nextType,
                                  maxTheory:
                                    activeWing === 'secondary' && nextType === 'skill'
                                      ? 50
                                      : s.maxTheory || 80,
                                  maxPractical:
                                    activeWing === 'secondary' && nextType === 'skill'
                                      ? 50
                                      : s.maxPractical || 0,
                                }));
                              }}
                              className="px-1.5 py-1 text-[11px] border border-slate-300 rounded bg-white text-slate-700"
                            >
                              <option value="main">Main</option>
                              {activeWing === 'middle' && (
                                <option value="fourth_lang">4th Lang (No Rank)</option>
                              )}
                              {activeWing === 'secondary' && (
                                <option value="skill">Skill (50+50)</option>
                              )}
                              {activeWing === 'senior_secondary' && (
                                <option value="additional">Additional (6th)</option>
                              )}
                            </select>

                            {activeWing === 'senior_secondary' && (
                              <select
                                value={`${row.maxTheory}/${row.maxPractical}`}
                                onChange={(e) => {
                                  const [th, pr] = e.target.value.split('/').map(Number);
                                  updateScholastic(idx, (s) => ({
                                    ...s,
                                    maxTheory: th,
                                    maxPractical: pr,
                                  }));
                                }}
                                className="px-1.5 py-1 text-[11px] font-mono-tabular border border-slate-300 rounded bg-white text-slate-700"
                              >
                                {TH_PR_SPLITS.map((sp) => (
                                  <option key={sp.label} value={`${sp.th}/${sp.pr}`}>
                                    {sp.label}
                                  </option>
                                ))}
                              </select>
                            )}
                          </div>

                          <div className="flex items-center gap-2 text-xs font-mono-tabular text-slate-600">
                            <span>T1: {row.t1Total}</span>
                            <span>T2: {row.t2Total}</span>
                            <span
                              className={`font-bold ${
                                row.passedSubject ? 'text-slate-900' : 'text-red-600'
                              }`}
                            >
                              {row.overallMarks} ({row.overallGrade})
                            </span>
                            {!row.passedSubject && (
                              <span className="px-1.5 py-0.5 text-[10px] font-semibold bg-red-50 text-red-700 border border-red-200 rounded">
                                {row.reTestReason || 'Re-Test'}
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={() => removeScholasticSubject(idx)}
                              className="text-slate-400 hover:text-red-600 p-1"
                              title="Remove Subject"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        {/* WING 1: VI–VIII */}
                        {activeWing === 'middle' && (
                          <>
                            <div>
                              <div className="text-[11px] font-semibold text-slate-500 mb-1">
                                Term-1 Marks (Avg PWT {row.t1AvgPwt}/20 · HY Conv {row.t1HalfYearly50}/50)
                              </div>
                              <div className="grid grid-cols-6 gap-1.5 text-[11px]">
                                {(
                                  [
                                    ['pwt1', 'PWT-1 (40)', 40],
                                    ['pwt2', 'PWT-2 (40)', 40],
                                    ['multiple', 'Mult (10)', 10],
                                    ['portfolio', 'Port (10)', 10],
                                    ['enrichment', 'Enr (10)', 10],
                                    ['halfYearly80', 'HY (80)', 80],
                                  ] as const
                                ).map(([key, label, max]) => (
                                  <div key={key}>
                                    <label className="block text-[10px] text-slate-500 truncate">
                                      {label}
                                    </label>
                                    <input
                                      type="number"
                                      min={0}
                                      max={max}
                                      step="0.5"
                                      value={sub.term1[key]}
                                      onChange={(e) =>
                                        updateScholastic(idx, (s) => ({
                                          ...s,
                                          term1: {
                                            ...s.term1,
                                            [key]: clampNum(Number(e.target.value), 0, max),
                                          },
                                        }))
                                      }
                                      className="w-full px-1.5 py-1 text-xs font-mono-tabular border border-slate-300 rounded"
                                    />
                                  </div>
                                ))}
                              </div>
                            </div>

                            <div>
                              <div className="text-[11px] font-semibold text-slate-500 mb-1">
                                Term-2 Marks (Avg PWT {row.t2AvgPwt}/20 · Yearly Conv {row.t2Yearly50}/50)
                              </div>
                              <div className="grid grid-cols-6 gap-1.5 text-[11px]">
                                {(
                                  [
                                    ['pwt3', 'PWT-3 (40)', 40],
                                    ['pwt4', 'PWT-4 (40)', 40],
                                    ['multiple', 'Mult (10)', 10],
                                    ['portfolio', 'Port (10)', 10],
                                    ['enrichment', 'Enr (10)', 10],
                                    ['yearly80', 'Yrly (80)', 80],
                                  ] as const
                                ).map(([key, label, max]) => (
                                  <div key={key}>
                                    <label className="block text-[10px] text-slate-500 truncate">
                                      {label}
                                    </label>
                                    <input
                                      type="number"
                                      min={0}
                                      max={max}
                                      step="0.5"
                                      value={sub.term2[key]}
                                      onChange={(e) =>
                                        updateScholastic(idx, (s) => ({
                                          ...s,
                                          term2: {
                                            ...s.term2,
                                            [key]: clampNum(Number(e.target.value), 0, max),
                                          },
                                        }))
                                      }
                                      className="w-full px-1.5 py-1 text-xs font-mono-tabular border border-slate-300 rounded"
                                    />
                                  </div>
                                ))}
                              </div>
                            </div>
                          </>
                        )}

                        {/* WING 2: IX–X */}
                        {activeWing === 'secondary' && subjType === 'skill' && (
                          <div className="grid grid-cols-2 gap-3 text-[11px]">
                            <div className="bg-slate-50 p-2 rounded border border-slate-200 space-y-1.5">
                              <div className="font-semibold text-slate-700">
                                Term-1 Skill Marks (Total {row.t1Total}/100)
                              </div>
                              <div className="grid grid-cols-2 gap-2">
                                <div>
                                  <label className="block text-[10px] text-slate-500">
                                    Theory (50)
                                  </label>
                                  <input
                                    type="number"
                                    min={0}
                                    max={50}
                                    step="0.5"
                                    value={sub.term1.halfYearly80}
                                    onChange={(e) =>
                                      updateScholastic(idx, (s) => ({
                                        ...s,
                                        term1: {
                                          ...s.term1,
                                          halfYearly80: clampNum(Number(e.target.value), 0, 50),
                                        },
                                      }))
                                    }
                                    className="w-full px-1.5 py-1 text-xs font-mono-tabular border border-slate-300 rounded bg-white"
                                  />
                                </div>
                                <div>
                                  <label className="block text-[10px] text-slate-500">
                                    Practical (50)
                                  </label>
                                  <input
                                    type="number"
                                    min={0}
                                    max={50}
                                    step="0.5"
                                    value={sub.term1.practical ?? 0}
                                    onChange={(e) =>
                                      updateScholastic(idx, (s) => ({
                                        ...s,
                                        term1: {
                                          ...s.term1,
                                          practical: clampNum(Number(e.target.value), 0, 50),
                                        },
                                      }))
                                    }
                                    className="w-full px-1.5 py-1 text-xs font-mono-tabular border border-slate-300 rounded bg-white"
                                  />
                                </div>
                              </div>
                            </div>

                            <div className="bg-slate-50 p-2 rounded border border-slate-200 space-y-1.5">
                              <div className="font-semibold text-slate-700">
                                Term-2 Skill Marks (Total {row.t2Total}/100)
                              </div>
                              <div className="grid grid-cols-2 gap-2">
                                <div>
                                  <label className="block text-[10px] text-slate-500">
                                    Theory (50)
                                  </label>
                                  <input
                                    type="number"
                                    min={0}
                                    max={50}
                                    step="0.5"
                                    value={sub.term2.yearly80}
                                    onChange={(e) =>
                                      updateScholastic(idx, (s) => ({
                                        ...s,
                                        term2: {
                                          ...s.term2,
                                          yearly80: clampNum(Number(e.target.value), 0, 50),
                                        },
                                      }))
                                    }
                                    className="w-full px-1.5 py-1 text-xs font-mono-tabular border border-slate-300 rounded bg-white"
                                  />
                                </div>
                                <div>
                                  <label className="block text-[10px] text-slate-500">
                                    Practical (50)
                                  </label>
                                  <input
                                    type="number"
                                    min={0}
                                    max={50}
                                    step="0.5"
                                    value={sub.term2.practical ?? 0}
                                    onChange={(e) =>
                                      updateScholastic(idx, (s) => ({
                                        ...s,
                                        term2: {
                                          ...s.term2,
                                          practical: clampNum(Number(e.target.value), 0, 50),
                                        },
                                      }))
                                    }
                                    className="w-full px-1.5 py-1 text-xs font-mono-tabular border border-slate-300 rounded bg-white"
                                  />
                                </div>
                              </div>
                            </div>
                          </div>
                        )}

                        {activeWing === 'secondary' && subjType !== 'skill' && (
                          <>
                            <div>
                              <div className="text-[11px] font-semibold text-slate-500 mb-1">
                                Term-1 Marks (Best PWT {row.t1AvgPwt}/5 · Internal {row.t1Internal20}/20 + HY 80)
                              </div>
                              <div className="grid grid-cols-6 gap-1.5 text-[11px]">
                                {(
                                  [
                                    ['pwt1', 'PWT-1 (40)', 40],
                                    ['pwt2', 'PWT-2 (40)', 40],
                                    ['multiple', 'MA (5)', 5],
                                    ['portfolio', 'PF (5)', 5],
                                    ['enrichment', 'SEA (5)', 5],
                                    ['halfYearly80', 'HY (80)', 80],
                                  ] as const
                                ).map(([key, label, max]) => (
                                  <div key={key}>
                                    <label className="block text-[10px] text-slate-500 truncate">
                                      {label}
                                    </label>
                                    <input
                                      type="number"
                                      min={0}
                                      max={max}
                                      step="0.5"
                                      value={sub.term1[key]}
                                      onChange={(e) =>
                                        updateScholastic(idx, (s) => ({
                                          ...s,
                                          term1: {
                                            ...s.term1,
                                            [key]: clampNum(Number(e.target.value), 0, max),
                                          },
                                        }))
                                      }
                                      className="w-full px-1.5 py-1 text-xs font-mono-tabular border border-slate-300 rounded"
                                    />
                                  </div>
                                ))}
                              </div>
                            </div>

                            <div>
                              <div className="text-[11px] font-semibold text-slate-500 mb-1">
                                Term-2 Marks (Best PWT {row.t2AvgPwt}/5 · Internal {row.t2Internal20}/20 + Yearly 80)
                              </div>
                              <div className="grid grid-cols-6 gap-1.5 text-[11px]">
                                {(
                                  [
                                    ['pwt3', 'PWT-3 (40)', 40],
                                    ['pwt4', 'PWT-4 (40)', 40],
                                    ['multiple', 'MA (5)', 5],
                                    ['portfolio', 'PF (5)', 5],
                                    ['enrichment', 'SEA (5)', 5],
                                    ['yearly80', 'Yrly (80)', 80],
                                  ] as const
                                ).map(([key, label, max]) => (
                                  <div key={key}>
                                    <label className="block text-[10px] text-slate-500 truncate">
                                      {label}
                                    </label>
                                    <input
                                      type="number"
                                      min={0}
                                      max={max}
                                      step="0.5"
                                      value={sub.term2[key]}
                                      onChange={(e) =>
                                        updateScholastic(idx, (s) => ({
                                          ...s,
                                          term2: {
                                            ...s.term2,
                                            [key]: clampNum(Number(e.target.value), 0, max),
                                          },
                                        }))
                                      }
                                      className="w-full px-1.5 py-1 text-xs font-mono-tabular border border-slate-300 rounded"
                                    />
                                  </div>
                                ))}
                              </div>
                            </div>
                          </>
                        )}

                        {/* WING 3: XI–XII */}
                        {activeWing === 'senior_secondary' && (
                          <div className="space-y-2">
                            <div className="grid grid-cols-4 gap-2 text-[11px]">
                              <div>
                                <label className="block text-[10px] text-slate-500">UT-1 (40)</label>
                                <input
                                  type="number"
                                  min={0}
                                  max={40}
                                  step="0.5"
                                  value={sub.term1.pwt1}
                                  onChange={(e) =>
                                    updateScholastic(idx, (s) => ({
                                      ...s,
                                      term1: {
                                        ...s.term1,
                                        pwt1: clampNum(Number(e.target.value), 0, 40),
                                      },
                                    }))
                                  }
                                  className="w-full px-1.5 py-1 text-xs font-mono-tabular border border-slate-300 rounded"
                                />
                              </div>
                              <div>
                                <label className="block text-[10px] text-slate-500">UT-2 (40)</label>
                                <input
                                  type="number"
                                  min={0}
                                  max={40}
                                  step="0.5"
                                  value={sub.term1.pwt2}
                                  onChange={(e) =>
                                    updateScholastic(idx, (s) => ({
                                      ...s,
                                      term1: {
                                        ...s.term1,
                                        pwt2: clampNum(Number(e.target.value), 0, 40),
                                      },
                                    }))
                                  }
                                  className="w-full px-1.5 py-1 text-xs font-mono-tabular border border-slate-300 rounded"
                                />
                              </div>
                              <div>
                                <label className="block text-[10px] text-slate-500">
                                  HY Th ({row.maxTheory})
                                </label>
                                <input
                                  type="number"
                                  min={0}
                                  max={row.maxTheory}
                                  step="0.5"
                                  value={sub.term1.halfYearly80}
                                  onChange={(e) =>
                                    updateScholastic(idx, (s) => ({
                                      ...s,
                                      term1: {
                                        ...s.term1,
                                        halfYearly80: clampNum(
                                          Number(e.target.value),
                                          0,
                                          row.maxTheory
                                        ),
                                      },
                                    }))
                                  }
                                  className="w-full px-1.5 py-1 text-xs font-mono-tabular border border-slate-300 rounded"
                                />
                              </div>
                              <div>
                                <label className="block text-[10px] text-slate-500">
                                  HY Pr ({row.maxPractical})
                                </label>
                                <input
                                  type="number"
                                  min={0}
                                  max={row.maxPractical}
                                  step="0.5"
                                  disabled={row.maxPractical === 0}
                                  value={sub.term1.practical ?? 0}
                                  onChange={(e) =>
                                    updateScholastic(idx, (s) => ({
                                      ...s,
                                      term1: {
                                        ...s.term1,
                                        practical: clampNum(
                                          Number(e.target.value),
                                          0,
                                          row.maxPractical
                                        ),
                                      },
                                    }))
                                  }
                                  className="w-full px-1.5 py-1 text-xs font-mono-tabular border border-slate-300 rounded disabled:bg-slate-100"
                                />
                              </div>
                            </div>

                            <div className="grid grid-cols-4 gap-2 text-[11px]">
                              <div>
                                <label className="block text-[10px] text-slate-500">UT-3 (40)</label>
                                <input
                                  type="number"
                                  min={0}
                                  max={40}
                                  step="0.5"
                                  value={sub.term2.pwt3}
                                  onChange={(e) =>
                                    updateScholastic(idx, (s) => ({
                                      ...s,
                                      term2: {
                                        ...s.term2,
                                        pwt3: clampNum(Number(e.target.value), 0, 40),
                                      },
                                    }))
                                  }
                                  className="w-full px-1.5 py-1 text-xs font-mono-tabular border border-slate-300 rounded"
                                />
                              </div>
                              <div>
                                <label className="block text-[10px] text-slate-500">UT-4 (40)</label>
                                <input
                                  type="number"
                                  min={0}
                                  max={40}
                                  step="0.5"
                                  value={sub.term2.pwt4}
                                  onChange={(e) =>
                                    updateScholastic(idx, (s) => ({
                                      ...s,
                                      term2: {
                                        ...s.term2,
                                        pwt4: clampNum(Number(e.target.value), 0, 40),
                                      },
                                    }))
                                  }
                                  className="w-full px-1.5 py-1 text-xs font-mono-tabular border border-slate-300 rounded"
                                />
                              </div>
                              <div>
                                <label className="block text-[10px] text-slate-500">
                                  Ann Th ({row.maxTheory})
                                </label>
                                <input
                                  type="number"
                                  min={0}
                                  max={row.maxTheory}
                                  step="0.5"
                                  value={sub.term2.yearly80}
                                  onChange={(e) =>
                                    updateScholastic(idx, (s) => ({
                                      ...s,
                                      term2: {
                                        ...s.term2,
                                        yearly80: clampNum(
                                          Number(e.target.value),
                                          0,
                                          row.maxTheory
                                        ),
                                      },
                                    }))
                                  }
                                  className="w-full px-1.5 py-1 text-xs font-mono-tabular border border-slate-300 rounded"
                                />
                              </div>
                              <div>
                                <label className="block text-[10px] text-slate-500">
                                  Ann Pr ({row.maxPractical})
                                </label>
                                <input
                                  type="number"
                                  min={0}
                                  max={row.maxPractical}
                                  step="0.5"
                                  disabled={row.maxPractical === 0}
                                  value={sub.term2.practical ?? 0}
                                  onChange={(e) =>
                                    updateScholastic(idx, (s) => ({
                                      ...s,
                                      term2: {
                                        ...s.term2,
                                        practical: clampNum(
                                          Number(e.target.value),
                                          0,
                                          row.maxPractical
                                        ),
                                      },
                                    }))
                                  }
                                  className="w-full px-1.5 py-1 text-xs font-mono-tabular border border-slate-300 rounded disabled:bg-slate-100"
                                />
                              </div>
                            </div>

                            <div className="bg-slate-50 border border-slate-200 rounded px-2 py-1 text-[10.5px] font-mono-tabular text-slate-700 flex flex-wrap items-center gap-x-3 gap-y-0.5">
                              <span>
                                G:{row.t1TheoryCombined} · H:{row.t1TheoryPct}% · I:{row.weight40}
                              </span>
                              <span>
                                O:{row.t2TheoryCombined} · P:{row.t2TheoryPct}% · Q:{row.weight60}
                              </span>
                              <span className="font-semibold text-slate-900">
                                R:{row.overallTheoryPct}% · S:{row.overallTheoryMarks}/
                                {row.maxTheory} · T:{row.overallPracticalMarks}/{row.maxPractical} ·
                                U:{row.overallMarks} ({row.overallGrade})
                              </span>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {activeTab === 'activities' && activeWing === 'middle' && (
              <div className="space-y-3">
                {/* Flexible Activity Subject Selector */}
                <div className="border border-slate-200 rounded-md p-3 bg-slate-50 space-y-2.5">
                  <div className="text-xs font-semibold text-slate-800">
                    Select Activity / Co-Curricular Subjects ({marksheet.activitySubjects.length}/
                    {FIELD_LIMITS.MAX_ACTIVITY_SUBJECTS})
                  </div>

                  <div className="grid grid-cols-3 gap-1.5">
                    {ALL_ACTIVITY_SUBJECT_OPTIONS.map((actName) => {
                      const active = marksheet.activitySubjects.some(
                        (a) => a.name.toLowerCase() === actName.toLowerCase()
                      );
                      return (
                        <button
                          key={actName}
                          type="button"
                          onClick={() => toggleActivityOption(actName)}
                          className={`px-2 py-1 text-[11px] font-medium rounded border text-left truncate transition-colors ${
                            active
                              ? 'bg-slate-900 text-white border-slate-900'
                              : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-100'
                          }`}
                        >
                          {active ? '✓ ' : '+ '}
                          {actName}
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex items-center gap-2 pt-1">
                    <input
                      type="text"
                      value={customActivityName}
                      onChange={(e) => setCustomActivityName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          addCustomActivitySubject();
                        }
                      }}
                      placeholder="Add another activity column..."
                      className="flex-1 px-2.5 py-1.5 text-xs bg-white border border-slate-300 rounded-md"
                    />
                    <button
                      type="button"
                      onClick={addCustomActivitySubject}
                      className="px-3 py-1.5 text-xs font-medium text-white bg-slate-900 rounded-md hover:bg-slate-800 flex items-center gap-1 whitespace-nowrap shrink-0"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Add Activity</span>
                    </button>
                  </div>
                </div>

                <div className="space-y-3 max-h-[520px] overflow-y-auto pr-1">
                  {marksheet.activitySubjects.map((act, idx) => {
                    const row = summary.activityRows[idx];
                    return (
                      <div key={idx} className="border border-slate-200 rounded-md p-3 space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <input
                            type="text"
                            value={act.name}
                            onChange={(e) =>
                              updateActivity(idx, (a) => ({ ...a, name: e.target.value }))
                            }
                            className="px-2 py-1 text-xs font-semibold text-slate-900 border border-slate-300 rounded w-44"
                          />
                          <div className="flex items-center gap-3 text-xs font-mono-tabular text-slate-600">
                            <span>T1: {row?.t1Total ?? 0}</span>
                            <span>T2: {row?.t2Total ?? 0}</span>
                            <span className="font-bold text-slate-900">
                              Overall: {row?.overallMarks ?? 0} ({row?.overallGrade ?? 'E'})
                            </span>
                            <button
                              type="button"
                              onClick={() => removeActivitySubject(idx)}
                              className="text-slate-400 hover:text-red-600 p-1"
                              title="Remove Activity"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        <div>
                          <div className="text-[11px] font-semibold text-slate-500 mb-1">
                            Term-1 Activity Scores
                          </div>
                          <div className="grid grid-cols-6 gap-1.5 text-[11px]">
                            {(
                              [
                                ['activityNotebook', 'Note (10)', 10],
                                ['portfolio', 'Port (10)', 10],
                                ['project', 'Proj (10)', 10],
                                ['demonstration', 'Demo (10)', 10],
                                ['oral', 'Oral (10)', 10],
                                ['halfYearly50', 'HY (50)', 50],
                              ] as const
                            ).map(([key, label, max]) => (
                              <div key={key}>
                                <label className="block text-[10px] text-slate-500 truncate">
                                  {label}
                                </label>
                                <input
                                  type="number"
                                  min={0}
                                  max={max}
                                  step="0.5"
                                  value={act.term1[key]}
                                  onChange={(e) =>
                                    updateActivity(idx, (a) => ({
                                      ...a,
                                      term1: {
                                        ...a.term1,
                                        [key]: clampNum(Number(e.target.value), 0, max),
                                      },
                                    }))
                                  }
                                  className="w-full px-1.5 py-1 text-xs font-mono-tabular border border-slate-300 rounded"
                                />
                              </div>
                            ))}
                          </div>
                        </div>

                        <div>
                          <div className="text-[11px] font-semibold text-slate-500 mb-1">
                            Term-2 Activity Scores
                          </div>
                          <div className="grid grid-cols-6 gap-1.5 text-[11px]">
                            {(
                              [
                                ['activityNotebook', 'Note (10)', 10],
                                ['portfolio', 'Port (10)', 10],
                                ['project', 'Proj (10)', 10],
                                ['demonstration', 'Demo (10)', 10],
                                ['oral', 'Oral (10)', 10],
                                ['yearly50', 'Yrly (50)', 50],
                              ] as const
                            ).map(([key, label, max]) => (
                              <div key={key}>
                                <label className="block text-[10px] text-slate-500 truncate">
                                  {label}
                                </label>
                                <input
                                  type="number"
                                  min={0}
                                  max={max}
                                  step="0.5"
                                  value={act.term2[key]}
                                  onChange={(e) =>
                                    updateActivity(idx, (a) => ({
                                      ...a,
                                      term2: {
                                        ...a.term2,
                                        [key]: clampNum(Number(e.target.value), 0, max),
                                      },
                                    }))
                                  }
                                  className="w-full px-1.5 py-1 text-xs font-mono-tabular border border-slate-300 rounded"
                                />
                              </div>
                            ))}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {activeTab === 'coscholastic' && (
              <div className="space-y-4">
                {activeWing === 'middle' && (
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Term-1 Community / Pace Setting
                      </label>
                      <select
                        value={marksheet.coScholastic.term1Community}
                        onChange={(e) =>
                          onChange({
                            ...marksheet,
                            coScholastic: {
                              ...marksheet.coScholastic,
                              term1Community: e.target.value as CoScholasticGrade,
                            },
                          })
                        }
                        className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-md"
                      >
                        <option value="A">A - Outstanding</option>
                        <option value="B">B - Very Good</option>
                        <option value="C">C - Fair</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-700 mb-1">
                        Term-2 Community / Pace Setting
                      </label>
                      <select
                        value={marksheet.coScholastic.term2Community}
                        onChange={(e) =>
                          onChange({
                            ...marksheet,
                            coScholastic: {
                              ...marksheet.coScholastic,
                              term2Community: e.target.value as CoScholasticGrade,
                            },
                          })
                        }
                        className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-md"
                      >
                        <option value="A">A - Outstanding</option>
                        <option value="B">B - Very Good</option>
                        <option value="C">C - Fair</option>
                      </select>
                    </div>
                  </div>
                )}

                {activeWing === 'secondary' && (
                  <div className="space-y-3 border border-slate-200 rounded-md p-3 bg-slate-50">
                    <div className="text-xs font-semibold text-slate-800">
                      Part B: Co-Scholastic Areas (5-Point Scale A–E)
                    </div>
                    <div className="grid grid-cols-2 gap-2.5">
                      {(
                        [
                          ['sewaT1', 'SEWA Term-1'],
                          ['sewaT2', 'SEWA Term-2'],
                          ['artT1', 'Art Ed Term-1'],
                          ['artT2', 'Art Ed Term-2'],
                          ['hpeT1', 'HPE Term-1'],
                          ['hpeT2', 'HPE Term-2'],
                        ] as const
                      ).map(([field, label]) => (
                        <div key={field}>
                          <label className="block text-[11px] text-slate-600 mb-0.5">{label}</label>
                          <select
                            value={marksheet.wingExtras?.[field] || 'A'}
                            onChange={(e) =>
                              onChange({
                                ...marksheet,
                                wingExtras: {
                                  ...marksheet.wingExtras,
                                  [field]: e.target.value,
                                },
                              })
                            }
                            className="w-full px-2 py-1 text-xs border border-slate-300 rounded bg-white"
                          >
                            {FIVE_PT_GRADES.map((g) => (
                              <option key={g} value={g}>
                                {g}
                              </option>
                            ))}
                          </select>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {activeWing === 'senior_secondary' && (
                  <div className="space-y-3 border border-slate-200 rounded-md p-3 bg-slate-50">
                    <div className="text-xs font-semibold text-slate-800">
                      Part B &amp; E: Co-Scholastic &amp; General Studies (8-Point A1–E)
                    </div>
                    <div className="grid grid-cols-2 gap-2.5">
                      {(
                        [
                          ['sewaT1', 'SEWA Term-1'],
                          ['sewaT2', 'SEWA Term-2'],
                          ['hpeT1', 'HPE Term-1'],
                          ['hpeT2', 'HPE Term-2'],
                        ] as const
                      ).map(([field, label]) => (
                        <div key={field}>
                          <label className="block text-[11px] text-slate-600 mb-0.5">{label}</label>
                          <select
                            value={marksheet.wingExtras?.[field] || 'A1'}
                            onChange={(e) =>
                              onChange({
                                ...marksheet,
                                wingExtras: {
                                  ...marksheet.wingExtras,
                                  [field]: e.target.value,
                                },
                              })
                            }
                            className="w-full px-2 py-1 text-xs border border-slate-300 rounded bg-white"
                          >
                            {EIGHT_PT_GRADES.map((g) => (
                              <option key={g} value={g}>
                                {g}
                              </option>
                            ))}
                          </select>
                        </div>
                      ))}
                      <div className="col-span-2">
                        <label className="block text-[11px] text-slate-600 mb-0.5">
                          Part E: General Studies Grade
                        </label>
                        <select
                          value={marksheet.wingExtras?.generalStudiesGrade || 'A1'}
                          onChange={(e) =>
                            onChange({
                              ...marksheet,
                              wingExtras: {
                                ...marksheet.wingExtras,
                                generalStudiesGrade: e.target.value,
                              },
                            })
                          }
                          className="w-full px-2 py-1 text-xs border border-slate-300 rounded bg-white"
                        >
                          {EIGHT_PT_GRADES.map((g) => (
                            <option key={g} value={g}>
                              {g}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </div>
                )}

                {activeWing !== 'middle' && (
                  <div className="grid grid-cols-2 gap-3 border border-slate-200 rounded-md p-3 bg-slate-50">
                    <div>
                      <label className="block text-[11px] font-medium text-slate-700 mb-1">
                        10 Bagless Days (Vacation)
                      </label>
                      <select
                        value={marksheet.wingExtras?.baglessVacation || 'YES'}
                        onChange={(e) =>
                          onChange({
                            ...marksheet,
                            wingExtras: {
                              ...marksheet.wingExtras,
                              baglessVacation: e.target.value as 'YES' | 'NO',
                            },
                          })
                        }
                        className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
                      >
                        <option value="YES">YES</option>
                        <option value="NO">NO</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-700 mb-1">
                        10 Bagless Days (School Days)
                      </label>
                      <select
                        value={marksheet.wingExtras?.baglessSchool || 'YES'}
                        onChange={(e) =>
                          onChange({
                            ...marksheet,
                            wingExtras: {
                              ...marksheet.wingExtras,
                              baglessSchool: e.target.value as 'YES' | 'NO',
                            },
                          })
                        }
                        className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
                      >
                        <option value="YES">YES</option>
                        <option value="NO">NO</option>
                      </select>
                    </div>
                  </div>
                )}

                {/* Discipline (All Wings) */}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Term-1 Discipline
                    </label>
                    <select
                      value={marksheet.coScholastic.term1Discipline}
                      onChange={(e) =>
                        onChange({
                          ...marksheet,
                          coScholastic: {
                            ...marksheet.coScholastic,
                            term1Discipline: e.target.value as CoScholasticGrade,
                          },
                        })
                      }
                      className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-md"
                    >
                      <option value="A">A - Outstanding</option>
                      <option value="B">B - Very Good</option>
                      <option value="C">C - Fair</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Term-2 Discipline
                    </label>
                    <select
                      value={marksheet.coScholastic.term2Discipline}
                      onChange={(e) =>
                        onChange({
                          ...marksheet,
                          coScholastic: {
                            ...marksheet.coScholastic,
                            term2Discipline: e.target.value as CoScholasticGrade,
                          },
                        })
                      }
                      className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-md"
                    >
                      <option value="A">A - Outstanding</option>
                      <option value="B">B - Very Good</option>
                      <option value="C">C - Fair</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Any Outstanding Achievement during the session
                  </label>
                  <textarea
                    rows={3}
                    maxLength={FIELD_LIMITS.MAX_ACHIEVEMENT_LEN}
                    value={marksheet.outstandingAchievement}
                    onChange={(e) =>
                      onChange({ ...marksheet, outstandingAchievement: e.target.value })
                    }
                    placeholder="Outstanding participation in academics & co-curricular activities."
                    className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-md"
                  />
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-medium text-slate-700">
                      Final Result Text
                    </label>
                    <button
                      type="button"
                      onClick={() =>
                        onChange({ ...marksheet, resultText: summary.recommendedResultText })
                      }
                      className="text-[11px] font-medium text-emerald-700 hover:text-emerald-800 flex items-center gap-1"
                    >
                      <Wand2 className="w-3 h-3" />
                      <span>Auto-fill ({summary.recommendedResultText})</span>
                    </button>
                  </div>
                  <div className="grid grid-cols-[1fr_140px] gap-3">
                    <input
                      type="text"
                      maxLength={FIELD_LIMITS.MAX_RESULT_LEN}
                      value={marksheet.resultText}
                      onChange={(e) => onChange({ ...marksheet, resultText: e.target.value })}
                      placeholder={summary.recommendedResultText}
                      className="w-full px-2.5 py-1.5 text-xs border border-slate-300 rounded-md"
                    />
                    <input
                      type="text"
                      value={marksheet.issueDate}
                      onChange={(e) => onChange({ ...marksheet, issueDate: e.target.value })}
                      placeholder="30.03.2026"
                      className="w-full px-2.5 py-1.5 text-xs font-mono-tabular border border-slate-300 rounded-md"
                    />
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'attendance' && (
              <div className="space-y-4">
                <div className="bg-slate-50 border border-slate-200 rounded px-3 py-2 flex items-center justify-between text-xs">
                  <span className="text-slate-600">Combined Annual Attendance</span>
                  <span className="font-mono-tabular font-bold text-slate-900">
                    {summary.overallAttendancePct.toFixed(1)}%
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Term I Working Days
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={366}
                      value={marksheet.attendance.term1WorkingDays}
                      onChange={(e) =>
                        onChange({
                          ...marksheet,
                          attendance: {
                            ...marksheet.attendance,
                            term1WorkingDays: clampNum(Number(e.target.value), 0, 366),
                          },
                        })
                      }
                      className="w-full px-2.5 py-1.5 text-xs font-mono-tabular border border-slate-300 rounded-md"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Term I Days Attended ({summary.term1AttendancePct.toFixed(2)}%)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={marksheet.attendance.term1WorkingDays || 366}
                      value={marksheet.attendance.term1Attended}
                      onChange={(e) =>
                        onChange({
                          ...marksheet,
                          attendance: {
                            ...marksheet.attendance,
                            term1Attended: clampNum(
                              Number(e.target.value),
                              0,
                              marksheet.attendance.term1WorkingDays || 366
                            ),
                          },
                        })
                      }
                      className="w-full px-2.5 py-1.5 text-xs font-mono-tabular border border-slate-300 rounded-md"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Term II Working Days
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={366}
                      value={marksheet.attendance.term2WorkingDays}
                      onChange={(e) =>
                        onChange({
                          ...marksheet,
                          attendance: {
                            ...marksheet.attendance,
                            term2WorkingDays: clampNum(Number(e.target.value), 0, 366),
                          },
                        })
                      }
                      className="w-full px-2.5 py-1.5 text-xs font-mono-tabular border border-slate-300 rounded-md"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-700 mb-1">
                      Term II Days Attended ({summary.term2AttendancePct.toFixed(2)}%)
                    </label>
                    <input
                      type="number"
                      min={0}
                      max={marksheet.attendance.term2WorkingDays || 366}
                      value={marksheet.attendance.term2Attended}
                      onChange={(e) =>
                        onChange({
                          ...marksheet,
                          attendance: {
                            ...marksheet.attendance,
                            term2Attended: clampNum(
                              Number(e.target.value),
                              0,
                              marksheet.attendance.term2WorkingDays || 366
                            ),
                          },
                        })
                      }
                      className="w-full px-2.5 py-1.5 text-xs font-mono-tabular border border-slate-300 rounded-md"
                    />
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-200 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-slate-700">
                      Class Teacher Signature
                    </span>
                    <div className="flex items-center gap-2">
                      <label className="px-2.5 py-1 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded hover:bg-slate-50 cursor-pointer">
                        Upload
                        <input
                          type="file"
                          accept="image/*"
                          onChange={(e) => handleUploadImage(e, 'teacherSignatureUrl')}
                          className="hidden"
                        />
                      </label>
                      {marksheet.teacherSignatureUrl && (
                        <button
                          type="button"
                          onClick={() => onChange({ ...marksheet, teacherSignatureUrl: '' })}
                          className="text-xs text-red-600"
                        >
                          Clear
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-medium text-slate-700">Principal Signature</span>
                    <div className="flex items-center gap-2">
                      <label className="px-2.5 py-1 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded hover:bg-slate-50 cursor-pointer">
                        Upload
                        <input
                          type="file"
                          accept="image/*"
                          onChange={(e) => handleUploadImage(e, 'principalSignatureUrl')}
                          className="hidden"
                        />
                      </label>
                      {marksheet.principalSignatureUrl && (
                        <button
                          type="button"
                          onClick={() => onChange({ ...marksheet, principalSignatureUrl: '' })}
                          className="text-xs text-red-600"
                        >
                          Clear
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </fieldset>
        </div>

        {/* Right Live A4 Preview Stage */}
        <div className="print-only-container bg-slate-200/70 border border-slate-300 rounded-lg p-4 overflow-x-auto">
          <div className="no-print flex items-center justify-between mb-3">
            <span className="text-xs font-medium text-slate-700">
              Live A4 Print Preview ({getWingLabel(activeWing)})
            </span>
            <div className="flex items-center gap-2 text-xs">
              <span className="text-slate-600">Zoom:</span>
              {[0.65, 0.78, 0.9, 1].map((z) => (
                <button
                  key={z}
                  type="button"
                  onClick={() => setPreviewScale(z)}
                  className={`px-2 py-0.5 rounded font-mono-tabular ${
                    previewScale === z
                      ? 'bg-slate-900 text-white'
                      : 'bg-white text-slate-700 border border-slate-300'
                  }`}
                >
                  {Math.round(z * 100)}%
                </button>
              ))}
            </div>
          </div>

          <div
            className="mx-auto print-only-container"
            style={{
              width: `${794 * previewScale}px`,
              height: `${1123 * previewScale}px`,
            }}
          >
            <div
              className="origin-top-left shadow-md print-only-container"
              style={{
                transform: `scale(${previewScale})`,
                width: '794px',
              }}
            >
              <PrintableMarksheet
                marksheet={marksheet}
                schoolSettings={schoolSettings}
                sheetRef={sheetRef}
              />
            </div>
          </div>
        </div>
      </div>

      {typeof document !== 'undefined' &&
        createPortal(
          <div className="a4-print-portal" aria-hidden="true">
            <div
              className="a4-print-portal-inner"
              style={{ transform: `scale(${printScale})` }}
            >
              <PrintableMarksheet
                marksheet={marksheet}
                schoolSettings={schoolSettings}
              />
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
