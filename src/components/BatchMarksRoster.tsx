import { useEffect, useMemo, useState } from 'react';
import { Download, Save, Search } from 'lucide-react';
import { downloadCsv } from '../lib/exportCsv';
import type { AdminStudentEnrollmentRow, Course } from '../types/academy';
import { PaginationBar } from './PaginationBar';

interface MarkDraft {
  exercise: string;
  quiz: string;
  assignment: string;
  finalExam: string;
  remarks: string;
}

interface BatchMarksRosterProps {
  rows: AdminStudentEnrollmentRow[];
  courses: Course[];
  title?: string;
  subtitle?: string;
  defaultCourseFilter?: string;
  onSaveBulk: (
    items: {
      studentId: string;
      courseId: string;
      exerciseScore: number | null;
      quizScore: number | null;
      assignmentScore: number | null;
      finalExamScore: number | null;
      instructorRemarks?: string;
    }[]
  ) => Promise<void>;
}

const PAGE_SIZE = 20;

function rowKey(row: AdminStudentEnrollmentRow): string {
  return `${row.userId}::${row.courseId}`;
}

function toDraftFromRow(row: AdminStudentEnrollmentRow): MarkDraft {
  return {
    exercise: row.marks.exerciseScore !== null ? String(row.marks.exerciseScore) : '',
    quiz: row.marks.quizScore !== null ? String(row.marks.quizScore) : '',
    assignment: row.marks.assignmentScore !== null ? String(row.marks.assignmentScore) : '',
    finalExam: row.marks.finalExamScore !== null ? String(row.marks.finalExamScore) : '',
    remarks: row.marks.instructorRemarks || '',
  };
}

function parseMarkValue(val: string): number | null {
  const trimmed = val.trim();
  if (!trimmed) return null;
  const num = Number(trimmed);
  if (!Number.isFinite(num)) return null;
  return Math.max(0, Math.min(100, Math.round(num)));
}

function computeLiveWeighted(draft: MarkDraft): { total: number | null; grade: string | null } {
  const weights = [
    { val: parseMarkValue(draft.exercise), weight: 0.2 },
    { val: parseMarkValue(draft.quiz), weight: 0.25 },
    { val: parseMarkValue(draft.assignment), weight: 0.25 },
    { val: parseMarkValue(draft.finalExam), weight: 0.3 },
  ];
  let sum = 0;
  let totalWeight = 0;
  for (const w of weights) {
    if (w.val !== null) {
      sum += w.val * w.weight;
      totalWeight += w.weight;
    }
  }
  if (totalWeight === 0) return { total: null, grade: null };
  const total = Math.round(sum / totalWeight);
  let grade = 'F';
  if (total >= 90) grade = 'A+';
  else if (total >= 85) grade = 'A';
  else if (total >= 80) grade = 'A-';
  else if (total >= 75) grade = 'B+';
  else if (total >= 70) grade = 'B';
  else if (total >= 65) grade = 'C+';
  else if (total >= 60) grade = 'C';
  else if (total >= 50) grade = 'D';
  return { total, grade };
}

function isDraftDirty(draft: MarkDraft | undefined, row: AdminStudentEnrollmentRow): boolean {
  if (!draft) return false;
  const base = toDraftFromRow(row);
  return (
    draft.exercise !== base.exercise ||
    draft.quiz !== base.quiz ||
    draft.assignment !== base.assignment ||
    draft.finalExam !== base.finalExam ||
    draft.remarks !== base.remarks
  );
}

export function BatchMarksRoster({
  rows,
  courses,
  title = 'Batch Student Marks & Auto-Progress Roster',
  subtitle = 'Edit marks inline for up to 20 students per page and save all changes at once.',
  defaultCourseFilter = 'all',
  onSaveBulk,
}: BatchMarksRosterProps) {
  const [search, setSearch] = useState('');
  const [courseFilter, setCourseFilter] = useState(defaultCourseFilter);
  const [page, setPage] = useState(1);
  const [drafts, setDrafts] = useState<Record<string, MarkDraft>>({});
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [savingBulk, setSavingBulk] = useState(false);

  useEffect(() => {
    setPage(1);
  }, [search, courseFilter]);

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter((r) => {
      if (courseFilter !== 'all' && r.courseId !== courseFilter) return false;
      if (!q) return true;
      return (
        r.studentName.toLowerCase().includes(q) ||
        r.studentEmail.toLowerCase().includes(q) ||
        r.studentCode.toLowerCase().includes(q) ||
        r.courseCode.toLowerCase().includes(q) ||
        r.courseTitle.toLowerCase().includes(q)
      );
    });
  }, [rows, search, courseFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageRows = useMemo(
    () => filteredRows.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE),
    [filteredRows, safePage]
  );

  const dirtyRows = useMemo(
    () => rows.filter((r) => isDraftDirty(drafts[rowKey(r)], r)),
    [rows, drafts]
  );

  function updateDraft(row: AdminStudentEnrollmentRow, patch: Partial<MarkDraft>) {
    const key = rowKey(row);
    setDrafts((prev) => {
      const current = prev[key] || toDraftFromRow(row);
      return {
        ...prev,
        [key]: { ...current, ...patch },
      };
    });
  }

  function buildPayload(row: AdminStudentEnrollmentRow) {
    const draft = drafts[rowKey(row)] || toDraftFromRow(row);
    return {
      studentId: row.userId,
      courseId: row.courseId,
      exerciseScore: parseMarkValue(draft.exercise),
      quizScore: parseMarkValue(draft.quiz),
      assignmentScore: parseMarkValue(draft.assignment),
      finalExamScore: parseMarkValue(draft.finalExam),
      instructorRemarks: draft.remarks.trim() || undefined,
    };
  }

  async function handleSaveSingle(row: AdminStudentEnrollmentRow) {
    const key = rowKey(row);
    setSavingKey(key);
    try {
      await onSaveBulk([buildPayload(row)]);
      setDrafts((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    } finally {
      setSavingKey(null);
    }
  }

  async function handleSaveAllDirty() {
    if (dirtyRows.length === 0) return;
    setSavingBulk(true);
    try {
      await onSaveBulk(dirtyRows.map(buildPayload));
      setDrafts((prev) => {
        const next = { ...prev };
        for (const r of dirtyRows) {
          delete next[rowKey(r)];
        }
        return next;
      });
    } finally {
      setSavingBulk(false);
    }
  }

  function handleExportCsv() {
    downloadCsv(
      `student_marks_roster_${new Date().toISOString().slice(0, 10)}.csv`,
      [
        'Student ID',
        'Student Name',
        'Email',
        'Course Code',
        'Course Title',
        'Progress (%)',
        'Exercise',
        'Quiz',
        'Assignment',
        'Final Exam',
        'Weighted Total (%)',
        'Grade',
        'Remarks',
      ],
      filteredRows.map((r) => {
        const d = drafts[rowKey(r)] || toDraftFromRow(r);
        const live = computeLiveWeighted(d);
        return [
          r.studentCode,
          r.studentName,
          r.studentEmail,
          r.courseCode,
          r.courseTitle,
          r.progressPercent,
          d.exercise || '',
          d.quiz || '',
          d.assignment || '',
          d.finalExam || '',
          live.total ?? '',
          live.grade ?? '',
          d.remarks || '',
        ];
      })
    );
  }

  return (
    <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
      <div className="bg-[#0A192F] text-white px-5 py-4 flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-base font-semibold">{title}</h2>
          <p className="text-xs text-blue-200">{subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="h-3.5 w-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search student, ID..."
              className="rounded-md bg-white pl-8 pr-3 py-1.5 text-xs text-[#0A192F] placeholder:text-slate-400 focus:outline-none w-44 sm:w-52"
            />
          </div>

          {courses.length > 1 && (
            <select
              value={courseFilter}
              onChange={(e) => setCourseFilter(e.target.value)}
              className="rounded-md bg-white px-2.5 py-1.5 text-xs font-semibold text-[#0A192F]"
            >
              <option value="all">All Courses ({rows.length})</option>
              {courses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.code} — {c.title}
                </option>
              ))}
            </select>
          )}

          <button
            type="button"
            onClick={handleExportCsv}
            disabled={filteredRows.length === 0}
            className="inline-flex items-center gap-1.5 rounded-md border border-white/30 bg-[#112647] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#193764] disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" />
            <span>CSV</span>
          </button>

          <button
            type="button"
            disabled={savingBulk || dirtyRows.length === 0}
            onClick={() => void handleSaveAllDirty()}
            className="inline-flex items-center gap-1.5 rounded-md bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
          >
            <Save className="h-3.5 w-3.5" />
            <span>
              {savingBulk
                ? 'Saving...'
                : dirtyRows.length > 0
                  ? `Save All Changes (${dirtyRows.length})`
                  : 'All Saved'}
            </span>
          </button>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-xs">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 font-semibold text-slate-600">
              <th className="py-3 px-4">Student</th>
              <th className="py-3 px-2.5">Course</th>
              <th className="py-3 px-2 text-right">Progress</th>
              <th className="py-3 px-2 text-center">Exercise (20%)</th>
              <th className="py-3 px-2 text-center">Quiz (25%)</th>
              <th className="py-3 px-2 text-center">Assignment (25%)</th>
              <th className="py-3 px-2 text-center">Final (30%)</th>
              <th className="py-3 px-2.5 text-right">Weighted / Grade</th>
              <th className="py-3 px-4 text-right">Row Save</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {pageRows.length === 0 ? (
              <tr>
                <td colSpan={9} className="py-8 text-center text-slate-500">
                  {rows.length === 0
                    ? 'No paid enrolled students in this roster yet.'
                    : 'No students match your current search or course filter.'}
                </td>
              </tr>
            ) : (
              pageRows.map((row) => {
                const key = rowKey(row);
                const draft = drafts[key] || toDraftFromRow(row);
                const dirty = isDraftDirty(drafts[key], row);
                const live = computeLiveWeighted(draft);

                return (
                  <tr key={key} className={dirty ? 'bg-[#F2F6FC]' : 'hover:bg-slate-50'}>
                    <td className="py-2.5 px-4">
                      <p className="font-semibold text-[#0A192F] whitespace-nowrap">
                        {row.studentName}
                      </p>
                      <p className="font-mono text-[11px] text-slate-500 whitespace-nowrap">
                        {row.studentCode} · {row.studentEmail}
                      </p>
                    </td>
                    <td className="py-2.5 px-2.5 whitespace-nowrap">
                      <span className="font-mono font-semibold text-[#0A192F]">
                        {row.courseCode}
                      </span>
                    </td>
                    <td className="py-2.5 px-2 text-right font-mono font-semibold text-[#0A192F] tabular-nums">
                      {row.progressPercent}%
                    </td>
                    <td className="py-2 px-1.5 text-center">
                      <input
                        type="number"
                        min={0}
                        max={100}
                        aria-label={`${row.studentName} exercise marks`}
                        value={draft.exercise}
                        onChange={(e) => updateDraft(row, { exercise: e.target.value })}
                        placeholder="—"
                        className="w-16 rounded border border-slate-300 bg-white px-2 py-1 text-center font-mono text-[#0A192F]"
                      />
                    </td>
                    <td className="py-2 px-1.5 text-center">
                      <input
                        type="number"
                        min={0}
                        max={100}
                        aria-label={`${row.studentName} quiz marks`}
                        value={draft.quiz}
                        onChange={(e) => updateDraft(row, { quiz: e.target.value })}
                        placeholder="—"
                        className="w-16 rounded border border-slate-300 bg-white px-2 py-1 text-center font-mono text-[#0A192F]"
                      />
                    </td>
                    <td className="py-2 px-1.5 text-center">
                      <input
                        type="number"
                        min={0}
                        max={100}
                        aria-label={`${row.studentName} assignment marks`}
                        value={draft.assignment}
                        onChange={(e) => updateDraft(row, { assignment: e.target.value })}
                        placeholder="—"
                        className="w-16 rounded border border-slate-300 bg-white px-2 py-1 text-center font-mono text-[#0A192F]"
                      />
                    </td>
                    <td className="py-2 px-1.5 text-center">
                      <input
                        type="number"
                        min={0}
                        max={100}
                        aria-label={`${row.studentName} final exam marks`}
                        value={draft.finalExam}
                        onChange={(e) => updateDraft(row, { finalExam: e.target.value })}
                        placeholder="—"
                        className="w-16 rounded border border-slate-300 bg-white px-2 py-1 text-center font-mono text-[#0A192F]"
                      />
                    </td>
                    <td className="py-2.5 px-2.5 text-right font-mono font-bold text-[#0A192F] tabular-nums whitespace-nowrap">
                      {live.total !== null ? `${live.total}% (${live.grade})` : '—'}
                    </td>
                    <td className="py-2.5 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        disabled={!dirty || savingKey === key || savingBulk}
                        onClick={() => void handleSaveSingle(row)}
                        className={`rounded px-3 py-1.5 text-[11px] font-semibold transition-colors ${
                          dirty
                            ? 'bg-[#0A192F] text-white hover:bg-[#112647]'
                            : 'border border-slate-200 bg-slate-50 text-slate-400'
                        }`}
                      >
                        {savingKey === key ? 'Saving...' : dirty ? 'Save' : 'Saved'}
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      <PaginationBar
        totalItems={filteredRows.length}
        page={safePage}
        pageSize={PAGE_SIZE}
        onPageChange={setPage}
      />
    </div>
  );
}
