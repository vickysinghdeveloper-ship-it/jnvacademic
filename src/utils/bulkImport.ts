import {
  AcademicWing,
  ActivitySubjectInput,
  CoScholasticGrade,
  MarksheetRecord,
  MathsLevel,
  ScholasticSubjectInput,
  StudentArea,
  StudentCategory,
  StudentGender,
} from '../types/marksheet';
import {
  clampNum,
  createBlankMarksheet,
  getWingForClass,
  inferSubjectTheoryPractical,
} from './calculations';

export type BulkImportMode = 'master' | 'biodata' | 'term1' | 'term2' | 'coscholastic';

export interface BulkImportContext {
  mode: BulkImportMode;
  className: string;
  section: string;
  session: string;
  issueDate: string;
  t1WorkingDays: number;
  t2WorkingDays: number;
  userUid: string;
  subjectIndex: number;
  subjectTemplates: ScholasticSubjectInput[];
  activityTemplates: ActivitySubjectInput[];
  allowCreateMissingInMarksMode: boolean;
}

export interface BulkPreviewRow {
  lineNumber: number;
  rollNo: string;
  studentName: string;
  status: 'update' | 'create' | 'unmatched' | 'error';
  warning?: string;
  error?: string;
}

export interface BulkImportResult {
  nextRows: MarksheetRecord[];
  previewRows: BulkPreviewRow[];
  updatedCount: number;
  createdCount: number;
  warningCount: number;
  errorCount: number;
}

export interface TemplateSpec {
  headers: string[];
  sampleRow: string[];
  description: string;
}

function normalizeHeaderKey(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/\([^)]*\)/g, '')
    .replace(/[^a-z0-9]+/g, '');
}

const HEADER_ALIASES: Record<string, string> = {
  roll: 'rollno',
  rno: 'rollno',
  rollnumber: 'rollno',
  studentrollno: 'rollno',
  studentrollnumber: 'rollno',
  name: 'studentname',
  student: 'studentname',
  fullname: 'studentname',
  aprid: 'apaarid',
  apaar: 'apaarid',
  fathersname: 'fathername',
  father: 'fathername',
  mothersname: 'mothername',
  mother: 'mothername',
  dateofbirth: 'dob',
  birthdate: 'dob',
  sex: 'gender',
  cat: 'category',
  caste: 'category',
  locality: 'area',
  housename: 'house',
  mathlevel: 'mathslevel',
  halfyearly: 'hy',
  annual: 'yearly',
  yr: 'yearly',
  attendedt1: 't1attended',
  attendedt2: 't2attended',
  achievements: 'achievement',
};

function canonicalHeaderKey(raw: string): string {
  const norm = normalizeHeaderKey(raw);
  return HEADER_ALIASES[norm] || norm;
}

export function normalizeRollKey(rollNo: string): string {
  return rollNo.trim().toUpperCase();
}

function normalizeNameKey(name: string): string {
  return name.trim().toUpperCase().replace(/\s+/g, ' ');
}

function shortPrefix(name: string): string {
  const clean = name.trim().replace(/[^a-zA-Z0-9]+/g, '_').replace(/^_|_$/g, '');
  return clean || 'Subj';
}

export function parseSpreadsheetRows(rawText: string): string[][] {
  const text = rawText.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const rawLines = text.split('\n').filter((l) => l.trim().length > 0);
  if (rawLines.length === 0) return [];

  // Prefer tab-delimited if tabs are present anywhere (Excel/Sheets direct copy-paste)
  const hasTabs = rawLines.some((l) => l.includes('\t'));
  if (hasTabs) {
    return rawLines.map((line) =>
      line.split('\t').map((cell) => cell.trim().replace(/^"|"$/g, ''))
    );
  }

  // RFC-4180 CSV parser for comma-separated data
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell.trim());
      cell = '';
    } else if (ch === '\n') {
      row.push(cell.trim());
      if (row.some((c) => c.length > 0)) {
        rows.push(row);
      }
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }

  row.push(cell.trim());
  if (row.some((c) => c.length > 0)) {
    rows.push(row);
  }
  return rows;
}

function parseNum(raw: string | undefined, fallback: number, min: number, max: number): number {
  if (raw === undefined || raw.trim() === '') return fallback;
  const n = Number(raw.trim());
  if (!Number.isFinite(n)) return fallback;
  return clampNum(n, min, max);
}

function parseGender(raw: string | undefined, fallback: StudentGender): StudentGender {
  const s = (raw ?? '').trim().toLowerCase();
  if (!s) return fallback;
  if (s === 'm' || s === 'male' || s === 'boy') return 'Male';
  if (s === 'f' || s === 'female' || s === 'girl') return 'Female';
  return fallback;
}

function parseCategory(raw: string | undefined, fallback: StudentCategory): StudentCategory {
  const s = (raw ?? '').trim().toUpperCase();
  if (!s) return fallback;
  if (s === 'GEN' || s === 'GENERAL' || s === 'UR') return 'GEN';
  if (s === 'OBC' || s === 'SC' || s === 'ST') return s;
  return fallback;
}

function parseArea(raw: string | undefined, fallback: StudentArea): StudentArea {
  const s = (raw ?? '').trim().toUpperCase();
  if (!s) return fallback;
  if (s === 'RURAL' || s === 'URBAN') return s;
  return fallback;
}

function parseMathsLevel(raw: string | undefined, fallback: MathsLevel): MathsLevel {
  const s = (raw ?? '').trim().toUpperCase();
  if (!s) return fallback;
  if (s === 'BASIC') return 'BASIC';
  if (s === 'STANDARD' || s === 'STD') return 'STANDARD';
  return fallback;
}

function parseCoGrade(raw: string | undefined, fallback: CoScholasticGrade): CoScholasticGrade {
  const s = (raw ?? '').trim().toUpperCase();
  if (s === 'A' || s === 'B' || s === 'C') return s;
  return fallback;
}

function parseYesNo(raw: string | undefined, fallback: 'YES' | 'NO'): 'YES' | 'NO' {
  const s = (raw ?? '').trim().toUpperCase();
  if (s === 'N' || s === 'NO' || s === 'FALSE' || s === '0') return 'NO';
  if (s === 'Y' || s === 'YES' || s === 'TRUE' || s === '1') return 'YES';
  return fallback;
}

function getSubjectTerm1Headers(
  sub: ScholasticSubjectInput,
  wing: AcademicWing,
  withPrefix: boolean
): { headers: string[]; sample: string[] } {
  const p = withPrefix ? `${shortPrefix(sub.name)}_T1_` : '';
  const { maxTheory, maxPractical } = inferSubjectTheoryPractical(
    sub.name,
    wing,
    sub.subjectType ?? 'main'
  );
  const thMax = sub.maxTheory && sub.maxTheory > 0 ? sub.maxTheory : maxTheory;
  const prMax =
    typeof sub.maxPractical === 'number' && sub.maxPractical >= 0 ? sub.maxPractical : maxPractical;

  if (wing === 'middle') {
    return {
      headers: [
        `${p}PWT1(40)`,
        `${p}PWT2(40)`,
        `${p}Mult(10)`,
        `${p}Port(10)`,
        `${p}Enr(10)`,
        `${p}HY(80)`,
      ],
      sample: ['34', '36', '10', '10', '10', '68'],
    };
  }
  if (wing === 'secondary') {
    if (sub.subjectType === 'skill') {
      return {
        headers: [`${p}Theory(50)`, `${p}Practical(50)`],
        sample: ['43', '47'],
      };
    }
    return {
      headers: [
        `${p}PWT1(40)`,
        `${p}PWT2(40)`,
        `${p}MA(5)`,
        `${p}PF(5)`,
        `${p}SEA(5)`,
        `${p}HY(80)`,
      ],
      sample: ['34', '36', '5', '5', '5', '68'],
    };
  }
  return {
    headers: [
      `${p}UT1(40)`,
      `${p}UT2(40)`,
      `${p}HY_Th(${thMax})`,
      `${p}HY_Pr(${prMax})`,
    ],
    sample: [
      '32',
      '35',
      String(Math.round(thMax * 0.78)),
      prMax > 0 ? String(Math.round(prMax * 0.9)) : '0',
    ],
  };
}

function getSubjectTerm2Headers(
  sub: ScholasticSubjectInput,
  wing: AcademicWing,
  withPrefix: boolean
): { headers: string[]; sample: string[] } {
  const p = withPrefix ? `${shortPrefix(sub.name)}_T2_` : '';
  const { maxTheory, maxPractical } = inferSubjectTheoryPractical(
    sub.name,
    wing,
    sub.subjectType ?? 'main'
  );
  const thMax = sub.maxTheory && sub.maxTheory > 0 ? sub.maxTheory : maxTheory;
  const prMax =
    typeof sub.maxPractical === 'number' && sub.maxPractical >= 0 ? sub.maxPractical : maxPractical;

  if (wing === 'middle') {
    return {
      headers: [
        `${p}PWT3(40)`,
        `${p}PWT4(40)`,
        `${p}Mult(10)`,
        `${p}Port(10)`,
        `${p}Enr(10)`,
        `${p}Yearly(80)`,
      ],
      sample: ['35', '37', '10', '10', '10', '71'],
    };
  }
  if (wing === 'secondary') {
    if (sub.subjectType === 'skill') {
      return {
        headers: [`${p}Theory(50)`, `${p}Practical(50)`],
        sample: ['45', '48'],
      };
    }
    return {
      headers: [
        `${p}PWT3(40)`,
        `${p}PWT4(40)`,
        `${p}MA(5)`,
        `${p}PF(5)`,
        `${p}SEA(5)`,
        `${p}Yearly(80)`,
      ],
      sample: ['35', '37', '5', '5', '5', '72'],
    };
  }
  return {
    headers: [
      `${p}UT3(40)`,
      `${p}UT4(40)`,
      `${p}Ann_Th(${thMax})`,
      `${p}Ann_Pr(${prMax})`,
    ],
    sample: [
      '34',
      '36',
      String(Math.round(thMax * 0.82)),
      prMax > 0 ? String(Math.round(prMax * 0.93)) : '0',
    ],
  };
}

function getCoScholasticTailHeaders(
  wing: AcademicWing,
  activities: ActivitySubjectInput[]
): { headers: string[]; sample: string[] } {
  if (wing === 'middle') {
    const actHeaders: string[] = [];
    const actSample: string[] = [];
    activities.forEach((act) => {
      const p = shortPrefix(act.name);
      actHeaders.push(
        `${p}_T1_Note(10)`,
        `${p}_T1_Port(10)`,
        `${p}_T1_Proj(10)`,
        `${p}_T1_Demo(10)`,
        `${p}_T1_Oral(10)`,
        `${p}_T1_HY(50)`,
        `${p}_T2_Note(10)`,
        `${p}_T2_Port(10)`,
        `${p}_T2_Proj(10)`,
        `${p}_T2_Demo(10)`,
        `${p}_T2_Oral(10)`,
        `${p}_T2_Yr(50)`
      );
      actSample.push('10', '10', '10', '10', '10', '42', '10', '10', '10', '10', '10', '45');
    });
    return {
      headers: [
        ...actHeaders,
        'Comm_T1(A/B/C)',
        'Comm_T2(A/B/C)',
        'Disc_T1(A/B/C)',
        'Disc_T2(A/B/C)',
        'T1_Attended',
        'T2_Attended',
        'Achievement',
      ],
      sample: [...actSample, 'A', 'A', 'A', 'A', '95', '115', 'Active participant in school clubs.'],
    };
  }

  if (wing === 'secondary') {
    return {
      headers: [
        'SEWA_T1',
        'SEWA_T2',
        'HPE_T1',
        'HPE_T2',
        'Art_T1',
        'Art_T2',
        'Bagless_Vac(YES/NO)',
        'Bagless_Sch(YES/NO)',
        'Disc_T1(A/B/C)',
        'Disc_T2(A/B/C)',
        'T1_Attended',
        'T2_Attended',
        'Achievement',
      ],
      sample: ['A', 'A', 'A', 'A', 'A', 'A', 'YES', 'YES', 'A', 'A', '95', '115', 'Consistent academic & co-curricular performance.'],
    };
  }

  return {
    headers: [
      'SEWA_T1',
      'SEWA_T2',
      'HPE_T1',
      'HPE_T2',
      'GenStudies_Grade',
      'Bagless_Vac(YES/NO)',
      'Bagless_Sch(YES/NO)',
      'Disc_T1(A/B/C)',
      'Disc_T2(A/B/C)',
      'T1_Attended',
      'T2_Attended',
      'Achievement',
    ],
    sample: ['A1', 'A1', 'A1', 'A1', 'A1', 'YES', 'YES', 'A', 'A', '96', '116', 'Active participant in Vidyalaya activities.'],
  };
}

export function getTemplateSpec(
  mode: BulkImportMode,
  className: string,
  subjects: ScholasticSubjectInput[],
  activities: ActivitySubjectInput[],
  subjectIndex: number
): TemplateSpec {
  const wing = getWingForClass(className);
  const bioHeaders = [
    'RollNo',
    'StudentName',
    'APAAR_ID',
    'FatherName',
    'MotherName',
    'DOB',
    'Gender',
    'Category',
    'Area',
    'House',
    ...(wing === 'secondary' ? ['MathsLevel'] : []),
  ];
  const bioSample = [
    '801',
    'AARAV PATEL',
    '241590814210',
    'MAHESHBHAI PATEL',
    'KAVITABEN PATEL',
    '14.05.2011',
    'Male',
    'OBC',
    'RURAL',
    'Aravali',
    ...(wing === 'secondary' ? ['STANDARD'] : []),
  ];

  if (mode === 'biodata') {
    return {
      headers: bioHeaders,
      sampleRow: bioSample,
      description:
        'Imports/updates Bio-Data & Demographics matched by Roll No without erasing already-entered marks.',
    };
  }

  if (mode === 'term1') {
    const sub = subjects[subjectIndex] || subjects[0];
    const t1 = sub ? getSubjectTerm1Headers(sub, wing, false) : { headers: [], sample: [] };
    return {
      headers: ['RollNo', 'StudentName', ...t1.headers],
      sampleRow: ['801', 'AARAV PATEL', ...t1.sample],
      description: `Imports Term-1 marks for ${sub?.name || 'selected subject'} strictly matched by Roll No (with Name cross-check).`,
    };
  }

  if (mode === 'term2') {
    const sub = subjects[subjectIndex] || subjects[0];
    const t2 = sub ? getSubjectTerm2Headers(sub, wing, false) : { headers: [], sample: [] };
    return {
      headers: ['RollNo', 'StudentName', ...t2.headers],
      sampleRow: ['801', 'AARAV PATEL', ...t2.sample],
      description: `Imports Term-2 marks for ${sub?.name || 'selected subject'} strictly matched by Roll No (with Name cross-check).`,
    };
  }

  if (mode === 'coscholastic') {
    const tail = getCoScholasticTailHeaders(wing, activities);
    return {
      headers: ['RollNo', 'StudentName', ...tail.headers],
      sampleRow: ['801', 'AARAV PATEL', ...tail.sample],
      description:
        wing === 'middle'
          ? 'Imports all 3 Activity subjects (T1 & T2), Community/Discipline grades, Attendance & Achievement matched by Roll No.'
          : 'Imports SEWA, HPE, Art/Gen. Studies, Bagless Days, Discipline, Attendance & Achievement matched by Roll No.',
    };
  }

  // master mode: All-in-one complete workbook export/import
  const headers: string[] = [...bioHeaders];
  const sampleRow: string[] = [...bioSample];

  subjects.forEach((sub) => {
    const t1 = getSubjectTerm1Headers(sub, wing, true);
    const t2 = getSubjectTerm2Headers(sub, wing, true);
    headers.push(...t1.headers, ...t2.headers);
    sampleRow.push(...t1.sample, ...t2.sample);
  });

  const tail = getCoScholasticTailHeaders(wing, activities);
  headers.push(...tail.headers);
  sampleRow.push(...tail.sample);

  return {
    headers,
    sampleRow,
    description:
      'Complete All-in-One Excel/CSV sheet: Bio-Data + Term-1 & Term-2 marks for ALL subjects + Activities/Co-Scholastic + Attendance in one upload.',
  };
}

export function exportRowsToMasterCsv(
  rows: MarksheetRecord[],
  className: string,
  section: string,
  session: string
): void {
  const wing = getWingForClass(className);
  const first = rows[0] || createBlankMarksheet('export', session, className, section);
  const spec = getTemplateSpec(
    'master',
    className,
    first.scholasticSubjects,
    first.activitySubjects,
    0
  );

  const escapeCsv = (v: unknown) => {
    const s = String(v ?? '');
    if (s.includes(',') || s.includes('"') || s.includes('\n')) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };

  const dataRows = rows
    .filter((r) => r.rollNo.trim() || r.studentName.trim())
    .map((r) => {
      const cols: (string | number)[] = [
        r.rollNo,
        r.studentName,
        r.apaarId,
        r.fatherName,
        r.motherName,
        r.dob,
        r.gender || '',
        r.category || '',
        r.area || '',
        r.houseName || 'Aravali',
        ...(wing === 'secondary' ? [r.wingExtras?.mathsLevel || 'STANDARD'] : []),
      ];

      r.scholasticSubjects.forEach((sub) => {
        if (wing === 'middle') {
          cols.push(
            sub.term1.pwt1,
            sub.term1.pwt2,
            sub.term1.multiple,
            sub.term1.portfolio,
            sub.term1.enrichment,
            sub.term1.halfYearly80,
            sub.term2.pwt3,
            sub.term2.pwt4,
            sub.term2.multiple,
            sub.term2.portfolio,
            sub.term2.enrichment,
            sub.term2.yearly80
          );
        } else if (wing === 'secondary') {
          if (sub.subjectType === 'skill') {
            cols.push(
              sub.term1.halfYearly80,
              sub.term1.practical ?? 0,
              sub.term2.yearly80,
              sub.term2.practical ?? 0
            );
          } else {
            cols.push(
              sub.term1.pwt1,
              sub.term1.pwt2,
              sub.term1.multiple,
              sub.term1.portfolio,
              sub.term1.enrichment,
              sub.term1.halfYearly80,
              sub.term2.pwt3,
              sub.term2.pwt4,
              sub.term2.multiple,
              sub.term2.portfolio,
              sub.term2.enrichment,
              sub.term2.yearly80
            );
          }
        } else {
          cols.push(
            sub.term1.pwt1,
            sub.term1.pwt2,
            sub.term1.halfYearly80,
            sub.term1.practical ?? 0,
            sub.term2.pwt3,
            sub.term2.pwt4,
            sub.term2.yearly80,
            sub.term2.practical ?? 0
          );
        }
      });

      if (wing === 'middle') {
        r.activitySubjects.forEach((act) => {
          cols.push(
            act.term1.activityNotebook,
            act.term1.portfolio,
            act.term1.project,
            act.term1.demonstration,
            act.term1.oral,
            act.term1.halfYearly50,
            act.term2.activityNotebook,
            act.term2.portfolio,
            act.term2.project,
            act.term2.demonstration,
            act.term2.oral,
            act.term2.yearly50
          );
        });
        cols.push(
          r.coScholastic.term1Community,
          r.coScholastic.term2Community,
          r.coScholastic.term1Discipline,
          r.coScholastic.term2Discipline,
          r.attendance.term1Attended,
          r.attendance.term2Attended,
          r.outstandingAchievement || ''
        );
      } else if (wing === 'secondary') {
        cols.push(
          r.wingExtras?.sewaT1 || 'A',
          r.wingExtras?.sewaT2 || 'A',
          r.wingExtras?.hpeT1 || 'A',
          r.wingExtras?.hpeT2 || 'A',
          r.wingExtras?.artT1 || 'A',
          r.wingExtras?.artT2 || 'A',
          r.wingExtras?.baglessVacation || 'YES',
          r.wingExtras?.baglessSchool || 'YES',
          r.coScholastic.term1Discipline,
          r.coScholastic.term2Discipline,
          r.attendance.term1Attended,
          r.attendance.term2Attended,
          r.outstandingAchievement || ''
        );
      } else {
        cols.push(
          r.wingExtras?.sewaT1 || 'A1',
          r.wingExtras?.sewaT2 || 'A1',
          r.wingExtras?.hpeT1 || 'A1',
          r.wingExtras?.hpeT2 || 'A1',
          r.wingExtras?.generalStudiesGrade || 'A1',
          r.wingExtras?.baglessVacation || 'YES',
          r.wingExtras?.baglessSchool || 'YES',
          r.coScholastic.term1Discipline,
          r.coScholastic.term2Discipline,
          r.attendance.term1Attended,
          r.attendance.term2Attended,
          r.outstandingAchievement || ''
        );
      }

      return cols.map(escapeCsv).join(',');
    });

  const csv = [spec.headers.map(escapeCsv).join(','), ...dataRows].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `JNV_Narmada_Master_${className}-${section}_${session}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function applySubjectTerm1Cells(
  sub: ScholasticSubjectInput,
  wing: AcademicWing,
  cells: (string | undefined)[]
): { nextSub: ScholasticSubjectInput; consumed: number } {
  const { maxTheory, maxPractical } = inferSubjectTheoryPractical(
    sub.name,
    wing,
    sub.subjectType ?? 'main'
  );
  const thMax = sub.maxTheory && sub.maxTheory > 0 ? sub.maxTheory : maxTheory;
  const prMax =
    typeof sub.maxPractical === 'number' && sub.maxPractical >= 0 ? sub.maxPractical : maxPractical;

  if (wing === 'middle') {
    return {
      consumed: 6,
      nextSub: {
        ...sub,
        term1: {
          ...sub.term1,
          pwt1: parseNum(cells[0], sub.term1.pwt1, 0, 40),
          pwt2: parseNum(cells[1], sub.term1.pwt2, 0, 40),
          multiple: parseNum(cells[2], sub.term1.multiple, 0, 10),
          portfolio: parseNum(cells[3], sub.term1.portfolio, 0, 10),
          enrichment: parseNum(cells[4], sub.term1.enrichment, 0, 10),
          halfYearly80: parseNum(cells[5], sub.term1.halfYearly80, 0, 80),
        },
      },
    };
  }

  if (wing === 'secondary') {
    if (sub.subjectType === 'skill') {
      return {
        consumed: 2,
        nextSub: {
          ...sub,
          term1: {
            ...sub.term1,
            halfYearly80: parseNum(cells[0], sub.term1.halfYearly80, 0, 50),
            practical: parseNum(cells[1], sub.term1.practical ?? 0, 0, 50),
          },
        },
      };
    }
    return {
      consumed: 6,
      nextSub: {
        ...sub,
        term1: {
          ...sub.term1,
          pwt1: parseNum(cells[0], sub.term1.pwt1, 0, 40),
          pwt2: parseNum(cells[1], sub.term1.pwt2, 0, 40),
          multiple: parseNum(cells[2], sub.term1.multiple, 0, 5),
          portfolio: parseNum(cells[3], sub.term1.portfolio, 0, 5),
          enrichment: parseNum(cells[4], sub.term1.enrichment, 0, 5),
          halfYearly80: parseNum(cells[5], sub.term1.halfYearly80, 0, 80),
        },
      },
    };
  }

  return {
    consumed: 4,
    nextSub: {
      ...sub,
      term1: {
        ...sub.term1,
        pwt1: parseNum(cells[0], sub.term1.pwt1, 0, 40),
        pwt2: parseNum(cells[1], sub.term1.pwt2, 0, 40),
        halfYearly80: parseNum(cells[2], sub.term1.halfYearly80, 0, thMax),
        practical:
          prMax > 0 ? parseNum(cells[3], sub.term1.practical ?? 0, 0, prMax) : 0,
      },
    },
  };
}

function applySubjectTerm2Cells(
  sub: ScholasticSubjectInput,
  wing: AcademicWing,
  cells: (string | undefined)[]
): { nextSub: ScholasticSubjectInput; consumed: number } {
  const { maxTheory, maxPractical } = inferSubjectTheoryPractical(
    sub.name,
    wing,
    sub.subjectType ?? 'main'
  );
  const thMax = sub.maxTheory && sub.maxTheory > 0 ? sub.maxTheory : maxTheory;
  const prMax =
    typeof sub.maxPractical === 'number' && sub.maxPractical >= 0 ? sub.maxPractical : maxPractical;

  if (wing === 'middle') {
    return {
      consumed: 6,
      nextSub: {
        ...sub,
        term2: {
          ...sub.term2,
          pwt3: parseNum(cells[0], sub.term2.pwt3, 0, 40),
          pwt4: parseNum(cells[1], sub.term2.pwt4, 0, 40),
          multiple: parseNum(cells[2], sub.term2.multiple, 0, 10),
          portfolio: parseNum(cells[3], sub.term2.portfolio, 0, 10),
          enrichment: parseNum(cells[4], sub.term2.enrichment, 0, 10),
          yearly80: parseNum(cells[5], sub.term2.yearly80, 0, 80),
        },
      },
    };
  }

  if (wing === 'secondary') {
    if (sub.subjectType === 'skill') {
      return {
        consumed: 2,
        nextSub: {
          ...sub,
          term2: {
            ...sub.term2,
            yearly80: parseNum(cells[0], sub.term2.yearly80, 0, 50),
            practical: parseNum(cells[1], sub.term2.practical ?? 0, 0, 50),
          },
        },
      };
    }
    return {
      consumed: 6,
      nextSub: {
        ...sub,
        term2: {
          ...sub.term2,
          pwt3: parseNum(cells[0], sub.term2.pwt3, 0, 40),
          pwt4: parseNum(cells[1], sub.term2.pwt4, 0, 40),
          multiple: parseNum(cells[2], sub.term2.multiple, 0, 5),
          portfolio: parseNum(cells[3], sub.term2.portfolio, 0, 5),
          enrichment: parseNum(cells[4], sub.term2.enrichment, 0, 5),
          yearly80: parseNum(cells[5], sub.term2.yearly80, 0, 80),
        },
      },
    };
  }

  return {
    consumed: 4,
    nextSub: {
      ...sub,
      term2: {
        ...sub.term2,
        pwt3: parseNum(cells[0], sub.term2.pwt3, 0, 40),
        pwt4: parseNum(cells[1], sub.term2.pwt4, 0, 40),
        yearly80: parseNum(cells[2], sub.term2.yearly80, 0, thMax),
        practical:
          prMax > 0 ? parseNum(cells[3], sub.term2.practical ?? 0, 0, prMax) : 0,
      },
    },
  };
}

function applyCoScholasticCells(
  rec: MarksheetRecord,
  wing: AcademicWing,
  cells: (string | undefined)[],
  t1Max: number,
  t2Max: number
): MarksheetRecord {
  let cursor = 0;

  if (wing === 'middle') {
    const nextActivities = rec.activitySubjects.map((act) => {
      const slice = cells.slice(cursor, cursor + 12);
      cursor += 12;
      return {
        ...act,
        term1: {
          activityNotebook: parseNum(slice[0], act.term1.activityNotebook, 0, 10),
          portfolio: parseNum(slice[1], act.term1.portfolio, 0, 10),
          project: parseNum(slice[2], act.term1.project, 0, 10),
          demonstration: parseNum(slice[3], act.term1.demonstration, 0, 10),
          oral: parseNum(slice[4], act.term1.oral, 0, 10),
          halfYearly50: parseNum(slice[5], act.term1.halfYearly50, 0, 50),
        },
        term2: {
          activityNotebook: parseNum(slice[6], act.term2.activityNotebook, 0, 10),
          portfolio: parseNum(slice[7], act.term2.portfolio, 0, 10),
          project: parseNum(slice[8], act.term2.project, 0, 10),
          demonstration: parseNum(slice[9], act.term2.demonstration, 0, 10),
          oral: parseNum(slice[10], act.term2.oral, 0, 10),
          yearly50: parseNum(slice[11], act.term2.yearly50, 0, 50),
        },
      };
    });

    const term1Community = parseCoGrade(cells[cursor], rec.coScholastic.term1Community);
    const term2Community = parseCoGrade(cells[cursor + 1], rec.coScholastic.term2Community);
    const term1Discipline = parseCoGrade(cells[cursor + 2], rec.coScholastic.term1Discipline);
    const term2Discipline = parseCoGrade(cells[cursor + 3], rec.coScholastic.term2Discipline);
    const term1Attended = parseNum(
      cells[cursor + 4],
      rec.attendance.term1Attended,
      0,
      t1Max || 366
    );
    const term2Attended = parseNum(
      cells[cursor + 5],
      rec.attendance.term2Attended,
      0,
      t2Max || 366
    );
    const ach = cells[cursor + 6];

    return {
      ...rec,
      activitySubjects: nextActivities,
      coScholastic: {
        term1Community,
        term2Community,
        term1Discipline,
        term2Discipline,
      },
      attendance: {
        ...rec.attendance,
        term1WorkingDays: t1Max,
        term2WorkingDays: t2Max,
        term1Attended,
        term2Attended,
      },
      outstandingAchievement:
        ach !== undefined && ach.trim() !== '' ? ach.trim() : rec.outstandingAchievement,
    };
  }

  if (wing === 'secondary') {
    const sewaT1 = cells[0]?.trim() || rec.wingExtras?.sewaT1 || 'A';
    const sewaT2 = cells[1]?.trim() || rec.wingExtras?.sewaT2 || 'A';
    const hpeT1 = cells[2]?.trim() || rec.wingExtras?.hpeT1 || 'A';
    const hpeT2 = cells[3]?.trim() || rec.wingExtras?.hpeT2 || 'A';
    const artT1 = cells[4]?.trim() || rec.wingExtras?.artT1 || 'A';
    const artT2 = cells[5]?.trim() || rec.wingExtras?.artT2 || 'A';
    const baglessVacation = parseYesNo(cells[6], rec.wingExtras?.baglessVacation || 'YES');
    const baglessSchool = parseYesNo(cells[7], rec.wingExtras?.baglessSchool || 'YES');
    const term1Discipline = parseCoGrade(cells[8], rec.coScholastic.term1Discipline);
    const term2Discipline = parseCoGrade(cells[9], rec.coScholastic.term2Discipline);
    const term1Attended = parseNum(cells[10], rec.attendance.term1Attended, 0, t1Max || 366);
    const term2Attended = parseNum(cells[11], rec.attendance.term2Attended, 0, t2Max || 366);
    const ach = cells[12];

    return {
      ...rec,
      wingExtras: {
        ...rec.wingExtras,
        sewaT1,
        sewaT2,
        hpeT1,
        hpeT2,
        artT1,
        artT2,
        baglessVacation,
        baglessSchool,
      },
      coScholastic: {
        ...rec.coScholastic,
        term1Discipline,
        term2Discipline,
      },
      attendance: {
        ...rec.attendance,
        term1WorkingDays: t1Max,
        term2WorkingDays: t2Max,
        term1Attended,
        term2Attended,
      },
      outstandingAchievement:
        ach !== undefined && ach.trim() !== '' ? ach.trim() : rec.outstandingAchievement,
    };
  }

  // senior_secondary
  const sewaT1 = cells[0]?.trim() || rec.wingExtras?.sewaT1 || 'A1';
  const sewaT2 = cells[1]?.trim() || rec.wingExtras?.sewaT2 || 'A1';
  const hpeT1 = cells[2]?.trim() || rec.wingExtras?.hpeT1 || 'A1';
  const hpeT2 = cells[3]?.trim() || rec.wingExtras?.hpeT2 || 'A1';
  const generalStudiesGrade = cells[4]?.trim() || rec.wingExtras?.generalStudiesGrade || 'A1';
  const baglessVacation = parseYesNo(cells[5], rec.wingExtras?.baglessVacation || 'YES');
  const baglessSchool = parseYesNo(cells[6], rec.wingExtras?.baglessSchool || 'YES');
  const term1Discipline = parseCoGrade(cells[7], rec.coScholastic.term1Discipline);
  const term2Discipline = parseCoGrade(cells[8], rec.coScholastic.term2Discipline);
  const term1Attended = parseNum(cells[9], rec.attendance.term1Attended, 0, t1Max || 366);
  const term2Attended = parseNum(cells[10], rec.attendance.term2Attended, 0, t2Max || 366);
  const ach = cells[11];

  return {
    ...rec,
    wingExtras: {
      ...rec.wingExtras,
      sewaT1,
      sewaT2,
      hpeT1,
      hpeT2,
      generalStudiesGrade,
      baglessVacation,
      baglessSchool,
    },
    coScholastic: {
      ...rec.coScholastic,
      term1Discipline,
      term2Discipline,
    },
    attendance: {
      ...rec.attendance,
      term1WorkingDays: t1Max,
      term2WorkingDays: t2Max,
      term1Attended,
      term2Attended,
    },
    outstandingAchievement:
      ach !== undefined && ach.trim() !== '' ? ach.trim() : rec.outstandingAchievement,
  };
}

export function previewAndApplyBulkImport(
  rawText: string,
  currentRows: MarksheetRecord[],
  ctx: BulkImportContext
): BulkImportResult {
  const parsedGrid = parseSpreadsheetRows(rawText);
  if (parsedGrid.length === 0) {
    return {
      nextRows: currentRows,
      previewRows: [],
      updatedCount: 0,
      createdCount: 0,
      warningCount: 0,
      errorCount: 0,
    };
  }

  const wing = getWingForClass(ctx.className);
  const spec = getTemplateSpec(
    ctx.mode,
    ctx.className,
    ctx.subjectTemplates,
    ctx.activityTemplates,
    ctx.subjectIndex
  );

  // Detect header row cleanly
  const firstRow = parsedGrid[0] || [];
  const h0 = canonicalHeaderKey(firstRow[0] || '');
  const h1 = canonicalHeaderKey(firstRow[1] || '');
  const hasHeader =
    (h0.includes('roll') || h0 === 'rno') &&
    (h1.includes('name') || h1.includes('student'));

  // Build header-aware column remapping if header matches expected template headers
  let colMap: number[] = spec.headers.map((_, i) => i);
  if (hasHeader) {
    const incomingHeadersNorm = firstRow.map(canonicalHeaderKey);
    const matchedIndices = spec.headers.map((expectedH) => {
      const targetNorm = canonicalHeaderKey(expectedH);
      return incomingHeadersNorm.findIndex((ih) => ih === targetNorm);
    });
    const exactMatchCount = matchedIndices.filter((idx) => idx >= 0).length;
    // If >= 3 columns matched by header name, map missing columns to -1 (preserve existing data)
    // rather than risking reading an adjacent unrelated column by position.
    colMap = matchedIndices.map((found, fallbackIdx) => {
      if (found >= 0) return found;
      return exactMatchCount >= 3 ? -1 : fallbackIdx;
    });
  }

  const dataRows = hasHeader ? parsedGrid.slice(1) : parsedGrid;

  // Keep existing non-blank rows intact and build Roll No -> Row Index map
  const workingRows = currentRows.filter((r) => r.rollNo.trim() || r.studentName.trim());
  const rollIndexMap = new Map<string, number>();
  workingRows.forEach((r, idx) => {
    const key = normalizeRollKey(r.rollNo);
    if (key && !rollIndexMap.has(key)) {
      rollIndexMap.set(key, idx);
    }
  });

  const seenPastedRolls = new Set<string>();
  const previewRows: BulkPreviewRow[] = [];
  let updatedCount = 0;
  let createdCount = 0;
  let warningCount = 0;
  let errorCount = 0;

  dataRows.forEach((rawCells, rowIdx) => {
    const lineNumber = hasHeader ? rowIdx + 2 : rowIdx + 1;
    const mappedCells = colMap.map((sourceIdx) =>
      sourceIdx >= 0 ? rawCells[sourceIdx] : undefined
    );
    const rollNo = (mappedCells[0] ?? '').trim();
    const studentName = (mappedCells[1] ?? '').trim();
    const rollKey = normalizeRollKey(rollNo);

    if (!rollNo) {
      errorCount++;
      previewRows.push({
        lineNumber,
        rollNo: '—',
        studentName: studentName || '—',
        status: 'error',
        error: 'Missing Roll No (required for exact matching).',
      });
      return;
    }

    if (seenPastedRolls.has(rollKey)) {
      errorCount++;
      previewRows.push({
        lineNumber,
        rollNo,
        studentName: studentName || '—',
        status: 'error',
        error: `Duplicate Roll No "${rollNo}" in pasted data.`,
      });
      return;
    }
    seenPastedRolls.add(rollKey);

    const existingIdx = rollIndexMap.get(rollKey);
    const isExisting = existingIdx !== undefined;

    if (!isExisting && ctx.mode !== 'master' && ctx.mode !== 'biodata' && !ctx.allowCreateMissingInMarksMode) {
      warningCount++;
      previewRows.push({
        lineNumber,
        rollNo,
        studentName: studentName || '—',
        status: 'unmatched',
        warning: `Roll No ${rollNo} not in current roster (enable "Create missing rows" or upload Bio-Data first).`,
      });
      return;
    }

    let warning: string | undefined;
    if (isExisting) {
      const existingName = workingRows[existingIdx].studentName.trim();
      if (
        studentName &&
        existingName &&
        normalizeNameKey(studentName) !== normalizeNameKey(existingName)
      ) {
        warning = `Name differs: Roster "${existingName}" vs Sheet "${studentName}"`;
        warningCount++;
      }
    }

    let target: MarksheetRecord;
    if (isExisting) {
      target = { ...workingRows[existingIdx] };
    } else {
      const blank = createBlankMarksheet(userUidOrFallback(ctx.userUid), ctx.session, ctx.className, ctx.section);
      target = {
        ...blank,
        rollNo,
        studentName: studentName || `Student ${rollNo}`,
        issueDate: ctx.issueDate,
        attendance: {
          ...blank.attendance,
          term1WorkingDays: ctx.t1WorkingDays,
          term2WorkingDays: ctx.t2WorkingDays,
        },
      };
    }

    // Apply columns by mode
    if (ctx.mode === 'biodata' || ctx.mode === 'master') {
      const bioLen = wing === 'secondary' ? 11 : 10;
      target = {
        ...target,
        rollNo,
        studentName: studentName || target.studentName,
        apaarId: mappedCells[2] !== undefined && mappedCells[2].trim() !== '' ? mappedCells[2].trim() : target.apaarId,
        fatherName:
          mappedCells[3] !== undefined && mappedCells[3].trim() !== ''
            ? mappedCells[3].trim()
            : target.fatherName,
        motherName:
          mappedCells[4] !== undefined && mappedCells[4].trim() !== ''
            ? mappedCells[4].trim()
            : target.motherName,
        dob: mappedCells[5] !== undefined && mappedCells[5].trim() !== '' ? mappedCells[5].trim() : target.dob,
        gender: parseGender(mappedCells[6], target.gender || ''),
        category: parseCategory(mappedCells[7], target.category || ''),
        area: parseArea(mappedCells[8], target.area || ''),
        houseName:
          mappedCells[9] !== undefined && mappedCells[9].trim() !== ''
            ? mappedCells[9].trim()
            : target.houseName || 'Aravali',
        wingExtras:
          wing === 'secondary'
            ? {
                ...target.wingExtras,
                mathsLevel: parseMathsLevel(
                  mappedCells[10],
                  target.wingExtras?.mathsLevel || 'STANDARD'
                ),
              }
            : target.wingExtras,
      };

      if (ctx.mode === 'master') {
        let cursor = bioLen;
        const nextSubjects = target.scholasticSubjects.map((sub) => {
          const t1Res = applySubjectTerm1Cells(sub, wing, mappedCells.slice(cursor));
          cursor += t1Res.consumed;
          const t2Res = applySubjectTerm2Cells(t1Res.nextSub, wing, mappedCells.slice(cursor));
          cursor += t2Res.consumed;
          return t2Res.nextSub;
        });
        target = {
          ...target,
          scholasticSubjects: nextSubjects,
        };
        target = applyCoScholasticCells(
          target,
          wing,
          mappedCells.slice(cursor),
          ctx.t1WorkingDays,
          ctx.t2WorkingDays
        );
      }
    } else if (ctx.mode === 'term1') {
      target = {
        ...target,
        scholasticSubjects: target.scholasticSubjects.map((sub, si) =>
          si === ctx.subjectIndex
            ? applySubjectTerm1Cells(sub, wing, mappedCells.slice(2)).nextSub
            : sub
        ),
      };
    } else if (ctx.mode === 'term2') {
      target = {
        ...target,
        scholasticSubjects: target.scholasticSubjects.map((sub, si) =>
          si === ctx.subjectIndex
            ? applySubjectTerm2Cells(sub, wing, mappedCells.slice(2)).nextSub
            : sub
        ),
      };
    } else if (ctx.mode === 'coscholastic') {
      target = applyCoScholasticCells(
        target,
        wing,
        mappedCells.slice(2),
        ctx.t1WorkingDays,
        ctx.t2WorkingDays
      );
    }

    if (isExisting) {
      workingRows[existingIdx] = target;
      updatedCount++;
      previewRows.push({
        lineNumber,
        rollNo,
        studentName: target.studentName,
        status: 'update',
        warning,
      });
    } else {
      rollIndexMap.set(rollKey, workingRows.length);
      workingRows.push(target);
      createdCount++;
      previewRows.push({
        lineNumber,
        rollNo,
        studentName: target.studentName,
        status: 'create',
        warning,
      });
    }
  });

  const sortedRows = [...workingRows].sort((a, b) =>
    a.rollNo.localeCompare(b.rollNo, undefined, { numeric: true })
  );

  return {
    nextRows: sortedRows.length > 0 ? sortedRows : currentRows,
    previewRows,
    updatedCount,
    createdCount,
    warningCount,
    errorCount,
  };
}

function userUidOrFallback(uid: string): string {
  return uid || 'local';
}
