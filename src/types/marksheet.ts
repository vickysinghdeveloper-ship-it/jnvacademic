export type UserRole = 'pending' | 'teacher' | 'admin';
export type StudentGender = '' | 'Male' | 'Female';
export type StudentArea = '' | 'RURAL' | 'URBAN';
export type StudentCategory = '' | 'GEN' | 'OBC' | 'SC' | 'ST';
export type AcademicWing = 'middle' | 'secondary' | 'senior_secondary';
export type MathsLevel = '' | 'STANDARD' | 'BASIC';
export type SubjectRoleType = 'main' | 'fourth_lang' | 'skill' | 'additional';

export interface UserProfile {
  uid: string;
  displayName: string;
  role: UserRole;
  assignedClass: string;
  assignedSection: string;
  inviteId?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface TeacherInvite {
  inviteId: string;
  email: string;
  displayName: string;
  role: 'teacher';
  assignedClass: string;
  assignedSection: string;
  status: 'invited' | 'claimed';
  claimedBy: string;
  createdBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface TeacherWithEmail extends UserProfile {
  email: string;
}

export interface SchoolSettings {
  affiliationNo: string;
  schoolCode: string;
  samitiHeader: string;
  schoolNameHi: string;
  addressHi: string;
  schoolNameEn: string;
  addressEn: string;
  website: string;
  email: string;
  defaultSession: string;
  isPmShri?: boolean;
  updatedBy?: string;
  updatedAt?: unknown;
}

export interface ScholasticTerm1Input {
  pwt1: number; // Max 40 (PWT-1 or UT-1)
  pwt2: number; // Max 40 (PWT-2 or UT-2)
  multiple: number; // Max 10 (VI-VIII) or 5 (IX-X)
  portfolio: number; // Max 10 (VI-VIII) or 5 (IX-X)
  enrichment: number; // Max 10 (VI-VIII) or 5 (IX-X)
  halfYearly80: number; // Max 80 (or 50/60/70 depending on maxTheory)
  practical?: number; // Skill subject (50) or XI-XII practical (20/30/40/50)
}

export interface ScholasticTerm2Input {
  pwt3: number; // Max 40 (PWT-3 or UT-3)
  pwt4: number; // Max 40 (PWT-4 or UT-4)
  multiple: number; // Max 10 (VI-VIII) or 5 (IX-X)
  portfolio: number; // Max 10 (VI-VIII) or 5 (IX-X)
  enrichment: number; // Max 10 (VI-VIII) or 5 (IX-X)
  yearly80: number; // Max 80 (or 50/60/70 depending on maxTheory)
  practical?: number; // Skill subject (50) or XI-XII practical (20/30/40/50)
}

export interface ScholasticSubjectInput {
  name: string;
  subjectType?: SubjectRoleType;
  maxTheory?: number; // 80 default; 70/60/50 for practical subjects
  maxPractical?: number; // 0 default; 50 skill; 20/30/40/50 for XI-XII
  term1: ScholasticTerm1Input;
  term2: ScholasticTerm2Input;
}

export interface ActivityTerm1Input {
  activityNotebook: number; // Max 10
  portfolio: number; // Max 10
  project: number; // Max 10
  demonstration: number; // Max 10
  oral: number; // Max 10
  halfYearly50: number; // Max 50
}

export interface ActivityTerm2Input {
  activityNotebook: number; // Max 10
  portfolio: number; // Max 10
  project: number; // Max 10
  demonstration: number; // Max 10
  oral: number; // Max 10
  yearly50: number; // Max 50
}

export interface ActivitySubjectInput {
  name: string;
  term1: ActivityTerm1Input;
  term2: ActivityTerm2Input;
}

export type CoScholasticGrade = 'A' | 'B' | 'C';

export interface CoScholasticGrading {
  term1Community: CoScholasticGrade;
  term1Discipline: CoScholasticGrade;
  term2Community: CoScholasticGrade;
  term2Discipline: CoScholasticGrade;
}

export interface WingExtras {
  mathsLevel?: MathsLevel;
  baglessVacation?: 'YES' | 'NO';
  baglessSchool?: 'YES' | 'NO';
  sewaT1?: string;
  sewaT2?: string;
  artT1?: string;
  artT2?: string;
  hpeT1?: string;
  hpeT2?: string;
  generalStudiesGrade?: string;
}

export interface AttendanceRecord {
  term1WorkingDays: number;
  term1Attended: number;
  term2WorkingDays: number;
  term2Attended: number;
}

export interface StudentRecord {
  id: string;
  rollNo: string;
  apaarId: string;
  studentName: string;
  motherName: string;
  fatherName: string;
  dob: string;
  gender?: StudentGender;
  area?: StudentArea;
  category?: StudentCategory;
  bloodGroup?: string;
  contactNo?: string;
  address?: string;
  houseName: string;
  currentClass: string;
  section: string;
  wing?: AcademicWing;
  stream?: string;
  photoDataUrl: string;
  createdBy: string;
  updatedBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type MarksheetStatus = 'draft' | 'finalized';

export interface MarksheetRecord {
  id: string;
  studentId: string;
  academicSession: string;
  wing?: AcademicWing;
  stream?: string;
  className: string;
  section: string;
  rollNo: string;
  apaarId: string;
  studentName: string;
  motherName: string;
  fatherName: string;
  dob: string;
  gender?: StudentGender;
  area?: StudentArea;
  category?: StudentCategory;
  bloodGroup?: string;
  contactNo?: string;
  address?: string;
  houseName: string;
  photoDataUrl: string;
  scholasticSubjects: ScholasticSubjectInput[];
  activitySubjects: ActivitySubjectInput[];
  coScholastic: CoScholasticGrading;
  wingExtras?: WingExtras;
  outstandingAchievement: string;
  resultText: string;
  issueDate: string;
  attendance: AttendanceRecord;
  maxMarks: number;
  obtainedMarks: number;
  overallPercentage: number;
  overallGrade: string;
  teacherSignatureUrl: string;
  principalSignatureUrl: string;
  status: MarksheetStatus;
  createdBy: string;
  updatedBy: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ComputedScholasticRow {
  name: string;
  subjectType: SubjectRoleType;
  maxTheory: number;
  maxPractical: number;
  t1Pwt1: number;
  t1Pwt2: number;
  t1AvgPwt: number; // VI-VIII: Avg(20); IX-X: Best(5); XI-XII: BestUT(40)
  t1Multiple: number;
  t1Portfolio: number;
  t1Enrichment: number;
  t1Internal20: number;
  t1HalfYearly80: number;
  t1HalfYearly50: number;
  t1Practical: number;
  t1TheoryCombined: number; // XI-XII col G (HY + BestUT)
  t1TheoryPct: number; // XI-XII col H
  t1Total: number;
  t2Pwt3: number;
  t2Pwt4: number;
  t2AvgPwt: number;
  t2Multiple: number;
  t2Portfolio: number;
  t2Enrichment: number;
  t2Internal20: number;
  t2Yearly80: number;
  t2Yearly50: number;
  t2Practical: number;
  t2TheoryCombined: number; // XI-XII col O (Annual + BestUT)
  t2TheoryPct: number; // XI-XII col P
  t2Total: number;
  weight40: number; // VI-VIII & IX-X: 40% T1; XI-XII col I: 40% T1 Theory
  weight60: number; // VI-VIII & IX-X: 60% T2; XI-XII col Q: 60% T2 Theory
  overallTheoryPct: number; // XI-XII col R
  overallTheoryMarks: number; // XI-XII col S
  overallPracticalMarks: number; // XI-XII col T
  overallMarks: number; // Out of 100 (XI-XII col U = S + T)
  overallGrade: string; // V
  passedSubject: boolean;
  reTestReason?: string;
}

export interface ComputedActivityRow {
  name: string;
  t1Notebook: number;
  t1Portfolio: number;
  t1Project: number;
  t1Demo: number;
  t1Oral: number;
  t1HalfYearly50: number;
  t1Total: number;
  t2Notebook: number;
  t2Portfolio: number;
  t2Project: number;
  t2Demo: number;
  t2Oral: number;
  t2Yearly50: number;
  t2Total: number;
  weight40: number;
  weight60: number;
  overallMarks: number;
  overallGrade: string;
}

export interface ComputedMarksheetSummary {
  wing: AcademicWing;
  scholasticRows: ComputedScholasticRow[];
  scholasticTotals: {
    t1Pwt1: number;
    t1Pwt2: number;
    t1AvgPwt: number;
    t1Multiple: number;
    t1Portfolio: number;
    t1Enrichment: number;
    t1HalfYearly80: number;
    t1HalfYearly50: number;
    t1Total: number;
    t2Pwt3: number;
    t2Pwt4: number;
    t2AvgPwt: number;
    t2Multiple: number;
    t2Portfolio: number;
    t2Enrichment: number;
    t2Yearly80: number;
    t2Yearly50: number;
    t2Total: number;
    weight40: number;
    weight60: number;
    overallMarks: number;
  };
  activityRows: ComputedActivityRow[];
  activityTotals: {
    t1Notebook: number;
    t1Portfolio: number;
    t1Project: number;
    t1Demo: number;
    t1Oral: number;
    t1HalfYearly50: number;
    t1Total: number;
    t2Notebook: number;
    t2Portfolio: number;
    t2Project: number;
    t2Demo: number;
    t2Oral: number;
    t2Yearly50: number;
    t2Total: number;
    weight40: number;
    weight60: number;
    overallMarks: number;
  };
  maxMarks: number;
  obtainedMarks: number;
  overallPercentage: number;
  overallGrade: string;
  isPass: boolean;
  resultCategory: 'PASS' | 'RE-TEST' | 'NEEDS IMPROVEMENT' | 'ESSENTIAL REPEAT';
  failedSubjects: string[];
  recommendedResultText: string;
  term1AttendancePct: number;
  term2AttendancePct: number;
  overallAttendancePct: number;
}

export const FIELD_LIMITS = {
  MAX_SCHOLASTIC_SUBJECTS: 12,
  MAX_ACTIVITY_SUBJECTS: 8,
  MAX_ACHIEVEMENT_LEN: 400,
  MAX_RESULT_LEN: 120,
  MAX_NAME_LEN: 120,
  MAX_ADDRESS_LEN: 220,
  MAX_PHOTO_LEN: 160000,
  MAX_SIG_LEN: 120000,
} as const;
