import React from 'react';
import { MarksheetRecord, SchoolSettings } from '../types/marksheet';
import { computeMarksheetSummary, getWingForClass } from '../utils/calculations';
import { buildCertificateQrUrl, computeCertificateDigest } from '../utils/verification';
import { CertificateQrCode } from './CertificateQrCode';
import { CbseEmblem, NvsEmblem } from './SchoolEmblems';

interface PrintableMarksheetProps {
  marksheet: MarksheetRecord;
  schoolSettings: SchoolSettings;
  sheetRef?: React.RefObject<HTMLDivElement | null>;
}

export const PrintableMarksheet: React.FC<PrintableMarksheetProps> = ({
  marksheet,
  schoolSettings,
  sheetRef,
}) => {
  const wing = marksheet.wing ?? getWingForClass(marksheet.className);
  const summary = computeMarksheetSummary({ ...marksheet, wing });
  const verifyDigest = computeCertificateDigest(marksheet, summary);
  const qrPayloadUrl = buildCertificateQrUrl(marksheet, summary);

  const schoolTitleHi = schoolSettings.isPmShri
    ? `पीएम श्री स्कूल ${schoolSettings.schoolNameHi}`
    : schoolSettings.schoolNameHi;
  const schoolTitleEn = schoolSettings.isPmShri
    ? `PM SHRI SCHOOL ${schoolSettings.schoolNameEn}`
    : schoolSettings.schoolNameEn;

  const mainRows = summary.scholasticRows.filter((r) => r.subjectType === 'main');
  const fourthLangRows = summary.scholasticRows.filter((r) => r.subjectType === 'fourth_lang');
  const skillRows = summary.scholasticRows.filter((r) => r.subjectType === 'skill');
  const additionalRows = summary.scholasticRows.filter((r) => r.subjectType === 'additional');

  const baglessVac = marksheet.wingExtras?.baglessVacation || 'YES';
  const baglessSchool = marksheet.wingExtras?.baglessSchool || 'YES';

  return (
    <div
      ref={sheetRef}
      className="marksheet-sheet bg-[#ffffff] text-[#000000] mx-auto select-none"
      style={{
        width: '794px',
        minHeight: '1123px',
        padding: '14px 16px',
        fontFamily: "'Plus Jakarta Sans', 'Noto Sans Devanagari', Arial, sans-serif",
        fontSize: '10.2px',
        lineHeight: 1.24,
        boxSizing: 'border-box',
      }}
    >
      <div
        className="certificate-frame border-[1.5px] border-[#000000] px-3.5 py-2.5 flex flex-col justify-between"
        style={{ minHeight: '1095px', boxSizing: 'border-box' }}
      >
        <div>
          {/* Top Affiliation Row */}
          <div className="flex items-center justify-between text-[9.5px] font-semibold tracking-tight pb-0.5">
            <div>CBSE AFFILIATION NO: {schoolSettings.affiliationNo || '440023'}</div>
            <div>SCHOOL CODE : {schoolSettings.schoolCode || '14052'}</div>
          </div>

          {/* Samiti Banner */}
          <div className="text-center text-[9px] font-semibold tracking-tight border-b border-[#000000] pb-1 mb-1.5">
            {schoolSettings.samitiHeader}
          </div>

          {/* School Header with Dual Emblems */}
          <div className="grid grid-cols-[84px_1fr_84px] items-center gap-3 pb-1.5">
            <div className="flex items-center justify-center w-[84px] h-[84px]">
              <CbseEmblem className="w-[78px] h-[78px]" />
            </div>
            <div className="text-center">
              <div className="font-devanagari text-[19px] font-bold leading-tight text-[#000000]">
                {schoolTitleHi}
              </div>
              <div className="font-devanagari text-[10.5px] font-medium leading-tight mt-0.5 mb-0.5">
                {schoolSettings.addressHi}
              </div>
              <div className="text-[18px] font-bold tracking-wide uppercase leading-tight text-[#000000]">
                {schoolTitleEn}
              </div>
              <div className="text-[10.5px] font-semibold leading-tight mt-0.5">
                {schoolSettings.addressEn}
              </div>
              <div className="grid grid-cols-[64px_1fr] text-left text-[9px] mt-1 max-w-[420px] mx-auto">
                <span className="font-medium">website :</span>
                <span className="truncate">{schoolSettings.website}</span>
                <span className="font-medium">email :</span>
                <span className="truncate">{schoolSettings.email}</span>
              </div>
            </div>
            <div className="flex items-center justify-center w-[84px] h-[84px]">
              <NvsEmblem className="w-[78px] h-[78px]" />
            </div>
          </div>

          {/* Academic Session & Class Header */}
          <div className="text-center mb-1.5 border-t border-b border-[#000000] py-1 bg-[#f9fafb]">
            <div className="text-[11px] font-bold tracking-wide">
              ACADEMIC SESSION : {marksheet.academicSession}
            </div>
            <div className="text-[11.5px] font-bold tracking-wide">
              REPORT CARD FOR CLASS -{' '}
              <span className="uppercase">{marksheet.className}</span> :{' '}
              <span className="uppercase">{marksheet.section}</span>
              {wing === 'secondary' && marksheet.wingExtras?.mathsLevel
                ? ` · MATHS (${marksheet.wingExtras.mathsLevel})`
                : ''}
            </div>
          </div>

          {/* Student Profile & Photo */}
          <div className="grid grid-cols-[1fr_76px] gap-2 items-start mb-1.5 text-[9.8px]">
            <div className="space-y-0.5">
              <div className="grid grid-cols-[118px_1fr_92px_130px] items-center">
                <span className="font-medium">Roll No.</span>
                <span className="font-semibold tabular-nums">: {marksheet.rollNo || '—'}</span>
                <span className="font-medium">APAAR ID :</span>
                <span className="font-semibold tabular-nums">{marksheet.apaarId || '—'}</span>
              </div>
              <div className="grid grid-cols-[118px_12px_1fr] items-center">
                <span className="font-medium">Student&apos;s Name</span>
                <span>:</span>
                <span className="font-bold uppercase">{marksheet.studentName || '—'}</span>
              </div>
              <div className="grid grid-cols-[118px_12px_1fr] items-center">
                <span className="font-medium">Mother&apos;s Name</span>
                <span>:</span>
                <span className="font-semibold uppercase">{marksheet.motherName || '—'}</span>
              </div>
              <div className="grid grid-cols-[118px_12px_1fr] items-center">
                <span className="font-medium">Father&apos;s Name</span>
                <span>:</span>
                <span className="font-semibold uppercase">{marksheet.fatherName || '—'}</span>
              </div>
              <div className="grid grid-cols-[118px_12px_130px_98px_12px_1fr] items-center">
                <span className="font-medium">Date of Birth</span>
                <span>:</span>
                <span className="font-semibold tabular-nums">{marksheet.dob || '—'}</span>
                <span className="font-medium">Name of House</span>
                <span>:</span>
                <span className="font-semibold uppercase">{marksheet.houseName || '—'}</span>
              </div>
            </div>
            <div className="w-[74px] h-[86px] border border-[#000000] bg-[#f9fafb] flex items-center justify-center overflow-hidden">
              {marksheet.photoDataUrl ? (
                <img
                  src={marksheet.photoDataUrl}
                  alt={marksheet.studentName || 'Student Photo'}
                  className="w-full h-full object-cover"
                  referrerPolicy="no-referrer"
                />
              ) : (
                <span className="text-[8px] text-[#6b7280] text-center px-1">PHOTO</span>
              )}
            </div>
          </div>

          {/* ========================================================== */}
          {/* WING 1: CLASSES VI, VII, VIII                              */}
          {/* ========================================================== */}
          {wing === 'middle' && (
            <>
              <table
                className="w-full border-collapse text-[9px] tabular-nums"
                style={{ tableLayout: 'fixed', borderColor: '#000000' }}
              >
                <colgroup>
                  <col style={{ width: '88px' }} />
                  <col style={{ width: '24px' }} />
                  <col style={{ width: '24px' }} />
                  <col style={{ width: '30px' }} />
                  <col style={{ width: '23px' }} />
                  <col style={{ width: '23px' }} />
                  <col style={{ width: '23px' }} />
                  <col style={{ width: '27px' }} />
                  <col style={{ width: '27px' }} />
                  <col style={{ width: '26px' }} />
                  <col style={{ width: '24px' }} />
                  <col style={{ width: '24px' }} />
                  <col style={{ width: '30px' }} />
                  <col style={{ width: '23px' }} />
                  <col style={{ width: '23px' }} />
                  <col style={{ width: '23px' }} />
                  <col style={{ width: '27px' }} />
                  <col style={{ width: '27px' }} />
                  <col style={{ width: '26px' }} />
                  <col style={{ width: '32px' }} />
                  <col style={{ width: '32px' }} />
                  <col style={{ width: '42px' }} />
                  <col style={{ width: '28px' }} />
                </colgroup>
                <thead>
                  <tr>
                    <th
                      rowSpan={2}
                      className="border border-[#000000] bg-[#f3f4f6] px-1 py-1 text-center font-bold align-middle text-[9.5px]"
                    >
                      <div>Part A :</div>
                      <div>Scholastic</div>
                      <div>Areas :</div>
                    </th>
                    <th
                      colSpan={9}
                      className="border border-[#000000] bg-[#f3f4f6] py-0.5 text-center font-bold text-[10px]"
                    >
                      TERM-1
                    </th>
                    <th
                      colSpan={9}
                      className="border border-[#000000] bg-[#f3f4f6] py-0.5 text-center font-bold text-[10px]"
                    >
                      TERM-2
                    </th>
                    {[
                      '40% of Term - 1 Total marks',
                      '60% of Term - 2 Total marks',
                      'Over All marks (40% of Term-1 & 60% of Term-2)',
                      'Over all Grade',
                    ].map((lbl, idx) => (
                      <th
                        key={idx}
                        rowSpan={3}
                        className="border border-[#000000] bg-[#f3f4f6] p-0.5 text-center font-semibold align-middle"
                      >
                        <div className="flex items-center justify-center w-full h-[126px] overflow-hidden">
                          <span className="marksheet-vertical-text text-[7.1px] max-h-[122px]">
                            {lbl}
                          </span>
                        </div>
                      </th>
                    ))}
                  </tr>

                  <tr style={{ height: '104px' }}>
                    {[
                      'PWT - 1',
                      'PWT - 2',
                      'Weightage: Average of Both Periodic Tests',
                      'Weightage of Multiple',
                      'Weightage of Portfolio',
                      'Weightage of Student',
                      'Marks in Half Yearly Exam (80)',
                      'Half Yearly Exam Marks (Converted)',
                      'TOTAL MARKS',
                      'PWT - 3',
                      'PWT - 4',
                      'Weightage: Average of Both Periodic Tests',
                      'Weightage of Multiple',
                      'Weightage of Portfolio',
                      'Weightage of Student',
                      'Yearly Exam Marks',
                      'Yearly Exam Marks (Converted)',
                      'TOTAL MARKS',
                    ].map((label, idx) => (
                      <th
                        key={idx}
                        className="border border-[#000000] bg-[#f9fafb] p-0.5 text-center font-medium align-middle"
                      >
                        <div className="flex items-center justify-center w-full h-[100px] overflow-hidden">
                          <span className="marksheet-vertical-text text-[7px] max-h-[98px]">
                            {label}
                          </span>
                        </div>
                      </th>
                    ))}
                  </tr>

                  <tr className="bg-[#f3f4f6] font-semibold text-[8.2px]">
                    <th className="border border-[#000000] px-1 py-0.5 text-left">Subject / MM</th>
                    <th className="border border-[#000000] text-center">(40)</th>
                    <th className="border border-[#000000] text-center">(40)</th>
                    <th className="border border-[#000000] text-center">(20)</th>
                    <th className="border border-[#000000] text-center">(10)</th>
                    <th className="border border-[#000000] text-center">(10)</th>
                    <th className="border border-[#000000] text-center">(10)</th>
                    <th className="border border-[#000000] text-center">(80)</th>
                    <th className="border border-[#000000] text-center">(50)</th>
                    <th className="border border-[#000000] text-center">(100)</th>
                    <th className="border border-[#000000] text-center">(40)</th>
                    <th className="border border-[#000000] text-center">(40)</th>
                    <th className="border border-[#000000] text-center">(20)</th>
                    <th className="border border-[#000000] text-center">(10)</th>
                    <th className="border border-[#000000] text-center">(10)</th>
                    <th className="border border-[#000000] text-center">(10)</th>
                    <th className="border border-[#000000] text-center">(80)</th>
                    <th className="border border-[#000000] text-center">(50)</th>
                    <th className="border border-[#000000] text-center">(100)</th>
                  </tr>
                </thead>

                <tbody>
                  {mainRows.map((row, idx) => (
                    <tr key={idx}>
                      <td className="border border-[#000000] px-1 py-0.5 text-left font-medium truncate">
                        {row.name}
                      </td>
                      <td className="border border-[#000000] text-center py-0.5">{row.t1Pwt1}</td>
                      <td className="border border-[#000000] text-center py-0.5">{row.t1Pwt2}</td>
                      <td className="border border-[#000000] text-center py-0.5">{row.t1AvgPwt}</td>
                      <td className="border border-[#000000] text-center py-0.5">{row.t1Multiple}</td>
                      <td className="border border-[#000000] text-center py-0.5">{row.t1Portfolio}</td>
                      <td className="border border-[#000000] text-center py-0.5">{row.t1Enrichment}</td>
                      <td className="border border-[#000000] text-center py-0.5">{row.t1HalfYearly80}</td>
                      <td className="border border-[#000000] text-center py-0.5">{row.t1HalfYearly50}</td>
                      <td className="border border-[#000000] text-center py-0.5 font-semibold">{row.t1Total}</td>

                      <td className="border border-[#000000] text-center py-0.5">{row.t2Pwt3}</td>
                      <td className="border border-[#000000] text-center py-0.5">{row.t2Pwt4}</td>
                      <td className="border border-[#000000] text-center py-0.5">{row.t2AvgPwt}</td>
                      <td className="border border-[#000000] text-center py-0.5">{row.t2Multiple}</td>
                      <td className="border border-[#000000] text-center py-0.5">{row.t2Portfolio}</td>
                      <td className="border border-[#000000] text-center py-0.5">{row.t2Enrichment}</td>
                      <td className="border border-[#000000] text-center py-0.5">{row.t2Yearly80}</td>
                      <td className="border border-[#000000] text-center py-0.5">{row.t2Yearly50}</td>
                      <td className="border border-[#000000] text-center py-0.5 font-semibold">{row.t2Total}</td>

                      <td className="border border-[#000000] text-center py-0.5">{row.weight40}</td>
                      <td className="border border-[#000000] text-center py-0.5">{row.weight60}</td>
                      <td className="border border-[#000000] text-center py-0.5 font-bold">{row.overallMarks}</td>
                      <td className="border border-[#000000] text-center py-0.5 font-bold">{row.overallGrade}</td>
                    </tr>
                  ))}

                  <tr className="bg-[#f3f4f6] font-bold">
                    <td className="border border-[#000000] px-1 py-0.5 text-right">Total Marks</td>
                    <td className="border border-[#000000] text-center py-0.5">{summary.scholasticTotals.t1Pwt1}</td>
                    <td className="border border-[#000000] text-center py-0.5">{summary.scholasticTotals.t1Pwt2}</td>
                    <td className="border border-[#000000] text-center py-0.5">{summary.scholasticTotals.t1AvgPwt}</td>
                    <td className="border border-[#000000] text-center py-0.5">{summary.scholasticTotals.t1Multiple}</td>
                    <td className="border border-[#000000] text-center py-0.5">{summary.scholasticTotals.t1Portfolio}</td>
                    <td className="border border-[#000000] text-center py-0.5">{summary.scholasticTotals.t1Enrichment}</td>
                    <td className="border border-[#000000] text-center py-0.5">{summary.scholasticTotals.t1HalfYearly80}</td>
                    <td className="border border-[#000000] text-center py-0.5">{summary.scholasticTotals.t1HalfYearly50}</td>
                    <td className="border border-[#000000] text-center py-0.5">{summary.scholasticTotals.t1Total}</td>

                    <td className="border border-[#000000] text-center py-0.5">{summary.scholasticTotals.t2Pwt3}</td>
                    <td className="border border-[#000000] text-center py-0.5">{summary.scholasticTotals.t2Pwt4}</td>
                    <td className="border border-[#000000] text-center py-0.5">{summary.scholasticTotals.t2AvgPwt}</td>
                    <td className="border border-[#000000] text-center py-0.5">{summary.scholasticTotals.t2Multiple}</td>
                    <td className="border border-[#000000] text-center py-0.5">{summary.scholasticTotals.t2Portfolio}</td>
                    <td className="border border-[#000000] text-center py-0.5">{summary.scholasticTotals.t2Enrichment}</td>
                    <td className="border border-[#000000] text-center py-0.5">{summary.scholasticTotals.t2Yearly80}</td>
                    <td className="border border-[#000000] text-center py-0.5">{summary.scholasticTotals.t2Yearly50}</td>
                    <td className="border border-[#000000] text-center py-0.5">{summary.scholasticTotals.t2Total}</td>

                    <td className="border border-[#000000] text-center py-0.5">{summary.scholasticTotals.weight40}</td>
                    <td className="border border-[#000000] text-center py-0.5">{summary.scholasticTotals.weight60}</td>
                    <td className="border border-[#000000] text-center py-0.5">{summary.scholasticTotals.overallMarks}</td>
                    <td className="border border-[#000000] text-center py-0.5">*</td>
                  </tr>

                  {fourthLangRows.map((row, idx) => (
                    <tr key={`fl_${idx}`} className="bg-[#fefce8]">
                      <td className="border border-[#000000] px-1 py-0.5 text-left font-medium truncate">
                        4th Lang: {row.name}
                      </td>
                      <td className="border border-[#000000] text-center py-0.5">{row.t1Pwt1}</td>
                      <td className="border border-[#000000] text-center py-0.5">{row.t1Pwt2}</td>
                      <td className="border border-[#000000] text-center py-0.5">{row.t1AvgPwt}</td>
                      <td className="border border-[#000000] text-center py-0.5">{row.t1Multiple}</td>
                      <td className="border border-[#000000] text-center py-0.5">{row.t1Portfolio}</td>
                      <td className="border border-[#000000] text-center py-0.5">{row.t1Enrichment}</td>
                      <td className="border border-[#000000] text-center py-0.5">{row.t1HalfYearly80}</td>
                      <td className="border border-[#000000] text-center py-0.5">{row.t1HalfYearly50}</td>
                      <td className="border border-[#000000] text-center py-0.5 font-semibold">{row.t1Total}</td>
                      <td className="border border-[#000000] text-center py-0.5">{row.t2Pwt3}</td>
                      <td className="border border-[#000000] text-center py-0.5">{row.t2Pwt4}</td>
                      <td className="border border-[#000000] text-center py-0.5">{row.t2AvgPwt}</td>
                      <td className="border border-[#000000] text-center py-0.5">{row.t2Multiple}</td>
                      <td className="border border-[#000000] text-center py-0.5">{row.t2Portfolio}</td>
                      <td className="border border-[#000000] text-center py-0.5">{row.t2Enrichment}</td>
                      <td className="border border-[#000000] text-center py-0.5">{row.t2Yearly80}</td>
                      <td className="border border-[#000000] text-center py-0.5">{row.t2Yearly50}</td>
                      <td className="border border-[#000000] text-center py-0.5 font-semibold">{row.t2Total}</td>
                      <td className="border border-[#000000] text-center py-0.5">{row.weight40}</td>
                      <td className="border border-[#000000] text-center py-0.5">{row.weight60}</td>
                      <td className="border border-[#000000] text-center py-0.5 font-bold">{row.overallMarks}</td>
                      <td className="border border-[#000000] text-center py-0.5 font-bold">{row.overallGrade}</td>
                    </tr>
                  ))}

                  {summary.activityRows.length > 0 && (
                    <>
                      <tr style={{ height: '108px' }}>
                        <th className="border border-[#000000] bg-[#f3f4f6] px-1 py-1 text-center font-semibold align-middle">
                          <div>Scholastic Areas</div>
                          <div>Activities</div>
                        </th>
                        {[
                          { label: 'Activity Note Book', span: 1 },
                          { label: 'Portfolio', span: 1 },
                          { label: 'Project', span: 1 },
                          { label: 'Demonstration/Teachers Observation Of Skills', span: 2 },
                          { label: 'Oral Presentation/ Viva Voce', span: 1 },
                          { label: 'Half Yearly Exam Marks', span: 2 },
                          { label: 'TOTAL MARKS', span: 1 },
                          { label: 'Activity Note Book', span: 1 },
                          { label: 'Portfolio', span: 1 },
                          { label: 'Project', span: 1 },
                          { label: 'Demonstration/Teachers Observation Of Skills', span: 2 },
                          { label: 'Oral Presentation/ Viva Voce', span: 1 },
                          { label: 'Yearly Exam Marks', span: 2 },
                          { label: 'TOTAL MARKS', span: 1 },
                        ].map((col, idx) => (
                          <th
                            key={idx}
                            colSpan={col.span}
                            className="border border-[#000000] bg-[#f9fafb] p-0.5 font-medium align-middle"
                          >
                            <div className="flex items-center justify-center w-full h-[102px] overflow-hidden">
                              <span className="marksheet-vertical-text text-[7px] max-h-[100px]">
                                {col.label}
                              </span>
                            </div>
                          </th>
                        ))}
                        {[
                          '40% of Term - 1 Total marks',
                          '60% of Term - 2 Total marks',
                          'Over All marks (40% of Term-1 & 60% of Term-2)',
                          'Over all Grade',
                        ].map((lbl, idx) => (
                          <th
                            key={idx}
                            rowSpan={2}
                            className="border border-[#000000] bg-[#f3f4f6] p-0.5 font-medium align-middle"
                          >
                            <div className="flex items-center justify-center w-full h-[118px] overflow-hidden">
                              <span className="marksheet-vertical-text text-[7px] max-h-[115px]">
                                {lbl}
                              </span>
                            </div>
                          </th>
                        ))}
                      </tr>

                      <tr className="bg-[#f3f4f6] font-semibold text-[8.2px]">
                        <th className="border border-[#000000] px-1 py-0.5 text-left">Subject / MM</th>
                        <th className="border border-[#000000] text-center">(10)</th>
                        <th className="border border-[#000000] text-center">(10)</th>
                        <th className="border border-[#000000] text-center">(10)</th>
                        <th colSpan={2} className="border border-[#000000] text-center">(10)</th>
                        <th className="border border-[#000000] text-center">(10)</th>
                        <th colSpan={2} className="border border-[#000000] text-center">(50)</th>
                        <th className="border border-[#000000] text-center">(100)</th>
                        <th className="border border-[#000000] text-center">(10)</th>
                        <th className="border border-[#000000] text-center">(10)</th>
                        <th className="border border-[#000000] text-center">(10)</th>
                        <th colSpan={2} className="border border-[#000000] text-center">(10)</th>
                        <th className="border border-[#000000] text-center">(10)</th>
                        <th colSpan={2} className="border border-[#000000] text-center">(50)</th>
                        <th className="border border-[#000000] text-center">(100)</th>
                      </tr>

                      {summary.activityRows.map((row, idx) => (
                        <tr key={idx}>
                          <td className="border border-[#000000] px-1 py-0.5 text-left font-medium truncate">
                            {row.name}
                          </td>
                          <td className="border border-[#000000] text-center py-0.5">{row.t1Notebook}</td>
                          <td className="border border-[#000000] text-center py-0.5">{row.t1Portfolio}</td>
                          <td className="border border-[#000000] text-center py-0.5">{row.t1Project}</td>
                          <td colSpan={2} className="border border-[#000000] text-center py-0.5">{row.t1Demo}</td>
                          <td className="border border-[#000000] text-center py-0.5">{row.t1Oral}</td>
                          <td colSpan={2} className="border border-[#000000] text-center py-0.5">{row.t1HalfYearly50}</td>
                          <td className="border border-[#000000] text-center py-0.5 font-semibold">{row.t1Total}</td>

                          <td className="border border-[#000000] text-center py-0.5">{row.t2Notebook}</td>
                          <td className="border border-[#000000] text-center py-0.5">{row.t2Portfolio}</td>
                          <td className="border border-[#000000] text-center py-0.5">{row.t2Project}</td>
                          <td colSpan={2} className="border border-[#000000] text-center py-0.5">{row.t2Demo}</td>
                          <td className="border border-[#000000] text-center py-0.5">{row.t2Oral}</td>
                          <td colSpan={2} className="border border-[#000000] text-center py-0.5">{row.t2Yearly50}</td>
                          <td className="border border-[#000000] text-center py-0.5 font-semibold">{row.t2Total}</td>

                          <td className="border border-[#000000] text-center py-0.5">{row.weight40}</td>
                          <td className="border border-[#000000] text-center py-0.5">{row.weight60}</td>
                          <td className="border border-[#000000] text-center py-0.5 font-bold">{row.overallMarks}</td>
                          <td className="border border-[#000000] text-center py-0.5 font-bold">{row.overallGrade}</td>
                        </tr>
                      ))}

                      <tr className="bg-[#f3f4f6] font-bold">
                        <td className="border border-[#000000] px-1 py-0.5 text-right">Total Marks</td>
                        <td className="border border-[#000000] text-center py-0.5">{summary.activityTotals.t1Notebook}</td>
                        <td className="border border-[#000000] text-center py-0.5">{summary.activityTotals.t1Portfolio}</td>
                        <td className="border border-[#000000] text-center py-0.5">{summary.activityTotals.t1Project}</td>
                        <td colSpan={2} className="border border-[#000000] text-center py-0.5">{summary.activityTotals.t1Demo}</td>
                        <td className="border border-[#000000] text-center py-0.5">{summary.activityTotals.t1Oral}</td>
                        <td colSpan={2} className="border border-[#000000] text-center py-0.5">{summary.activityTotals.t1HalfYearly50}</td>
                        <td className="border border-[#000000] text-center py-0.5">{summary.activityTotals.t1Total}</td>

                        <td className="border border-[#000000] text-center py-0.5">{summary.activityTotals.t2Notebook}</td>
                        <td className="border border-[#000000] text-center py-0.5">{summary.activityTotals.t2Portfolio}</td>
                        <td className="border border-[#000000] text-center py-0.5">{summary.activityTotals.t2Project}</td>
                        <td colSpan={2} className="border border-[#000000] text-center py-0.5">{summary.activityTotals.t2Demo}</td>
                        <td className="border border-[#000000] text-center py-0.5">{summary.activityTotals.t2Oral}</td>
                        <td colSpan={2} className="border border-[#000000] text-center py-0.5">{summary.activityTotals.t2Yearly50}</td>
                        <td className="border border-[#000000] text-center py-0.5">{summary.activityTotals.t2Total}</td>

                        <td className="border border-[#000000] text-center py-0.5">{summary.activityTotals.weight40}</td>
                        <td className="border border-[#000000] text-center py-0.5">{summary.activityTotals.weight60}</td>
                        <td className="border border-[#000000] text-center py-0.5">{summary.activityTotals.overallMarks}</td>
                        <td className="border border-[#000000] text-center py-0.5">*</td>
                      </tr>
                    </>
                  )}
                </tbody>
              </table>

              <div className="grid grid-cols-[235px_1fr_75px_1fr_75px_42px_32px] items-center border-b border-[#000000] py-1 text-[9.5px] font-bold tabular-nums">
                <div className="text-center">OVERALL MARKS &amp; GRADE* :-</div>
                <div className="text-right pr-2">MAXIMUM MARKS :</div>
                <div className="text-center">{summary.maxMarks}</div>
                <div className="text-right pr-2">OBTAINED MARKS :</div>
                <div className="text-center">{summary.obtainedMarks}</div>
                <div className="text-center">{summary.overallPercentage.toFixed(1)}%</div>
                <div className="text-center">{summary.overallGrade}</div>
              </div>

              <table className="w-full border-collapse text-[9.2px] mt-1.5" style={{ tableLayout: 'fixed' }}>
                <colgroup>
                  <col style={{ width: '43%' }} />
                  <col style={{ width: '7%' }} />
                  <col style={{ width: '43%' }} />
                  <col style={{ width: '7%' }} />
                </colgroup>
                <thead>
                  <tr className="bg-[#f3f4f6] font-bold">
                    <th className="border border-[#000000] px-1.5 py-0.5 text-left">
                      Part B: Co-Scholastic Areas Grading (A-C) : Term-1
                    </th>
                    <th className="border border-[#000000] px-1 py-0.5 text-center">Grade</th>
                    <th className="border border-[#000000] px-1.5 py-0.5 text-left">
                      Part B: Co-Scholastic Areas Grading (A-C) : Term-2
                    </th>
                    <th className="border border-[#000000] px-1 py-0.5 text-center">Grade</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td className="border border-[#000000] px-1.5 py-0.5 font-medium">
                      Community Service / Pace Setting Activity
                    </td>
                    <td className="border border-[#000000] text-center font-bold">
                      {marksheet.coScholastic.term1Community}
                    </td>
                    <td className="border border-[#000000] px-1.5 py-0.5 font-medium">
                      Community Service / Pace Setting Activity
                    </td>
                    <td className="border border-[#000000] text-center font-bold">
                      {marksheet.coScholastic.term2Community}
                    </td>
                  </tr>
                  <tr>
                    <td className="border border-[#000000] px-1.5 py-0.5 font-medium">Discipline</td>
                    <td className="border border-[#000000] text-center font-bold">
                      {marksheet.coScholastic.term1Discipline}
                    </td>
                    <td className="border border-[#000000] px-1.5 py-0.5 font-medium">Discipline</td>
                    <td className="border border-[#000000] text-center font-bold">
                      {marksheet.coScholastic.term2Discipline}
                    </td>
                  </tr>
                </tbody>
              </table>

              <div className="border border-t-0 border-[#000000] px-1.5 py-1.5 text-[9.2px] min-h-[32px]">
                <span className="font-bold">Part C: Any Outstanding Achievement during the session : </span>
                <span>{marksheet.outstandingAchievement || '—'}</span>
              </div>
            </>
          )}

          {/* ========================================================== */}
          {/* WING 2: CLASSES IX & X (CBSE & NVS PAP 2025-26)             */}
          {/* ========================================================== */}
          {wing === 'secondary' && (
            <>
              <table
                className="w-full border-collapse text-[8.8px] tabular-nums"
                style={{ tableLayout: 'fixed', borderColor: '#000000' }}
              >
                <colgroup>
                  <col style={{ width: '98px' }} />
                  <col style={{ width: '25px' }} />
                  <col style={{ width: '25px' }} />
                  <col style={{ width: '28px' }} />
                  <col style={{ width: '23px' }} />
                  <col style={{ width: '23px' }} />
                  <col style={{ width: '23px' }} />
                  <col style={{ width: '27px' }} />
                  <col style={{ width: '27px' }} />
                  <col style={{ width: '27px' }} />
                  <col style={{ width: '25px' }} />
                  <col style={{ width: '25px' }} />
                  <col style={{ width: '28px' }} />
                  <col style={{ width: '23px' }} />
                  <col style={{ width: '23px' }} />
                  <col style={{ width: '23px' }} />
                  <col style={{ width: '27px' }} />
                  <col style={{ width: '27px' }} />
                  <col style={{ width: '27px' }} />
                  <col style={{ width: '30px' }} />
                  <col style={{ width: '30px' }} />
                  <col style={{ width: '38px' }} />
                  <col style={{ width: '28px' }} />
                </colgroup>
                <thead>
                  <tr>
                    <th
                      rowSpan={2}
                      className="border border-[#000000] bg-[#f3f4f6] px-1 py-1 text-center font-bold align-middle"
                    >
                      <div>Part A :</div>
                      <div>Scholastic</div>
                      <div>Areas</div>
                    </th>
                    <th colSpan={9} className="border border-[#000000] bg-[#f3f4f6] py-0.5 text-center font-bold">
                      TERM-1 (100 Marks)
                    </th>
                    <th colSpan={9} className="border border-[#000000] bg-[#f3f4f6] py-0.5 text-center font-bold">
                      TERM-2 (100 Marks)
                    </th>
                    {[
                      '40% of Term - 1',
                      '60% of Term - 2',
                      'Overall Marks (40% + 60%)',
                      'Grade',
                    ].map((lbl, idx) => (
                      <th
                        key={idx}
                        rowSpan={3}
                        className="border border-[#000000] bg-[#f3f4f6] p-0.5 text-center font-semibold align-middle"
                      >
                        <div className="flex items-center justify-center w-full h-[112px] overflow-hidden">
                          <span className="marksheet-vertical-text text-[7.1px] max-h-[108px]">
                            {lbl}
                          </span>
                        </div>
                      </th>
                    ))}
                  </tr>
                  <tr style={{ height: '90px' }}>
                    {[
                      'PWT-1',
                      'PWT-2',
                      'Best of Both PWT (5)',
                      'Multiple Assess.',
                      'Portfolio',
                      'Subject Enrich.',
                      'Internal Total',
                      'Half Yearly Exam',
                      'Term-1 Total',
                      'PWT-3',
                      'PWT-4',
                      'Best of Both PWT (5)',
                      'Multiple Assess.',
                      'Portfolio',
                      'Subject Enrich.',
                      'Internal Total',
                      'Yearly Exam',
                      'Term-2 Total',
                    ].map((lbl, idx) => (
                      <th key={idx} className="border border-[#000000] bg-[#f9fafb] p-0.5 font-medium">
                        <div className="flex items-center justify-center w-full h-[86px] overflow-hidden">
                          <span className="marksheet-vertical-text text-[7px] max-h-[84px]">
                            {lbl}
                          </span>
                        </div>
                      </th>
                    ))}
                  </tr>
                  <tr className="bg-[#f3f4f6] font-semibold text-[8px]">
                    <th className="border border-[#000000] px-1 py-0.5 text-left">Subject / MM</th>
                    <th className="border border-[#000000] text-center">(40)</th>
                    <th className="border border-[#000000] text-center">(40)</th>
                    <th className="border border-[#000000] text-center">(5)</th>
                    <th className="border border-[#000000] text-center">(5)</th>
                    <th className="border border-[#000000] text-center">(5)</th>
                    <th className="border border-[#000000] text-center">(5)</th>
                    <th className="border border-[#000000] text-center">(20)</th>
                    <th className="border border-[#000000] text-center">(80)</th>
                    <th className="border border-[#000000] text-center">(100)</th>
                    <th className="border border-[#000000] text-center">(40)</th>
                    <th className="border border-[#000000] text-center">(40)</th>
                    <th className="border border-[#000000] text-center">(5)</th>
                    <th className="border border-[#000000] text-center">(5)</th>
                    <th className="border border-[#000000] text-center">(5)</th>
                    <th className="border border-[#000000] text-center">(5)</th>
                    <th className="border border-[#000000] text-center">(20)</th>
                    <th className="border border-[#000000] text-center">(80)</th>
                    <th className="border border-[#000000] text-center">(100)</th>
                  </tr>
                </thead>
                <tbody>
                  {mainRows.map((row, idx) => (
                    <tr key={idx}>
                      <td className="border border-[#000000] px-1 py-1 text-left font-medium truncate">
                        {row.name}
                      </td>
                      <td className="border border-[#000000] text-center">{row.t1Pwt1}</td>
                      <td className="border border-[#000000] text-center">{row.t1Pwt2}</td>
                      <td className="border border-[#000000] text-center">{row.t1AvgPwt}</td>
                      <td className="border border-[#000000] text-center">{row.t1Multiple}</td>
                      <td className="border border-[#000000] text-center">{row.t1Portfolio}</td>
                      <td className="border border-[#000000] text-center">{row.t1Enrichment}</td>
                      <td className="border border-[#000000] text-center font-medium">{row.t1Internal20}</td>
                      <td className="border border-[#000000] text-center">{row.t1HalfYearly80}</td>
                      <td className="border border-[#000000] text-center font-semibold">{row.t1Total}</td>

                      <td className="border border-[#000000] text-center">{row.t2Pwt3}</td>
                      <td className="border border-[#000000] text-center">{row.t2Pwt4}</td>
                      <td className="border border-[#000000] text-center">{row.t2AvgPwt}</td>
                      <td className="border border-[#000000] text-center">{row.t2Multiple}</td>
                      <td className="border border-[#000000] text-center">{row.t2Portfolio}</td>
                      <td className="border border-[#000000] text-center">{row.t2Enrichment}</td>
                      <td className="border border-[#000000] text-center font-medium">{row.t2Internal20}</td>
                      <td className="border border-[#000000] text-center">{row.t2Yearly80}</td>
                      <td className="border border-[#000000] text-center font-semibold">{row.t2Total}</td>

                      <td className="border border-[#000000] text-center">{row.weight40}</td>
                      <td className="border border-[#000000] text-center">{row.weight60}</td>
                      <td className="border border-[#000000] text-center font-bold">{row.overallMarks}</td>
                      <td className="border border-[#000000] text-center font-bold">{row.overallGrade}</td>
                    </tr>
                  ))}

                  {skillRows.length > 0 && (
                    <>
                      <tr className="bg-[#f3f4f6] font-bold text-[8.2px]">
                        <td className="border border-[#000000] px-1 py-0.5">Skill Subject</td>
                        <td colSpan={4} className="border border-[#000000] text-center">Theory (50)</td>
                        <td colSpan={4} className="border border-[#000000] text-center">Practical (50)</td>
                        <td className="border border-[#000000] text-center">T1 (100)</td>
                        <td colSpan={4} className="border border-[#000000] text-center">Theory (50)</td>
                        <td colSpan={4} className="border border-[#000000] text-center">Practical (50)</td>
                        <td className="border border-[#000000] text-center">T2 (100)</td>
                        <td className="border border-[#000000] text-center">40%</td>
                        <td className="border border-[#000000] text-center">60%</td>
                        <td className="border border-[#000000] text-center">100</td>
                        <td className="border border-[#000000] text-center">Gr</td>
                      </tr>
                      {skillRows.map((row, idx) => (
                        <tr key={`sk_${idx}`}>
                          <td className="border border-[#000000] px-1 py-1 font-medium truncate">
                            {row.name}
                          </td>
                          <td colSpan={4} className="border border-[#000000] text-center">
                            {row.t1HalfYearly80}
                          </td>
                          <td colSpan={4} className="border border-[#000000] text-center">
                            {row.t1Practical}
                          </td>
                          <td className="border border-[#000000] text-center font-semibold">
                            {row.t1Total}
                          </td>
                          <td colSpan={4} className="border border-[#000000] text-center">
                            {row.t2Yearly80}
                          </td>
                          <td colSpan={4} className="border border-[#000000] text-center">
                            {row.t2Practical}
                          </td>
                          <td className="border border-[#000000] text-center font-semibold">
                            {row.t2Total}
                          </td>
                          <td className="border border-[#000000] text-center">{row.weight40}</td>
                          <td className="border border-[#000000] text-center">{row.weight60}</td>
                          <td className="border border-[#000000] text-center font-bold">
                            {row.overallMarks}
                          </td>
                          <td className="border border-[#000000] text-center font-bold">
                            {row.overallGrade}
                          </td>
                        </tr>
                      ))}
                    </>
                  )}
                </tbody>
              </table>

              <div className="grid grid-cols-[200px_1fr_70px_1fr_70px_70px_36px] items-center border-b border-l border-r border-[#000000] py-1 px-2 text-[9.5px] font-bold tabular-nums bg-[#f3f4f6]">
                <div>TOTAL (ALL SUBJECTS) :</div>
                <div className="text-right pr-2">MAXIMUM :</div>
                <div className="text-center">{summary.maxMarks}</div>
                <div className="text-right pr-2">OBTAINED :</div>
                <div className="text-center">{summary.obtainedMarks}</div>
                <div className="text-center">{summary.overallPercentage.toFixed(2)}%</div>
                <div className="text-center">{summary.overallGrade}</div>
              </div>

              <div className="grid grid-cols-2 gap-2 mt-1.5">
                <table className="w-full border-collapse text-[8.8px]">
                  <thead>
                    <tr className="bg-[#f3f4f6] font-bold">
                      <th className="border border-[#000000] px-1.5 py-0.5 text-left">
                        Part B: Co-Scholastic Areas (5-Pt A–E)
                      </th>
                      <th className="border border-[#000000] px-1 py-0.5 text-center w-[36px]">T-1</th>
                      <th className="border border-[#000000] px-1 py-0.5 text-center w-[36px]">T-2</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td className="border border-[#000000] px-1.5 py-0.5">SEWA (Social Empowerment)</td>
                      <td className="border border-[#000000] text-center font-bold">
                        {marksheet.wingExtras?.sewaT1 || 'A'}
                      </td>
                      <td className="border border-[#000000] text-center font-bold">
                        {marksheet.wingExtras?.sewaT2 || 'A'}
                      </td>
                    </tr>
                    <tr>
                      <td className="border border-[#000000] px-1.5 py-0.5">Art Education</td>
                      <td className="border border-[#000000] text-center font-bold">
                        {marksheet.wingExtras?.artT1 || 'A'}
                      </td>
                      <td className="border border-[#000000] text-center font-bold">
                        {marksheet.wingExtras?.artT2 || 'A'}
                      </td>
                    </tr>
                    <tr>
                      <td className="border border-[#000000] px-1.5 py-0.5">
                        Health &amp; Physical Education
                      </td>
                      <td className="border border-[#000000] text-center font-bold">
                        {marksheet.wingExtras?.hpeT1 || 'A'}
                      </td>
                      <td className="border border-[#000000] text-center font-bold">
                        {marksheet.wingExtras?.hpeT2 || 'A'}
                      </td>
                    </tr>
                  </tbody>
                </table>

                <div className="space-y-1.5">
                  <table className="w-full border-collapse text-[8.8px]">
                    <thead>
                      <tr className="bg-[#f3f4f6] font-bold">
                        <th className="border border-[#000000] px-1.5 py-0.5 text-left">
                          Part C: 10 Bagless Days Participation
                        </th>
                        <th className="border border-[#000000] px-1 py-0.5 text-center w-[54px]">
                          Status
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td className="border border-[#000000] px-1.5 py-0.5">During Vacation</td>
                        <td className="border border-[#000000] text-center font-bold">{baglessVac}</td>
                      </tr>
                      <tr>
                        <td className="border border-[#000000] px-1.5 py-0.5">During School Days</td>
                        <td className="border border-[#000000] text-center font-bold">{baglessSchool}</td>
                      </tr>
                    </tbody>
                  </table>

                  <table className="w-full border-collapse text-[8.8px]">
                    <tbody>
                      <tr className="bg-[#f3f4f6]">
                        <td className="border border-[#000000] px-1.5 py-0.5 font-bold">
                          Part D: Discipline (A–C)
                        </td>
                        <td className="border border-[#000000] px-1.5 py-0.5 text-center font-bold">
                          Term-1: {marksheet.coScholastic.term1Discipline}
                        </td>
                        <td className="border border-[#000000] px-1.5 py-0.5 text-center font-bold">
                          Term-2: {marksheet.coScholastic.term2Discipline}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="border border-[#000000] px-1.5 py-1.5 text-[9px] mt-1.5 min-h-[30px]">
                <span className="font-bold">Part E: Any Outstanding Achievement during the session : </span>
                <span>{marksheet.outstandingAchievement || '—'}</span>
              </div>
            </>
          )}

          {/* ========================================================== */}
          {/* WING 3: CLASSES XI & XII (Columns A–V NVS PAP 2025-26)     */}
          {/* ========================================================== */}
          {wing === 'senior_secondary' && (
            <>
              <table
                className="w-full border-collapse text-[8.4px] tabular-nums"
                style={{ tableLayout: 'fixed', borderColor: '#000000' }}
              >
                <colgroup>
                  <col style={{ width: '104px' }} />
                  <col style={{ width: '34px' }} />
                  <col style={{ width: '24px' }} />
                  <col style={{ width: '24px' }} />
                  <col style={{ width: '26px' }} />
                  <col style={{ width: '28px' }} />
                  <col style={{ width: '26px' }} />
                  <col style={{ width: '28px' }} />
                  <col style={{ width: '28px' }} />
                  <col style={{ width: '27px' }} />
                  <col style={{ width: '24px' }} />
                  <col style={{ width: '24px' }} />
                  <col style={{ width: '26px' }} />
                  <col style={{ width: '28px' }} />
                  <col style={{ width: '26px' }} />
                  <col style={{ width: '28px' }} />
                  <col style={{ width: '28px' }} />
                  <col style={{ width: '27px' }} />
                  <col style={{ width: '28px' }} />
                  <col style={{ width: '28px' }} />
                  <col style={{ width: '28px' }} />
                  <col style={{ width: '31px' }} />
                  <col style={{ width: '26px' }} />
                </colgroup>
                <thead>
                  <tr>
                    <th
                      rowSpan={2}
                      className="border border-[#000000] bg-[#f3f4f6] px-1 py-1 text-center font-bold align-middle"
                    >
                      Part A : Scholastic Subjects
                    </th>
                    <th
                      rowSpan={2}
                      className="border border-[#000000] bg-[#f3f4f6] p-0.5 text-center font-bold align-middle"
                    >
                      Th / Pr Max
                    </th>
                    <th colSpan={8} className="border border-[#000000] bg-[#f3f4f6] py-0.5 text-center font-bold">
                      TERM-1 (Half Yearly + UT 1 &amp; 2)
                    </th>
                    <th colSpan={8} className="border border-[#000000] bg-[#f3f4f6] py-0.5 text-center font-bold">
                      TERM-2 (Annual + UT 3 &amp; 4)
                    </th>
                    <th colSpan={5} className="border border-[#000000] bg-[#f3f4f6] py-0.5 text-center font-bold">
                      OVERALL (R–V)
                    </th>
                  </tr>
                  <tr style={{ height: '94px' }}>
                    {[
                      'UT-1 (40)',
                      'UT-2 (40)',
                      'Best UT (40)',
                      'HY Theory',
                      'HY Pract.',
                      'G: HY+UT',
                      'H: T1 Th %',
                      'I: 40% T1',
                      'UT-3 (40)',
                      'UT-4 (40)',
                      'Best UT (40)',
                      'Annual Th.',
                      'Ann. Pract.',
                      'O: Ann+UT',
                      'P: T2 Th %',
                      'Q: 60% T2',
                      'R: Th % (I+Q)',
                      'S: Theory Marks',
                      'T: Pract. Avg',
                      'U: Total (100)',
                      'V: Grade',
                    ].map((lbl, idx) => (
                      <th key={idx} className="border border-[#000000] bg-[#f9fafb] p-0.5 font-medium">
                        <div className="flex items-center justify-center w-full h-[90px] overflow-hidden">
                          <span className="marksheet-vertical-text text-[6.8px] max-h-[88px]">
                            {lbl}
                          </span>
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {mainRows.map((row, idx) => (
                    <tr key={idx}>
                      <td className="border border-[#000000] px-1 py-1 font-medium truncate">
                        {row.name}
                        {!row.passedSubject ? ' *' : ''}
                      </td>
                      <td className="border border-[#000000] text-center text-[7.8px]">
                        {row.maxTheory}/{row.maxPractical}
                      </td>
                      <td className="border border-[#000000] text-center">{row.t1Pwt1}</td>
                      <td className="border border-[#000000] text-center">{row.t1Pwt2}</td>
                      <td className="border border-[#000000] text-center">{row.t1AvgPwt}</td>
                      <td className="border border-[#000000] text-center">{row.t1HalfYearly80}</td>
                      <td className="border border-[#000000] text-center">{row.t1Practical}</td>
                      <td className="border border-[#000000] text-center">{row.t1TheoryCombined}</td>
                      <td className="border border-[#000000] text-center">{row.t1TheoryPct}</td>
                      <td className="border border-[#000000] text-center font-semibold">{row.weight40}</td>

                      <td className="border border-[#000000] text-center">{row.t2Pwt3}</td>
                      <td className="border border-[#000000] text-center">{row.t2Pwt4}</td>
                      <td className="border border-[#000000] text-center">{row.t2AvgPwt}</td>
                      <td className="border border-[#000000] text-center">{row.t2Yearly80}</td>
                      <td className="border border-[#000000] text-center">{row.t2Practical}</td>
                      <td className="border border-[#000000] text-center">{row.t2TheoryCombined}</td>
                      <td className="border border-[#000000] text-center">{row.t2TheoryPct}</td>
                      <td className="border border-[#000000] text-center font-semibold">{row.weight60}</td>

                      <td className="border border-[#000000] text-center">{row.overallTheoryPct}</td>
                      <td className="border border-[#000000] text-center">{row.overallTheoryMarks}</td>
                      <td className="border border-[#000000] text-center">{row.overallPracticalMarks}</td>
                      <td className="border border-[#000000] text-center font-bold">{row.overallMarks}</td>
                      <td className="border border-[#000000] text-center font-bold">{row.overallGrade}</td>
                    </tr>
                  ))}

                  <tr className="bg-[#f3f4f6] font-bold">
                    <td colSpan={18} className="border border-[#000000] px-2 py-1 text-right">
                      MAIN SUBJECTS TOTAL (MAX {summary.maxMarks}) :
                    </td>
                    <td colSpan={3} className="border border-[#000000] text-center">
                      {summary.obtainedMarks} / {summary.maxMarks}
                    </td>
                    <td className="border border-[#000000] text-center">
                      {summary.overallPercentage.toFixed(1)}%
                    </td>
                    <td className="border border-[#000000] text-center">{summary.overallGrade}</td>
                  </tr>

                  {additionalRows.map((row, idx) => (
                    <tr key={`add_${idx}`} className="bg-[#f8fafc]">
                      <td className="border border-[#000000] px-1 py-1 font-medium truncate">
                        Addl: {row.name}
                      </td>
                      <td className="border border-[#000000] text-center text-[7.8px]">
                        {row.maxTheory}/{row.maxPractical}
                      </td>
                      <td className="border border-[#000000] text-center">{row.t1Pwt1}</td>
                      <td className="border border-[#000000] text-center">{row.t1Pwt2}</td>
                      <td className="border border-[#000000] text-center">{row.t1AvgPwt}</td>
                      <td className="border border-[#000000] text-center">{row.t1HalfYearly80}</td>
                      <td className="border border-[#000000] text-center">{row.t1Practical}</td>
                      <td className="border border-[#000000] text-center">{row.t1TheoryCombined}</td>
                      <td className="border border-[#000000] text-center">{row.t1TheoryPct}</td>
                      <td className="border border-[#000000] text-center font-semibold">{row.weight40}</td>

                      <td className="border border-[#000000] text-center">{row.t2Pwt3}</td>
                      <td className="border border-[#000000] text-center">{row.t2Pwt4}</td>
                      <td className="border border-[#000000] text-center">{row.t2AvgPwt}</td>
                      <td className="border border-[#000000] text-center">{row.t2Yearly80}</td>
                      <td className="border border-[#000000] text-center">{row.t2Practical}</td>
                      <td className="border border-[#000000] text-center">{row.t2TheoryCombined}</td>
                      <td className="border border-[#000000] text-center">{row.t2TheoryPct}</td>
                      <td className="border border-[#000000] text-center font-semibold">{row.weight60}</td>

                      <td className="border border-[#000000] text-center">{row.overallTheoryPct}</td>
                      <td className="border border-[#000000] text-center">{row.overallTheoryMarks}</td>
                      <td className="border border-[#000000] text-center">{row.overallPracticalMarks}</td>
                      <td className="border border-[#000000] text-center font-bold">{row.overallMarks}</td>
                      <td className="border border-[#000000] text-center font-bold">{row.overallGrade}</td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <div className="grid grid-cols-2 gap-2 mt-1.5">
                <table className="w-full border-collapse text-[8.8px]">
                  <thead>
                    <tr className="bg-[#f3f4f6] font-bold">
                      <th className="border border-[#000000] px-1.5 py-0.5 text-left">
                        Part B: Co-Scholastic Areas (A1–E)
                      </th>
                      <th className="border border-[#000000] px-1 py-0.5 text-center w-[36px]">T-1</th>
                      <th className="border border-[#000000] px-1 py-0.5 text-center w-[36px]">T-2</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td className="border border-[#000000] px-1.5 py-0.5">SEWA</td>
                      <td className="border border-[#000000] text-center font-bold">
                        {marksheet.wingExtras?.sewaT1 || 'A1'}
                      </td>
                      <td className="border border-[#000000] text-center font-bold">
                        {marksheet.wingExtras?.sewaT2 || 'A1'}
                      </td>
                    </tr>
                    <tr>
                      <td className="border border-[#000000] px-1.5 py-0.5">
                        Health &amp; Physical Education
                      </td>
                      <td className="border border-[#000000] text-center font-bold">
                        {marksheet.wingExtras?.hpeT1 || 'A1'}
                      </td>
                      <td className="border border-[#000000] text-center font-bold">
                        {marksheet.wingExtras?.hpeT2 || 'A1'}
                      </td>
                    </tr>
                    <tr>
                      <td className="border border-[#000000] px-1.5 py-0.5 font-semibold">
                        Part E: General Studies
                      </td>
                      <td colSpan={2} className="border border-[#000000] text-center font-bold">
                        {marksheet.wingExtras?.generalStudiesGrade || 'A1'}
                      </td>
                    </tr>
                  </tbody>
                </table>

                <div className="space-y-1.5">
                  <table className="w-full border-collapse text-[8.8px]">
                    <thead>
                      <tr className="bg-[#f3f4f6] font-bold">
                        <th className="border border-[#000000] px-1.5 py-0.5 text-left">
                          Part C: 10 Bagless Days Participation
                        </th>
                        <th className="border border-[#000000] px-1 py-0.5 text-center w-[54px]">
                          Status
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td className="border border-[#000000] px-1.5 py-0.5">During Vacation</td>
                        <td className="border border-[#000000] text-center font-bold">{baglessVac}</td>
                      </tr>
                      <tr>
                        <td className="border border-[#000000] px-1.5 py-0.5">During School Days</td>
                        <td className="border border-[#000000] text-center font-bold">{baglessSchool}</td>
                      </tr>
                    </tbody>
                  </table>

                  <table className="w-full border-collapse text-[8.8px]">
                    <tbody>
                      <tr className="bg-[#f3f4f6]">
                        <td className="border border-[#000000] px-1.5 py-0.5 font-bold">
                          Part D: Discipline (A–C)
                        </td>
                        <td className="border border-[#000000] px-1.5 py-0.5 text-center font-bold">
                          T-1: {marksheet.coScholastic.term1Discipline}
                        </td>
                        <td className="border border-[#000000] px-1.5 py-0.5 text-center font-bold">
                          T-2: {marksheet.coScholastic.term2Discipline}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="border border-[#000000] px-1.5 py-1.5 text-[9px] mt-1.5 min-h-[28px]">
                <span className="font-bold">Part F: Any Outstanding Achievement during the session : </span>
                <span>{marksheet.outstandingAchievement || '—'}</span>
              </div>
            </>
          )}
        </div>

        {/* Bottom Section: Result, Grading Instructions, QR + Attendance & Signatures */}
        <div className="grid grid-cols-[1fr_325px] gap-2.5 mt-2 items-stretch">
          <div className="flex flex-col justify-between gap-1.5">
            <div>
              <div className="grid grid-cols-[88px_1fr] items-center text-[10.5px] font-bold mb-0.5">
                <span>RESULT :</span>
                <span className="uppercase">{marksheet.resultText || summary.recommendedResultText}</span>
              </div>
              <div className="grid grid-cols-[88px_1fr] items-center text-[9.2px] font-semibold mb-1.5">
                <span>Date :</span>
                <span className="tabular-nums">{marksheet.issueDate}</span>
              </div>

              <div className="border border-[#000000] p-1.5 text-[8px] leading-[1.28]">
                <div>
                  <span className="font-bold">Instructions: </span>
                  <span>
                    8-Point Grading Scale: 91–100 (A1), 81–90 (A2), 71–80 (B1), 61–70 (B2), 51–60
                    (C1), 41–50 (C2), 33–40 (D), 32 &amp; Below (E : Needs Improvement).
                  </span>
                </div>
                {wing === 'secondary' && (
                  <div className="mt-0.5">
                    <span className="font-semibold">Pass Criteria (IX–X): </span>
                    <span>
                      Minimum 33% required in every subject including Skill Subject. Part-B Co-Scholastic
                      5-pt: A Exemplary, B Proficient, C Developing, D Emerging, E Beginner.
                    </span>
                  </div>
                )}
                {wing === 'senior_secondary' && (
                  <div className="mt-0.5">
                    <span className="font-semibold">Pass Criteria (XI–XII): </span>
                    <span>
                      Minimum 33% marks separately in Overall Theory (S) &amp; Practical (T) in any 5
                      subjects including Additional Subject. * indicates Re-Test required.
                    </span>
                  </div>
                )}
                <div className="mt-0.5">
                  <span className="font-semibold">Discipline (A–C): </span>
                  <span>A : Outstanding, B : Very Good, C : Fair</span>
                </div>
              </div>
            </div>

            <div className="flex items-end justify-start pt-0.5">
              <div className="inline-flex items-center gap-2 border border-[#000000] bg-[#ffffff] p-1">
                <CertificateQrCode value={qrPayloadUrl} size={52} />
                <div className="text-[7.2px] leading-[1.25] pr-1">
                  <div className="font-bold uppercase tracking-wide text-[#000000]">
                    Certificate Verification
                  </div>
                  <div className="font-mono-tabular text-[#111827] mt-0.5">
                    ID: <span className="font-semibold">{marksheet.id}</span>
                  </div>
                  <div className="font-mono-tabular text-[#111827]">
                    Code: <span className="font-semibold">{verifyDigest}</span>
                  </div>
                  <div className="text-[6.8px] text-[#4b5563] mt-0.5">
                    Scan QR to verify authenticity
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Right: Attendance + Signatures */}
          <div className="flex flex-col justify-between">
            <div>
              <div className="text-center font-bold text-[10px] mb-0.5">
                {wing === 'middle'
                  ? 'Part D : ATTENDANCE'
                  : wing === 'secondary'
                  ? 'Part F : ATTENDANCE'
                  : 'Part G : ATTENDANCE'}
              </div>
              <table className="w-full border-collapse text-[9px] tabular-nums">
                <thead>
                  <tr className="bg-[#f3f4f6] font-semibold">
                    <th className="border border-[#000000] px-1 py-0.5 text-center w-[46px]">Term</th>
                    <th className="border border-[#000000] px-1 py-0.5 text-center">Working Days</th>
                    <th className="border border-[#000000] px-1 py-0.5 text-center">Days Attended</th>
                    <th className="border border-[#000000] px-1 py-0.5 text-center w-[60px]">% Att.</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td className="border border-[#000000] text-center py-0.5 font-semibold">I</td>
                    <td className="border border-[#000000] text-center py-0.5 font-semibold">
                      {marksheet.attendance.term1WorkingDays}
                    </td>
                    <td className="border border-[#000000] text-center py-0.5 font-semibold">
                      {marksheet.attendance.term1Attended}
                    </td>
                    <td className="border border-[#000000] text-center py-0.5 font-bold">
                      {summary.term1AttendancePct.toFixed(1)}%
                    </td>
                  </tr>
                  <tr>
                    <td className="border border-[#000000] text-center py-0.5 font-semibold">II</td>
                    <td className="border border-[#000000] text-center py-0.5 font-semibold">
                      {marksheet.attendance.term2WorkingDays}
                    </td>
                    <td className="border border-[#000000] text-center py-0.5 font-semibold">
                      {marksheet.attendance.term2Attended}
                    </td>
                    <td className="border border-[#000000] text-center py-0.5 font-bold">
                      {summary.term2AttendancePct.toFixed(1)}%
                    </td>
                  </tr>
                  {wing === 'senior_secondary' && (
                    <tr className="bg-[#f3f4f6] font-bold">
                      <td className="border border-[#000000] text-center py-0.5">Overall</td>
                      <td className="border border-[#000000] text-center py-0.5">
                        {marksheet.attendance.term1WorkingDays + marksheet.attendance.term2WorkingDays}
                      </td>
                      <td className="border border-[#000000] text-center py-0.5">
                        {marksheet.attendance.term1Attended + marksheet.attendance.term2Attended}
                      </td>
                      <td className="border border-[#000000] text-center py-0.5">
                        {summary.overallAttendancePct.toFixed(1)}%
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            <div className="grid grid-cols-2 gap-4 mt-4 text-center text-[9px] font-semibold">
              <div>
                <div className="h-[34px] flex items-end justify-center pb-0.5">
                  {marksheet.teacherSignatureUrl ? (
                    <img
                      src={marksheet.teacherSignatureUrl}
                      alt="Class Teacher Signature"
                      className="max-h-[32px] object-contain"
                      referrerPolicy="no-referrer"
                    />
                  ) : null}
                </div>
                <div className="border-t border-[#9ca3af] pt-0.5">Signature of Class Teacher</div>
              </div>
              <div>
                <div className="h-[34px] flex items-end justify-center pb-0.5">
                  {marksheet.principalSignatureUrl ? (
                    <img
                      src={marksheet.principalSignatureUrl}
                      alt="Principal Signature"
                      className="max-h-[32px] object-contain"
                      referrerPolicy="no-referrer"
                    />
                  ) : null}
                </div>
                <div className="border-t border-[#9ca3af] pt-0.5">Signature of Principal</div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
