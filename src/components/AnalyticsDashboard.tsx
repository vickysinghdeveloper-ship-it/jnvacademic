import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  BarChart3,
  Download,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import {
  AcademicWing,
  ComputedMarksheetSummary,
  ComputedScholasticRow,
  MarksheetRecord,
  UserRole,
} from '../types/marksheet';
import {
  CLASS_OPTIONS,
  HOUSE_OPTIONS,
  SECTION_OPTIONS,
  computeGrade,
  computeMarksheetSummary,
  getWingForClass,
  getWingLabel,
} from '../utils/calculations';

interface AnalyticsDashboardProps {
  marksheets: MarksheetRecord[];
  userRole: UserRole;
  assignedClass?: string;
  assignedSection?: string;
  selectedWing?: 'ALL' | AcademicWing;
  onSelectWing?: (wing: 'ALL' | AcademicWing) => void;
  onCreateNew: () => void;
  onOpenMarksheet: (record: MarksheetRecord) => void;
}

type AnalyticsTab =
  | 'overview'
  | 'ranking'
  | 'subjectwise'
  | 'glance'
  | 'nvsformats'
  | 'classwise'
  | 'housewise'
  | 'genderwise';

type ExamScope =
  | 'overall'
  | 'term1'
  | 'term2'
  | 'pwt1'
  | 'pwt2'
  | 'halfYearly'
  | 'pwt3'
  | 'pwt4'
  | 'yearly';

const GRADE_ORDER = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2', 'D', 'E'] as const;

const EXAM_SCOPES: { id: ExamScope; label: string }[] = [
  { id: 'overall', label: 'Overall Weighted (40%+60%)' },
  { id: 'term1', label: 'Term-1 Total (100)' },
  { id: 'term2', label: 'Term-2 Total (100)' },
  { id: 'pwt1', label: 'PWT-1 / UT-1 (Out of 100%)' },
  { id: 'pwt2', label: 'PWT-2 / UT-2 (Out of 100%)' },
  { id: 'halfYearly', label: 'Half Yearly Exam (%)' },
  { id: 'pwt3', label: 'PWT-3 / UT-3 (Out of 100%)' },
  { id: 'pwt4', label: 'PWT-4 / UT-4 (Out of 100%)' },
  { id: 'yearly', label: 'Yearly / Annual Exam (%)' },
];

function normalizeHouseLabel(raw: string): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return 'Unassigned';
  const upper = trimmed.toUpperCase();
  if (upper === 'ARAWALI' || upper === 'ARAVALI') return 'Aravali';
  if (upper === 'NILGIRI') return 'Nilgiri';
  if (upper === 'SHIWALIK' || upper === 'SHIVALIK') return 'Shiwalik';
  if (upper === 'UDAIGIRI') return 'Udaigiri';
  return trimmed.charAt(0).toUpperCase() + trimmed.slice(1).toLowerCase();
}

function classSortIndex(cls: string): number {
  const idx = CLASS_OPTIONS.indexOf(cls as (typeof CLASS_OPTIONS)[number]);
  return idx >= 0 ? idx : 999;
}

function extractExamSubjectScore(
  row: ComputedScholasticRow,
  scope: ExamScope
): number {
  switch (scope) {
    case 'overall':
      return row.overallMarks;
    case 'term1':
      return row.t1Total;
    case 'term2':
      return row.t2Total;
    case 'pwt1':
      return Math.round((row.t1Pwt1 / 40) * 100);
    case 'pwt2':
      return Math.round((row.t1Pwt2 / 40) * 100);
    case 'halfYearly':
      return Math.round((row.t1HalfYearly80 / Math.max(1, row.maxTheory)) * 100);
    case 'pwt3':
      return Math.round((row.t2Pwt3 / 40) * 100);
    case 'pwt4':
      return Math.round((row.t2Pwt4 / 40) * 100);
    case 'yearly':
      return Math.round((row.t2Yearly80 / Math.max(1, row.maxTheory)) * 100);
  }
}

function computeExamPercentage(
  record: MarksheetRecord,
  summary: ComputedMarksheetSummary,
  scope: ExamScope
): number {
  if (scope === 'overall') return summary.overallPercentage;
  const counted = summary.scholasticRows.filter((r) =>
    summary.wing === 'middle'
      ? r.subjectType !== 'fourth_lang'
      : summary.wing === 'senior_secondary'
      ? r.subjectType !== 'additional'
      : true
  );
  if (counted.length === 0) return 0;
  const sum = counted.reduce((acc, r) => acc + extractExamSubjectScore(r, scope), 0);
  return Number((sum / counted.length).toFixed(2));
}

function downloadCsv(headers: string[], rows: (string | number)[][], filename: string) {
  const esc = (v: unknown) => {
    const s = String(v ?? '');
    return s.includes(',') || s.includes('"') || s.includes('\n')
      ? `"${s.replace(/"/g, '""')}"`
      : s;
  };
  const content = [headers, ...rows].map((r) => r.map(esc).join(',')).join('\n');
  const blob = new Blob([content], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export const AnalyticsDashboard: React.FC<AnalyticsDashboardProps> = ({
  marksheets,
  userRole,
  assignedClass = '',
  assignedSection = 'ALL',
  selectedWing: propWing,
  onSelectWing,
  onCreateNew,
  onOpenMarksheet,
}) => {
  const [activeTab, setActiveTab] = useState<AnalyticsTab>('overview');
  const [localWing, setLocalWing] = useState<'ALL' | AcademicWing>('ALL');
  const activeWingFilter = propWing ?? localWing;
  const setWingFilter = (w: 'ALL' | AcademicWing) => {
    setLocalWing(w);
    onSelectWing?.(w);
  };

  const [examScope, setExamScope] = useState<ExamScope>('overall');
  const [selectedSession, setSelectedSession] = useState('ALL');
  const [selectedClass, setSelectedClass] = useState('ALL');
  const [selectedSection, setSelectedSection] = useState('ALL');
  const [selectedHouse, setSelectedHouse] = useState('ALL');
  const [selectedGender, setSelectedGender] = useState<'ALL' | 'Male' | 'Female'>('ALL');
  const [selectedSubject, setSelectedSubject] = useState<string>('');
  const [hoveredSession, setHoveredSession] = useState<string | null>(null);

  const classes = useMemo(() => {
    const filteredByWing =
      activeWingFilter === 'ALL'
        ? marksheets
        : marksheets.filter((m) => (m.wing ?? getWingForClass(m.className)) === activeWingFilter);
    return Array.from(new Set(filteredByWing.map((m) => m.className))).sort(
      (a, b) => classSortIndex(a) - classSortIndex(b) || a.localeCompare(b)
    );
  }, [marksheets, activeWingFilter]);

  const sessions = useMemo(
    () => Array.from(new Set(marksheets.map((m) => m.academicSession))).sort(),
    [marksheets]
  );

  const houses = useMemo(() => {
    const set = new Set<string>(HOUSE_OPTIONS);
    marksheets.forEach((m) => {
      if (m.houseName) set.add(normalizeHouseLabel(m.houseName));
    });
    return Array.from(set);
  }, [marksheets]);

  const filtered = useMemo(() => {
    return marksheets.filter((m) => {
      const mWing = m.wing ?? getWingForClass(m.className);
      if (userRole === 'admin' && activeWingFilter !== 'ALL' && mWing !== activeWingFilter)
        return false;
      if (selectedSession !== 'ALL' && m.academicSession !== selectedSession) return false;
      if (selectedClass !== 'ALL' && m.className !== selectedClass) return false;
      if (selectedSection !== 'ALL' && m.section !== selectedSection) return false;
      if (selectedHouse !== 'ALL' && normalizeHouseLabel(m.houseName) !== selectedHouse)
        return false;
      if (selectedGender !== 'ALL' && (m.gender || '') !== selectedGender) return false;
      return true;
    });
  }, [
    marksheets,
    userRole,
    activeWingFilter,
    selectedSession,
    selectedClass,
    selectedSection,
    selectedHouse,
    selectedGender,
  ]);

  const enrichedList = useMemo(() => {
    return filtered.map((m) => {
      const wing = m.wing ?? getWingForClass(m.className);
      const summary = computeMarksheetSummary({ ...m, wing });
      const examPct = computeExamPercentage(m, summary, examScope);
      const examGrade = examScope === 'overall' ? summary.overallGrade : computeGrade(examPct);
      return {
        record: m,
        wing,
        summary,
        examPct,
        examGrade,
        avgAtt: summary.overallAttendancePct,
      };
    });
  }, [filtered, examScope]);

  // Tied-rank list
  const rankedStudents = useMemo(() => {
    const sorted = [...enrichedList].sort((a, b) => {
      if (b.examPct !== a.examPct) return b.examPct - a.examPct;
      return b.summary.obtainedMarks - a.summary.obtainedMarks;
    });
    let lastScore = -1;
    let lastRank = 0;
    return sorted.map((item, idx) => {
      const rank = item.examPct === lastScore ? lastRank : idx + 1;
      lastScore = item.examPct;
      lastRank = rank;
      return { ...item, rank };
    });
  }, [enrichedList]);

  // All subjects across filtered cohort
  const availableSubjects = useMemo(() => {
    const set = new Set<string>();
    enrichedList.forEach(({ summary }) => {
      summary.scholasticRows.forEach((r) => set.add(r.name));
    });
    return Array.from(set);
  }, [enrichedList]);

  const effectiveSubject =
    selectedSubject && availableSubjects.includes(selectedSubject)
      ? selectedSubject
      : availableSubjects[0] || '';

  // Subject-wise ranking
  const subjectRanking = useMemo(() => {
    if (!effectiveSubject) return null;
    const rows = enrichedList
      .map((item) => {
        const subRow = item.summary.scholasticRows.find((r) => r.name === effectiveSubject);
        if (!subRow) return null;
        const examScore = extractExamSubjectScore(subRow, examScope);
        return {
          ...item,
          subRow,
          examScore,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null)
      .sort((a, b) => b.examScore - a.examScore);

    if (rows.length === 0) return null;
    let lastScore = -1;
    let lastRank = 0;
    const ranked = rows.map((r, i) => {
      const rank = r.examScore === lastScore ? lastRank : i + 1;
      lastScore = r.examScore;
      lastRank = rank;
      return { ...r, subjectRank: rank };
    });

    const passed = ranked.filter((r) =>
      examScope === 'overall' ? r.subRow.passedSubject : r.examScore >= 33
    ).length;
    const mean = ranked.reduce((acc, r) => acc + r.examScore, 0) / ranked.length;
    const highest = ranked[0]?.examScore ?? 0;

    return {
      subjectName: effectiveSubject,
      appeared: ranked.length,
      passed,
      passPct: (passed / ranked.length) * 100,
      mean,
      highest,
      ranked,
    };
  }, [enrichedList, effectiveSubject, examScope]);

  // Core overview analytics
  const analytics = useMemo(() => {
    if (enrichedList.length === 0) return null;

    let totalPct = 0;
    let distinctionCount = 0;
    let passCount = 0;
    let totalAttPct = 0;
    const gradeCounts: Record<string, number> = Object.fromEntries(GRADE_ORDER.map((g) => [g, 0]));
    const subjectMap = new Map<
      string,
      { t1Sum: number; t2Sum: number; overallSum: number; passedCount: number; count: number; maxScore: number }
    >();
    const houseMap = new Map<string, { pctSum: number; count: number }>();

    enrichedList.forEach(({ record: m, summary, examPct, examGrade, avgAtt }) => {
      totalPct += examPct;
      if (examGrade === 'A1' || examGrade === 'A2') distinctionCount += 1;
      if (examScope === 'overall' ? summary.isPass : examPct >= 33) passCount += 1;
      gradeCounts[examGrade] = (gradeCounts[examGrade] || 0) + 1;
      totalAttPct += avgAtt;

      summary.scholasticRows.forEach((r) => {
        const sc = extractExamSubjectScore(r, examScope);
        const prev = subjectMap.get(r.name) || {
          t1Sum: 0,
          t2Sum: 0,
          overallSum: 0,
          passedCount: 0,
          count: 0,
          maxScore: 0,
        };
        subjectMap.set(r.name, {
          t1Sum: prev.t1Sum + r.t1Total,
          t2Sum: prev.t2Sum + r.t2Total,
          overallSum: prev.overallSum + sc,
          passedCount: prev.passedCount + (r.passedSubject ? 1 : 0),
          count: prev.count + 1,
          maxScore: Math.max(prev.maxScore, sc),
        });
      });

      const houseKey = normalizeHouseLabel(m.houseName);
      const hPrev = houseMap.get(houseKey) || { pctSum: 0, count: 0 };
      houseMap.set(houseKey, {
        pctSum: hPrev.pctSum + examPct,
        count: hPrev.count + 1,
      });
    });

    const subjectStats = Array.from(subjectMap.entries())
      .map(([name, v]) => {
        const t1Avg = v.t1Sum / v.count;
        const t2Avg = v.t2Sum / v.count;
        const overallAvg = v.overallSum / v.count;
        return {
          name,
          t1Avg,
          t2Avg,
          overallAvg,
          delta: t2Avg - t1Avg,
          passPct: (v.passedCount / v.count) * 100,
          highest: v.maxScore,
          count: v.count,
        };
      })
      .sort((a, b) => b.overallAvg - a.overallAvg);

    const houseStats = Array.from(houseMap.entries())
      .map(([house, v]) => ({
        house,
        avgPct: v.pctSum / v.count,
        count: v.count,
      }))
      .sort((a, b) => b.avgPct - a.avgPct);

    const topPerformers = rankedStudents.slice(0, 5);
    const reTestList = enrichedList.filter((e) => !e.summary.isPass);
    const needsSupport = (reTestList.length > 0
      ? reTestList
      : enrichedList.filter((e) => e.examPct < 60 || e.avgAtt < 75)
    )
      .sort((a, b) => a.examPct - b.examPct)
      .slice(0, 5);

    return {
      count: enrichedList.length,
      meanPct: totalPct / enrichedList.length,
      distinctionPct: (distinctionCount / enrichedList.length) * 100,
      passPct: (passCount / enrichedList.length) * 100,
      passCount,
      reTestCount: reTestList.length,
      meanAttendance: totalAttPct / enrichedList.length,
      gradeCounts,
      subjectStats,
      houseStats,
      topPerformers,
      needsSupport,
    };
  }, [enrichedList, examScope, rankedStudents]);

  // 3-Wing summary cards for Principal Overview
  const wingComparison = useMemo(() => {
    const wings: AcademicWing[] = ['middle', 'secondary', 'senior_secondary'];
    return wings.map((w) => {
      const items = marksheets
        .filter((m) => (m.wing ?? getWingForClass(m.className)) === w)
        .filter((m) => selectedSession === 'ALL' || m.academicSession === selectedSession);
      if (items.length === 0) {
        return { wing: w, count: 0, meanPct: 0, passPct: 0, topper: null as MarksheetRecord | null, topPct: 0 };
      }
      let sum = 0;
      let passes = 0;
      let topper: MarksheetRecord | null = null;
      let topPct = -1;
      items.forEach((m) => {
        const s = computeMarksheetSummary({ ...m, wing: w });
        sum += s.overallPercentage;
        if (s.isPass) passes += 1;
        if (s.overallPercentage > topPct) {
          topPct = s.overallPercentage;
          topper = m;
        }
      });
      return {
        wing: w,
        count: items.length,
        meanPct: sum / items.length,
        passPct: (passes / items.length) * 100,
        topper,
        topPct,
      };
    });
  }, [marksheets, selectedSession]);

  // NVS Format I, II & III Computations
  const nvsFormats = useMemo(() => {
    const buildBucketRow = (label: string, items: typeof enrichedList) => {
      const appeared = items.length;
      if (appeared === 0) {
        return {
          label,
          appeared: 0,
          passed: 0,
          passPct: 0,
          above90: 0,
          b75_89: 0,
          b60_74: 0,
          b45_59: 0,
          b33_44: 0,
          below33: 0,
          meanPct: 0,
        };
      }
      let passed = 0;
      let above90 = 0;
      let b75_89 = 0;
      let b60_74 = 0;
      let b45_59 = 0;
      let b33_44 = 0;
      let below33 = 0;
      let sum = 0;
      items.forEach((item) => {
        const pct = item.examPct;
        sum += pct;
        if (examScope === 'overall' ? item.summary.isPass : pct >= 33) passed += 1;
        if (pct >= 90) above90 += 1;
        else if (pct >= 75) b75_89 += 1;
        else if (pct >= 60) b60_74 += 1;
        else if (pct >= 45) b45_59 += 1;
        else if (pct >= 33) b33_44 += 1;
        else below33 += 1;
      });
      return {
        label,
        appeared,
        passed,
        passPct: (passed / appeared) * 100,
        above90,
        b75_89,
        b60_74,
        b45_59,
        b33_44,
        below33,
        meanPct: sum / appeared,
      };
    };

    const format1Rows = [
      buildBucketRow('GEN', enrichedList.filter((i) => i.record.category === 'GEN')),
      buildBucketRow('OBC', enrichedList.filter((i) => i.record.category === 'OBC')),
      buildBucketRow('SC', enrichedList.filter((i) => i.record.category === 'SC')),
      buildBucketRow('ST', enrichedList.filter((i) => i.record.category === 'ST')),
      buildBucketRow('Boys', enrichedList.filter((i) => i.record.gender === 'Male')),
      buildBucketRow('Girls', enrichedList.filter((i) => i.record.gender === 'Female')),
      buildBucketRow('Rural', enrichedList.filter((i) => i.record.area === 'RURAL')),
      buildBucketRow('Urban', enrichedList.filter((i) => i.record.area === 'URBAN')),
      buildBucketRow('TOTAL COHORT', enrichedList),
    ];

    const calcRate = (items: { passed: boolean }[]) => {
      if (items.length === 0) return '—';
      const p = items.filter((x) => x.passed).length;
      return `${p}/${items.length} (${((p / items.length) * 100).toFixed(0)}%)`;
    };

    const format2Rows = availableSubjects.map((subj) => {
      const subItems = enrichedList
        .map((item) => {
          const r = item.summary.scholasticRows.find((sr) => sr.name === subj);
          if (!r) return null;
          const sc = extractExamSubjectScore(r, examScope);
          const passed = examScope === 'overall' ? r.passedSubject : sc >= 33;
          return { item, r, sc, passed };
        })
        .filter((x): x is NonNullable<typeof x> => x !== null);

      return {
        subject: subj,
        total: calcRate(subItems),
        boys: calcRate(subItems.filter((x) => x.item.record.gender === 'Male')),
        girls: calcRate(subItems.filter((x) => x.item.record.gender === 'Female')),
        rural: calcRate(subItems.filter((x) => x.item.record.area === 'RURAL')),
        urban: calcRate(subItems.filter((x) => x.item.record.area === 'URBAN')),
        gen: calcRate(subItems.filter((x) => x.item.record.category === 'GEN')),
        obc: calcRate(subItems.filter((x) => x.item.record.category === 'OBC')),
        sc: calcRate(subItems.filter((x) => x.item.record.category === 'SC')),
        st: calcRate(subItems.filter((x) => x.item.record.category === 'ST')),
      };
    });

    const format3Rows = availableSubjects.map((subj) => {
      const gradeMap: Record<string, number> = Object.fromEntries(GRADE_ORDER.map((g) => [g, 0]));
      let appeared = 0;
      let passed = 0;
      let sum = 0;
      let highest = 0;
      enrichedList.forEach((item) => {
        const r = item.summary.scholasticRows.find((sr) => sr.name === subj);
        if (!r) return;
        appeared += 1;
        const sc = extractExamSubjectScore(r, examScope);
        sum += sc;
        if (sc > highest) highest = sc;
        if (examScope === 'overall' ? r.passedSubject : sc >= 33) passed += 1;
        const g = examScope === 'overall' ? r.overallGrade : computeGrade(sc);
        gradeMap[g] = (gradeMap[g] || 0) + 1;
      });
      return {
        subject: subj,
        appeared,
        passed,
        passPct: appeared > 0 ? (passed / appeared) * 100 : 0,
        gradeMap,
        mean: appeared > 0 ? sum / appeared : 0,
        highest,
      };
    });

    return { format1Rows, format2Rows, format3Rows };
  }, [enrichedList, availableSubjects, examScope]);

  // Class-wise breakdown
  const classBreakdown = useMemo(() => {
    const map = new Map<
      string,
      {
        count: number;
        boys: number;
        girls: number;
        t1Sum: number;
        t2Sum: number;
        overallSum: number;
        distinctions: number;
        passes: number;
        attSum: number;
        topRecord: MarksheetRecord | null;
        topPct: number;
      }
    >();

    enrichedList.forEach(({ record: m, summary: s, examPct, avgAtt }) => {
      const subCount = Math.max(1, s.scholasticRows.length);
      const t1Pct = (s.scholasticTotals.t1Total / (subCount * 100)) * 100;
      const t2Pct = (s.scholasticTotals.t2Total / (subCount * 100)) * 100;

      const cur = map.get(m.className) || {
        count: 0,
        boys: 0,
        girls: 0,
        t1Sum: 0,
        t2Sum: 0,
        overallSum: 0,
        distinctions: 0,
        passes: 0,
        attSum: 0,
        topRecord: null,
        topPct: -1,
      };

      cur.count += 1;
      if (m.gender === 'Male') cur.boys += 1;
      if (m.gender === 'Female') cur.girls += 1;
      cur.t1Sum += t1Pct;
      cur.t2Sum += t2Pct;
      cur.overallSum += examPct;
      if (s.overallGrade === 'A1' || s.overallGrade === 'A2') cur.distinctions += 1;
      if (s.isPass) cur.passes += 1;
      cur.attSum += avgAtt;
      if (examPct > cur.topPct) {
        cur.topPct = examPct;
        cur.topRecord = m;
      }
      map.set(m.className, cur);
    });

    return Array.from(map.entries())
      .sort((a, b) => classSortIndex(a[0]) - classSortIndex(b[0]) || a[0].localeCompare(b[0]))
      .map(([className, v]) => ({
        className,
        count: v.count,
        boys: v.boys,
        girls: v.girls,
        t1Mean: v.t1Sum / v.count,
        t2Mean: v.t2Sum / v.count,
        overallMean: v.overallSum / v.count,
        distinctionPct: (v.distinctions / v.count) * 100,
        passPct: (v.passes / v.count) * 100,
        attMean: v.attSum / v.count,
        topRecord: v.topRecord,
        topPct: v.topPct,
      }));
  }, [enrichedList]);

  // House-wise breakdown
  const houseBreakdown = useMemo(() => {
    const map = new Map<
      string,
      {
        count: number;
        boys: number;
        girls: number;
        t1Sum: number;
        t2Sum: number;
        overallSum: number;
        distinctions: number;
        passes: number;
        attSum: number;
        topRecord: MarksheetRecord | null;
        topPct: number;
      }
    >();

    enrichedList.forEach(({ record: m, summary: s, examPct, avgAtt }) => {
      const h = normalizeHouseLabel(m.houseName);
      const subCount = Math.max(1, s.scholasticRows.length);
      const t1Pct = (s.scholasticTotals.t1Total / (subCount * 100)) * 100;
      const t2Pct = (s.scholasticTotals.t2Total / (subCount * 100)) * 100;

      const cur = map.get(h) || {
        count: 0,
        boys: 0,
        girls: 0,
        t1Sum: 0,
        t2Sum: 0,
        overallSum: 0,
        distinctions: 0,
        passes: 0,
        attSum: 0,
        topRecord: null,
        topPct: -1,
      };

      cur.count += 1;
      if (m.gender === 'Male') cur.boys += 1;
      if (m.gender === 'Female') cur.girls += 1;
      cur.t1Sum += t1Pct;
      cur.t2Sum += t2Pct;
      cur.overallSum += examPct;
      if (s.overallGrade === 'A1' || s.overallGrade === 'A2') cur.distinctions += 1;
      if (s.isPass) cur.passes += 1;
      cur.attSum += avgAtt;
      if (examPct > cur.topPct) {
        cur.topPct = examPct;
        cur.topRecord = m;
      }
      map.set(h, cur);
    });

    return Array.from(map.entries())
      .map(([house, v]) => ({
        house,
        count: v.count,
        boys: v.boys,
        girls: v.girls,
        t1Mean: v.t1Sum / v.count,
        t2Mean: v.t2Sum / v.count,
        overallMean: v.overallSum / v.count,
        distinctionPct: (v.distinctions / v.count) * 100,
        passPct: (v.passes / v.count) * 100,
        attMean: v.attSum / v.count,
        topRecord: v.topRecord,
        topPct: v.topPct,
      }))
      .sort((a, b) => b.overallMean - a.overallMean);
  }, [enrichedList]);

  // Girls & Boys-wise breakdown
  const genderBreakdown = useMemo(() => {
    const buildGroup = (label: string, items: typeof enrichedList) => {
      if (items.length === 0) {
        return {
          label,
          count: 0,
          t1Mean: 0,
          t2Mean: 0,
          overallMean: 0,
          distinctionPct: 0,
          passPct: 0,
          attMean: 0,
          gradeCounts: Object.fromEntries(GRADE_ORDER.map((g) => [g, 0])) as Record<string, number>,
        };
      }
      let t1Sum = 0;
      let t2Sum = 0;
      let overallSum = 0;
      let distinctions = 0;
      let passes = 0;
      let attSum = 0;
      const gradeCounts: Record<string, number> = Object.fromEntries(
        GRADE_ORDER.map((g) => [g, 0])
      );

      items.forEach(({ summary: s, examPct, examGrade, avgAtt }) => {
        const subCount = Math.max(1, s.scholasticRows.length);
        t1Sum += (s.scholasticTotals.t1Total / (subCount * 100)) * 100;
        t2Sum += (s.scholasticTotals.t2Total / (subCount * 100)) * 100;
        overallSum += examPct;
        if (examGrade === 'A1' || examGrade === 'A2') distinctions += 1;
        if (s.isPass) passes += 1;
        attSum += avgAtt;
        gradeCounts[examGrade] = (gradeCounts[examGrade] || 0) + 1;
      });

      return {
        label,
        count: items.length,
        t1Mean: t1Sum / items.length,
        t2Mean: t2Sum / items.length,
        overallMean: overallSum / items.length,
        distinctionPct: (distinctions / items.length) * 100,
        passPct: (passes / items.length) * 100,
        attMean: attSum / items.length,
        gradeCounts,
      };
    };

    const boysList = enrichedList.filter((m) => m.record.gender === 'Male');
    const girlsList = enrichedList.filter((m) => m.record.gender === 'Female');
    const unspecifiedCount = enrichedList.filter((m) => !m.record.gender).length;

    const subjectGenderMap = new Map<
      string,
      { boySum: number; boyCount: number; girlSum: number; girlCount: number }
    >();

    enrichedList.forEach(({ record: m, summary: s }) => {
      if (m.gender !== 'Male' && m.gender !== 'Female') return;
      s.scholasticRows.forEach((r) => {
        const sc = extractExamSubjectScore(r, examScope);
        const cur = subjectGenderMap.get(r.name) || {
          boySum: 0,
          boyCount: 0,
          girlSum: 0,
          girlCount: 0,
        };
        if (m.gender === 'Male') {
          cur.boySum += sc;
          cur.boyCount += 1;
        } else {
          cur.girlSum += sc;
          cur.girlCount += 1;
        }
        subjectGenderMap.set(r.name, cur);
      });
    });

    const subjectComparison = Array.from(subjectGenderMap.entries())
      .map(([subject, v]) => ({
        subject,
        girlMean: v.girlCount > 0 ? v.girlSum / v.girlCount : null,
        boyMean: v.boyCount > 0 ? v.boySum / v.boyCount : null,
        girlCount: v.girlCount,
        boyCount: v.boyCount,
      }))
      .sort((a, b) => a.subject.localeCompare(b.subject));

    const classGenderMap = new Map<
      string,
      { boySum: number; boyCount: number; girlSum: number; girlCount: number }
    >();
    enrichedList.forEach(({ record: m, examPct }) => {
      if (m.gender !== 'Male' && m.gender !== 'Female') return;
      const cur = classGenderMap.get(m.className) || {
        boySum: 0,
        boyCount: 0,
        girlSum: 0,
        girlCount: 0,
      };
      if (m.gender === 'Male') {
        cur.boySum += examPct;
        cur.boyCount += 1;
      } else {
        cur.girlSum += examPct;
        cur.girlCount += 1;
      }
      classGenderMap.set(m.className, cur);
    });

    const classGenderRows = Array.from(classGenderMap.entries())
      .sort((a, b) => classSortIndex(a[0]) - classSortIndex(b[0]) || a[0].localeCompare(b[0]))
      .map(([className, v]) => ({
        className,
        girlMean: v.girlCount > 0 ? v.girlSum / v.girlCount : null,
        boyMean: v.boyCount > 0 ? v.boySum / v.boyCount : null,
        girlCount: v.girlCount,
        boyCount: v.boyCount,
      }));

    return {
      boys: buildGroup('Boys', boysList),
      girls: buildGroup('Girls', girlsList),
      unspecifiedCount,
      subjectComparison,
      classGenderRows,
    };
  }, [enrichedList, examScope]);

  // Historical session trend
  const sessionTrends = useMemo(() => {
    const map = new Map<string, { t1Sum: number; t2Sum: number; overallSum: number; count: number }>();
    marksheets
      .filter((m) => {
        const mWing = m.wing ?? getWingForClass(m.className);
        if (userRole === 'admin' && activeWingFilter !== 'ALL' && mWing !== activeWingFilter)
          return false;
        if (selectedClass !== 'ALL' && m.className !== selectedClass) return false;
        if (selectedSection !== 'ALL' && m.section !== selectedSection) return false;
        if (selectedHouse !== 'ALL' && normalizeHouseLabel(m.houseName) !== selectedHouse)
          return false;
        if (selectedGender !== 'ALL' && (m.gender || '') !== selectedGender) return false;
        return true;
      })
      .forEach((m) => {
        const s = computeMarksheetSummary(m);
        const subCount = Math.max(1, s.scholasticRows.length);
        const t1Pct = (s.scholasticTotals.t1Total / (subCount * 100)) * 100;
        const t2Pct = (s.scholasticTotals.t2Total / (subCount * 100)) * 100;
        const prev = map.get(m.academicSession) || { t1Sum: 0, t2Sum: 0, overallSum: 0, count: 0 };
        map.set(m.academicSession, {
          t1Sum: prev.t1Sum + t1Pct,
          t2Sum: prev.t2Sum + t2Pct,
          overallSum: prev.overallSum + s.overallPercentage,
          count: prev.count + 1,
        });
      });

    return Array.from(map.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([session, v]) => ({
        session,
        t1Avg: v.t1Sum / v.count,
        t2Avg: v.t2Sum / v.count,
        overallAvg: v.overallSum / v.count,
        count: v.count,
      }));
  }, [marksheets, userRole, activeWingFilter, selectedClass, selectedSection, selectedHouse, selectedGender]);

  if (marksheets.length === 0) {
    return (
      <div className="bg-white border border-slate-200 rounded-lg p-12 text-center">
        <BarChart3 className="w-9 h-9 text-slate-400 mx-auto mb-3" />
        <h2 className="text-base font-bold text-slate-900">
          NVS Analysis &amp; Ranking Portal Ready
        </h2>
        <p className="mt-1.5 text-xs text-slate-600 max-w-md mx-auto leading-relaxed">
          Once teachers save or bulk-import student marksheets, this portal automatically generates
          subject-wise rankings, class-wise standings, Marks at a Glance, Re-Test alerts, and NVS
          Formats I, II &amp; III.
        </p>
        <button
          type="button"
          onClick={onCreateNew}
          className="mt-5 px-4 py-2 text-xs font-semibold text-white bg-slate-900 rounded-md hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
        >
          Create First Marksheet
        </button>
      </div>
    );
  }

  const maxGradeCount = analytics
    ? Math.max(1, ...Object.values(analytics.gradeCounts))
    : 1;

  return (
    <div className="space-y-5">
      {/* Filter Controls & Analysis Mode Tabs */}
      <div className="bg-white border border-slate-200 rounded-lg px-4 py-3 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-slate-900">
              {userRole === 'admin'
                ? 'Central Principal NVS Analysis & Standings Portal'
                : `Class ${assignedClass || 'Allotted'} Result Analysis & Rankings`}
            </h2>
            <p className="text-xs text-slate-500">
              Overall ranking, subject-wise standings, Marks at a Glance, and NVS Result Analysis Formats I–III
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {userRole === 'admin' && (
              <select
                value={activeWingFilter}
                onChange={(e) => {
                  setWingFilter(e.target.value as 'ALL' | AcademicWing);
                  setSelectedClass('ALL');
                }}
                className="px-2.5 py-1.5 text-xs font-semibold border border-slate-300 rounded-md bg-slate-50 text-slate-900"
              >
                <option value="ALL">All 3 Wings</option>
                <option value="middle">Wing 1 · VI–VIII</option>
                <option value="secondary">Wing 2 · IX–X</option>
                <option value="senior_secondary">Wing 3 · XI–XII</option>
              </select>
            )}

            <select
              value={examScope}
              onChange={(e) => setExamScope(e.target.value as ExamScope)}
              className="px-2.5 py-1.5 text-xs font-medium border border-emerald-300 rounded-md bg-emerald-50 text-emerald-900"
            >
              {EXAM_SCOPES.map((sc) => (
                <option key={sc.id} value={sc.id}>
                  {sc.label}
                </option>
              ))}
            </select>

            <select
              value={selectedSession}
              onChange={(e) => setSelectedSession(e.target.value)}
              className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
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
                value={selectedClass}
                onChange={(e) => setSelectedClass(e.target.value)}
                className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
              >
                <option value="ALL">All Classes</option>
                {classes.map((c) => (
                  <option key={c} value={c}>
                    Class {c}
                  </option>
                ))}
              </select>
            ) : (
              <div className="px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 border border-slate-200 rounded-md whitespace-nowrap">
                Class {assignedClass || '—'}
                {assignedSection && assignedSection !== 'ALL' ? `-${assignedSection}` : ''}
              </div>
            )}

            {(userRole === 'admin' || !assignedSection || assignedSection === 'ALL') && (
              <select
                value={selectedSection}
                onChange={(e) => setSelectedSection(e.target.value)}
                className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
              >
                <option value="ALL">All Sections</option>
                {SECTION_OPTIONS.map((sec) => (
                  <option key={sec} value={sec}>
                    Sec {sec}
                  </option>
                ))}
              </select>
            )}

            <select
              value={selectedHouse}
              onChange={(e) => setSelectedHouse(e.target.value)}
              className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
            >
              <option value="ALL">All Houses</option>
              {houses.map((h) => (
                <option key={h} value={h}>
                  {h}
                </option>
              ))}
            </select>

            <select
              value={selectedGender}
              onChange={(e) =>
                setSelectedGender(e.target.value as 'ALL' | 'Male' | 'Female')
              }
              className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-md bg-white"
            >
              <option value="ALL">Boys &amp; Girls</option>
              <option value="Female">Girls</option>
              <option value="Male">Boys</option>
            </select>
          </div>
        </div>

        {/* Analytics View Tabs */}
        <div className="flex flex-wrap items-center gap-1 pt-2 border-t border-slate-100">
          {(
            [
              { id: 'overview', label: 'Overall & Wings' },
              { id: 'ranking', label: 'Student Rankings' },
              { id: 'subjectwise', label: 'Subject-wise Ranking' },
              { id: 'glance', label: 'Marks at a Glance & Re-Test' },
              { id: 'nvsformats', label: 'NVS Formats I–III' },
              { id: 'classwise', label: 'Class-wise' },
              { id: 'housewise', label: 'House-wise' },
              { id: 'genderwise', label: 'Girls & Boys' },
            ] as { id: AnalyticsTab; label: string }[]
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                activeTab === tab.id
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {!analytics ? (
        <div className="bg-white border border-slate-200 rounded-lg p-10 text-center text-xs text-slate-500">
          No marksheet records match the currently selected filters. Clear one or more filters above
          to inspect results.
        </div>
      ) : (
        <>
          {/* 4-Column KPI Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-slate-200 rounded-lg p-4">
              <div className="text-xs text-slate-500">Evaluated Students</div>
              <div className="mt-1 text-2xl font-bold font-mono-tabular text-slate-900">
                {analytics.count}
              </div>
              <div className="mt-1 text-[11px] text-slate-500">
                Passed {analytics.passCount} ({analytics.passPct.toFixed(1)}%) · Watch/Re-Test{' '}
                {analytics.reTestCount}
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-lg p-4">
              <div className="text-xs text-slate-500">Cohort Mean Score</div>
              <div className="mt-1 text-2xl font-bold font-mono-tabular text-slate-900">
                {analytics.meanPct.toFixed(1)}%
              </div>
              <div className="mt-1 text-[11px] text-slate-500">
                {EXAM_SCOPES.find((e) => e.id === examScope)?.label}
              </div>
            </div>
            <div className="bg-white border border-slate-200 rounded-lg p-4">
              <div className="text-xs text-slate-500">Distinction Rate (A1 / A2)</div>
              <div className="mt-1 text-2xl font-bold font-mono-tabular text-emerald-700">
                {analytics.distinctionPct.toFixed(1)}%
              </div>
              <div className="mt-1 text-[11px] text-slate-500">Students scoring 81% or higher</div>
            </div>
            <div className="bg-white border border-slate-200 rounded-lg p-4">
              <div className="text-xs text-slate-500">Mean Annual Attendance</div>
              <div className="mt-1 text-2xl font-bold font-mono-tabular text-slate-900">
                {analytics.meanAttendance.toFixed(1)}%
              </div>
              <div className="mt-1 text-[11px] text-slate-500">
                Combined Term-I &amp; Term-II average
              </div>
            </div>
          </div>

          {/* 1. OVERVIEW & WINGS TAB */}
          {activeTab === 'overview' && (
            <>
              {userRole === 'admin' && activeWingFilter === 'ALL' && (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {wingComparison.map((w) => (
                    <div
                      key={w.wing}
                      className="bg-white border border-slate-200 rounded-lg p-4 space-y-2.5"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-slate-900">
                          {getWingLabel(w.wing)}
                        </span>
                        <button
                          type="button"
                          onClick={() => setWingFilter(w.wing)}
                          className="text-[11px] font-medium text-emerald-700 hover:underline"
                        >
                          Focus Wing
                        </button>
                      </div>
                      <div className="flex items-baseline justify-between">
                        <span className="text-2xl font-bold font-mono-tabular text-slate-900">
                          {w.count > 0 ? `${w.meanPct.toFixed(1)}%` : '—'}
                        </span>
                        <span className="text-xs font-mono-tabular text-slate-600">
                          {w.count} students · Pass {w.passPct.toFixed(0)}%
                        </span>
                      </div>
                      {w.topper && (
                        <button
                          type="button"
                          onClick={() => onOpenMarksheet(w.topper!)}
                          className="w-full text-left text-[11px] text-slate-600 bg-slate-50 px-2.5 py-1.5 rounded border border-slate-200 hover:bg-slate-100 truncate"
                        >
                          Topper: <strong className="text-slate-900">{w.topper.studentName}</strong>{' '}
                          ({w.topper.className}) · {w.topPct.toFixed(1)}%
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}

              {/* Session Progression Chart + Grade Distribution */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                <div className="lg:col-span-2 bg-white border border-slate-200 rounded-lg p-5">
                  <div className="flex items-center justify-between mb-4">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">
                        Session-over-Session Historical Performance
                      </h3>
                      <p className="text-xs text-slate-500">
                        Scholastic Term-1, Term-2, and Overall cohort average (%)
                      </p>
                    </div>
                    <div className="flex items-center gap-4 text-[11px] text-slate-600">
                      <span className="flex items-center gap-1.5">
                        <span className="w-2.5 h-0.5 bg-slate-400 inline-block" /> Term-1
                      </span>
                      <span className="flex items-center gap-1.5">
                        <span className="w-2.5 h-0.5 bg-sky-600 inline-block" /> Term-2
                      </span>
                      <span className="flex items-center gap-1.5">
                        <span className="w-2.5 h-0.5 bg-slate-900 inline-block" /> Overall
                      </span>
                    </div>
                  </div>

                  {sessionTrends.length <= 1 ? (
                    <div className="py-6 space-y-3">
                      <div className="text-xs text-slate-600">
                        Showing baseline metrics for session{' '}
                        <span className="font-mono-tabular font-semibold">
                          {sessionTrends[0]?.session || '—'}
                        </span>{' '}
                        ({sessionTrends[0]?.count || 0} records). Multi-session trend lines plot
                        automatically across academic years.
                      </div>
                      {sessionTrends[0] && (
                        <div className="grid grid-cols-3 gap-3 pt-2">
                          <div className="border border-slate-200 rounded p-3">
                            <div className="text-[11px] text-slate-500">Term-1 Mean</div>
                            <div className="text-lg font-bold font-mono-tabular text-slate-700">
                              {sessionTrends[0].t1Avg.toFixed(1)}%
                            </div>
                          </div>
                          <div className="border border-slate-200 rounded p-3">
                            <div className="text-[11px] text-slate-500">Term-2 Mean</div>
                            <div className="text-lg font-bold font-mono-tabular text-sky-700">
                              {sessionTrends[0].t2Avg.toFixed(1)}%
                            </div>
                          </div>
                          <div className="border border-slate-200 rounded p-3">
                            <div className="text-[11px] text-slate-500">Overall Weighted</div>
                            <div className="text-lg font-bold font-mono-tabular text-slate-900">
                              {sessionTrends[0].overallAvg.toFixed(1)}%
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="relative">
                      <svg viewBox="0 0 560 210" className="w-full h-52 overflow-visible">
                        {[20, 40, 60, 80, 100].map((tick) => {
                          const y = 175 - ((tick - 20) / 80) * 145;
                          return (
                            <g key={tick}>
                              <line x1="40" y1={y} x2="540" y2={y} stroke="#e2e8f0" strokeWidth="1" />
                              <text
                                x="32"
                                y={y + 3}
                                textAnchor="end"
                                fontSize="10"
                                fill="#64748b"
                                fontFamily="IBM Plex Mono, monospace"
                              >
                                {tick}%
                              </text>
                            </g>
                          );
                        })}
                        {(() => {
                          const xStep =
                            sessionTrends.length > 1 ? 460 / (sessionTrends.length - 1) : 0;
                          const toX = (i: number) => 60 + i * xStep;
                          const toY = (pct: number) =>
                            175 - (Math.max(20, Math.min(100, pct)) - 20) * (145 / 80);
                          const buildPath = (picker: (p: (typeof sessionTrends)[number]) => number) =>
                            sessionTrends
                              .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${toX(i)} ${toY(picker(pt))}`)
                              .join(' ');
                          return (
                            <>
                              <path
                                d={buildPath((p) => p.t1Avg)}
                                fill="none"
                                stroke="#94a3b8"
                                strokeWidth="2"
                                strokeDasharray="4 3"
                              />
                              <path
                                d={buildPath((p) => p.t2Avg)}
                                fill="none"
                                stroke="#0284c7"
                                strokeWidth="2"
                              />
                              <path
                                d={buildPath((p) => p.overallAvg)}
                                fill="none"
                                stroke="#0f172a"
                                strokeWidth="2.5"
                              />
                              {sessionTrends.map((pt, i) => (
                                <g
                                  key={pt.session}
                                  onMouseEnter={() => setHoveredSession(pt.session)}
                                  onMouseLeave={() => setHoveredSession(null)}
                                  className="cursor-pointer"
                                >
                                  <circle cx={toX(i)} cy={toY(pt.overallAvg)} r="4.5" fill="#0f172a" />
                                  <text
                                    x={toX(i)}
                                    y="196"
                                    textAnchor="middle"
                                    fontSize="10.5"
                                    fill="#334155"
                                    fontFamily="IBM Plex Mono, monospace"
                                  >
                                    {pt.session}
                                  </text>
                                </g>
                              ))}
                            </>
                          );
                        })()}
                      </svg>
                      {hoveredSession && (
                        <div className="mt-2 text-xs text-slate-700 font-mono-tabular">
                          {(() => {
                            const row = sessionTrends.find((s) => s.session === hoveredSession);
                            if (!row) return null;
                            return `Session ${row.session} (${row.count}): Term-1 ${row.t1Avg.toFixed(1)}% · Term-2 ${row.t2Avg.toFixed(1)}% · Overall ${row.overallAvg.toFixed(1)}%`;
                          })()}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Grade Distribution */}
                <div className="bg-white border border-slate-200 rounded-lg p-5">
                  <h3 className="text-sm font-bold text-slate-900">Grade Distribution</h3>
                  <p className="text-xs text-slate-500 mb-4">8-point CBSE grading spread</p>
                  <div className="space-y-2.5">
                    {GRADE_ORDER.map((grade) => {
                      const count = analytics.gradeCounts[grade] || 0;
                      const pct = (count / maxGradeCount) * 100;
                      return (
                        <div
                          key={grade}
                          className="grid grid-cols-[30px_1fr_36px] items-center gap-2 text-xs"
                        >
                          <span className="font-mono-tabular font-semibold text-slate-800">
                            {grade}
                          </span>
                          <div className="h-2.5 bg-slate-100 rounded overflow-hidden">
                            <div
                              className={`h-full ${
                                grade === 'A1' || grade === 'A2'
                                  ? 'bg-emerald-600'
                                  : grade === 'E'
                                  ? 'bg-red-600'
                                  : 'bg-slate-800'
                              }`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                          <span className="text-right font-mono-tabular text-slate-600">{count}</span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Subject Mastery & Top Performers */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                <div className="lg:col-span-2 bg-white border border-slate-200 rounded-lg p-5">
                  <div className="flex items-center justify-between mb-3">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">
                        Subject Mastery &amp; Pass Rates
                      </h3>
                      <p className="text-xs text-slate-500">
                        Click any subject to inspect its full student ranking
                      </p>
                    </div>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr className="border-b border-slate-200 text-slate-500">
                          <th className="py-2 pr-3">Subject</th>
                          <th className="py-2 px-3 text-right">Term-1 Mean</th>
                          <th className="py-2 px-3 text-right">Term-2 Mean</th>
                          <th className="py-2 px-3 text-right">T1 → T2</th>
                          <th className="py-2 px-3 text-right">Pass %</th>
                          <th className="py-2 px-3 text-right">Highest</th>
                          <th className="py-2 pl-3 text-right">Selected Scope</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {analytics.subjectStats.map((sub) => (
                          <tr key={sub.name} className="hover:bg-slate-50">
                            <td className="py-2.5 pr-3">
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedSubject(sub.name);
                                  setActiveTab('subjectwise');
                                }}
                                className="font-semibold text-slate-900 hover:underline text-left"
                              >
                                {sub.name}
                              </button>
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono-tabular text-slate-600">
                              {sub.t1Avg.toFixed(1)}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono-tabular text-slate-600">
                              {sub.t2Avg.toFixed(1)}
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono-tabular">
                              <span
                                className={`inline-flex items-center gap-1 font-medium ${
                                  sub.delta >= 0 ? 'text-emerald-700' : 'text-red-600'
                                }`}
                              >
                                {sub.delta >= 0 ? (
                                  <TrendingUp className="w-3 h-3" />
                                ) : (
                                  <TrendingDown className="w-3 h-3" />
                                )}
                                {sub.delta >= 0 ? '+' : ''}
                                {sub.delta.toFixed(1)}
                              </span>
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono-tabular text-slate-700">
                              {sub.passPct.toFixed(0)}%
                            </td>
                            <td className="py-2.5 px-3 text-right font-mono-tabular text-emerald-700 font-semibold">
                              {sub.highest}
                            </td>
                            <td className="py-2.5 pl-3 text-right font-mono-tabular font-bold text-slate-900">
                              {sub.overallAvg.toFixed(1)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div className="space-y-5">
                  <div className="bg-white border border-slate-200 rounded-lg p-5">
                    <div className="flex items-center justify-between mb-3">
                      <h3 className="text-sm font-bold text-slate-900">Top Ranked Students</h3>
                      <button
                        type="button"
                        onClick={() => setActiveTab('ranking')}
                        className="text-[11px] font-medium text-slate-600 hover:text-slate-900 underline"
                      >
                        Full Standings
                      </button>
                    </div>
                    <div className="space-y-2">
                      {analytics.topPerformers.map(({ record, examPct, examGrade, rank }) => (
                        <button
                          key={record.id}
                          type="button"
                          onClick={() => onOpenMarksheet(record)}
                          className="w-full flex items-center justify-between text-left text-xs py-1.5 px-2 rounded hover:bg-slate-50 transition-colors"
                        >
                          <div className="truncate pr-2">
                            <span className="font-mono-tabular font-bold text-slate-500 mr-1.5">
                              #{rank}
                            </span>
                            <span className="font-medium text-slate-900">{record.studentName}</span>
                            <span className="text-slate-400 mx-1">·</span>
                            <span className="text-slate-500">
                              {record.className}-{record.section}
                            </span>
                          </div>
                          <span className="font-mono-tabular font-bold text-emerald-700 shrink-0">
                            {examPct.toFixed(1)}% ({examGrade})
                          </span>
                        </button>
                      ))}
                    </div>

                    {analytics.needsSupport.length > 0 && (
                      <div className="mt-4 pt-4 border-t border-slate-200">
                        <div className="flex items-center justify-between mb-2">
                          <h4 className="text-xs font-bold text-amber-800">
                            Re-Test / Watchlist
                          </h4>
                          <button
                            type="button"
                            onClick={() => setActiveTab('glance')}
                            className="text-[11px] text-amber-800 underline"
                          >
                            View All
                          </button>
                        </div>
                        <div className="space-y-1.5">
                          {analytics.needsSupport.map(({ record, summary, examPct }) => (
                            <button
                              key={record.id}
                              type="button"
                              onClick={() => onOpenMarksheet(record)}
                              className="w-full flex items-center justify-between text-left text-xs py-1 px-2 rounded hover:bg-amber-50 transition-colors"
                            >
                              <span className="font-medium text-slate-800 truncate pr-2">
                                {record.studentName}
                              </span>
                              <span className="font-mono-tabular text-red-700 shrink-0">
                                {examPct.toFixed(1)}% · {summary.resultCategory}
                              </span>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </>
          )}

          {/* 2. STUDENT RANKINGS TAB */}
          {activeTab === 'ranking' && (
            <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
              <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Merit Standings &amp; Rank List ({rankedStudents.length} Students)
                  </h3>
                  <p className="text-xs text-slate-500">
                    Ranked by {EXAM_SCOPES.find((s) => s.id === examScope)?.label} (ties receive identical rank)
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    downloadCsv(
                      ['Rank', 'RollNo', 'StudentName', 'Class', 'Section', 'Gender', 'Category', 'Area', 'Obtained', 'Max', 'Pct', 'Grade', 'Result'],
                      rankedStudents.map((r) => [
                        r.rank,
                        r.record.rollNo,
                        r.record.studentName,
                        r.record.className,
                        r.record.section,
                        r.record.gender || '',
                        r.record.category || '',
                        r.record.area || '',
                        r.summary.obtainedMarks,
                        r.summary.maxMarks,
                        r.examPct,
                        r.examGrade,
                        r.summary.resultCategory,
                      ]),
                      `jnv-narmada-rankings-${examScope}.csv`
                    )
                  }
                  className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 flex items-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Export Rankings CSV</span>
                </button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 font-semibold">
                      <th className="py-2.5 px-4 w-16">Rank</th>
                      <th className="py-2.5 px-3">Roll No</th>
                      <th className="py-2.5 px-3">Student Name</th>
                      <th className="py-2.5 px-3">Class / House</th>
                      <th className="py-2.5 px-3">Demographics</th>
                      <th className="py-2.5 px-3 text-right">Marks</th>
                      <th className="py-2.5 px-3 text-right">Score %</th>
                      <th className="py-2.5 px-3 text-center">Grade</th>
                      <th className="py-2.5 px-4">Result Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200">
                    {rankedStudents.map(({ record, summary, examPct, examGrade, rank }) => (
                      <tr
                        key={record.id}
                        onClick={() => onOpenMarksheet(record)}
                        className="hover:bg-slate-50 cursor-pointer transition-colors"
                      >
                        <td className="py-2.5 px-4 font-mono-tabular font-bold text-slate-900">
                          {rank <= 3 ? (
                            <span className="inline-flex items-center gap-1 text-emerald-700">
                              <Award className="w-3.5 h-3.5" /> #{rank}
                            </span>
                          ) : (
                            `#${rank}`
                          )}
                        </td>
                        <td className="py-2.5 px-3 font-mono-tabular">{record.rollNo}</td>
                        <td className="py-2.5 px-3 font-semibold text-slate-900">
                          {record.studentName}
                        </td>
                        <td className="py-2.5 px-3 text-slate-700">
                          {record.className}-{record.section} · {record.houseName || '—'}
                        </td>
                        <td className="py-2.5 px-3 text-slate-500 text-[11px]">
                          {[record.gender, record.category, record.area].filter(Boolean).join(' · ') || '—'}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono-tabular">
                          {summary.obtainedMarks}/{summary.maxMarks}
                        </td>
                        <td className="py-2.5 px-3 text-right font-mono-tabular font-bold text-slate-900">
                          {examPct.toFixed(2)}%
                        </td>
                        <td className="py-2.5 px-3 text-center font-mono-tabular font-bold">
                          {examGrade}
                        </td>
                        <td className="py-2.5 px-4">
                          <span
                            className={`px-2 py-0.5 rounded text-[10.5px] font-semibold ${
                              summary.isPass
                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                : 'bg-red-50 text-red-700 border border-red-200'
                            }`}
                          >
                            {summary.resultCategory}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* 3. SUBJECT-WISE RANKING TAB */}
          {activeTab === 'subjectwise' && (
            <div className="space-y-4">
              <div className="bg-white border border-slate-200 rounded-lg p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-semibold text-slate-700">Select Subject:</span>
                  {availableSubjects.map((subj) => (
                    <button
                      key={subj}
                      type="button"
                      onClick={() => setSelectedSubject(subj)}
                      className={`px-2.5 py-1 text-xs font-medium rounded border transition-colors whitespace-nowrap ${
                        effectiveSubject === subj
                          ? 'bg-slate-900 text-white border-slate-900'
                          : 'bg-slate-50 text-slate-700 border-slate-300 hover:bg-slate-100'
                      }`}
                    >
                      {subj}
                    </button>
                  ))}
                </div>

                {subjectRanking && (
                  <button
                    type="button"
                    onClick={() =>
                      downloadCsv(
                        ['SubjRank', 'RollNo', 'StudentName', 'Class', 'Section', 'Term1', 'Term2', 'ExamScore', 'Overall100', 'Grade', 'Status'],
                        subjectRanking.ranked.map((r) => [
                          r.subjectRank,
                          r.record.rollNo,
                          r.record.studentName,
                          r.record.className,
                          r.record.section,
                          r.subRow.t1Total,
                          r.subRow.t2Total,
                          r.examScore,
                          r.subRow.overallMarks,
                          r.subRow.overallGrade,
                          r.subRow.passedSubject ? 'PASS' : r.subRow.reTestReason || 'RE-TEST',
                        ]),
                        `jnv-subject-ranking-${effectiveSubject}.csv`
                      )
                    }
                    className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 flex items-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Export Subject CSV</span>
                  </button>
                )}
              </div>

              {subjectRanking && (
                <>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                    <div className="bg-white border border-slate-200 rounded-lg p-3.5">
                      <div className="text-xs text-slate-500">{subjectRanking.subjectName} Appeared</div>
                      <div className="mt-1 text-xl font-bold font-mono-tabular text-slate-900">
                        {subjectRanking.appeared}
                      </div>
                    </div>
                    <div className="bg-white border border-slate-200 rounded-lg p-3.5">
                      <div className="text-xs text-slate-500">Subject Pass %</div>
                      <div className="mt-1 text-xl font-bold font-mono-tabular text-emerald-700">
                        {subjectRanking.passPct.toFixed(1)}% ({subjectRanking.passed}/{subjectRanking.appeared})
                      </div>
                    </div>
                    <div className="bg-white border border-slate-200 rounded-lg p-3.5">
                      <div className="text-xs text-slate-500">Subject Average</div>
                      <div className="mt-1 text-xl font-bold font-mono-tabular text-slate-900">
                        {subjectRanking.mean.toFixed(1)} / 100
                      </div>
                    </div>
                    <div className="bg-white border border-slate-200 rounded-lg p-3.5">
                      <div className="text-xs text-slate-500">Highest Score</div>
                      <div className="mt-1 text-xl font-bold font-mono-tabular text-slate-900">
                        {subjectRanking.highest} / 100
                      </div>
                    </div>
                  </div>

                  <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 font-semibold">
                            <th className="py-2.5 px-4">Rank</th>
                            <th className="py-2.5 px-3">Roll No</th>
                            <th className="py-2.5 px-3">Student Name</th>
                            <th className="py-2.5 px-3">Class</th>
                            <th className="py-2.5 px-3 text-right">Term-1 (100)</th>
                            <th className="py-2.5 px-3 text-right">Term-2 (100)</th>
                            <th className="py-2.5 px-3 text-right">Exam Scope Score</th>
                            <th className="py-2.5 px-3 text-right">Overall (100)</th>
                            <th className="py-2.5 px-3 text-center">Grade</th>
                            <th className="py-2.5 px-4">Subject Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200">
                          {subjectRanking.ranked.map((r) => (
                            <tr
                              key={r.record.id}
                              onClick={() => onOpenMarksheet(r.record)}
                              className="hover:bg-slate-50 cursor-pointer"
                            >
                              <td className="py-2.5 px-4 font-mono-tabular font-bold text-slate-900">
                                #{r.subjectRank}
                              </td>
                              <td className="py-2.5 px-3 font-mono-tabular">{r.record.rollNo}</td>
                              <td className="py-2.5 px-3 font-semibold text-slate-900">
                                {r.record.studentName}
                              </td>
                              <td className="py-2.5 px-3 text-slate-600">
                                {r.record.className}-{r.record.section}
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono-tabular">
                                {r.subRow.t1Total}
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono-tabular">
                                {r.subRow.t2Total}
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono-tabular font-bold text-slate-900">
                                {r.examScore}
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono-tabular">
                                {r.subRow.overallMarks}
                              </td>
                              <td className="py-2.5 px-3 text-center font-mono-tabular font-bold">
                                {r.subRow.overallGrade}
                              </td>
                              <td className="py-2.5 px-4">
                                <span
                                  className={`px-2 py-0.5 rounded text-[10.5px] font-semibold ${
                                    r.subRow.passedSubject
                                      ? 'bg-emerald-50 text-emerald-700'
                                      : 'bg-red-50 text-red-700'
                                  }`}
                                >
                                  {r.subRow.passedSubject
                                    ? 'PASS'
                                    : r.subRow.reTestReason || 'RE-TEST'}
                                </span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </>
              )}
            </div>
          )}

          {/* 4. MARKS AT A GLANCE & RE-TEST LIST TAB */}
          {activeTab === 'glance' && (
            <div className="space-y-5">
              {/* Re-Test / Needs Improvement / Essential Repeat Alert Panel */}
              {(() => {
                const flagged = rankedStudents.filter((r) => !r.summary.isPass);
                return (
                  <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <AlertTriangle className="w-4 h-4 text-amber-600" />
                        <h3 className="text-sm font-bold text-slate-900">
                          Needs Improvement / Re-Test / Essential Repeat List ({flagged.length})
                        </h3>
                      </div>
                    </div>

                    {flagged.length === 0 ? (
                      <div className="text-xs text-emerald-700 bg-emerald-50 border border-emerald-200 rounded px-3 py-2">
                        100% Pass Cohort — Zero students flagged for Re-Test, Needs Improvement, or
                        Essential Repeat under the selected filters.
                      </div>
                    ) : (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse text-xs">
                          <thead>
                            <tr className="border-b border-slate-200 bg-red-50/70 text-red-900 font-semibold">
                              <th className="py-2 px-3">Roll No</th>
                              <th className="py-2 px-3">Student Name</th>
                              <th className="py-2 px-3">Class</th>
                              <th className="py-2 px-3">Subjects Flagged</th>
                              <th className="py-2 px-3 text-right">Overall %</th>
                              <th className="py-2 px-3">Category</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-200">
                            {flagged.map(({ record, summary }) => (
                              <tr
                                key={record.id}
                                onClick={() => onOpenMarksheet(record)}
                                className="hover:bg-red-50/40 cursor-pointer"
                              >
                                <td className="py-2 px-3 font-mono-tabular">{record.rollNo}</td>
                                <td className="py-2 px-3 font-semibold text-slate-900">
                                  {record.studentName}
                                </td>
                                <td className="py-2 px-3">
                                  {record.className}-{record.section}
                                </td>
                                <td className="py-2 px-3 text-red-700 font-medium">
                                  {summary.failedSubjects.join(', ') || '—'}
                                </td>
                                <td className="py-2 px-3 text-right font-mono-tabular font-bold">
                                  {summary.overallPercentage.toFixed(1)}%
                                </td>
                                <td className="py-2 px-3 font-semibold text-red-700">
                                  {summary.resultCategory}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* Full Student x Subject Marks Matrix */}
              <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
                <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">
                      Marks at a Glance Matrix (Normalized Out of 100)
                    </h3>
                    <p className="text-xs text-slate-500">
                      Scores below 33 are highlighted in red for rapid academic intervention
                    </p>
                  </div>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 font-semibold">
                        <th className="py-2 px-3">Rank</th>
                        <th className="py-2 px-2">Roll</th>
                        <th className="py-2 px-3 min-w-[150px]">Student Name</th>
                        <th className="py-2 px-2">Class</th>
                        {availableSubjects.map((s) => (
                          <th key={s} className="py-2 px-2 text-center whitespace-nowrap">
                            {s}
                          </th>
                        ))}
                        <th className="py-2 px-3 text-right">Exam %</th>
                        <th className="py-2 px-3 text-center">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {rankedStudents.map(({ record, summary, examPct, rank }) => (
                        <tr
                          key={record.id}
                          onClick={() => onOpenMarksheet(record)}
                          className="hover:bg-slate-50 cursor-pointer"
                        >
                          <td className="py-2 px-3 font-mono-tabular font-bold text-slate-700">
                            #{rank}
                          </td>
                          <td className="py-2 px-2 font-mono-tabular">{record.rollNo}</td>
                          <td className="py-2 px-3 font-medium text-slate-900">
                            {record.studentName}
                          </td>
                          <td className="py-2 px-2 text-slate-500">
                            {record.className}-{record.section}
                          </td>
                          {availableSubjects.map((subj) => {
                            const r = summary.scholasticRows.find((sr) => sr.name === subj);
                            if (!r) {
                              return (
                                <td
                                  key={subj}
                                  className="py-2 px-2 text-center font-mono-tabular text-slate-300"
                                >
                                  —
                                </td>
                              );
                            }
                            const val = extractExamSubjectScore(r, examScope);
                            const fail = examScope === 'overall' ? !r.passedSubject : val < 33;
                            return (
                              <td
                                key={subj}
                                className={`py-2 px-2 text-center font-mono-tabular ${
                                  fail
                                    ? 'bg-red-50 text-red-700 font-bold'
                                    : 'text-slate-800'
                                }`}
                              >
                                {val}
                              </td>
                            );
                          })}
                          <td className="py-2 px-3 text-right font-mono-tabular font-bold text-slate-900">
                            {examPct.toFixed(1)}%
                          </td>
                          <td className="py-2 px-3 text-center">
                            <span
                              className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                                summary.isPass
                                  ? 'bg-emerald-50 text-emerald-700'
                                  : 'bg-red-50 text-red-700'
                              }`}
                            >
                              {summary.resultCategory}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* 5. NVS RESULT ANALYSIS FORMATS I, II & III TAB */}
          {activeTab === 'nvsformats' && (
            <div className="space-y-6">
              {/* Format I */}
              <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
                <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">
                      NVS Result Analysis Format I — Quantitative &amp; Qualitative Cohort Statement
                    </h3>
                    <p className="text-xs text-slate-500">
                      Category (GEN/OBC/SC/ST), Gender (Boys/Girls), and Area (Rural/Urban) pass &amp; score range breakdown
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      downloadCsv(
                        ['Category/Group', 'Appeared', 'Passed', 'Pass%', '>=90%', '75-89.9%', '60-74.9%', '45-59.9%', '33-44.9%', '<33%', 'Mean%'],
                        nvsFormats.format1Rows.map((r) => [
                          r.label,
                          r.appeared,
                          r.passed,
                          r.passPct.toFixed(1),
                          r.above90,
                          r.b75_89,
                          r.b60_74,
                          r.b45_59,
                          r.b33_44,
                          r.below33,
                          r.meanPct.toFixed(1),
                        ]),
                        'nvs-format-1-statement.csv'
                      )
                    }
                    className="px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-md hover:bg-slate-50 flex items-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Export Format I</span>
                  </button>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 font-semibold">
                        <th className="py-2.5 px-4">Category / Group</th>
                        <th className="py-2.5 px-3 text-right">Appeared</th>
                        <th className="py-2.5 px-3 text-right">Passed</th>
                        <th className="py-2.5 px-3 text-right">Pass %</th>
                        <th className="py-2.5 px-2.5 text-right">&ge;90%</th>
                        <th className="py-2.5 px-2.5 text-right">75–89.9%</th>
                        <th className="py-2.5 px-2.5 text-right">60–74.9%</th>
                        <th className="py-2.5 px-2.5 text-right">45–59.9%</th>
                        <th className="py-2.5 px-2.5 text-right">33–44.9%</th>
                        <th className="py-2.5 px-2.5 text-right">&lt;33%</th>
                        <th className="py-2.5 px-4 text-right">Cohort Avg %</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {nvsFormats.format1Rows.map((row) => (
                        <tr
                          key={row.label}
                          className={
                            row.label === 'TOTAL COHORT'
                              ? 'bg-slate-100 font-bold'
                              : 'hover:bg-slate-50'
                          }
                        >
                          <td className="py-2 px-4 font-semibold text-slate-900">{row.label}</td>
                          <td className="py-2 px-3 text-right font-mono-tabular">{row.appeared}</td>
                          <td className="py-2 px-3 text-right font-mono-tabular">{row.passed}</td>
                          <td className="py-2 px-3 text-right font-mono-tabular text-emerald-700 font-semibold">
                            {row.appeared > 0 ? `${row.passPct.toFixed(1)}%` : '—'}
                          </td>
                          <td className="py-2 px-2.5 text-right font-mono-tabular">{row.above90}</td>
                          <td className="py-2 px-2.5 text-right font-mono-tabular">{row.b75_89}</td>
                          <td className="py-2 px-2.5 text-right font-mono-tabular">{row.b60_74}</td>
                          <td className="py-2 px-2.5 text-right font-mono-tabular">{row.b45_59}</td>
                          <td className="py-2 px-2.5 text-right font-mono-tabular">{row.b33_44}</td>
                          <td className="py-2 px-2.5 text-right font-mono-tabular text-red-600">
                            {row.below33}
                          </td>
                          <td className="py-2 px-4 text-right font-mono-tabular font-bold">
                            {row.appeared > 0 ? `${row.meanPct.toFixed(1)}%` : '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Format II */}
              <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
                <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50">
                  <h3 className="text-sm font-bold text-slate-900">
                    NVS Result Analysis Format II — Subject-wise Demographic Pass Statement
                  </h3>
                  <p className="text-xs text-slate-500">
                    Passed / Appeared (Pass %) across Boys, Girls, Rural, Urban, GEN, OBC, SC &amp; ST
                  </p>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 font-semibold">
                        <th className="py-2.5 px-4">Subject</th>
                        <th className="py-2.5 px-2.5 text-center">Total</th>
                        <th className="py-2.5 px-2.5 text-center">Boys</th>
                        <th className="py-2.5 px-2.5 text-center">Girls</th>
                        <th className="py-2.5 px-2.5 text-center">Rural</th>
                        <th className="py-2.5 px-2.5 text-center">Urban</th>
                        <th className="py-2.5 px-2.5 text-center">GEN</th>
                        <th className="py-2.5 px-2.5 text-center">OBC</th>
                        <th className="py-2.5 px-2.5 text-center">SC</th>
                        <th className="py-2.5 px-2.5 text-center">ST</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {nvsFormats.format2Rows.map((r) => (
                        <tr key={r.subject} className="hover:bg-slate-50">
                          <td className="py-2 px-4 font-semibold text-slate-900">{r.subject}</td>
                          <td className="py-2 px-2.5 text-center font-mono-tabular font-semibold">{r.total}</td>
                          <td className="py-2 px-2.5 text-center font-mono-tabular">{r.boys}</td>
                          <td className="py-2 px-2.5 text-center font-mono-tabular">{r.girls}</td>
                          <td className="py-2 px-2.5 text-center font-mono-tabular">{r.rural}</td>
                          <td className="py-2 px-2.5 text-center font-mono-tabular">{r.urban}</td>
                          <td className="py-2 px-2.5 text-center font-mono-tabular">{r.gen}</td>
                          <td className="py-2 px-2.5 text-center font-mono-tabular">{r.obc}</td>
                          <td className="py-2 px-2.5 text-center font-mono-tabular">{r.sc}</td>
                          <td className="py-2 px-2.5 text-center font-mono-tabular">{r.st}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Format III */}
              <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
                <div className="px-5 py-3.5 border-b border-slate-200 bg-slate-50">
                  <h3 className="text-sm font-bold text-slate-900">
                    NVS Result Analysis Format III — Subject-wise Grade Distribution (A1–E) &amp; Mean
                  </h3>
                  <p className="text-xs text-slate-500">
                    CBSE 8-point grade counts, subject average, and highest mark achieved
                  </p>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 font-semibold">
                        <th className="py-2.5 px-4">Subject</th>
                        <th className="py-2.5 px-2.5 text-right">App.</th>
                        <th className="py-2.5 px-2.5 text-right">Pass</th>
                        <th className="py-2.5 px-2.5 text-right">Pass%</th>
                        {GRADE_ORDER.map((g) => (
                          <th key={g} className="py-2.5 px-2 text-center font-mono-tabular">
                            {g}
                          </th>
                        ))}
                        <th className="py-2.5 px-3 text-right">Mean</th>
                        <th className="py-2.5 px-4 text-right">Highest</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {nvsFormats.format3Rows.map((r) => (
                        <tr key={r.subject} className="hover:bg-slate-50">
                          <td className="py-2 px-4 font-semibold text-slate-900">{r.subject}</td>
                          <td className="py-2 px-2.5 text-right font-mono-tabular">{r.appeared}</td>
                          <td className="py-2 px-2.5 text-right font-mono-tabular">{r.passed}</td>
                          <td className="py-2 px-2.5 text-right font-mono-tabular font-semibold text-emerald-700">
                            {r.passPct.toFixed(0)}%
                          </td>
                          {GRADE_ORDER.map((g) => (
                            <td
                              key={g}
                              className={`py-2 px-2 text-center font-mono-tabular ${
                                g === 'E' && r.gradeMap[g] > 0 ? 'text-red-600 font-bold' : ''
                              }`}
                            >
                              {r.gradeMap[g] || 0}
                            </td>
                          ))}
                          <td className="py-2 px-3 text-right font-mono-tabular font-semibold">
                            {r.mean.toFixed(1)}
                          </td>
                          <td className="py-2 px-4 text-right font-mono-tabular font-bold text-slate-900">
                            {r.highest}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* CLASS-WISE ANALYSIS TAB */}
          {activeTab === 'classwise' && (
            <div className="space-y-5">
              <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-4">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Class-wise Academic Performance Comparison
                  </h3>
                  <p className="text-xs text-slate-500">
                    Mean scores, Term-1 to Term-2 growth, distinction rates, and attendance across
                    classes
                  </p>
                </div>

                <div className="space-y-2.5 pt-1">
                  {classBreakdown.map((c) => (
                    <div
                      key={c.className}
                      className="grid grid-cols-[120px_1fr_130px] items-center gap-3 text-xs"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          if (userRole === 'admin') {
                            setSelectedClass(c.className);
                            setActiveTab('ranking');
                          }
                        }}
                        className="text-left font-semibold text-slate-800 hover:underline truncate"
                      >
                        Class {c.className}
                      </button>
                      <div className="h-3 bg-slate-100 rounded overflow-hidden">
                        <div
                          className="h-full bg-slate-900"
                          style={{ width: `${Math.min(100, Math.max(2, c.overallMean))}%` }}
                        />
                      </div>
                      <div className="text-right font-mono-tabular text-slate-700">
                        <span className="font-bold text-slate-900">
                          {c.overallMean.toFixed(1)}%
                        </span>{' '}
                        <span className="text-slate-400">({c.count})</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 font-semibold">
                        <th className="py-2.5 px-4">Class</th>
                        <th className="py-2.5 px-3 text-right">Students</th>
                        <th className="py-2.5 px-3 text-right">Boys / Girls</th>
                        <th className="py-2.5 px-3 text-right">Term-1 Mean</th>
                        <th className="py-2.5 px-3 text-right">Term-2 Mean</th>
                        <th className="py-2.5 px-3 text-right">Selected Scope</th>
                        <th className="py-2.5 px-3 text-right">A1/A2 Dist.</th>
                        <th className="py-2.5 px-3 text-right">Pass %</th>
                        <th className="py-2.5 px-3 text-right">Attendance</th>
                        <th className="py-2.5 px-4">Class Topper</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {classBreakdown.map((c) => (
                        <tr key={c.className} className="hover:bg-slate-50">
                          <td className="py-2.5 px-4 font-bold text-slate-900">
                            Class {c.className}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono-tabular font-semibold">
                            {c.count}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono-tabular text-slate-600">
                            {c.boys}B / {c.girls}G
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono-tabular text-slate-600">
                            {c.t1Mean.toFixed(1)}%
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono-tabular text-sky-700">
                            {c.t2Mean.toFixed(1)}%
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono-tabular font-bold text-slate-900">
                            {c.overallMean.toFixed(1)}%
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono-tabular text-emerald-700 font-semibold">
                            {c.distinctionPct.toFixed(1)}%
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono-tabular">
                            {c.passPct.toFixed(1)}%
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono-tabular text-slate-600">
                            {c.attMean.toFixed(1)}%
                          </td>
                          <td className="py-2.5 px-4">
                            {c.topRecord ? (
                              <button
                                type="button"
                                onClick={() => onOpenMarksheet(c.topRecord!)}
                                className="text-left hover:underline font-medium text-slate-800"
                              >
                                {c.topRecord.studentName}{' '}
                                <span className="font-mono-tabular text-emerald-700">
                                  ({c.topPct.toFixed(1)}%)
                                </span>
                              </button>
                            ) : (
                              '—'
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* HOUSE-WISE ANALYSIS TAB */}
          {activeTab === 'housewise' && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {houseBreakdown.map((h, index) => (
                  <div
                    key={h.house}
                    className="bg-white border border-slate-200 rounded-lg p-4 space-y-2"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-sm font-bold text-slate-900">{h.house} House</span>
                      <span className="text-[11px] font-mono-tabular font-semibold text-slate-500">
                        Rank #{index + 1}
                      </span>
                    </div>
                    <div className="text-2xl font-bold font-mono-tabular text-slate-900">
                      {h.overallMean.toFixed(1)}%
                    </div>
                    <div className="h-2 bg-slate-100 rounded overflow-hidden">
                      <div
                        className="h-full bg-slate-900"
                        style={{ width: `${Math.min(100, Math.max(2, h.overallMean))}%` }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-slate-500 font-mono-tabular pt-1">
                      <span>
                        {h.count} students ({h.boys}B / {h.girls}G)
                      </span>
                      <span className="text-emerald-700 font-semibold">
                        A1/A2: {h.distinctionPct.toFixed(0)}%
                      </span>
                    </div>
                  </div>
                ))}
              </div>

              <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="border-b border-slate-200 bg-slate-50 text-slate-600 font-semibold">
                        <th className="py-2.5 px-4">Rank</th>
                        <th className="py-2.5 px-4">House</th>
                        <th className="py-2.5 px-3 text-right">Students</th>
                        <th className="py-2.5 px-3 text-right">Boys / Girls</th>
                        <th className="py-2.5 px-3 text-right">Term-1 Mean</th>
                        <th className="py-2.5 px-3 text-right">Term-2 Mean</th>
                        <th className="py-2.5 px-3 text-right">Selected Scope</th>
                        <th className="py-2.5 px-3 text-right">A1/A2 Dist.</th>
                        <th className="py-2.5 px-3 text-right">Attendance</th>
                        <th className="py-2.5 px-4">House Topper</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                      {houseBreakdown.map((h, idx) => (
                        <tr key={h.house} className="hover:bg-slate-50">
                          <td className="py-2.5 px-4 font-mono-tabular font-bold text-slate-500">
                            #{idx + 1}
                          </td>
                          <td className="py-2.5 px-4 font-bold text-slate-900">{h.house}</td>
                          <td className="py-2.5 px-3 text-right font-mono-tabular font-semibold">
                            {h.count}
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono-tabular text-slate-600">
                            {h.boys}B / {h.girls}G
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono-tabular text-slate-600">
                            {h.t1Mean.toFixed(1)}%
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono-tabular text-sky-700">
                            {h.t2Mean.toFixed(1)}%
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono-tabular font-bold text-slate-900">
                            {h.overallMean.toFixed(1)}%
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono-tabular text-emerald-700 font-semibold">
                            {h.distinctionPct.toFixed(1)}%
                          </td>
                          <td className="py-2.5 px-3 text-right font-mono-tabular text-slate-600">
                            {h.attMean.toFixed(1)}%
                          </td>
                          <td className="py-2.5 px-4">
                            {h.topRecord ? (
                              <button
                                type="button"
                                onClick={() => onOpenMarksheet(h.topRecord!)}
                                className="text-left hover:underline font-medium text-slate-800"
                              >
                                {h.topRecord.studentName} (Class {h.topRecord.className}) ·{' '}
                                <span className="font-mono-tabular text-emerald-700">
                                  {h.topPct.toFixed(1)}%
                                </span>
                              </button>
                            ) : (
                              '—'
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}

          {/* GIRLS & BOYS-WISE ANALYSIS TAB */}
          {activeTab === 'genderwise' && (
            <div className="space-y-5">
              {genderBreakdown.unspecifiedCount > 0 && (
                <div className="px-4 py-2.5 bg-amber-50 border border-amber-200 rounded-md text-xs text-amber-800">
                  Note: <strong className="font-mono-tabular">{genderBreakdown.unspecifiedCount}</strong>{' '}
                  saved marksheet{genderBreakdown.unspecifiedCount === 1 ? '' : 's'} do not have
                  Gender set yet.
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                {[genderBreakdown.girls, genderBreakdown.boys].map((grp) => (
                  <div
                    key={grp.label}
                    className="bg-white border border-slate-200 rounded-lg p-5 space-y-4"
                  >
                    <div className="flex items-center justify-between border-b border-slate-100 pb-3">
                      <div>
                        <h3 className="text-base font-bold text-slate-900">
                          {grp.label} Cohort Performance
                        </h3>
                        <p className="text-xs text-slate-500">
                          {grp.count} {grp.count === 1 ? 'student' : 'students'} evaluated
                        </p>
                      </div>
                      <div className="text-right">
                        <div className="text-2xl font-bold font-mono-tabular text-slate-900">
                          {grp.count > 0 ? `${grp.overallMean.toFixed(1)}%` : '—'}
                        </div>
                        <div className="text-[11px] text-slate-500">Selected Scope Mean</div>
                      </div>
                    </div>

                    <div className="grid grid-cols-4 gap-3 text-xs">
                      <div className="bg-slate-50 border border-slate-200 rounded p-2.5">
                        <div className="text-[11px] text-slate-500">Term-1</div>
                        <div className="font-mono-tabular font-bold text-slate-900 mt-0.5">
                          {grp.count > 0 ? `${grp.t1Mean.toFixed(1)}%` : '—'}
                        </div>
                      </div>
                      <div className="bg-slate-50 border border-slate-200 rounded p-2.5">
                        <div className="text-[11px] text-slate-500">Term-2</div>
                        <div className="font-mono-tabular font-bold text-sky-700 mt-0.5">
                          {grp.count > 0 ? `${grp.t2Mean.toFixed(1)}%` : '—'}
                        </div>
                      </div>
                      <div className="bg-slate-50 border border-slate-200 rounded p-2.5">
                        <div className="text-[11px] text-slate-500">Pass %</div>
                        <div className="font-mono-tabular font-bold text-emerald-700 mt-0.5">
                          {grp.count > 0 ? `${grp.passPct.toFixed(1)}%` : '—'}
                        </div>
                      </div>
                      <div className="bg-slate-50 border border-slate-200 rounded p-2.5">
                        <div className="text-[11px] text-slate-500">Attendance</div>
                        <div className="font-mono-tabular font-bold text-slate-900 mt-0.5">
                          {grp.count > 0 ? `${grp.attMean.toFixed(1)}%` : '—'}
                        </div>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <div className="text-[11px] font-semibold text-slate-600">
                        Grade Breakdown (A1–E)
                      </div>
                      <div className="grid grid-cols-8 gap-1.5 text-center text-[11px] font-mono-tabular">
                        {GRADE_ORDER.map((g) => (
                          <div key={g} className="border border-slate-200 rounded py-1 bg-slate-50">
                            <div className="text-slate-500">{g}</div>
                            <div className="font-bold text-slate-900">{grp.gradeCounts[g] || 0}</div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                <div className="bg-white border border-slate-200 rounded-lg p-5">
                  <h3 className="text-sm font-bold text-slate-900 mb-1">
                    Class-wise Girls vs Boys Average
                  </h3>
                  <p className="text-xs text-slate-500 mb-3">Percentage comparison per class</p>
                  {genderBreakdown.classGenderRows.length === 0 ? (
                    <div className="text-xs text-slate-500 py-6 text-center">
                      No gender-tagged student marksheets in this filter scope.
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="border-b border-slate-200 text-slate-500">
                            <th className="py-2 pr-3">Class</th>
                            <th className="py-2 px-3 text-right">Girls Mean</th>
                            <th className="py-2 px-3 text-right">Boys Mean</th>
                            <th className="py-2 pl-3 text-right">Diff (G - B)</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200">
                          {genderBreakdown.classGenderRows.map((row) => {
                            const diff =
                              row.girlMean !== null && row.boyMean !== null
                                ? row.girlMean - row.boyMean
                                : null;
                            return (
                              <tr key={row.className}>
                                <td className="py-2 pr-3 font-semibold text-slate-900">
                                  Class {row.className}
                                </td>
                                <td className="py-2 px-3 text-right font-mono-tabular">
                                  {row.girlMean !== null
                                    ? `${row.girlMean.toFixed(1)}% (${row.girlCount})`
                                    : '—'}
                                </td>
                                <td className="py-2 px-3 text-right font-mono-tabular">
                                  {row.boyMean !== null
                                    ? `${row.boyMean.toFixed(1)}% (${row.boyCount})`
                                    : '—'}
                                </td>
                                <td className="py-2 pl-3 text-right font-mono-tabular font-semibold">
                                  {diff !== null
                                    ? `${diff >= 0 ? '+' : ''}${diff.toFixed(1)}%`
                                    : '—'}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                <div className="bg-white border border-slate-200 rounded-lg p-5">
                  <h3 className="text-sm font-bold text-slate-900 mb-1">
                    Subject-wise Girls vs Boys Mean (out of 100)
                  </h3>
                  <p className="text-xs text-slate-500 mb-3">
                    Subject mastery comparison across Boys &amp; Girls
                  </p>
                  {genderBreakdown.subjectComparison.length === 0 ? (
                    <div className="text-xs text-slate-500 py-6 text-center">
                      No gender-tagged student marksheets in this filter scope.
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse text-xs">
                        <thead>
                          <tr className="border-b border-slate-200 text-slate-500">
                            <th className="py-2 pr-3">Subject</th>
                            <th className="py-2 px-3 text-right">Girls Mean</th>
                            <th className="py-2 px-3 text-right">Boys Mean</th>
                            <th className="py-2 pl-3 text-right">Diff (G - B)</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200">
                          {genderBreakdown.subjectComparison.map((row) => {
                            const diff =
                              row.girlMean !== null && row.boyMean !== null
                                ? row.girlMean - row.boyMean
                                : null;
                            return (
                              <tr key={row.subject}>
                                <td className="py-2 pr-3 font-medium text-slate-900">
                                  {row.subject}
                                </td>
                                <td className="py-2 px-3 text-right font-mono-tabular">
                                  {row.girlMean !== null ? row.girlMean.toFixed(1) : '—'}
                                </td>
                                <td className="py-2 px-3 text-right font-mono-tabular">
                                  {row.boyMean !== null ? row.boyMean.toFixed(1) : '—'}
                                </td>
                                <td className="py-2 pl-3 text-right font-mono-tabular font-semibold">
                                  {diff !== null
                                    ? `${diff >= 0 ? '+' : ''}${diff.toFixed(1)}`
                                    : '—'}
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
};
