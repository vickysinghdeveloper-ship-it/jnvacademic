import {
  AcademicWing,
  ActivitySubjectInput,
  ComputedActivityRow,
  ComputedMarksheetSummary,
  ComputedScholasticRow,
  MarksheetRecord,
  SchoolSettings,
  ScholasticSubjectInput,
} from '../types/marksheet';

export function round1(val: number): number {
  return Math.round(val * 10) / 10;
}

export function clampNum(val: number, min: number, max: number): number {
  if (!Number.isFinite(val)) return min;
  return Math.min(max, Math.max(min, val));
}

export function computeGrade(marksOutOf100: number): string {
  const rounded = Math.round(marksOutOf100);
  if (rounded >= 91) return 'A1';
  if (rounded >= 81) return 'A2';
  if (rounded >= 71) return 'B1';
  if (rounded >= 61) return 'B2';
  if (rounded >= 51) return 'C1';
  if (rounded >= 41) return 'C2';
  if (rounded >= 33) return 'D';
  return 'E';
}

export function getWingForClass(className: string): AcademicWing {
  const c = (className || '').trim().toUpperCase();
  if (c === 'IX' || c === 'X' || c.startsWith('IX ') || c.startsWith('X ')) {
    return 'secondary';
  }
  if (
    c.startsWith('XI') ||
    c.startsWith('XII') ||
    c.includes('SCIENCE') ||
    c.includes('ARTS') ||
    c.includes('COMMERCE')
  ) {
    return 'senior_secondary';
  }
  return 'middle';
}

export function getWingLabel(wing: AcademicWing): string {
  switch (wing) {
    case 'middle':
      return 'Wing 1 · Middle (VI–VIII)';
    case 'secondary':
      return 'Wing 2 · Secondary (IX–X)';
    case 'senior_secondary':
      return 'Wing 3 · Sr. Secondary (XI–XII)';
  }
}

export function getClassesForWing(wing: AcademicWing): string[] {
  switch (wing) {
    case 'middle':
      return ['VI', 'VII', 'VIII'];
    case 'secondary':
      return ['IX', 'X'];
    case 'senior_secondary':
      return [
        'XI Science',
        'XI Arts',
        'XI Commerce',
        'XII Science',
        'XII Arts',
        'XII Commerce',
      ];
  }
}

export function inferSubjectTheoryPractical(
  subjectName: string,
  wing: AcademicWing,
  subjectType: ScholasticSubjectInput['subjectType'] = 'main'
): { maxTheory: number; maxPractical: number } {
  const upper = subjectName.trim().toUpperCase();
  if (wing === 'middle') {
    return { maxTheory: 80, maxPractical: 0 };
  }
  if (wing === 'secondary') {
    if (subjectType === 'skill') {
      return { maxTheory: 50, maxPractical: 50 };
    }
    return { maxTheory: 80, maxPractical: 0 };
  }
  // Senior secondary XI & XII
  if (
    upper.includes('PHYSICS') ||
    upper.includes('CHEMISTRY') ||
    upper.includes('BIOLOGY') ||
    upper.includes('COMPUTER') ||
    upper.includes('INFORMATICS') ||
    upper.includes('GEOGRAPHY') ||
    upper.includes('PSYCHOLOGY') ||
    upper.includes('HOME SCIENCE') ||
    upper.includes('PHY') ||
    upper.includes('PHYSICAL ED') ||
    upper.includes('BIO TECH')
  ) {
    return { maxTheory: 70, maxPractical: 30 };
  }
  if (
    upper === 'IT' ||
    upper.includes('INFORMATION TECH') ||
    upper.includes('AI') ||
    upper.includes('ARTIFICIAL') ||
    upper.includes('AUTOMOTIVE') ||
    upper.includes('DATA SCIENCE') ||
    upper.includes('WEB APP') ||
    upper.includes('FOOD') ||
    upper.includes('TOURISM')
  ) {
    return { maxTheory: 60, maxPractical: 40 };
  }
  if (
    upper.includes('YOGA') ||
    upper.includes('MUSIC') ||
    upper.includes('DANCE') ||
    upper.includes('FINE ART') ||
    upper.includes('PAINTING')
  ) {
    return { maxTheory: 50, maxPractical: 50 };
  }
  return { maxTheory: 80, maxPractical: 20 };
}

export function computeAvgPwt(pwtA: number, pwtB: number): number {
  // Wing 1 (VI-VIII): Two tests out of 40 each -> average out of 40 -> scaled to 20 = (a + b) / 4
  return round1((pwtA + pwtB) / 4);
}

export function computeBestPwtOf5(pwtA: number, pwtB: number): number {
  // Wing 2 (IX-X): Best of PWT-1/2 (max 40) scaled to 5
  return round1((Math.max(pwtA, pwtB) * 5) / 40);
}

export function computeConverted50(raw80: number): number {
  return Math.round((raw80 * 50) / 80);
}

export function computeScholasticRow(
  sub: ScholasticSubjectInput,
  wing: AcademicWing = 'middle'
): ComputedScholasticRow {
  const subjectType = sub.subjectType ?? 'main';
  const defaults = inferSubjectTheoryPractical(sub.name, wing, subjectType);
  const maxTheory = sub.maxTheory && sub.maxTheory > 0 ? sub.maxTheory : defaults.maxTheory;
  const maxPractical =
    typeof sub.maxPractical === 'number' && sub.maxPractical >= 0
      ? sub.maxPractical
      : defaults.maxPractical;

  if (wing === 'senior_secondary') {
    const t1Pwt1 = clampNum(sub.term1.pwt1, 0, 40);
    const t1Pwt2 = clampNum(sub.term1.pwt2, 0, 40);
    const t1BestUt = Math.max(t1Pwt1, t1Pwt2);
    const t1HalfYearly80 = clampNum(sub.term1.halfYearly80, 0, maxTheory);
    const t1Practical = clampNum(sub.term1.practical ?? 0, 0, maxPractical);
    const t1TheoryCombined = round1(t1HalfYearly80 + t1BestUt); // G
    const t1TheoryPct =
      maxTheory + 40 > 0 ? Math.round((t1TheoryCombined * 100) / (maxTheory + 40)) : 0; // H
    const weight40 = Math.round(t1TheoryPct * 0.4); // I

    const t2Pwt3 = clampNum(sub.term2.pwt3, 0, 40);
    const t2Pwt4 = clampNum(sub.term2.pwt4, 0, 40);
    const t2BestUt = Math.max(t2Pwt3, t2Pwt4);
    const t2Yearly80 = clampNum(sub.term2.yearly80, 0, maxTheory);
    const t2Practical = clampNum(sub.term2.practical ?? 0, 0, maxPractical);
    const t2TheoryCombined = round1(t2Yearly80 + t2BestUt); // O
    const t2TheoryPct =
      maxTheory + 40 > 0 ? Math.round((t2TheoryCombined * 100) / (maxTheory + 40)) : 0; // P
    const weight60 = Math.round(t2TheoryPct * 0.6); // Q

    const overallTheoryPct = weight40 + weight60; // R
    const overallTheoryMarks = Math.round((overallTheoryPct * maxTheory) / 100); // S
    const overallPracticalMarks =
      maxPractical > 0 ? Math.round((t1Practical + t2Practical) / 2) : 0; // T
    const overallMarks = overallTheoryMarks + overallPracticalMarks; // U
    const overallGrade = computeGrade(overallMarks); // V

    const t1Total = Math.round((t1TheoryPct * maxTheory) / 100 + t1Practical);
    const t2Total = Math.round((t2TheoryPct * maxTheory) / 100 + t2Practical);

    const passedTheory = overallTheoryMarks >= maxTheory * 0.33;
    const passedPrac = maxPractical === 0 || overallPracticalMarks >= maxPractical * 0.33;
    const passedOverall = overallMarks >= 33;
    const passedSubject = passedTheory && passedPrac && passedOverall;

    let reTestReason: string | undefined;
    if (!passedSubject) {
      if (!passedTheory && !passedPrac) reTestReason = 'Re-Test (Th & Pr)';
      else if (!passedTheory) reTestReason = 'Re-Test (Theory)';
      else if (!passedPrac) reTestReason = 'Re-Test (Practical)';
      else reTestReason = 'Re-Test (<33%)';
    }

    return {
      name: sub.name,
      subjectType,
      maxTheory,
      maxPractical,
      t1Pwt1,
      t1Pwt2,
      t1AvgPwt: t1BestUt,
      t1Multiple: 0,
      t1Portfolio: 0,
      t1Enrichment: 0,
      t1Internal20: t1BestUt,
      t1HalfYearly80,
      t1HalfYearly50: t1HalfYearly80,
      t1Practical,
      t1TheoryCombined,
      t1TheoryPct,
      t1Total,
      t2Pwt3,
      t2Pwt4,
      t2AvgPwt: t2BestUt,
      t2Multiple: 0,
      t2Portfolio: 0,
      t2Enrichment: 0,
      t2Internal20: t2BestUt,
      t2Yearly80,
      t2Yearly50: t2Yearly80,
      t2Practical,
      t2TheoryCombined,
      t2TheoryPct,
      t2Total,
      weight40,
      weight60,
      overallTheoryPct,
      overallTheoryMarks,
      overallPracticalMarks,
      overallMarks,
      overallGrade,
      passedSubject,
      reTestReason,
    };
  }

  if (wing === 'secondary') {
    if (subjectType === 'skill') {
      const thMax = maxTheory || 50;
      const prMax = maxPractical || 50;
      const t1HalfYearly80 = clampNum(sub.term1.halfYearly80, 0, thMax);
      const t1Practical = clampNum(sub.term1.practical ?? 0, 0, prMax);
      const t1Total = Math.round(t1HalfYearly80 + t1Practical);

      const t2Yearly80 = clampNum(sub.term2.yearly80, 0, thMax);
      const t2Practical = clampNum(sub.term2.practical ?? 0, 0, prMax);
      const t2Total = Math.round(t2Yearly80 + t2Practical);

      const weight40 = Math.round(t1Total * 0.4);
      const weight60 = Math.round(t2Total * 0.6);
      const overallMarks = weight40 + weight60;
      const overallGrade = computeGrade(overallMarks);
      const passedSubject = overallMarks >= 33;

      return {
        name: sub.name,
        subjectType,
        maxTheory: thMax,
        maxPractical: prMax,
        t1Pwt1: 0,
        t1Pwt2: 0,
        t1AvgPwt: 0,
        t1Multiple: 0,
        t1Portfolio: 0,
        t1Enrichment: 0,
        t1Internal20: t1Practical,
        t1HalfYearly80,
        t1HalfYearly50: t1HalfYearly80,
        t1Practical,
        t1TheoryCombined: t1HalfYearly80,
        t1TheoryPct: t1Total,
        t1Total,
        t2Pwt3: 0,
        t2Pwt4: 0,
        t2AvgPwt: 0,
        t2Multiple: 0,
        t2Portfolio: 0,
        t2Enrichment: 0,
        t2Internal20: t2Practical,
        t2Yearly80,
        t2Yearly50: t2Yearly80,
        t2Practical,
        t2TheoryCombined: t2Yearly80,
        t2TheoryPct: t2Total,
        t2Total,
        weight40,
        weight60,
        overallTheoryPct: overallMarks,
        overallTheoryMarks: Math.round(t1HalfYearly80 * 0.4 + t2Yearly80 * 0.6),
        overallPracticalMarks: Math.round(t1Practical * 0.4 + t2Practical * 0.6),
        overallMarks,
        overallGrade,
        passedSubject,
        reTestReason: passedSubject ? undefined : 'Essential Repeat (<33%)',
      };
    }

    // Class IX & X Main Subject: Best PWT (5) + MA (5) + PF (5) + SEA (5) = Internal (20) + HY/Yearly (80) = 100
    const t1Pwt1 = clampNum(sub.term1.pwt1, 0, 40);
    const t1Pwt2 = clampNum(sub.term1.pwt2, 0, 40);
    const t1Best5 = computeBestPwtOf5(t1Pwt1, t1Pwt2);
    const t1Multiple = clampNum(sub.term1.multiple, 0, 5);
    const t1Portfolio = clampNum(sub.term1.portfolio, 0, 5);
    const t1Enrichment = clampNum(sub.term1.enrichment, 0, 5);
    const t1Internal20 = round1(t1Best5 + t1Multiple + t1Portfolio + t1Enrichment);
    const t1HalfYearly80 = clampNum(sub.term1.halfYearly80, 0, 80);
    const t1Total = Math.round(t1Internal20 + t1HalfYearly80);

    const t2Pwt3 = clampNum(sub.term2.pwt3, 0, 40);
    const t2Pwt4 = clampNum(sub.term2.pwt4, 0, 40);
    const t2Best5 = computeBestPwtOf5(t2Pwt3, t2Pwt4);
    const t2Multiple = clampNum(sub.term2.multiple, 0, 5);
    const t2Portfolio = clampNum(sub.term2.portfolio, 0, 5);
    const t2Enrichment = clampNum(sub.term2.enrichment, 0, 5);
    const t2Internal20 = round1(t2Best5 + t2Multiple + t2Portfolio + t2Enrichment);
    const t2Yearly80 = clampNum(sub.term2.yearly80, 0, 80);
    const t2Total = Math.round(t2Internal20 + t2Yearly80);

    const weight40 = Math.round(t1Total * 0.4);
    const weight60 = Math.round(t2Total * 0.6);
    const overallMarks = weight40 + weight60;
    const overallGrade = computeGrade(overallMarks);
    const passedSubject = overallMarks >= 33;

    return {
      name: sub.name,
      subjectType,
      maxTheory: 80,
      maxPractical: 0,
      t1Pwt1,
      t1Pwt2,
      t1AvgPwt: t1Best5,
      t1Multiple,
      t1Portfolio,
      t1Enrichment,
      t1Internal20,
      t1HalfYearly80,
      t1HalfYearly50: t1HalfYearly80,
      t1Practical: 0,
      t1TheoryCombined: t1HalfYearly80,
      t1TheoryPct: t1Total,
      t1Total,
      t2Pwt3,
      t2Pwt4,
      t2AvgPwt: t2Best5,
      t2Multiple,
      t2Portfolio,
      t2Enrichment,
      t2Internal20,
      t2Yearly80,
      t2Yearly50: t2Yearly80,
      t2Practical: 0,
      t2TheoryCombined: t2Yearly80,
      t2TheoryPct: t2Total,
      t2Total,
      weight40,
      weight60,
      overallTheoryPct: overallMarks,
      overallTheoryMarks: overallMarks,
      overallPracticalMarks: 0,
      overallMarks,
      overallGrade,
      passedSubject,
      reTestReason: passedSubject ? undefined : 'Essential Repeat (<33%)',
    };
  }

  // Wing 1: Classes VI, VII, VIII
  const t1Pwt1 = clampNum(sub.term1.pwt1, 0, 40);
  const t1Pwt2 = clampNum(sub.term1.pwt2, 0, 40);
  const t1AvgPwt = computeAvgPwt(t1Pwt1, t1Pwt2);
  const t1Multiple = clampNum(sub.term1.multiple, 0, 10);
  const t1Portfolio = clampNum(sub.term1.portfolio, 0, 10);
  const t1Enrichment = clampNum(sub.term1.enrichment, 0, 10);
  const t1HalfYearly80 = clampNum(sub.term1.halfYearly80, 0, 80);
  const t1HalfYearly50 = computeConverted50(t1HalfYearly80);
  const t1Total = Math.round(t1AvgPwt + t1Multiple + t1Portfolio + t1Enrichment + t1HalfYearly50);

  const t2Pwt3 = clampNum(sub.term2.pwt3, 0, 40);
  const t2Pwt4 = clampNum(sub.term2.pwt4, 0, 40);
  const t2AvgPwt = computeAvgPwt(t2Pwt3, t2Pwt4);
  const t2Multiple = clampNum(sub.term2.multiple, 0, 10);
  const t2Portfolio = clampNum(sub.term2.portfolio, 0, 10);
  const t2Enrichment = clampNum(sub.term2.enrichment, 0, 10);
  const t2Yearly80 = clampNum(sub.term2.yearly80, 0, 80);
  const t2Yearly50 = computeConverted50(t2Yearly80);
  const t2Total = Math.round(t2AvgPwt + t2Multiple + t2Portfolio + t2Enrichment + t2Yearly50);

  const weight40 = Math.round(t1Total * 0.4);
  const weight60 = Math.round(t2Total * 0.6);
  const overallMarks = weight40 + weight60;
  const overallGrade = computeGrade(overallMarks);
  const passedSubject = overallMarks >= 33;

  return {
    name: sub.name,
    subjectType,
    maxTheory: 80,
    maxPractical: 0,
    t1Pwt1,
    t1Pwt2,
    t1AvgPwt,
    t1Multiple,
    t1Portfolio,
    t1Enrichment,
    t1Internal20: round1(t1AvgPwt + t1Multiple + t1Portfolio + t1Enrichment),
    t1HalfYearly80,
    t1HalfYearly50,
    t1Practical: 0,
    t1TheoryCombined: t1HalfYearly50,
    t1TheoryPct: t1Total,
    t1Total,
    t2Pwt3,
    t2Pwt4,
    t2AvgPwt,
    t2Multiple,
    t2Portfolio,
    t2Enrichment,
    t2Internal20: round1(t2AvgPwt + t2Multiple + t2Portfolio + t2Enrichment),
    t2Yearly80,
    t2Yearly50,
    t2Practical: 0,
    t2TheoryCombined: t2Yearly50,
    t2TheoryPct: t2Total,
    t2Total,
    weight40,
    weight60,
    overallTheoryPct: overallMarks,
    overallTheoryMarks: overallMarks,
    overallPracticalMarks: 0,
    overallMarks,
    overallGrade,
    passedSubject,
    reTestReason: passedSubject ? undefined : 'Needs Improvement',
  };
}

export function computeActivityRow(act: ActivitySubjectInput): ComputedActivityRow {
  const t1Notebook = clampNum(act.term1.activityNotebook, 0, 10);
  const t1Portfolio = clampNum(act.term1.portfolio, 0, 10);
  const t1Project = clampNum(act.term1.project, 0, 10);
  const t1Demo = clampNum(act.term1.demonstration, 0, 10);
  const t1Oral = clampNum(act.term1.oral, 0, 10);
  const t1HalfYearly50 = clampNum(act.term1.halfYearly50, 0, 50);
  const t1Total = Math.round(t1Notebook + t1Portfolio + t1Project + t1Demo + t1Oral + t1HalfYearly50);

  const t2Notebook = clampNum(act.term2.activityNotebook, 0, 10);
  const t2Portfolio = clampNum(act.term2.portfolio, 0, 10);
  const t2Project = clampNum(act.term2.project, 0, 10);
  const t2Demo = clampNum(act.term2.demonstration, 0, 10);
  const t2Oral = clampNum(act.term2.oral, 0, 10);
  const t2Yearly50 = clampNum(act.term2.yearly50, 0, 50);
  const t2Total = Math.round(t2Notebook + t2Portfolio + t2Project + t2Demo + t2Oral + t2Yearly50);

  const weight40 = Math.round(t1Total * 0.4);
  const weight60 = Math.round(t2Total * 0.6);
  const overallMarks = weight40 + weight60;
  const overallGrade = computeGrade(overallMarks);

  return {
    name: act.name,
    t1Notebook,
    t1Portfolio,
    t1Project,
    t1Demo,
    t1Oral,
    t1HalfYearly50,
    t1Total,
    t2Notebook,
    t2Portfolio,
    t2Project,
    t2Demo,
    t2Oral,
    t2Yearly50,
    t2Total,
    weight40,
    weight60,
    overallMarks,
    overallGrade,
  };
}

export function computeAttendancePct(attended: number, working: number): number {
  if (!Number.isFinite(working) || working <= 0) return 0;
  return Number(((clampNum(attended, 0, working) / working) * 100).toFixed(2));
}

export function getPromotedResultText(className: string, isPass: boolean, failedSubjects: string[]): string {
  const wing = getWingForClass(className);
  if (wing === 'middle') {
    if (!isPass) {
      return failedSubjects.length > 0
        ? `NEEDS IMPROVEMENT IN : ${failedSubjects.join(', ')}`
        : 'NEEDS IMPROVEMENT';
    }
    if (className === 'VI') return 'PROMOTED TO CLASS : VII';
    if (className === 'VII') return 'PROMOTED TO CLASS : VIII';
    return 'PROMOTED TO CLASS : IX';
  }

  if (wing === 'secondary') {
    if (!isPass) {
      return failedSubjects.length > 0
        ? `ESSENTIAL REPEAT (${failedSubjects.join(', ')})`
        : 'ESSENTIAL REPEAT';
    }
    if (className === 'IX') return 'PASSED & PROMOTED TO CLASS : X';
    return 'PASSED & QUALIFIED FOR CLASS : XI';
  }

  // Senior Secondary XI & XII
  if (!isPass) {
    if (failedSubjects.length === 1) {
      return `RE-TEST IN : ${failedSubjects[0]}`;
    }
    return failedSubjects.length > 0
      ? `ESSENTIAL REPEAT (${failedSubjects.join(', ')})`
      : 'ESSENTIAL REPEAT';
  }
  if (className.startsWith('XI ')) {
    return `PASSED & PROMOTED TO CLASS : ${className.replace('XI ', 'XII ')}`;
  }
  return 'PASSED';
}

export function computeMarksheetSummary(
  marksheet: Pick<MarksheetRecord, 'scholasticSubjects' | 'activitySubjects' | 'attendance'> & {
    className?: string;
    wing?: AcademicWing;
  }
): ComputedMarksheetSummary {
  const wing = marksheet.wing ?? getWingForClass(marksheet.className || 'VIII');
  const scholasticRows = marksheet.scholasticSubjects.map((s) => computeScholasticRow(s, wing));
  const activityRows = wing === 'middle' ? marksheet.activitySubjects.map(computeActivityRow) : [];

  // Wing 1 excludes optional 4th Language ('fourth_lang') from class totals & rank.
  // Wing 3 excludes 'additional' from Main 500 total & rank (used only for additional display/pass check).
  const countedScholasticRows = scholasticRows.filter((r) => {
    if (wing === 'middle' && r.subjectType === 'fourth_lang') return false;
    if (wing === 'senior_secondary' && r.subjectType === 'additional') return false;
    return true;
  });

  const scholasticTotals = countedScholasticRows.reduce(
    (acc, r) => ({
      t1Pwt1: round1(acc.t1Pwt1 + r.t1Pwt1),
      t1Pwt2: round1(acc.t1Pwt2 + r.t1Pwt2),
      t1AvgPwt: round1(acc.t1AvgPwt + r.t1AvgPwt),
      t1Multiple: round1(acc.t1Multiple + r.t1Multiple),
      t1Portfolio: round1(acc.t1Portfolio + r.t1Portfolio),
      t1Enrichment: round1(acc.t1Enrichment + r.t1Enrichment),
      t1HalfYearly80: round1(acc.t1HalfYearly80 + r.t1HalfYearly80),
      t1HalfYearly50: round1(acc.t1HalfYearly50 + r.t1HalfYearly50),
      t1Total: Math.round(acc.t1Total + r.t1Total),
      t2Pwt3: round1(acc.t2Pwt3 + r.t2Pwt3),
      t2Pwt4: round1(acc.t2Pwt4 + r.t2Pwt4),
      t2AvgPwt: round1(acc.t2AvgPwt + r.t2AvgPwt),
      t2Multiple: round1(acc.t2Multiple + r.t2Multiple),
      t2Portfolio: round1(acc.t2Portfolio + r.t2Portfolio),
      t2Enrichment: round1(acc.t2Enrichment + r.t2Enrichment),
      t2Yearly80: round1(acc.t2Yearly80 + r.t2Yearly80),
      t2Yearly50: round1(acc.t2Yearly50 + r.t2Yearly50),
      t2Total: Math.round(acc.t2Total + r.t2Total),
      weight40: Math.round(acc.weight40 + r.weight40),
      weight60: Math.round(acc.weight60 + r.weight60),
      overallMarks: Math.round(acc.overallMarks + r.overallMarks),
    }),
    {
      t1Pwt1: 0,
      t1Pwt2: 0,
      t1AvgPwt: 0,
      t1Multiple: 0,
      t1Portfolio: 0,
      t1Enrichment: 0,
      t1HalfYearly80: 0,
      t1HalfYearly50: 0,
      t1Total: 0,
      t2Pwt3: 0,
      t2Pwt4: 0,
      t2AvgPwt: 0,
      t2Multiple: 0,
      t2Portfolio: 0,
      t2Enrichment: 0,
      t2Yearly80: 0,
      t2Yearly50: 0,
      t2Total: 0,
      weight40: 0,
      weight60: 0,
      overallMarks: 0,
    }
  );

  const activityTotals = activityRows.reduce(
    (acc, r) => ({
      t1Notebook: round1(acc.t1Notebook + r.t1Notebook),
      t1Portfolio: round1(acc.t1Portfolio + r.t1Portfolio),
      t1Project: round1(acc.t1Project + r.t1Project),
      t1Demo: round1(acc.t1Demo + r.t1Demo),
      t1Oral: round1(acc.t1Oral + r.t1Oral),
      t1HalfYearly50: round1(acc.t1HalfYearly50 + r.t1HalfYearly50),
      t1Total: Math.round(acc.t1Total + r.t1Total),
      t2Notebook: round1(acc.t2Notebook + r.t2Notebook),
      t2Portfolio: round1(acc.t2Portfolio + r.t2Portfolio),
      t2Project: round1(acc.t2Project + r.t2Project),
      t2Demo: round1(acc.t2Demo + r.t2Demo),
      t2Oral: round1(acc.t2Oral + r.t2Oral),
      t2Yearly50: round1(acc.t2Yearly50 + r.t2Yearly50),
      t2Total: Math.round(acc.t2Total + r.t2Total),
      weight40: Math.round(acc.weight40 + r.weight40),
      weight60: Math.round(acc.weight60 + r.weight60),
      overallMarks: Math.round(acc.overallMarks + r.overallMarks),
    }),
    {
      t1Notebook: 0,
      t1Portfolio: 0,
      t1Project: 0,
      t1Demo: 0,
      t1Oral: 0,
      t1HalfYearly50: 0,
      t1Total: 0,
      t2Notebook: 0,
      t2Portfolio: 0,
      t2Project: 0,
      t2Demo: 0,
      t2Oral: 0,
      t2Yearly50: 0,
      t2Total: 0,
      weight40: 0,
      weight60: 0,
      overallMarks: 0,
    }
  );

  const maxMarks = (countedScholasticRows.length + activityRows.length) * 100;
  const obtainedMarks = scholasticTotals.overallMarks + activityTotals.overallMarks;
  const overallPercentage =
    maxMarks > 0 ? Number(((obtainedMarks / maxMarks) * 100).toFixed(2)) : 0;
  const overallGrade = computeGrade(overallPercentage);

  // Pass / Fail evaluation by wing
  const failedSubjects: string[] = [];
  countedScholasticRows.forEach((r) => {
    if (!r.passedSubject) failedSubjects.push(r.name);
  });
  activityRows.forEach((a) => {
    if (a.overallMarks < 33) failedSubjects.push(a.name);
  });

  // For Wing 3 (XI-XII), if an additional subject is present, CBSE rule: passing in any 5 subjects
  let isPass = failedSubjects.length === 0;
  let resultCategory: ComputedMarksheetSummary['resultCategory'] = 'PASS';

  if (wing === 'middle') {
    if (failedSubjects.length > 0) {
      isPass = false;
      resultCategory = 'NEEDS IMPROVEMENT';
    }
  } else if (wing === 'secondary') {
    if (failedSubjects.length > 0) {
      isPass = false;
      resultCategory = 'ESSENTIAL REPEAT';
    }
  } else {
    // Wing 3: Senior Secondary
    const additionalRows = scholasticRows.filter((r) => r.subjectType === 'additional');
    const passedTotalSubjects =
      countedScholasticRows.filter((r) => r.passedSubject).length +
      additionalRows.filter((r) => r.passedSubject).length;

    if (failedSubjects.length === 0) {
      isPass = true;
      resultCategory = 'PASS';
    } else if (additionalRows.length > 0 && passedTotalSubjects >= 5 && failedSubjects.length === 1) {
      // CBSE rule: 6th subject can substitute one failed main subject (except English/Hindi if strict, NVS Excel says pass in any 5 subjects including additional)
      isPass = true;
      resultCategory = 'PASS';
    } else if (failedSubjects.length === 1) {
      isPass = false;
      resultCategory = 'RE-TEST';
    } else {
      isPass = false;
      resultCategory = 'ESSENTIAL REPEAT';
    }
  }

  const recommendedResultText = getPromotedResultText(
    marksheet.className || 'VIII',
    isPass,
    failedSubjects
  );

  const term1AttendancePct = computeAttendancePct(
    marksheet.attendance.term1Attended,
    marksheet.attendance.term1WorkingDays
  );
  const term2AttendancePct = computeAttendancePct(
    marksheet.attendance.term2Attended,
    marksheet.attendance.term2WorkingDays
  );
  const totalWorking =
    (marksheet.attendance.term1WorkingDays || 0) + (marksheet.attendance.term2WorkingDays || 0);
  const totalAttended =
    (marksheet.attendance.term1Attended || 0) + (marksheet.attendance.term2Attended || 0);
  const overallAttendancePct = computeAttendancePct(totalAttended, totalWorking);

  return {
    wing,
    scholasticRows,
    scholasticTotals,
    activityRows,
    activityTotals,
    maxMarks,
    obtainedMarks,
    overallPercentage,
    overallGrade,
    isPass,
    resultCategory,
    failedSubjects,
    recommendedResultText,
    term1AttendancePct,
    term2AttendancePct,
    overallAttendancePct,
  };
}

export const DEFAULT_SCHOOL_SETTINGS: SchoolSettings = {
  affiliationNo: '440023',
  schoolCode: '14052',
  samitiHeader:
    'NAVODAYA VIDYALAYA SAMITI, MINISTRY OF EDUCATION, DEPARTMENT OF SCHOOL EDUCATION AND LITERACY, GOVT. OF INDIA',
  schoolNameHi: 'जवाहर नवोदय विद्यालय',
  addressHi: 'तिलकवाड़ा, नर्मदा, गुजरात',
  schoolNameEn: 'JAWAHAR NAVODAYA VIDYALAYA',
  addressEn: 'TILAKWADA, NARMADA, GUJARAT',
  website: 'www.navodaya.gov.in/nvs/nvs-school/NARMADA/en/home',
  email: 'jnvnarmada@gmail.com',
  defaultSession: '2025-26',
  isPmShri: false,
};

export const CLASS_OPTIONS = [
  'VI',
  'VII',
  'VIII',
  'IX',
  'X',
  'XI Science',
  'XI Arts',
  'XI Commerce',
  'XII Science',
  'XII Arts',
  'XII Commerce',
] as const;

export const SECTION_OPTIONS = ['A', 'B'] as const;

export const HOUSE_OPTIONS = ['Aravali', 'Nilgiri', 'Shiwalik', 'Udaigiri'] as const;

export const SKILL_SUBJECT_OPTIONS = [
  'Information Technology',
  'Artificial Intelligence',
  'Automotive',
  'Data Science',
  'Financial Literacy',
  'Food Production',
  'Beauty & Wellness',
] as const;

export const ALL_SCHOLASTIC_SUBJECT_OPTIONS = [
  'Hindi',
  'English',
  'Gujarati',
  'Sanskrit',
  'Urdu',
  'Mathematics',
  'Science',
  'Social Science',
  'Physics',
  'Chemistry',
  'Biology',
  'Computer Science',
  'History',
  'Geography',
  'Political Science',
  'Economics',
  'Accountancy',
  'Business Studies',
  'Information Technology',
  'Phy. Education',
] as const;

export const ALL_ACTIVITY_SUBJECT_OPTIONS = [
  'Art Education',
  'Phy. Education',
  'Kaushal Bodh',
  'PET',
  'Yoga',
  'Work Experience',
] as const;

export function createScholasticSubject(
  name: string,
  wing: AcademicWing = 'middle',
  subjectType: ScholasticSubjectInput['subjectType'] = 'main'
): ScholasticSubjectInput {
  const { maxTheory, maxPractical } = inferSubjectTheoryPractical(name, wing, subjectType);
  const internalDefault = wing === 'secondary' ? 5 : wing === 'middle' ? 10 : 0;
  return {
    name,
    subjectType,
    maxTheory,
    maxPractical,
    term1: {
      pwt1: 0,
      pwt2: 0,
      multiple: subjectType === 'skill' ? 0 : internalDefault,
      portfolio: subjectType === 'skill' ? 0 : internalDefault,
      enrichment: subjectType === 'skill' ? 0 : internalDefault,
      halfYearly80: 0,
      practical: maxPractical > 0 ? 0 : 0,
    },
    term2: {
      pwt3: 0,
      pwt4: 0,
      multiple: subjectType === 'skill' ? 0 : internalDefault,
      portfolio: subjectType === 'skill' ? 0 : internalDefault,
      enrichment: subjectType === 'skill' ? 0 : internalDefault,
      yearly80: 0,
      practical: maxPractical > 0 ? 0 : 0,
    },
  };
}

export function createActivitySubject(name: string): ActivitySubjectInput {
  return {
    name,
    term1: {
      activityNotebook: 10,
      portfolio: 10,
      project: 10,
      demonstration: 10,
      oral: 10,
      halfYearly50: 40,
    },
    term2: {
      activityNotebook: 10,
      portfolio: 10,
      project: 10,
      demonstration: 10,
      oral: 10,
      yearly50: 40,
    },
  };
}

export function getClassPreset(className: string): {
  wing: AcademicWing;
  stream: string;
  scholastic: { name: string; subjectType: ScholasticSubjectInput['subjectType'] }[];
  activities: string[];
  resultText: string;
} {
  const wing = getWingForClass(className);
  switch (className) {
    case 'VI':
    case 'VII':
    case 'VIII':
      return {
        wing: 'middle',
        stream: '',
        scholastic: [
          { name: 'Hindi', subjectType: 'main' },
          { name: 'English', subjectType: 'main' },
          { name: 'Gujarati', subjectType: 'main' },
          { name: 'Mathematics', subjectType: 'main' },
          { name: 'Science', subjectType: 'main' },
          { name: 'Social Science', subjectType: 'main' },
        ],
        activities: ['Art Education', 'Phy. Education', 'Kaushal Bodh'],
        resultText:
          className === 'VI'
            ? 'PROMOTED TO CLASS : VII'
            : className === 'VII'
            ? 'PROMOTED TO CLASS : VIII'
            : 'PROMOTED TO CLASS : IX',
      };
    case 'IX':
    case 'X':
      return {
        wing: 'secondary',
        stream: '',
        scholastic: [
          { name: 'Hindi', subjectType: 'main' },
          { name: 'English', subjectType: 'main' },
          { name: 'Gujarati', subjectType: 'main' },
          { name: 'Mathematics', subjectType: 'main' },
          { name: 'Science', subjectType: 'main' },
          { name: 'Social Science', subjectType: 'main' },
          { name: 'Information Technology', subjectType: 'skill' },
        ],
        activities: [],
        resultText:
          className === 'IX'
            ? 'PASSED & PROMOTED TO CLASS : X'
            : 'PASSED & QUALIFIED FOR CLASS : XI',
      };
    case 'XI Science':
    case 'XII Science':
      return {
        wing: 'senior_secondary',
        stream: 'Science',
        scholastic: [
          { name: 'English', subjectType: 'main' },
          { name: 'Physics', subjectType: 'main' },
          { name: 'Chemistry', subjectType: 'main' },
          { name: 'Mathematics', subjectType: 'main' },
          { name: 'Biology', subjectType: 'main' },
          { name: 'Phy. Education', subjectType: 'additional' },
        ],
        activities: [],
        resultText:
          className === 'XI Science' ? 'PASSED & PROMOTED TO CLASS : XII Science' : 'PASSED',
      };
    case 'XI Arts':
    case 'XII Arts':
      return {
        wing: 'senior_secondary',
        stream: 'Arts',
        scholastic: [
          { name: 'English', subjectType: 'main' },
          { name: 'Hindi', subjectType: 'main' },
          { name: 'History', subjectType: 'main' },
          { name: 'Geography', subjectType: 'main' },
          { name: 'Economics', subjectType: 'main' },
          { name: 'Phy. Education', subjectType: 'additional' },
        ],
        activities: [],
        resultText: className === 'XI Arts' ? 'PASSED & PROMOTED TO CLASS : XII Arts' : 'PASSED',
      };
    case 'XI Commerce':
    case 'XII Commerce':
      return {
        wing: 'senior_secondary',
        stream: 'Commerce',
        scholastic: [
          { name: 'English', subjectType: 'main' },
          { name: 'Accountancy', subjectType: 'main' },
          { name: 'Business Studies', subjectType: 'main' },
          { name: 'Economics', subjectType: 'main' },
          { name: 'Mathematics', subjectType: 'main' },
          { name: 'Information Technology', subjectType: 'additional' },
        ],
        activities: [],
        resultText:
          className === 'XI Commerce' ? 'PASSED & PROMOTED TO CLASS : XII Commerce' : 'PASSED',
      };
    default:
      return {
        wing,
        stream: '',
        scholastic: [
          { name: 'Hindi', subjectType: 'main' },
          { name: 'English', subjectType: 'main' },
          { name: 'Gujarati', subjectType: 'main' },
          { name: 'Mathematics', subjectType: 'main' },
          { name: 'Science', subjectType: 'main' },
          { name: 'Social Science', subjectType: 'main' },
        ],
        activities: ['Art Education', 'Phy. Education', 'Kaushal Bodh'],
        resultText: 'PROMOTED',
      };
  }
}

export function createBlankMarksheet(
  uid: string,
  defaultSession = '2025-26',
  className = 'VIII',
  section = 'A'
): MarksheetRecord {
  const uniqueSuffix = `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const id = `ms_${uniqueSuffix}`;
  const studentId = `stu_${uniqueSuffix}`;
  const preset = getClassPreset(className);
  const scholasticSubjects = preset.scholastic.map((s) =>
    createScholasticSubject(s.name, preset.wing, s.subjectType)
  );
  const activitySubjects = preset.activities.map(createActivitySubject);
  const countedCount =
    scholasticSubjects.filter((s) =>
      preset.wing === 'middle'
        ? s.subjectType !== 'fourth_lang'
        : preset.wing === 'senior_secondary'
        ? s.subjectType !== 'additional'
        : true
    ).length + activitySubjects.length;
  const maxMarks = countedCount * 100;

  return {
    id,
    studentId,
    academicSession: defaultSession,
    wing: preset.wing,
    stream: preset.stream,
    className,
    section,
    rollNo: '',
    apaarId: '',
    studentName: '',
    motherName: '',
    fatherName: '',
    dob: '',
    gender: '',
    area: '',
    category: '',
    bloodGroup: '',
    contactNo: '',
    address: '',
    houseName: 'Aravali',
    photoDataUrl: '',
    scholasticSubjects,
    activitySubjects,
    coScholastic: {
      term1Community: 'A',
      term1Discipline: 'A',
      term2Community: 'A',
      term2Discipline: 'A',
    },
    wingExtras: {
      mathsLevel: 'STANDARD',
      baglessVacation: 'YES',
      baglessSchool: 'YES',
      sewaT1: preset.wing === 'senior_secondary' ? 'A1' : 'A',
      sewaT2: preset.wing === 'senior_secondary' ? 'A1' : 'A',
      artT1: 'A',
      artT2: 'A',
      hpeT1: preset.wing === 'senior_secondary' ? 'A1' : 'A',
      hpeT2: preset.wing === 'senior_secondary' ? 'A1' : 'A',
      generalStudiesGrade: 'A1',
    },
    outstandingAchievement: '',
    resultText: preset.resultText,
    issueDate: '30.03.2026',
    attendance: {
      term1WorkingDays: 105,
      term1Attended: 95,
      term2WorkingDays: 121,
      term2Attended: 115,
    },
    maxMarks,
    obtainedMarks: 0,
    overallPercentage: 0,
    overallGrade: 'E',
    teacherSignatureUrl: '',
    principalSignatureUrl: '',
    status: 'draft',
    createdBy: uid,
    updatedBy: uid,
  };
}

export function createSampleMarksheet(
  uid: string,
  className = 'VIII',
  section = 'A'
): MarksheetRecord {
  const base = createBlankMarksheet(uid, '2025-26', className, section);
  const preset = getClassPreset(className);
  const wing = preset.wing;

  if (wing === 'secondary') {
    const populated: MarksheetRecord = {
      ...base,
      rollNo: '904',
      apaarId: '241590814210',
      studentName: 'AARAV PATEL',
      motherName: 'KAVITABEN PATEL',
      fatherName: 'MAHESHBHAI PATEL',
      dob: '14.05.2011',
      gender: 'Male',
      area: 'RURAL',
      category: 'OBC',
      houseName: 'Nilgiri',
      scholasticSubjects: [
        {
          name: 'Hindi',
          subjectType: 'main',
          maxTheory: 80,
          maxPractical: 0,
          term1: { pwt1: 35, pwt2: 37, multiple: 5, portfolio: 5, enrichment: 5, halfYearly80: 68 },
          term2: { pwt3: 36, pwt4: 38, multiple: 5, portfolio: 5, enrichment: 5, yearly80: 71 },
        },
        {
          name: 'English',
          subjectType: 'main',
          maxTheory: 80,
          maxPractical: 0,
          term1: { pwt1: 33, pwt2: 34, multiple: 5, portfolio: 5, enrichment: 4.5, halfYearly80: 64 },
          term2: { pwt3: 34, pwt4: 36, multiple: 5, portfolio: 5, enrichment: 5, yearly80: 69 },
        },
        {
          name: 'Gujarati',
          subjectType: 'main',
          maxTheory: 80,
          maxPractical: 0,
          term1: { pwt1: 34, pwt2: 35, multiple: 5, portfolio: 5, enrichment: 5, halfYearly80: 70 },
          term2: { pwt3: 35, pwt4: 37, multiple: 5, portfolio: 5, enrichment: 5, yearly80: 72 },
        },
        {
          name: 'Mathematics',
          subjectType: 'main',
          maxTheory: 80,
          maxPractical: 0,
          term1: { pwt1: 31, pwt2: 33, multiple: 4.5, portfolio: 5, enrichment: 5, halfYearly80: 62 },
          term2: { pwt3: 32, pwt4: 35, multiple: 5, portfolio: 5, enrichment: 5, yearly80: 66 },
        },
        {
          name: 'Science',
          subjectType: 'main',
          maxTheory: 80,
          maxPractical: 0,
          term1: { pwt1: 30, pwt2: 32, multiple: 4.5, portfolio: 5, enrichment: 4.5, halfYearly80: 59 },
          term2: { pwt3: 31, pwt4: 34, multiple: 5, portfolio: 5, enrichment: 5, yearly80: 64 },
        },
        {
          name: 'Social Science',
          subjectType: 'main',
          maxTheory: 80,
          maxPractical: 0,
          term1: { pwt1: 33, pwt2: 35, multiple: 5, portfolio: 5, enrichment: 5, halfYearly80: 66 },
          term2: { pwt3: 34, pwt4: 36, multiple: 5, portfolio: 5, enrichment: 5, yearly80: 70 },
        },
        {
          name: 'Information Technology',
          subjectType: 'skill',
          maxTheory: 50,
          maxPractical: 50,
          term1: { pwt1: 0, pwt2: 0, multiple: 0, portfolio: 0, enrichment: 0, halfYearly80: 43, practical: 47 },
          term2: { pwt3: 0, pwt4: 0, multiple: 0, portfolio: 0, enrichment: 0, yearly80: 45, practical: 48 },
        },
      ],
      outstandingAchievement: 'Active participant in ATL Robotics & Science Exhibition.',
    };
    const summary = computeMarksheetSummary(populated);
    return {
      ...populated,
      maxMarks: summary.maxMarks,
      obtainedMarks: summary.obtainedMarks,
      overallPercentage: summary.overallPercentage,
      overallGrade: summary.overallGrade,
    };
  }

  if (wing === 'senior_secondary') {
    const populated: MarksheetRecord = {
      ...base,
      rollNo: '1108',
      apaarId: '311982041152',
      studentName: 'PRIYA RATHWA',
      motherName: 'SANGITABEN',
      fatherName: 'RAMESHBHAI',
      dob: '22.02.2009',
      gender: 'Female',
      area: 'RURAL',
      category: 'ST',
      houseName: 'Shiwalik',
      scholasticSubjects: preset.scholastic.map((s, idx) => {
        const { maxTheory, maxPractical } = inferSubjectTheoryPractical(
          s.name,
          'senior_secondary',
          s.subjectType
        );
        return {
          name: s.name,
          subjectType: s.subjectType,
          maxTheory,
          maxPractical,
          term1: {
            pwt1: 31 + (idx % 4),
            pwt2: 34 + (idx % 3),
            multiple: 0,
            portfolio: 0,
            enrichment: 0,
            halfYearly80: Math.round(maxTheory * 0.76),
            practical: Math.round(maxPractical * 0.92),
          },
          term2: {
            pwt3: 33 + (idx % 4),
            pwt4: 36 + (idx % 3),
            multiple: 0,
            portfolio: 0,
            enrichment: 0,
            yearly80: Math.round(maxTheory * 0.81),
            practical: Math.round(maxPractical * 0.94),
          },
        };
      }),
      outstandingAchievement: 'Represented Vidyalaya in Regional Science Congress.',
    };
    const summary = computeMarksheetSummary(populated);
    return {
      ...populated,
      maxMarks: summary.maxMarks,
      obtainedMarks: summary.obtainedMarks,
      overallPercentage: summary.overallPercentage,
      overallGrade: summary.overallGrade,
    };
  }

  // Wing 1 (Middle VI-VIII) sample
  const populated: MarksheetRecord = {
    ...base,
    rollNo: '826',
    apaarId: '181410848240',
    studentName: 'JAY VASAVA',
    motherName: 'JASUMATIBEN',
    fatherName: 'BHANGAD BHAI',
    dob: '01.08.2012',
    gender: 'Male',
    area: 'RURAL',
    category: 'ST',
    houseName: 'Aravali',
    className,
    section,
    resultText: preset.resultText,
    scholasticSubjects: [
      {
        name: 'Hindi',
        subjectType: 'main',
        term1: { pwt1: 37, pwt2: 34, multiple: 10, portfolio: 10, enrichment: 10, halfYearly80: 74 },
        term2: { pwt3: 39, pwt4: 38, multiple: 10, portfolio: 10, enrichment: 10, yearly80: 73 },
      },
      {
        name: 'English',
        subjectType: 'main',
        term1: { pwt1: 31, pwt2: 31, multiple: 10, portfolio: 10, enrichment: 10, halfYearly80: 58 },
        term2: { pwt3: 29, pwt4: 29, multiple: 10, portfolio: 10, enrichment: 10, yearly80: 61 },
      },
      {
        name: 'Gujarati',
        subjectType: 'main',
        term1: { pwt1: 34, pwt2: 30, multiple: 10, portfolio: 10, enrichment: 10, halfYearly80: 72 },
        term2: { pwt3: 36, pwt4: 33, multiple: 10, portfolio: 10, enrichment: 10, yearly80: 69 },
      },
      {
        name: 'Mathematics',
        subjectType: 'main',
        term1: { pwt1: 31, pwt2: 20, multiple: 10, portfolio: 10, enrichment: 10, halfYearly80: 61 },
        term2: { pwt3: 25, pwt4: 31, multiple: 10, portfolio: 10, enrichment: 10, yearly80: 51 },
      },
      {
        name: 'Science',
        subjectType: 'main',
        term1: { pwt1: 28, pwt2: 31, multiple: 10, portfolio: 10, enrichment: 10, halfYearly80: 50 },
        term2: { pwt3: 21, pwt4: 31, multiple: 10, portfolio: 10, enrichment: 10, yearly80: 68 },
      },
      {
        name: 'Social Science',
        subjectType: 'main',
        term1: { pwt1: 32, pwt2: 29, multiple: 10, portfolio: 10, enrichment: 10, halfYearly80: 65 },
        term2: { pwt3: 31, pwt4: 28, multiple: 10, portfolio: 10, enrichment: 10, yearly80: 66 },
      },
    ],
    activitySubjects: [
      {
        name: 'Art Education',
        term1: {
          activityNotebook: 10,
          portfolio: 10,
          project: 10,
          demonstration: 10,
          oral: 10,
          halfYearly50: 42,
        },
        term2: {
          activityNotebook: 10,
          portfolio: 10,
          project: 10,
          demonstration: 7.5,
          oral: 10,
          yearly50: 48,
        },
      },
      {
        name: 'Phy. Education',
        term1: {
          activityNotebook: 10,
          portfolio: 10,
          project: 10,
          demonstration: 10,
          oral: 10,
          halfYearly50: 41,
        },
        term2: {
          activityNotebook: 10,
          portfolio: 10,
          project: 10,
          demonstration: 10,
          oral: 10,
          yearly50: 42,
        },
      },
      {
        name: 'Kaushal Bodh',
        term1: {
          activityNotebook: 10,
          portfolio: 10,
          project: 10,
          demonstration: 10,
          oral: 10,
          halfYearly50: 33,
        },
        term2: {
          activityNotebook: 10,
          portfolio: 10,
          project: 10,
          demonstration: 10,
          oral: 10,
          yearly50: 45,
        },
      },
    ],
    coScholastic: {
      term1Community: 'A',
      term1Discipline: 'A',
      term2Community: 'A',
      term2Discipline: 'A',
    },
    outstandingAchievement:
      "Jay's positive attitude and willingness to help others make the classroom a better place.",
    issueDate: '30.03.2026',
    attendance: {
      term1WorkingDays: 105,
      term1Attended: 93,
      term2WorkingDays: 121,
      term2Attended: 115,
    },
  };

  const summary = computeMarksheetSummary(populated);
  return {
    ...populated,
    maxMarks: summary.maxMarks,
    obtainedMarks: summary.obtainedMarks,
    overallPercentage: summary.overallPercentage,
    overallGrade: summary.overallGrade,
  };
}
