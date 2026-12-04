import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpenCheck,
  Calendar,
  CalendarClock,
  CheckCircle2,
  Copy,
  Crown,
  Download,
  ExternalLink,
  Eye,
  FileSpreadsheet,
  FolderOpen,
  ImagePlus,
  KeyRound,
  Lock,
  LogOut,
  MessageSquarePlus,
  PlusCircle,
  RefreshCw,
  RotateCcw,
  School,
  Search,
  Send,
  Sparkles,
  Trash2,
  Upload,
  UserCog,
  UserPlus,
} from 'lucide-react';
import { buildAcademicSchedule } from '../core/academicCalendar';
import {
  buildCommentTemplateWorkbookBuffer,
  CommentWorkbookPreview,
  parseCommentWorkbookBuffer,
} from '../core/commentParser';
import {
  CalendarDocScope,
  PresetCalendarMilestone,
} from '../core/calendarLibrary';
import {
  ActivityCategory,
  NoteColor,
  NOTE_COLOR_STYLES,
  QUICK_COMMENT_TEMPLATES,
} from '../core/config';
import { ParsedBulkAccountRow } from '../core/accountBulkParser';
import {
  ADMIN_ROLE_LABELS,
  AdminRole,
  ClassSummary,
  CreatedAccountSummary,
  formatDueCountdown,
  ResetAllMode,
  ResetAllResult,
  ResetSectionKey,
  ResetSectionResult,
  TeacherBootstrapResponse,
} from '../core/contactBookEngine';
import {
  AccountSheetExportRow,
  DEFAULT_ACCOUNTS_DRIVE_FOLDER_URL,
  DEFAULT_ACCOUNTS_SHEET_TITLE,
  LinkedSpreadsheetInfo,
  loadSavedLinkedSpreadsheet,
  saveLinkedSpreadsheetMeta,
} from '../core/googleWorkspace';
import {
  generateAutoFeedbackForStudents,
  GradeTopics,
  resolveGradeTopics,
  StudentAutoFeedbackDraft,
} from '../core/gradeFeedback';
import {
  buildSampleGradeWorkbookBuffer,
  GradeWorkbookPreview,
  parseGradeWorkbookBuffer,
  triggerBlobDownload,
  XLSX_MIME_TYPE,
} from '../core/gradeParser';
import { compressImageFile } from '../core/imageCompress';
import {
  StudyPlanDay,
  StudyPlanIllustration,
  StudyPlanSourceType,
} from '../core/studyPlanParser';
import { BulkAccountUploadPanel } from './BulkAccountUploadPanel';
import { GoogleSheetsSyncPanel } from './GoogleSheetsSyncPanel';
import { TeacherAdminRolesPanel } from './TeacherAdminRolesPanel';
import { TeacherCalendarTab } from './TeacherCalendarTab';
import { TeacherClassesPanel } from './TeacherClassesPanel';
import { ResetJumpTab, TeacherDataResetPanel } from './TeacherDataResetPanel';
import { TeacherSelfPasswordModal } from './TeacherSelfPasswordModal';
import { TeacherStudyPlanTab } from './TeacherStudyPlanTab';

type TeacherTab = 'grades' | 'studyPlan' | 'comments' | 'calendar' | 'passwords';

interface TeacherPortalProps {
  data: TeacherBootstrapResponse;
  resolveCalendarDocUrl: (docId: string) => string | null;
  onPreviewStudent: (studentId: string) => void;
  onSetSchoolYearStart: (startDateIso: string) => { ok: boolean; message: string };
  onSaveGrades: (
    term: string,
    preview: GradeWorkbookPreview
  ) => {
    ok: boolean;
    message: string;
    createdStudents?: Array<{ studentId: string; fullName: string; oneTimePin: string }>;
  };
  onDeleteGradeRecord: (recordKey: string) => { ok: boolean; message?: string };
  onAddComment: (payload: {
    content: string;
    targetType: 'ALL' | 'SELECTED';
    studentIds: string[];
  }) => { ok: boolean; message?: string };
  onAddCommentsBatch: (
    items: Array<{ studentId: string; content: string; commentDate?: string }>
  ) => { ok: boolean; message?: string; savedCount?: number };
  onDeleteComment: (commentId: string) => { ok: boolean; message?: string };
  onUploadCalendarDoc: (payload: {
    scope: CalendarDocScope;
    title: string;
    academicYear: string;
    note: string;
    fileName: string;
    mimeType: string;
    dataUrl: string;
    fileSizeBytes?: number;
  }) => { ok: boolean; message?: string };
  onDeleteCalendarDoc: (docId: string) => { ok: boolean; message?: string };
  onImportPresetMilestones: (
    items: PresetCalendarMilestone[]
  ) => { ok: boolean; message?: string };
  onSaveStudyPlan: (payload: {
    id?: string;
    title: string;
    subtitle?: string;
    termNumber: number;
    weekNumber: number;
    dateRangeLabel: string;
    holidayBanner?: string;
    sourceType: StudyPlanSourceType;
    sourceFileName: string;
    days: StudyPlanDay[];
  }) => { ok: boolean; message?: string };
  onUpdateStudyPlanDayEnrichment: (payload: {
    planId: string;
    dayOfWeek: 2 | 3 | 4 | 5 | 6;
    teacherNote: string;
    illustrations: StudyPlanIllustration[];
  }) => { ok: boolean; message?: string };
  onDeleteStudyPlan: (planId: string) => { ok: boolean; message?: string };
  onDeleteStudyPlanLesson: (payload: {
    planId: string;
    dayOfWeek: 2 | 3 | 4 | 5 | 6;
    lessonId: string;
  }) => { ok: boolean; message?: string };
  onCreateTask: (payload: {
    title: string;
    description: string;
    dueDate: string;
    noteColor: NoteColor;
  }) => { ok: boolean; message?: string };
  onDeleteTask: (taskId: string) => void;
  onCreateActivity: (payload: {
    title: string;
    eventDate: string;
    timeLabel: string;
    category: ActivityCategory;
    location: string;
    note: string;
    isDeadline: boolean;
  }) => { ok: boolean; message?: string };
  onDeleteActivity: (activityId: string) => void;
  onUploadPhotos: (payload: {
    caption: string;
    taggedStudentIds: string[];
    images: Array<{ name: string; base64: string }>;
  }) => { ok: boolean; message?: string };
  onDeletePhoto: (photoId: string) => { ok: boolean; message?: string };
  onResetStudentPin: (
    studentId: string,
    customPin: string
  ) => { ok: boolean; message?: string; fullName?: string; oneTimePin?: string };
  onBulkResetPins: (
    confirmPhrase: string
  ) => { ok: boolean; message?: string; results?: Array<{ fullName: string; studentId: string; oneTimePin: string }> };
  onAddStudent: (payload: {
    fullName: string;
    customPin?: string;
  }) => {
    ok: boolean;
    studentId?: string;
    fullName?: string;
    oneTimePin?: string;
    message: string;
  };
  onDeleteStudent: (studentId: string) => { ok: boolean; message?: string };
  onCreateClass: (payload: {
    classId: string;
    className?: string;
    schoolYearStart?: string;
    copySchoolCalendar?: boolean;
    switchToNewClass?: boolean;
  }) => { ok: boolean; classInfo?: ClassSummary; message: string };
  onSwitchClass: (targetClassId: string) => { ok: boolean; message: string };
  onCreateAdminAccount: (payload: {
    username: string;
    displayName: string;
    adminRole: AdminRole;
    tempPassword?: string;
  }) => { ok: boolean; message: string; oneTimePassword?: string };
  onUpdateAdminRole: (payload: {
    username: string;
    adminRole: AdminRole;
  }) => { ok: boolean; message: string };
  onDeleteAdminAccount: (username: string) => { ok: boolean; message: string };
  onBulkCreateAccounts: (rows: ParsedBulkAccountRow[]) => {
    ok: boolean;
    createdAccounts: CreatedAccountSummary[];
    skippedCount: number;
    errors: string[];
    message: string;
  };
  onChangeMyPassword: (currentPwd: string, newPwd: string) => { ok: boolean; message: string };
  pendingSheetAccounts: AccountSheetExportRow[];
  onClearPendingSheetAccounts: () => void;
  onResetClassSection: (section: ResetSectionKey) => ResetSectionResult;
  onResetAllClassData: (payload: { mode: ResetAllMode; password: string }) => ResetAllResult;
  onLogout: () => void;
}

export const TeacherPortal: React.FC<TeacherPortalProps> = ({
  data,
  resolveCalendarDocUrl,
  onPreviewStudent,
  onSetSchoolYearStart,
  onSaveGrades,
  onDeleteGradeRecord,
  onAddComment,
  onAddCommentsBatch,
  onDeleteComment,
  onUploadCalendarDoc,
  onDeleteCalendarDoc,
  onImportPresetMilestones,
  onSaveStudyPlan,
  onUpdateStudyPlanDayEnrichment,
  onDeleteStudyPlan,
  onDeleteStudyPlanLesson,
  onCreateTask,
  onDeleteTask,
  onCreateActivity,
  onDeleteActivity,
  onUploadPhotos,
  onDeletePhoto,
  onResetStudentPin,
  onBulkResetPins,
  onAddStudent,
  onDeleteStudent,
  onCreateClass,
  onSwitchClass,
  onCreateAdminAccount,
  onUpdateAdminRole,
  onDeleteAdminAccount,
  onBulkCreateAccounts,
  onChangeMyPassword,
  pendingSheetAccounts,
  onClearPendingSheetAccounts,
  onResetClassSection,
  onResetAllClassData,
  onLogout,
}) => {
  const isOwner = data.teacher.adminRole === 'OWNER';
  const [activeTab, setActiveTab] = useState<TeacherTab>('grades');
  const [calendarSubTab, setCalendarSubTab] = useState<'school' | 'tasks'>('school');
  const [adminSubTab, setAdminSubTab] = useState<'passwords' | 'sheets' | 'classes' | 'reset' | 'roles'>('passwords');
  const [showSelfPasswordModal, setShowSelfPasswordModal] = useState(false);
  const [linkedSheet, setLinkedSheet] = useState<LinkedSpreadsheetInfo | null>(() =>
    loadSavedLinkedSpreadsheet()
  );
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const handleLinkedSheetChange = (next: LinkedSpreadsheetInfo | null) => {
    setLinkedSheet(next);
    saveLinkedSpreadsheetMeta(next);
  };

  const openGoogleSheetsPanel = () => {
    setActiveTab('passwords');
    setAdminSubTab('sheets');
    setFeedback(null);
  };
  const [newStudentName, setNewStudentName] = useState('');
  const [newStudentPin, setNewStudentPin] = useState('');
  const [selectedPreviewStudentId, setSelectedPreviewStudentId] = useState<string>(
    data.students[0]?.studentId || ''
  );
  const [commentStudentSearch, setCommentStudentSearch] = useState('');
  const [savedGradeSearch, setSavedGradeSearch] = useState('');
  const [inlineResetConfirm, setInlineResetConfirm] = useState<{
    section: ResetSectionKey;
    title: string;
    detail: string;
    count: number;
  } | null>(null);
  const [confirmDeleteStudent, setConfirmDeleteStudent] = useState<{
    studentId: string;
    fullName: string;
  } | null>(null);

  useEffect(() => {
    if (data.students.length === 0) {
      if (selectedPreviewStudentId !== '') {
        setSelectedPreviewStudentId('');
      }
    } else if (!data.students.some((s) => s.studentId === selectedPreviewStudentId)) {
      setSelectedPreviewStudentId(data.students[0].studentId);
    }
  }, [data.students, selectedPreviewStudentId]);

  // Tab Điểm + Lịch năm học (4 Kỳ × 8 Tuần T2–T6)
  const [schoolYearInput, setSchoolYearInput] = useState<string>(
    data.schoolYearStart || '2026-09-07'
  );
  const [scheduleTermTab, setScheduleTermTab] = useState<number>(1);
  const [preview, setPreview] = useState<GradeWorkbookPreview | null>(null);
  const [termEdit, setTermEdit] = useState('');
  const [topicEdits, setTopicEdits] = useState<Record<string, GradeTopics>>({});
  const [autoFeedbackDrafts, setAutoFeedbackDrafts] = useState<StudentAutoFeedbackDraft[]>([]);
  const [autoFeedbackTexts, setAutoFeedbackTexts] = useState<Record<string, string>>({});
  const [submittedFeedbackIds, setSubmittedFeedbackIds] = useState<Record<string, boolean>>({});
  const [autoFeedbackTerm, setAutoFeedbackTerm] = useState('');

  useEffect(() => {
    if (data.schoolYearStart) {
      setSchoolYearInput(data.schoolYearStart);
    }
  }, [data.schoolYearStart]);

  // Khi chuyển sang lớp học khác, dọn các bản nháp tạm để không lẫn dữ liệu giữa các lớp
  useEffect(() => {
    setPreview(null);
    setAutoFeedbackDrafts([]);
    setAutoFeedbackTexts({});
    setSubmittedFeedbackIds({});
    setCommentPreview(null);
    setSelectedCommentStudents([]);
    setPhotoTags([]);
    setPendingImages([]);
    setCustomPins({});
    setInlineResetConfirm(null);
    setConfirmDeleteStudent(null);
  }, [data.teacher.classId]);

  const schedule = useMemo(
    () => buildAcademicSchedule(schoolYearInput),
    [schoolYearInput]
  );
  const activeScheduleTerm = schedule.terms[scheduleTermTab - 1] || schedule.terms[0];

  // Tab Nhận xét (Viết trực tiếp + Upload đồng loạt từ Excel)
  const [commentMode, setCommentMode] = useState<'single' | 'excel'>('single');
  const [commentText, setCommentText] = useState('');
  const [sendAllClass, setSendAllClass] = useState(true);
  const [selectedCommentStudents, setSelectedCommentStudents] = useState<string[]>([]);
  const [commentBatchDate, setCommentBatchDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [commentPreview, setCommentPreview] = useState<CommentWorkbookPreview | null>(null);

  // Tab Nhiệm vụ & Ảnh
  const [taskTitle, setTaskTitle] = useState('');
  const [taskDesc, setTaskDesc] = useState('');
  const [taskDue, setTaskDue] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 4);
    return d.toISOString().slice(0, 10);
  });
  const [taskColor, setTaskColor] = useState<NoteColor>('pink');

  const [photoCaption, setPhotoCaption] = useState('');
  const [photoTags, setPhotoTags] = useState<string[]>([]);
  const [pendingImages, setPendingImages] = useState<
    Array<{ name: string; base64: string; width: number; height: number }>
  >([]);
  const [compressing, setCompressing] = useState(false);

  // Tab Password
  const [customPins, setCustomPins] = useState<Record<string, string>>({});
  const [showBulkConfirm, setShowBulkConfirm] = useState(false);
  const [bulkConfirmInput, setBulkConfirmInput] = useState('');
  const [oneTimeModal, setOneTimeModal] = useState<
    Array<{ fullName: string; oneTimePin: string }> | null
  >(null);
  const [copiedOneTime, setCopiedOneTime] = useState(false);

  const studentNameMap = React.useMemo(() => {
    const map: Record<string, string> = {};
    for (const s of data.students) {
      map[s.studentId.toLowerCase()] = s.fullName;
    }
    return map;
  }, [data.students]);

  const handleSaveSchoolYearStart = () => {
    const res = onSetSchoolYearStart(schoolYearInput);
    setFeedback({ type: res.ok ? 'ok' : 'err', text: res.message });
  };

  const populateAutoFeedback = (
    records: Array<{
      studentId: string;
      studentName: string;
      subject: string;
      cw1: GradeWorkbookPreview['validRecords'][number]['cw1'];
      cw2: GradeWorkbookPreview['validRecords'][number]['cw2'];
      cw3: GradeWorkbookPreview['validRecords'][number]['cw3'];
      cw4: GradeWorkbookPreview['validRecords'][number]['cw4'];
      midTerm: GradeWorkbookPreview['validRecords'][number]['midTerm'];
      finalScore: GradeWorkbookPreview['validRecords'][number]['finalScore'];
      topics?: Partial<GradeTopics>;
    }>,
    termLabel: string,
    preserveSubmitted = false
  ) => {
    const drafts = generateAutoFeedbackForStudents(records, termLabel);
    setAutoFeedbackDrafts(drafts);
    setAutoFeedbackTerm(termLabel);
    setAutoFeedbackTexts(() => {
      const next: Record<string, string> = {};
      for (const d of drafts) {
        next[d.studentId] = d.suggestedComment;
      }
      return next;
    });
    if (!preserveSubmitted) {
      setSubmittedFeedbackIds({});
    }
  };

  const applyParsedGradePreview = (parsed: GradeWorkbookPreview) => {
    setPreview(parsed);
    const resolvedTerm = parsed.term || schedule.terms[scheduleTermTab - 1]?.termKey || '2026-2027 HK2';
    setTermEdit(resolvedTerm);
    const topicsCopy: Record<string, GradeTopics> = {};
    for (const subj of parsed.subjectsFound) {
      topicsCopy[subj] = { ...(parsed.subjectTopics[subj] || resolveGradeTopics(subj)) };
    }
    setTopicEdits(topicsCopy);
    if (parsed.validRecords.length > 0) {
      populateAutoFeedback(parsed.validRecords, resolvedTerm, false);
    }
  };

  const handleExcelFile = async (file: File) => {
    setFeedback(null);
    const buf = await file.arrayBuffer();
    const parsed = parseGradeWorkbookBuffer(buf, file.name, studentNameMap);
    applyParsedGradePreview(parsed);
  };

  const handleLoadSampleExcel = () => {
    setFeedback(null);
    const classCode = data.teacher.classId || '5I3';
    const buf = buildSampleGradeWorkbookBuffer(true, classCode);
    const parsed = parseGradeWorkbookBuffer(
      buf,
      `2026-2027_${classCode}_term_2.xlsx`,
      studentNameMap
    );
    applyParsedGradePreview(parsed);
  };

  const handleEditSubjectTopic = (subject: string, field: keyof GradeTopics, value: string) => {
    setTopicEdits((prev) => {
      const nextTopics: Record<string, GradeTopics> = {
        ...prev,
        [subject]: {
          ...(prev[subject] || resolveGradeTopics(subject)),
          [field]: value,
        },
      };
      if (preview) {
        const updatedRecords = preview.validRecords.map((rec) =>
          rec.subject === subject
            ? { ...rec, topics: { ...nextTopics[subject] } }
            : rec
        );
        populateAutoFeedback(updatedRecords, termEdit || preview.term, true);
      }
      return nextTopics;
    });
  };

  const handleConfirmSaveGrades = () => {
    if (!preview) return;
    const enrichedRecords = preview.validRecords.map((rec) => ({
      ...rec,
      topics: topicEdits[rec.subject] ? { ...topicEdits[rec.subject] } : rec.topics,
    }));
    const enrichedPreview: GradeWorkbookPreview = {
      ...preview,
      subjectTopics: topicEdits,
      validRecords: enrichedRecords,
    };
    const res = onSaveGrades(termEdit, enrichedPreview);
    setFeedback({ type: res.ok ? 'ok' : 'err', text: res.message });
    if (res.ok) {
      populateAutoFeedback(enrichedRecords, termEdit || preview.term, true);
      if (res.createdStudents && res.createdStudents.length > 0) {
        setCopiedOneTime(false);
        setOneTimeModal(
          res.createdStudents.map((st) => ({
            fullName: `${st.fullName} (vừa đồng bộ từ file điểm)`,
            oneTimePin: st.oneTimePin,
          }))
        );
      }
      setPreview(null);
    }
  };

  const handleGenerateFeedbackFromSavedGrades = () => {
    const activeTermKey = schedule.terms[scheduleTermTab - 1]?.termKey || '';
    const matching = data.grades.filter((g) => g.term === activeTermKey);
    const sourceGrades = matching.length > 0 ? matching : data.grades;
    if (sourceGrades.length === 0) {
      setFeedback({
        type: 'err',
        text: 'Chưa có dữ liệu điểm đã lưu cho lớp để tạo nhận xét tự động.',
      });
      return;
    }
    const targetTerm = matching.length > 0 ? activeTermKey : sourceGrades[0].term;
    const filtered = sourceGrades.filter((g) => g.term === targetTerm);
    populateAutoFeedback(
      filtered.map((g) => ({
        studentId: g.studentId,
        studentName: studentNameMap[g.studentId.toLowerCase()] || g.studentId,
        subject: g.subject,
        cw1: g.cw1,
        cw2: g.cw2,
        cw3: g.cw3,
        cw4: g.cw4,
        midTerm: g.midTerm,
        finalScore: g.finalScore,
        topics: g.topics,
      })),
      targetTerm,
      false
    );
    setFeedback({
      type: 'ok',
      text: `Đã tạo gợi ý nhận xét tự động cho kỳ "${targetTerm}". Cô có thể chỉnh sửa rồi bấm Submit từng bé hoặc Submit All nhé!`,
    });
  };

  const handleSubmitSingleAutoFeedback = (draft: StudentAutoFeedbackDraft) => {
    const text = (autoFeedbackTexts[draft.studentId] || draft.suggestedComment).trim();
    if (!text) {
      setFeedback({ type: 'err', text: 'Nội dung nhận xét không được để trống.' });
      return;
    }
    const res = onAddComment({
      content: text,
      targetType: 'SELECTED',
      studentIds: [draft.studentId],
    });
    if (!res.ok) {
      setFeedback({ type: 'err', text: res.message || 'Không thể đăng nhận xét.' });
      return;
    }
    setSubmittedFeedbackIds((prev) => ({ ...prev, [draft.studentId]: true }));
    setFeedback({
      type: 'ok',
      text: `Đã đăng nhận xét học tập cho phụ huynh bé ${draft.studentName}! 💌`,
    });
  };

  const handleSubmitAllAutoFeedback = () => {
    const pending = autoFeedbackDrafts.filter((d) => !submittedFeedbackIds[d.studentId]);
    if (pending.length === 0) {
      setFeedback({ type: 'ok', text: 'Tất cả học sinh trong danh sách đều đã được đăng nhận xét.' });
      return;
    }
    const items = pending
      .map((d) => ({
        studentId: d.studentId,
        content: (autoFeedbackTexts[d.studentId] || d.suggestedComment).trim(),
      }))
      .filter((it) => it.content.length > 0);
    if (items.length === 0) {
      setFeedback({ type: 'err', text: 'Chưa có nội dung nhận xét hợp lệ để đăng.' });
      return;
    }
    const res = onAddCommentsBatch(items);
    if (!res.ok) {
      setFeedback({ type: 'err', text: res.message || 'Không thể đăng đồng loạt nhận xét.' });
      return;
    }
    setSubmittedFeedbackIds((prev) => {
      const next = { ...prev };
      for (const it of items) next[it.studentId] = true;
      return next;
    });
    setFeedback({
      type: 'ok',
      text: `Đã xác nhận đăng nhận xét học tập cho tất cả ${items.length} học sinh! Phụ huynh đã có thể xem ngay trên sổ liên lạc. 💌`,
    });
  };

  const toggleId = (list: string[], id: string, setter: (next: string[]) => void) => {
    setter(list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  };

  const handleSubmitComment = (e: React.FormEvent) => {
    e.preventDefault();
    const res = onAddComment({
      content: commentText,
      targetType: sendAllClass ? 'ALL' : 'SELECTED',
      studentIds: selectedCommentStudents,
    });
    if (!res.ok) {
      setFeedback({ type: 'err', text: res.message || 'Không gửi được nhận xét.' });
      return;
    }
    setCommentText('');
    setSelectedCommentStudents([]);
    setFeedback({ type: 'ok', text: 'Đã gửi nhận xét đến phụ huynh thành công! 💌' });
  };

  const handleDownloadCommentTemplate = () => {
    const buf = buildCommentTemplateWorkbookBuffer(
      data.teacher.classId,
      data.students.map((s) => ({ studentId: s.studentId, fullName: s.fullName })),
      commentBatchDate,
      false
    );
    triggerBlobDownload(
      new Uint8Array(buf),
      `MauNhanXet_${data.teacher.classId}.xlsx`,
      XLSX_MIME_TYPE
    );
    setFeedback({
      type: 'ok',
      text: `Đã tải file mẫu MauNhanXet_${data.teacher.classId}.xlsx (có sẵn ${data.students.length} học sinh). Cô điền cột "Nhận xét cho bé" rồi tải lên nhé!`,
    });
  };

  const handleCommentExcelFile = async (file: File) => {
    setFeedback(null);
    const buf = await file.arrayBuffer();
    const parsed = parseCommentWorkbookBuffer(
      buf,
      file.name,
      data.students.map((s) => ({ studentId: s.studentId, fullName: s.fullName })),
      commentBatchDate
    );
    setCommentPreview(parsed);
  };

  const handleLoadSampleCommentExcel = () => {
    setFeedback(null);
    const buf = buildCommentTemplateWorkbookBuffer(
      data.teacher.classId,
      data.students.map((s) => ({ studentId: s.studentId, fullName: s.fullName })),
      commentBatchDate,
      true
    );
    const parsed = parseCommentWorkbookBuffer(
      buf,
      `MauNhanXet_${data.teacher.classId}_da_dien.xlsx`,
      data.students.map((s) => ({ studentId: s.studentId, fullName: s.fullName })),
      commentBatchDate
    );
    setCommentPreview(parsed);
  };

  const handleConfirmSaveCommentsBatch = () => {
    if (!commentPreview || commentPreview.validRecords.length === 0) return;
    const res = onAddCommentsBatch(
      commentPreview.validRecords.map((r) => ({
        studentId: r.studentId,
        content: r.content,
        commentDate: r.commentDate,
      }))
    );
    setFeedback({
      type: res.ok ? 'ok' : 'err',
      text: res.message || (res.ok ? 'Đã gửi nhận xét đồng loạt!' : 'Không thể gửi nhận xét.'),
    });
    if (res.ok) setCommentPreview(null);
  };

  const handleSubmitTask = (e: React.FormEvent) => {
    e.preventDefault();
    const res = onCreateTask({
      title: taskTitle,
      description: taskDesc,
      dueDate: taskDue,
      noteColor: taskColor,
    });
    if (!res.ok) {
      setFeedback({ type: 'err', text: res.message || 'Không đăng được nhiệm vụ.' });
      return;
    }
    setTaskTitle('');
    setTaskDesc('');
    setFeedback({ type: 'ok', text: 'Đã đăng nhiệm vụ tuần cho cả lớp! 📌' });
  };

  const handleSelectPhotos = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setCompressing(true);
    setFeedback(null);
    try {
      const compressed = await Promise.all(
        Array.from(files).map((f) => compressImageFile(f, 1280, 0.82))
      );
      setPendingImages(compressed);
    } catch (err) {
      setFeedback({
        type: 'err',
        text: err instanceof Error ? err.message : 'Lỗi nén ảnh.',
      });
    } finally {
      setCompressing(false);
    }
  };

  const handleSubmitPhotos = (e: React.FormEvent) => {
    e.preventDefault();
    const res = onUploadPhotos({
      caption: photoCaption,
      taggedStudentIds: photoTags,
      images: pendingImages.map((im) => ({ name: im.name, base64: im.base64 })),
    });
    if (!res.ok) {
      setFeedback({ type: 'err', text: res.message || 'Không tải lên được ảnh.' });
      return;
    }
    setPhotoCaption('');
    setPhotoTags([]);
    setPendingImages([]);
    setFeedback({ type: 'ok', text: 'Đã nén (1280px) và lưu ảnh riêng tư gắn thẻ bé thành công! 📷' });
  };

  const handleResetSinglePin = (studentId: string) => {
    const custom = customPins[studentId] || '';
    const res = onResetStudentPin(studentId, custom);
    if (!res.ok) {
      setFeedback({ type: 'err', text: res.message || 'Không đặt lại được Password.' });
      return;
    }
    setCustomPins((prev) => ({ ...prev, [studentId]: '' }));
    setCopiedOneTime(false);
    setOneTimeModal([{ fullName: res.fullName!, oneTimePin: res.oneTimePin! }]);
    setFeedback({ type: 'ok', text: `Đã đặt lại Password và mở khóa cho ${res.fullName}.` });
  };

  const handleConfirmBulkReset = () => {
    const res = onBulkResetPins(bulkConfirmInput);
    if (!res.ok) {
      setFeedback({ type: 'err', text: res.message || 'Chưa xác nhận đúng cú pháp.' });
      return;
    }
    setShowBulkConfirm(false);
    setBulkConfirmInput('');
    setCopiedOneTime(false);
    setOneTimeModal(
      (res.results || []).map((r) => ({ fullName: r.fullName, oneTimePin: r.oneTimePin }))
    );
    setFeedback({ type: 'ok', text: `Đã tạo mới Password cho cả ${res.results?.length || 0} bé.` });
  };

  const copyAllPins = () => {
    if (!oneTimeModal) return;
    const text = oneTimeModal.map((i) => `${i.fullName}: ${i.oneTimePin}`).join('\n');
    navigator.clipboard?.writeText(text).catch(() => {});
    setCopiedOneTime(true);
  };

  const handleResetSectionAction = (section: ResetSectionKey): ResetSectionResult => {
    const res = onResetClassSection(section);
    if (res.ok) {
      if (section === 'grades' || section === 'students') {
        setPreview(null);
        setAutoFeedbackDrafts([]);
        setAutoFeedbackTexts({});
        setSubmittedFeedbackIds({});
      }
      if (section === 'comments' || section === 'students') {
        setCommentPreview(null);
        setSelectedCommentStudents([]);
      }
      if (section === 'photos' || section === 'students') {
        setPhotoTags([]);
        setPendingImages([]);
      }
      if (section === 'students') {
        setCustomPins({});
        setSelectedPreviewStudentId('');
      }
      setFeedback({ type: 'ok', text: res.message });
    } else {
      setFeedback({ type: 'err', text: res.message });
    }
    return res;
  };

  const handleResetAllAction = (payload: {
    mode: ResetAllMode;
    password: string;
  }): ResetAllResult => {
    const res = onResetAllClassData(payload);
    if (res.ok) {
      setPreview(null);
      setAutoFeedbackDrafts([]);
      setAutoFeedbackTexts({});
      setSubmittedFeedbackIds({});
      setCommentPreview(null);
      setSelectedCommentStudents([]);
      setPhotoTags([]);
      setPendingImages([]);
      if (payload.mode === 'all') {
        setCustomPins({});
        setSelectedPreviewStudentId('');
      }
      setFeedback({ type: 'ok', text: res.message });
    }
    return res;
  };

  const handleAddStudentSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const res = onAddStudent({
      fullName: newStudentName,
      customPin: newStudentPin,
    });
    if (!res.ok) {
      setFeedback({ type: 'err', text: res.message });
      return;
    }
    setNewStudentName('');
    setNewStudentPin('');
    setCopiedOneTime(false);
    if (res.fullName && res.oneTimePin) {
      setOneTimeModal([{ fullName: res.fullName, oneTimePin: res.oneTimePin }]);
    }
    setFeedback({ type: 'ok', text: res.message });
  };

  const handleJumpFromReset = (tab: ResetJumpTab, subTab?: 'school' | 'tasks') => {
    setActiveTab(tab);
    if (tab === 'calendar' && subTab) {
      setCalendarSubTab(subTab);
    }
    setFeedback(null);
  };

  const navItems: Array<{ id: TeacherTab; label: string; icon: React.ReactNode }> = [
    { id: 'grades', label: 'Nhập điểm', icon: <FileSpreadsheet className="w-5 h-5" /> },
    { id: 'studyPlan', label: 'KH tuần', icon: <BookOpenCheck className="w-5 h-5" /> },
    { id: 'comments', label: 'Nhận xét', icon: <MessageSquarePlus className="w-5 h-5" /> },
    { id: 'calendar', label: 'Lịch & NV', icon: <CalendarClock className="w-5 h-5" /> },
    { id: 'passwords', label: 'Quản trị', icon: <KeyRound className="w-5 h-5" /> },
  ];

  return (
    <div
      className={`mx-auto px-4 pt-5 pb-28 ${
        activeTab === 'studyPlan' ? 'max-w-6xl' : 'max-w-5xl'
      }`}
    >
      {/* Header Giáo viên + Thanh xem trực tiếp giao diện học sinh */}
      <section className="rounded-3xl bg-white border border-pink-200 p-5 shadow-[0_10px_28px_rgba(219,39,119,0.07)] mb-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold text-pink-600">
                👩‍🏫 Chế độ Giáo viên · Lớp {data.teacher.classId}
              </span>
              <span
                data-testid="teacher-role-badge"
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                  isOwner
                    ? 'bg-amber-100 text-amber-900 border border-amber-300'
                    : data.teacher.adminRole === 'TEACHER_ADMIN'
                    ? 'bg-sky-100 text-sky-900 border border-sky-200'
                    : 'bg-teal-100 text-teal-900 border border-teal-200'
                }`}
              >
                {isOwner ? (
                  <>
                    <Crown className="w-3 h-3" aria-hidden="true" />
                    Owner
                  </>
                ) : (
                  <>
                    <UserCog className="w-3 h-3" aria-hidden="true" />
                    {ADMIN_ROLE_LABELS[data.teacher.adminRole]}
                  </>
                )}
              </span>
            </div>
            <h1 className="text-lg sm:text-xl font-bold text-[#3b1d2e] truncate mt-0.5">
              {data.teacher.displayName}
            </h1>
            <div className="text-xs font-semibold text-[#7c5268] tabular-nums">
              {data.students.length} học sinh · {data.studyPlans.length} kế hoạch tuần · {data.gradeCount} bảng điểm môn · {data.calendarDocs.length} file lịch · {data.tasks.length} nhiệm vụ
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              data-testid="header-google-sheet-btn"
              onClick={openGoogleSheetsPanel}
              className="inline-flex items-center gap-1.5 rounded-full bg-emerald-600 hover:bg-emerald-700 px-3.5 py-2 text-xs font-bold text-white transition-colors min-h-[42px] whitespace-nowrap shadow-xs"
            >
              <FileSpreadsheet className="w-3.5 h-3.5" aria-hidden="true" />
              {linkedSheet ? 'Google Sheet ✓' : 'Google Sheet'}
              {pendingSheetAccounts.length > 0 && (
                <span className="rounded-full bg-white text-emerald-800 px-1.5 py-0.5 text-[10px] font-extrabold leading-none">
                  {pendingSheetAccounts.length}
                </span>
              )}
            </button>
            <button
              type="button"
              data-testid="header-change-password-btn"
              onClick={() => setShowSelfPasswordModal(true)}
              className="inline-flex items-center gap-1.5 rounded-full bg-purple-100 hover:bg-purple-200 px-3.5 py-2 text-xs font-bold text-purple-900 transition-colors min-h-[42px] whitespace-nowrap"
            >
              <KeyRound className="w-3.5 h-3.5" aria-hidden="true" />
              Đổi mật khẩu
            </button>
            {isOwner && (
              <button
                type="button"
                data-testid="header-create-class-btn"
                onClick={() => {
                  setActiveTab('passwords');
                  setAdminSubTab('classes');
                  setFeedback(null);
                }}
                className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 hover:bg-amber-200 px-3.5 py-2 text-xs font-bold text-amber-900 transition-colors min-h-[42px] whitespace-nowrap"
              >
                <PlusCircle className="w-3.5 h-3.5" aria-hidden="true" />
                Tạo lớp mới
              </button>
            )}
            {isOwner && (
              <button
                type="button"
                onClick={() => {
                  setActiveTab('passwords');
                  setAdminSubTab('reset');
                  setFeedback(null);
                }}
                className="inline-flex items-center gap-1.5 rounded-full bg-rose-100 hover:bg-rose-200 px-3.5 py-2 text-xs font-bold text-rose-800 transition-colors min-h-[42px] whitespace-nowrap"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                Reset / Xóa toàn bộ
              </button>
            )}
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex items-center gap-1.5 rounded-full bg-pink-100 px-3.5 py-2 text-xs font-bold text-pink-800 hover:bg-pink-200 transition-colors min-h-[42px] whitespace-nowrap"
            >
              <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
              Thoát
            </button>
          </div>
        </div>

        {/* Thanh chuyển nhanh giữa các lớp học */}
        {data.classes.length > 1 && (
          <div className="pt-3.5 border-t border-pink-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="flex items-center gap-2 text-xs font-bold text-[#9d174d] shrink-0">
              <School className="w-4 h-4 text-pink-600" aria-hidden="true" />
              <span>Chuyển nhanh lớp học ({data.classes.length} lớp):</span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Chọn lớp học đang quản lý"
                data-testid="teacher-class-switcher"
                value={data.teacher.classId}
                onChange={(e) => {
                  const nextClass = e.target.value;
                  if (nextClass !== data.teacher.classId) {
                    const res = onSwitchClass(nextClass);
                    setFeedback({ type: res.ok ? 'ok' : 'err', text: res.message });
                  }
                }}
                className="min-h-[40px] rounded-full border-2 border-pink-200 bg-[#fffafd] px-3.5 py-1.5 text-xs font-bold text-[#3b1d2e] focus:border-pink-500 focus:bg-white focus:outline-none"
              >
                {data.classes.map((cls) => (
                  <option key={cls.classId} value={cls.classId}>
                    {cls.className || `Lớp ${cls.classId}`} ({cls.classId}) · {cls.studentCount} HS
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}

        {/* Chọn học sinh bất kỳ trong lớp để xem đúng giao diện đang hiển thị cho phụ huynh */}
        {data.students.length > 0 && (
          <div className="pt-3.5 border-t border-pink-100 flex flex-col sm:flex-row sm:items-center gap-2.5">
            <div className="flex items-center gap-2 text-xs font-bold text-[#1c314e] shrink-0">
              <Eye className="w-4 h-4 text-[#1d7066]" aria-hidden="true" />
              <span>Xem giao diện tài khoản học sinh:</span>
            </div>
            <div className="flex flex-col sm:flex-row flex-1 items-stretch sm:items-center gap-2">
              <select
                aria-label="Chọn học sinh trong lớp để xem giao diện"
                value={selectedPreviewStudentId}
                onChange={(e) => setSelectedPreviewStudentId(e.target.value)}
                className="flex-1 min-h-[42px] rounded-full border-2 border-pink-200 bg-[#fffafd] px-3.5 py-2 text-xs font-bold text-[#3b1d2e] focus:border-[#1c314e] focus:bg-white focus:outline-none"
              >
                {data.students.map((st) => (
                  <option key={st.studentId} value={st.studentId}>
                    {st.fullName} ({st.studentId})
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => {
                  if (selectedPreviewStudentId) {
                    onPreviewStudent(selectedPreviewStudentId);
                  }
                }}
                className="inline-flex items-center justify-center gap-1.5 rounded-full bg-[#1c314e] hover:bg-[#14253c] px-4 py-2 text-xs font-bold text-white transition-colors min-h-[42px] whitespace-nowrap shrink-0"
              >
                <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                Xem giao diện học sinh
              </button>
            </div>
          </div>
        )}

        {/* Thanh trạng thái & truy cập nhanh Google Sheet "Tài khoản sổ liên lạc điện tử" */}
        <div
          data-testid="header-google-sheet-banner"
          className="pt-3.5 border-t border-pink-100 flex flex-col md:flex-row md:items-center justify-between gap-2.5"
        >
          <div className="flex items-start sm:items-center gap-2 text-xs font-bold text-emerald-950 min-w-0">
            <FileSpreadsheet className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5 sm:mt-0" aria-hidden="true" />
            {linkedSheet ? (
              <span className="truncate">
                Google Sheet đã liên kết: <strong className="text-emerald-800">“{linkedSheet.title}”</strong>
                {pendingSheetAccounts.length > 0 && (
                  <span className="text-amber-700"> · {pendingSheetAccounts.length} tài khoản mới chờ ghi</span>
                )}
              </span>
            ) : (
              <span>
                Google Sheet <strong className="text-emerald-800">“{DEFAULT_ACCOUNTS_SHEET_TITLE}”</strong>:{' '}
                <span className="font-semibold text-[#5c364b]">
                  Chưa liên kết file — nhấn nút bên phải để đăng nhập Google &amp; tạo trực tiếp trong Drive của cô.
                </span>
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {linkedSheet ? (
              <>
                <a
                  href={linkedSheet.spreadsheetUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  data-testid="header-open-linked-sheet-link"
                  className="inline-flex items-center gap-1.5 min-h-[38px] rounded-full bg-emerald-600 hover:bg-emerald-700 px-3.5 py-1.5 text-xs font-bold text-white transition-colors whitespace-nowrap"
                >
                  <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                  Mở Google Sheet
                </a>
                <button
                  type="button"
                  onClick={openGoogleSheetsPanel}
                  className="inline-flex items-center gap-1.5 min-h-[38px] rounded-full bg-emerald-50 border border-emerald-300 hover:bg-emerald-100 px-3.5 py-1.5 text-xs font-bold text-emerald-900 transition-colors whitespace-nowrap"
                >
                  Đồng bộ tài khoản ({pendingSheetAccounts.length})
                </button>
              </>
            ) : (
              <>
                <a
                  href={DEFAULT_ACCOUNTS_DRIVE_FOLDER_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  data-testid="header-drive-folder-link"
                  className="inline-flex items-center gap-1.5 min-h-[38px] rounded-full bg-white border border-emerald-300 hover:bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-800 transition-colors whitespace-nowrap"
                >
                  <FolderOpen className="w-3.5 h-3.5" aria-hidden="true" />
                  Thư mục Drive đích
                </a>
                <button
                  type="button"
                  data-testid="header-connect-sheet-cta"
                  onClick={openGoogleSheetsPanel}
                  className="inline-flex items-center gap-1.5 min-h-[38px] rounded-full bg-emerald-600 hover:bg-emerald-700 px-4 py-1.5 text-xs font-bold text-white transition-colors whitespace-nowrap shadow-xs"
                >
                  <FileSpreadsheet className="w-3.5 h-3.5" aria-hidden="true" />
                  Kết nối &amp; Tạo Google Sheet ngay →
                </button>
              </>
            )}
          </div>
        </div>
      </section>

      {feedback && (
        <div
          role="status"
          className={`mb-4 rounded-2xl border px-4 py-3 text-sm font-semibold flex items-center gap-2 ${
            feedback.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-rose-50 border-rose-200 text-rose-900'
          }`}
        >
          {feedback.type === 'ok' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertTriangle className="w-4 h-4 shrink-0" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* ==================== TAB 1: LỊCH NĂM HỌC & NHẬP ĐIỂM EXCEL ==================== */}
      {activeTab === 'grades' && (
        <div className="space-y-5">
          {/* Card cấu hình Lịch năm học (4 Kỳ × 8 Tuần · T2–T6) */}
          <section className="rounded-3xl bg-white border border-pink-200 p-5 sm:p-6 shadow-[0_8px_24px_rgba(219,39,119,0.06)] space-y-4">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-[#9d174d]">
                  📅 Lịch năm học (4 Kỳ × 8 Tuần · Thứ 2 – Thứ 6)
                </h2>
                <p className="mt-1 text-sm font-medium text-[#6b4258]">
                  Chọn ngày bắt đầu năm học của lớp {data.teacher.classId}. Hệ thống tự tính 32 tuần học (T2 – T6) cho 4 kỳ và đồng bộ sang trang phụ huynh.
                </p>
              </div>

              <div className="flex flex-wrap items-end gap-2 shrink-0">
                <div>
                  <label
                    htmlFor="teacher-school-year-start"
                    className="flex items-center gap-1 text-xs font-bold text-[#7c5268] mb-1"
                  >
                    <Calendar className="w-3.5 h-3.5 text-pink-600" aria-hidden="true" />
                    Ngày bắt đầu năm học
                  </label>
                  <input
                    id="teacher-school-year-start"
                    type="date"
                    value={schoolYearInput}
                    onChange={(e) => {
                      if (e.target.value) setSchoolYearInput(e.target.value);
                    }}
                    className="min-h-[44px] rounded-2xl border-2 border-pink-200 bg-[#fffafd] px-3.5 py-2 text-sm font-bold text-[#3b1d2e] tabular-nums focus:border-pink-500 focus:bg-white focus:outline-none"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleSaveSchoolYearStart}
                  className="min-h-[44px] rounded-full bg-gradient-to-r from-pink-500 to-rose-600 hover:from-pink-600 hover:to-rose-700 px-5 py-2 text-sm font-bold text-white whitespace-nowrap transition-colors"
                >
                  Lưu lịch năm học
                </button>
              </div>
            </div>

            {schedule.adjustedNotice && (
              <div className="rounded-2xl bg-pink-50 border border-pink-200 px-3.5 py-2 text-xs font-semibold text-pink-900">
                🗓️ {schedule.adjustedNotice}
              </div>
            )}

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {schedule.terms.map((t) => {
                const active = t.termNumber === scheduleTermTab;
                return (
                  <button
                    key={t.termNumber}
                    type="button"
                    onClick={() => setScheduleTermTab(t.termNumber)}
                    aria-pressed={active}
                    className={`min-h-[54px] rounded-2xl border-2 px-3 py-2 text-left transition-colors tabular-nums ${
                      active
                        ? 'bg-pink-600 border-pink-600 text-white'
                        : 'bg-[#fff7fa] border-pink-200 text-[#3b1d2e] hover:border-pink-400'
                    }`}
                  >
                    <div className="text-sm font-bold">{t.label} · 8 tuần</div>
                    <div
                      className={`text-[11px] font-semibold ${
                        active ? 'text-pink-100' : 'text-[#7c5268]'
                      }`}
                    >
                      {t.shortRange}
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 tabular-nums">
              {activeScheduleTerm.weeks.map((wk) => (
                <div
                  key={wk.globalWeek}
                  className="rounded-2xl border border-pink-100 bg-[#fffafd] px-3 py-2"
                >
                  <div className="flex items-center justify-between text-xs font-bold text-[#9d174d]">
                    <span>Tuần {wk.weekInTerm}</span>
                    <span className="text-[10px] text-[#7c5268]">T{wk.globalWeek}/32</span>
                  </div>
                  <div className="mt-0.5 text-[11px] font-semibold text-[#5c364b]">
                    T2 – T6: {wk.shortRange}
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Card tải file điểm Excel */}
          <section className="rounded-3xl bg-white border border-pink-200 p-5 sm:p-6 shadow-[0_8px_24px_rgba(219,39,119,0.06)] space-y-5">
            <div>
              <h2 className="text-lg font-bold text-[#9d174d]">📊 Tải file điểm Excel của trường</h2>
              <p className="mt-1 text-sm font-medium text-[#6b4258]">
                Đọc cột theo tên tiêu đề (Coursework 1–4, Mid-term, Final), tự bỏ qua sheet tổng hợp và bỏ qua Total/Grade/GPA/Xếp hạng. Tải lại file đã sửa sẽ ghi đè không tạo dòng trùng.
              </p>
            </div>

            <div className="flex flex-col sm:flex-row gap-3">
              <label className="flex-1 cursor-pointer rounded-2xl border-2 border-dashed border-pink-300 bg-[#fff7fa] hover:bg-pink-50 px-5 py-4 flex items-center justify-center gap-2.5 text-sm font-bold text-pink-700 transition-colors min-h-[54px]">
                <Upload className="w-4 h-4" aria-hidden="true" />
                Chọn file .xlsx từ máy tính
                <input
                  type="file"
                  accept=".xlsx,.xls"
                  className="sr-only"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleExcelFile(f);
                    e.target.value = '';
                  }}
                />
              </label>

              <button
                type="button"
                onClick={handleLoadSampleExcel}
                className="rounded-full bg-pink-100 hover:bg-pink-200 px-5 py-3 text-sm font-bold text-pink-800 transition-colors min-h-[54px] whitespace-nowrap"
              >
                Thử file mẫu 2026-2027_{data.teacher.classId}_term_2.xlsx
              </button>
            </div>

            {!preview && data.grades.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-[#fff7fa] border border-pink-100 px-4 py-3">
                <span className="text-xs font-semibold text-[#6b4258]">
                  Muốn rà soát & gửi nhận xét tự động từ bảng điểm đã lưu của lớp?
                </span>
                <button
                  type="button"
                  onClick={handleGenerateFeedbackFromSavedGrades}
                  className="inline-flex items-center gap-1.5 rounded-full bg-white border border-pink-300 hover:bg-pink-50 px-3.5 py-2 text-xs font-bold text-pink-700 min-h-[40px] transition-colors"
                >
                  <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                  Tạo nhận xét tự động từ điểm đã lưu
                </button>
              </div>
            )}

            {preview && (
              <div className="pt-4 border-t border-pink-100 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
                  <div>
                    <label htmlFor="teacher-term-edit" className="block text-xs font-bold text-[#7c5268] mb-1.5">
                      Học kỳ (tự nhận từ tên file, hoặc bấm chọn nhanh Kỳ 1 – Kỳ 4)
                    </label>
                    <input
                      id="teacher-term-edit"
                      type="text"
                      value={termEdit}
                      onChange={(e) => setTermEdit(e.target.value)}
                      placeholder="Ví dụ: 2026-2027 HK2"
                      className="w-full min-h-[44px] rounded-2xl border-2 border-pink-200 bg-[#fffafd] px-4 py-2 text-sm font-bold text-[#3b1d2e] focus:border-pink-500 focus:outline-none"
                    />
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {schedule.terms.map((t) => (
                        <button
                          key={t.termNumber}
                          type="button"
                          onClick={() => setTermEdit(t.termKey)}
                          className={`rounded-full px-3 py-1 text-xs font-bold min-h-[34px] border transition-colors ${
                            termEdit === t.termKey
                              ? 'bg-pink-600 border-pink-600 text-white'
                              : 'bg-pink-50 border-pink-200 text-pink-800 hover:bg-pink-100'
                          }`}
                        >
                          {t.label} ({t.termKey})
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="text-xs font-semibold text-[#5c364b] space-y-1">
                    <div>
                      Tệp: <strong>{preview.fileName}</strong>
                    </div>
                    <div>
                      Môn đọc được: <strong>{preview.subjectsFound.join(', ') || 'Không có'}</strong> · Sheet bỏ qua:{' '}
                      <strong>{preview.skippedSheets.join(', ') || 'Không có'}</strong>
                    </div>
                  </div>
                </div>

                {/* Chỉnh sửa tên nội dung kiểm tra của từng cột điểm cho mỗi môn */}
                {preview.subjectsFound.length > 0 && (
                  <div className="rounded-2xl bg-[#fff7fa] border border-pink-200 p-4 space-y-3">
                    <div>
                      <div className="text-sm font-bold text-[#9d174d]">
                        📝 Tên nội dung kiểm tra của từng cột điểm (hiển thị trực tiếp cho phụ huynh)
                      </div>
                      <p className="text-xs font-medium text-[#6b4258] mt-0.5">
                        Hệ thống tự đọc tên nội dung từ file Excel (hoặc gợi ý sẵn). Cô có thể chỉnh sửa lại trước khi lưu điểm.
                      </p>
                    </div>
                    <div className="space-y-3">
                      {preview.subjectsFound.map((subj) => {
                        const t = topicEdits[subj] || resolveGradeTopics(subj);
                        const fields: Array<{ key: keyof GradeTopics; label: string }> = [
                          { key: 'cw1', label: 'TX 1' },
                          { key: 'cw2', label: 'TX 2' },
                          { key: 'cw3', label: 'TX 3' },
                          { key: 'cw4', label: 'TX 4' },
                          { key: 'midTerm', label: 'Giữa kỳ' },
                          { key: 'finalScore', label: 'Cuối kỳ' },
                        ];
                        return (
                          <div key={subj} className="rounded-2xl bg-white border border-pink-100 p-3 space-y-2">
                            <div className="text-xs font-bold text-[#be185d]">📘 {subj}</div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                              {fields.map((f) => (
                                <div key={f.key}>
                                  <label
                                    htmlFor={`topic-${subj}-${f.key}`}
                                    className="block text-[10px] font-bold text-[#7c5268] mb-0.5"
                                  >
                                    {f.label}
                                  </label>
                                  <input
                                    id={`topic-${subj}-${f.key}`}
                                    type="text"
                                    value={t[f.key]}
                                    onChange={(e) => handleEditSubjectTopic(subj, f.key, e.target.value)}
                                    className="w-full min-h-[38px] rounded-xl border border-pink-200 bg-[#fffafd] px-2.5 py-1.5 text-xs font-semibold text-[#3b1d2e] focus:border-pink-500 focus:bg-white focus:outline-none"
                                  />
                                </div>
                              ))}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-3 gap-3 text-center tabular-nums">
                  <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-3">
                    <div className="text-xl font-bold text-emerald-800">{preview.validRecords.length}</div>
                    <div className="text-xs font-semibold text-emerald-700">Dòng hợp lệ</div>
                  </div>
                  <div className="rounded-2xl bg-rose-50 border border-rose-200 p-3">
                    <div className="text-xl font-bold text-rose-800">{preview.errorRows.length}</div>
                    <div className="text-xs font-semibold text-rose-700">Dòng lỗi điểm</div>
                  </div>
                  <div className="rounded-2xl bg-teal-50 border border-teal-200 p-3">
                    <div className="text-xl font-bold text-teal-800">{preview.missingAccountRows.length}</div>
                    <div className="text-xs font-semibold text-teal-800">Học sinh mới (tự đồng bộ)</div>
                  </div>
                </div>

                {preview.errorRows.length > 0 && (
                  <div className="rounded-2xl bg-rose-50 border border-rose-200 p-4 text-xs font-semibold text-rose-900 space-y-1">
                    <div className="font-bold">⚠️ Dòng báo lỗi (sẽ không được lưu):</div>
                    {preview.errorRows.map((er, i) => (
                      <div key={i}>
                        Sheet {er.sheet} · Dòng {er.rowNum} ({er.studentName}): {er.reason}
                      </div>
                    ))}
                  </div>
                )}

                {preview.missingAccountRows.length > 0 && (
                  <div className="rounded-2xl bg-teal-50 border border-teal-200 p-4 text-xs font-semibold text-teal-950 space-y-1">
                    <div className="font-bold">
                      ✨ Học sinh mới trong file điểm (sẽ tự động đồng bộ vào danh sách lớp, mục Nhận xét & cấp Password khi lưu):
                    </div>
                    {preview.missingAccountRows.map((m, i) => (
                      <div key={i}>
                        Sheet {m.sheet} · Dòng {m.rowNum}: {m.fullName} (Mã: {m.studentId})
                      </div>
                    ))}
                  </div>
                )}

                <div className="overflow-x-auto rounded-2xl border border-pink-100">
                  <table className="w-full text-left text-xs tabular-nums">
                    <thead className="bg-pink-50 text-[#9d174d]">
                      <tr>
                        <th className="px-3 py-2.5 font-bold">Học sinh</th>
                        <th className="px-3 py-2.5 font-bold">Môn</th>
                        <th className="px-2 py-2.5 font-bold">TX1</th>
                        <th className="px-2 py-2.5 font-bold">TX2</th>
                        <th className="px-2 py-2.5 font-bold">TX3</th>
                        <th className="px-2 py-2.5 font-bold">TX4</th>
                        <th className="px-2 py-2.5 font-bold">GK</th>
                        <th className="px-2 py-2.5 font-bold">CK</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-pink-100 bg-white">
                      {preview.validRecords.slice(0, 10).map((r, idx) => (
                        <tr key={idx}>
                          <td className="px-3 py-2 font-semibold text-[#3b1d2e]">{r.studentName}</td>
                          <td className="px-3 py-2 text-[#6b4258]">{r.subject}</td>
                          <td className="px-2 py-2">{r.cw1 === '' ? '–' : r.cw1}</td>
                          <td className="px-2 py-2">{r.cw2 === '' ? '–' : r.cw2}</td>
                          <td className="px-2 py-2">{r.cw3 === '' ? '–' : r.cw3}</td>
                          <td className="px-2 py-2">{r.cw4 === '' ? '–' : r.cw4}</td>
                          <td className="px-2 py-2 font-bold">{r.midTerm === '' ? '–' : r.midTerm}</td>
                          <td className="px-2 py-2 font-bold">{r.finalScore === '' ? '–' : r.finalScore}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {preview.validRecords.length > 10 && (
                    <div className="bg-pink-50/60 px-3 py-2 text-xs font-semibold text-[#7c5268] text-center">
                      Đang hiển thị 10/{preview.validRecords.length} dòng đầu tiên...
                    </div>
                  )}
                </div>

                <div className="flex flex-col sm:flex-row gap-2.5">
                  <button
                    type="button"
                    onClick={handleConfirmSaveGrades}
                    className="flex-1 min-h-[46px] rounded-full bg-gradient-to-r from-pink-500 to-rose-600 px-6 py-2.5 text-sm font-bold text-white hover:from-pink-600 hover:to-rose-700 transition-colors"
                  >
                    Xác nhận lưu {preview.validRecords.length} dòng điểm & nội dung kiểm tra
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreview(null)}
                    className="min-h-[46px] rounded-full bg-pink-100 px-5 py-2.5 text-sm font-bold text-pink-800 hover:bg-pink-200"
                  >
                    Hủy xem trước
                  </button>
                </div>
              </div>
            )}
          </section>

          {/* Card nhận xét tự động dựa vào điểm số + Duyệt Submit từng bé hoặc Submit All */}
          {autoFeedbackDrafts.length > 0 && (() => {
            const pendingCount = autoFeedbackDrafts.filter(
              (d) => !submittedFeedbackIds[d.studentId]
            ).length;
            const submittedCount = autoFeedbackDrafts.length - pendingCount;

            return (
              <section className="rounded-3xl bg-white border-2 border-pink-200 p-5 sm:p-6 shadow-[0_10px_28px_rgba(219,39,119,0.08)] space-y-4">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-bold text-[#9d174d] flex items-center gap-2">
                      <Sparkles className="w-5 h-5 text-pink-600 shrink-0" aria-hidden="true" />
                      Nhận xét tự động cần cải thiện theo điểm số ({autoFeedbackTerm})
                    </h2>
                    <p className="mt-0.5 text-xs font-semibold text-[#7c5268] tabular-nums">
                      Hệ thống tự tổng hợp các nội dung con cần ôn tập theo từng cột điểm. Cô có thể chỉnh sửa rồi bấm <strong>Submit</strong> từng bé hoặc <strong>Submit All</strong> để gửi lên sổ phụ huynh ({submittedCount}/{autoFeedbackDrafts.length} đã đăng).
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={pendingCount === 0}
                    onClick={handleSubmitAllAutoFeedback}
                    className="min-h-[46px] rounded-full bg-gradient-to-r from-pink-500 to-rose-600 hover:from-pink-600 hover:to-rose-700 disabled:opacity-50 px-5 py-2.5 text-xs sm:text-sm font-bold text-white inline-flex items-center justify-center gap-2 whitespace-nowrap transition-colors shrink-0"
                  >
                    <Send className="w-4 h-4" aria-hidden="true" />
                    {pendingCount > 0
                      ? `Submit All · Đăng tất cả (${pendingCount} bé)`
                      : 'Đã đăng hết tất cả bé ✅'}
                  </button>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
                  {autoFeedbackDrafts.map((draft) => {
                    const isSubmitted = Boolean(submittedFeedbackIds[draft.studentId]);
                    const levelStyle =
                      draft.level === 'needs_focus'
                        ? 'bg-rose-50 border-rose-200 text-rose-900'
                        : draft.level === 'reinforce'
                        ? 'bg-amber-50 border-amber-200 text-amber-900'
                        : 'bg-emerald-50 border-emerald-200 text-emerald-900';
                    const levelIcon =
                      draft.level === 'needs_focus'
                        ? '🔴'
                        : draft.level === 'reinforce'
                        ? '🟠'
                        : '🌟';

                    return (
                      <article
                        key={draft.studentId}
                        className={`rounded-2xl border p-4 space-y-2.5 transition-colors ${
                          isSubmitted
                            ? 'bg-emerald-50/40 border-emerald-200'
                            : 'bg-[#fffafd] border-pink-200'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <div className="text-sm font-bold text-[#3b1d2e]">
                              {draft.studentName}
                            </div>
                            <div className="text-[11px] font-semibold text-[#8c4b6a]">
                              {draft.studentId}
                            </div>
                          </div>
                          <span className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-1 text-[11px] font-bold ${levelStyle}`}>
                            <span aria-hidden="true">{levelIcon}</span>
                            {draft.levelLabel}
                          </span>
                        </div>

                        {draft.weakItems.length > 0 && (
                          <div className="rounded-xl bg-rose-50/90 border border-rose-200/80 px-3 py-2 text-[11px] font-semibold text-rose-900">
                            <span className="font-bold">Cần cải thiện: </span>
                            {draft.weakItems
                              .slice(0, 4)
                              .map((it) => `${it.subject} – ${it.topic} (${it.score})`)
                              .join(' · ')}
                          </div>
                        )}

                        {draft.weakItems.length === 0 && draft.reinforceItems.length > 0 && (
                          <div className="rounded-xl bg-amber-50/90 border border-amber-200/80 px-3 py-2 text-[11px] font-semibold text-amber-900">
                            <span className="font-bold">Nên củng cố thêm: </span>
                            {draft.reinforceItems
                              .slice(0, 3)
                              .map((it) => `${it.subject} – ${it.topic} (${it.score})`)
                              .join(' · ')}
                          </div>
                        )}

                        <div>
                          <label
                            htmlFor={`autofb-${draft.studentId}`}
                            className="sr-only"
                          >
                            Nhận xét tự động cho {draft.studentName}
                          </label>
                          <textarea
                            id={`autofb-${draft.studentId}`}
                            rows={3}
                            value={autoFeedbackTexts[draft.studentId] ?? draft.suggestedComment}
                            onChange={(e) => {
                              const val = e.target.value;
                              setAutoFeedbackTexts((prev) => ({
                                ...prev,
                                [draft.studentId]: val,
                              }));
                              if (isSubmitted) {
                                setSubmittedFeedbackIds((prev) => ({
                                  ...prev,
                                  [draft.studentId]: false,
                                }));
                              }
                            }}
                            className="w-full rounded-xl border border-pink-200 bg-white px-3 py-2 text-xs font-medium text-[#3b1d2e] leading-relaxed focus:border-pink-500 focus:outline-none"
                          />
                        </div>

                        <div className="flex items-center justify-end gap-2">
                          {isSubmitted ? (
                            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700 py-2">
                              <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                              Đã đăng cho phụ huynh bé
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleSubmitSingleAutoFeedback(draft)}
                              className="min-h-[40px] rounded-full bg-pink-600 hover:bg-pink-700 px-4 py-1.5 text-xs font-bold text-white inline-flex items-center gap-1.5 transition-colors"
                            >
                              <Send className="w-3.5 h-3.5" aria-hidden="true" />
                              Submit · Đăng cho bé này
                            </button>
                          )}
                        </div>
                      </article>
                    );
                  })}
                </div>
              </section>
            );
          })()}

          {/* Bảng điểm đã lưu của lớp (Xóa từng dòng điểm + Reset / Xóa tất cả điểm) */}
          <section className="rounded-3xl bg-white border border-pink-200 p-5 sm:p-6 shadow-[0_8px_24px_rgba(219,39,119,0.06)] space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-[#9d174d]">
                  📋 Bảng điểm đã lưu lớp {data.teacher.classId} ({data.grades.length} dòng)
                </h2>
                <p className="text-xs font-semibold text-[#7c5268] mt-0.5">
                  Bấm biểu tượng thùng rác cạnh từng dòng điểm không cần thiết để xóa ngay.
                </p>
              </div>
              <button
                type="button"
                disabled={!isOwner || data.grades.length === 0}
                onClick={() =>
                  setInlineResetConfirm({
                    section: 'grades',
                    title: `Reset & Xóa tất cả Điểm lớp ${data.teacher.classId}`,
                    detail: `Xóa toàn bộ ${data.grades.length} dòng điểm đã lưu của lớp ${data.teacher.classId}? Danh sách học sinh vẫn được giữ nguyên.`,
                    count: data.grades.length,
                  })
                }
                aria-label={`Reset và xóa tất cả bảng điểm lớp ${data.teacher.classId}`}
                className={`inline-flex items-center justify-center gap-1.5 min-h-[40px] rounded-full px-4 py-2 text-xs font-bold whitespace-nowrap shrink-0 transition-colors ${
                  !isOwner || data.grades.length === 0
                    ? 'bg-pink-50 text-[#a37d92] cursor-not-allowed'
                    : 'bg-rose-100 hover:bg-rose-200 text-rose-800'
                }`}
              >
                {!isOwner ? (
                  <>
                    <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                    Reset điểm (Chỉ Owner)
                  </>
                ) : (
                  <>
                    <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                    Reset / Xóa tất cả điểm
                  </>
                )}
              </button>
            </div>

            {data.grades.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-pink-200 bg-[#fffafd] px-4 py-5 text-center text-xs font-semibold text-[#7c5268]">
                Chưa có dòng điểm nào được lưu cho lớp {data.teacher.classId}.
              </div>
            ) : (
              <>
                <div className="relative">
                  <Search
                    className="w-3.5 h-3.5 text-[#7c5268] absolute left-3.5 top-1/2 -translate-y-1/2"
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    aria-label="Lọc bảng điểm theo tên học sinh hoặc môn học"
                    value={savedGradeSearch}
                    onChange={(e) => setSavedGradeSearch(e.target.value)}
                    placeholder="Lọc theo tên học sinh, môn học hoặc học kỳ..."
                    className="w-full min-h-[40px] rounded-full border border-pink-200 bg-[#fffafd] pl-9 pr-3.5 py-1.5 text-xs font-semibold text-[#3b1d2e] focus:border-pink-500 focus:bg-white focus:outline-none"
                  />
                </div>
                <div className="overflow-x-auto rounded-2xl border border-pink-100">
                  <table className="w-full text-left text-xs tabular-nums">
                    <thead className="bg-pink-50 text-[#9d174d]">
                      <tr>
                        <th className="px-3 py-2.5 font-bold">Học sinh</th>
                        <th className="px-3 py-2.5 font-bold">Môn · Kỳ</th>
                        <th className="px-2 py-2.5 font-bold">TX1</th>
                        <th className="px-2 py-2.5 font-bold">TX2</th>
                        <th className="px-2 py-2.5 font-bold">GK</th>
                        <th className="px-2 py-2.5 font-bold">CK</th>
                        <th className="px-2 py-2.5 font-bold text-right">Xóa</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-pink-100 bg-white">
                      {data.grades
                        .filter((g) => {
                          const q = savedGradeSearch.trim().toLowerCase();
                          if (!q) return true;
                          const stName = (studentNameMap[g.studentId.toLowerCase()] || g.studentId).toLowerCase();
                          return (
                            stName.includes(q) ||
                            g.subject.toLowerCase().includes(q) ||
                            g.term.toLowerCase().includes(q)
                          );
                        })
                        .slice(0, 40)
                        .map((g) => {
                          const stName = studentNameMap[g.studentId.toLowerCase()] || g.studentId;
                          return (
                            <tr key={g.recordKey}>
                              <td className="px-3 py-2 font-semibold text-[#3b1d2e] whitespace-nowrap">
                                {stName}
                              </td>
                              <td className="px-3 py-2 text-[#6b4258]">
                                <div className="font-bold text-[#3b1d2e]">{g.subject}</div>
                                <div className="text-[10px] font-semibold text-[#8c4b6a]">{g.term}</div>
                              </td>
                              <td className="px-2 py-2">{g.cw1 === '' ? '–' : g.cw1}</td>
                              <td className="px-2 py-2">{g.cw2 === '' ? '–' : g.cw2}</td>
                              <td className="px-2 py-2 font-bold">{g.midTerm === '' ? '–' : g.midTerm}</td>
                              <td className="px-2 py-2 font-bold">{g.finalScore === '' ? '–' : g.finalScore}</td>
                              <td className="px-2 py-2 text-right">
                                <button
                                  type="button"
                                  onClick={() => {
                                    const res = onDeleteGradeRecord(g.recordKey);
                                    setFeedback({
                                      type: res.ok ? 'ok' : 'err',
                                      text: res.message || (res.ok ? 'Đã xóa dòng điểm.' : 'Không xóa được.'),
                                    });
                                  }}
                                  aria-label={`Xóa dòng điểm ${g.subject} của ${stName}`}
                                  title="Xóa dòng điểm này"
                                  className="inline-flex min-h-[34px] min-w-[34px] items-center justify-center rounded-full text-rose-600 hover:bg-rose-100 transition-colors"
                                >
                                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </section>
        </div>
      )}

      {/* ==================== TAB 2: NHẬN XÉT HẰNG NGÀY (TRỰC TIẾP & UPLOAD EXCEL ĐỒNG LOẠT) ==================== */}
      {activeTab === 'comments' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 rounded-3xl bg-white border border-pink-200 p-5 sm:p-6 shadow-[0_8px_24px_rgba(219,39,119,0.06)] space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-[#9d174d]">💬 Gửi nhận xét cho phụ huynh</h2>
                <p className="text-xs font-semibold text-[#7c5268] mt-0.5">
                  Chọn viết trực tiếp hoặc tải file Excel mẫu để gửi nhận xét riêng đồng loạt cho từng bé.
                </p>
              </div>
            </div>

            {/* Chuyển chế độ: Viết trực tiếp / Upload nhận xét đồng loạt */}
            <div
              role="tablist"
              aria-label="Chế độ gửi nhận xét"
              className="grid grid-cols-2 gap-2 rounded-2xl bg-[#fff5f9] p-1.5 border border-pink-200"
            >
              <button
                type="button"
                role="tab"
                aria-selected={commentMode === 'single'}
                onClick={() => setCommentMode('single')}
                className={`min-h-[44px] rounded-xl px-3 py-2 text-xs sm:text-sm font-bold transition-all ${
                  commentMode === 'single'
                    ? 'bg-gradient-to-r from-pink-500 to-rose-600 text-white shadow-sm'
                    : 'text-[#7c5268] hover:bg-pink-100/70'
                }`}
              >
                ✍️ Viết trực tiếp
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={commentMode === 'excel'}
                onClick={() => setCommentMode('excel')}
                className={`min-h-[44px] rounded-xl px-3 py-2 text-xs sm:text-sm font-bold transition-all ${
                  commentMode === 'excel'
                    ? 'bg-gradient-to-r from-pink-500 to-rose-600 text-white shadow-sm'
                    : 'text-[#7c5268] hover:bg-pink-100/70'
                }`}
              >
                📊 Upload nhận xét đồng loạt
              </button>
            </div>

            {commentMode === 'single' ? (
              <form onSubmit={handleSubmitComment} className="space-y-4 pt-1">
                <div>
                  <div className="text-xs font-bold text-[#7c5268] mb-2">Câu mẫu bấm nhanh:</div>
                  <div className="flex flex-wrap gap-2">
                    {QUICK_COMMENT_TEMPLATES.map((tpl) => (
                      <button
                        key={tpl}
                        type="button"
                        onClick={() =>
                          setCommentText((prev) => (prev ? `${prev} ${tpl}` : tpl))
                        }
                        className="rounded-full border border-pink-200 bg-[#fff7fa] hover:bg-pink-100 px-3 py-1.5 text-xs font-semibold text-[#5c364b] text-left transition-colors min-h-[36px]"
                      >
                        {tpl}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label htmlFor="teacher-comment-text" className="block text-xs font-bold text-[#7c5268] mb-1.5">
                    Nội dung nhận xét
                  </label>
                  <textarea
                    id="teacher-comment-text"
                    rows={3}
                    value={commentText}
                    onChange={(e) => setCommentText(e.target.value)}
                    placeholder="Viết lời khen hoặc lời nhắn gửi ba mẹ..."
                    className="w-full rounded-2xl border-2 border-pink-200 bg-[#fffafd] px-4 py-3 text-sm font-medium text-[#3b1d2e] focus:border-pink-500 focus:bg-white focus:outline-none"
                  />
                </div>

                <div className="space-y-2.5">
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => setSendAllClass(true)}
                      className={`rounded-full px-4 py-2 text-xs font-bold min-h-[40px] ${
                        sendAllClass ? 'bg-pink-600 text-white' : 'bg-pink-100 text-pink-800'
                      }`}
                    >
                      Gửi cả lớp ({data.students.length} bé)
                    </button>
                    <button
                      type="button"
                      onClick={() => setSendAllClass(false)}
                      className={`rounded-full px-4 py-2 text-xs font-bold min-h-[40px] ${
                        !sendAllClass ? 'bg-pink-600 text-white' : 'bg-pink-100 text-pink-800'
                      }`}
                    >
                      Chọn từng bé
                    </button>
                  </div>

                  {!sendAllClass && (
                    <div className="space-y-2.5 pt-1">
                      <div className="relative">
                        <Search
                          className="w-3.5 h-3.5 text-[#7c5268] absolute left-3.5 top-1/2 -translate-y-1/2"
                          aria-hidden="true"
                        />
                        <input
                          type="search"
                          aria-label="Tìm tên học sinh để nhận xét"
                          value={commentStudentSearch}
                          onChange={(e) => setCommentStudentSearch(e.target.value)}
                          placeholder={`Tìm trong ${data.students.length} học sinh đã đồng bộ...`}
                          className="w-full min-h-[40px] rounded-full border border-pink-200 bg-[#fffafd] pl-9 pr-3.5 py-1.5 text-xs font-semibold text-[#3b1d2e] focus:border-pink-500 focus:bg-white focus:outline-none"
                        />
                      </div>
                      <div className="flex flex-wrap gap-2 max-h-56 overflow-y-auto pr-1">
                        {data.students
                          .filter((s) => {
                            const q = commentStudentSearch.trim().toLowerCase();
                            if (!q) return true;
                            return (
                              s.fullName.toLowerCase().includes(q) ||
                              s.studentId.toLowerCase().includes(q)
                            );
                          })
                          .map((s) => {
                            const picked = selectedCommentStudents.includes(s.studentId);
                            return (
                              <button
                                key={s.studentId}
                                type="button"
                                onClick={() =>
                                  toggleId(selectedCommentStudents, s.studentId, setSelectedCommentStudents)
                                }
                                className={`rounded-full border px-3.5 py-1.5 text-xs font-bold min-h-[38px] transition-colors ${
                                  picked
                                    ? 'bg-pink-600 border-pink-600 text-white'
                                    : 'bg-white border-pink-200 text-[#5c364b] hover:bg-pink-50'
                                }`}
                              >
                                {s.fullName}
                              </button>
                            );
                          })}
                      </div>
                    </div>
                  )}
                </div>

                <button
                  type="submit"
                  className="w-full min-h-[46px] rounded-full bg-gradient-to-r from-pink-500 to-rose-600 px-6 py-2.5 text-sm font-bold text-white hover:from-pink-600 hover:to-rose-700 transition-colors"
                >
                  Gửi nhận xét ngay 💌
                </button>
              </form>
            ) : (
              <div className="space-y-4 pt-1">
                {/* Bước 1: Tải file Excel mẫu có sẵn danh sách học sinh lớp */}
                <div className="rounded-2xl bg-[#fff7fa] border border-pink-200 p-4 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                    <div>
                      <div className="text-sm font-bold text-[#9d174d]">
                        Bước 1 · Tải file Excel mẫu (đã có sẵn {data.students.length} bé lớp {data.teacher.classId})
                      </div>
                      <p className="text-xs font-medium text-[#6b4258] mt-0.5">
                        Điền nội dung vào cột <strong>“Nhận xét cho bé”</strong> ở từng hàng. Em nào để trống sẽ tự bỏ qua, mỗi phụ huynh chỉ thấy đúng dòng của con mình.
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-col sm:flex-row sm:items-end gap-2.5">
                    <div>
                      <label htmlFor="bulk-comment-date" className="block text-[11px] font-bold text-[#7c5268] mb-1">
                        Ngày nhận xét mặc định
                      </label>
                      <input
                        id="bulk-comment-date"
                        type="date"
                        value={commentBatchDate}
                        onChange={(e) => setCommentBatchDate(e.target.value)}
                        className="min-h-[44px] rounded-xl border-2 border-pink-200 bg-white px-3 py-1.5 text-xs font-bold text-[#3b1d2e] tabular-nums focus:border-pink-500 focus:outline-none"
                      />
                    </div>

                    <button
                      type="button"
                      onClick={handleDownloadCommentTemplate}
                      className="flex-1 min-h-[44px] rounded-full bg-pink-600 hover:bg-pink-700 px-4 py-2 text-xs sm:text-sm font-bold text-white inline-flex items-center justify-center gap-2 transition-colors"
                    >
                      <Download className="w-4 h-4" aria-hidden="true" />
                      Tải file Excel mẫu lớp {data.teacher.classId} (.xlsx)
                    </button>
                  </div>
                </div>

                {/* Bước 2: Tải file Excel đã điền nhận xét lên */}
                <div className="space-y-2.5">
                  <div className="text-sm font-bold text-[#9d174d]">
                    Bước 2 · Tải file Excel đã điền nhận xét lên
                  </div>
                  <div className="flex flex-col sm:flex-row gap-2.5">
                    <label className="flex-1 cursor-pointer min-h-[54px] rounded-2xl border-2 border-dashed border-pink-300 bg-[#fffafd] hover:bg-pink-50/70 px-4 py-3 flex items-center justify-center gap-2 text-sm font-bold text-[#9d174d] transition-colors">
                      <Upload className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>Chọn file nhận xét (.xlsx, .xls)</span>
                      <input
                        id="bulk-comment-file"
                        type="file"
                        accept=".xlsx,.xls"
                        className="sr-only"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) handleCommentExcelFile(f);
                          e.target.value = '';
                        }}
                      />
                    </label>

                    <button
                      type="button"
                      onClick={handleLoadSampleCommentExcel}
                      className="min-h-[54px] rounded-2xl bg-pink-100 hover:bg-pink-200 px-4 py-3 text-xs sm:text-sm font-bold text-pink-900 transition-colors whitespace-nowrap"
                    >
                      Thử file mẫu đã điền sẵn
                    </button>
                  </div>
                </div>

                {/* Màn hình xem trước từng hàng học sinh trước khi gửi */}
                {commentPreview && (
                  <div className="pt-4 border-t border-pink-100 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="text-sm font-bold text-[#9d174d]">
                          👀 Xem trước: {commentPreview.fileName}
                        </div>
                        <div className="text-xs font-semibold text-[#7c5268]">
                          Sheet: {commentPreview.sheetName} · Kiểm tra từng dòng trước khi gửi riêng cho từng phụ huynh
                        </div>
                      </div>
                    </div>

                    <div className="grid grid-cols-3 gap-2.5 text-center tabular-nums">
                      <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-3">
                        <div className="text-xl font-bold text-emerald-700">
                          {commentPreview.validRecords.length}
                        </div>
                        <div className="text-[11px] font-bold text-emerald-900">
                          Sẵn sàng gửi
                        </div>
                      </div>
                      <div className="rounded-2xl bg-pink-50 border border-pink-200 p-3">
                        <div className="text-xl font-bold text-pink-700">
                          {commentPreview.skippedEmptyCount}
                        </div>
                        <div className="text-[11px] font-bold text-[#7c5268]">
                          Bỏ qua (để trống)
                        </div>
                      </div>
                      <div className="rounded-2xl bg-amber-50 border border-amber-200 p-3">
                        <div className="text-xl font-bold text-amber-700">
                          {commentPreview.errorRows.length + commentPreview.missingAccountRows.length}
                        </div>
                        <div className="text-[11px] font-bold text-amber-900">
                          Lỗi / Chưa có TK
                        </div>
                      </div>
                    </div>

                    {commentPreview.missingAccountRows.length > 0 && (
                      <div className="rounded-2xl bg-amber-50 border border-amber-200 p-3.5 text-xs font-semibold text-amber-900 space-y-1">
                        <div className="font-bold">
                          ⚠ Học sinh chưa có tài khoản trong lớp (tự động bỏ qua):
                        </div>
                        {commentPreview.missingAccountRows.map((m, idx) => (
                          <div key={idx}>
                            • Dòng {m.rowNum}: <strong>{m.studentRef}</strong> — {m.reason}
                          </div>
                        ))}
                      </div>
                    )}

                    {commentPreview.errorRows.length > 0 && (
                      <div className="rounded-2xl bg-rose-50 border border-rose-200 p-3.5 text-xs font-semibold text-rose-900 space-y-1">
                        <div className="font-bold">❌ Dòng cần kiểm tra lại:</div>
                        {commentPreview.errorRows.map((e, idx) => (
                          <div key={idx}>
                            • Dòng {e.rowNum} ({e.studentRef}): {e.reason}
                          </div>
                        ))}
                      </div>
                    )}

                    {commentPreview.validRecords.length > 0 && (
                      <div className="overflow-x-auto rounded-2xl border border-pink-100">
                        <table className="w-full text-left text-xs">
                          <thead className="bg-pink-50 text-[#9d174d]">
                            <tr>
                              <th className="px-3 py-2.5 font-bold whitespace-nowrap">Hàng</th>
                              <th className="px-3 py-2.5 font-bold whitespace-nowrap">Học sinh nhận</th>
                              <th className="px-3 py-2.5 font-bold whitespace-nowrap">Ngày</th>
                              <th className="px-3 py-2.5 font-bold">Nhận xét hiển thị cho bé</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-pink-100 bg-white">
                            {commentPreview.validRecords.map((rec) => (
                              <tr key={`${rec.rowNum}-${rec.studentId}`}>
                                <td className="px-3 py-2.5 font-bold text-[#8c4b6a] tabular-nums">
                                  #{rec.rowNum}
                                </td>
                                <td className="px-3 py-2.5 font-bold text-[#3b1d2e] whitespace-nowrap">
                                  <div>{rec.studentName}</div>
                                  <div className="text-[10px] font-semibold text-[#8c4b6a]">
                                    {rec.studentId}
                                  </div>
                                </td>
                                <td className="px-3 py-2.5 font-semibold text-[#6b4258] whitespace-nowrap tabular-nums">
                                  {rec.commentDate}
                                </td>
                                <td className="px-3 py-2.5 font-medium text-[#3b1d2e] leading-relaxed">
                                  {rec.content}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}

                    <div className="flex flex-col sm:flex-row gap-2.5">
                      <button
                        type="button"
                        disabled={commentPreview.validRecords.length === 0}
                        onClick={handleConfirmSaveCommentsBatch}
                        className="flex-1 min-h-[46px] rounded-full bg-gradient-to-r from-pink-500 to-rose-600 px-6 py-2.5 text-sm font-bold text-white hover:from-pink-600 hover:to-rose-700 disabled:opacity-50 transition-colors"
                      >
                        Xác nhận gửi {commentPreview.validRecords.length} nhận xét cho từng bé 💌
                      </button>
                      <button
                        type="button"
                        onClick={() => setCommentPreview(null)}
                        className="min-h-[46px] rounded-full bg-pink-100 px-5 py-2.5 text-sm font-bold text-pink-800 hover:bg-pink-200"
                      >
                        Hủy xem trước
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          <section className="lg:col-span-5 rounded-3xl bg-white border border-pink-200 p-5 shadow-[0_8px_24px_rgba(219,39,119,0.06)] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-[#9d174d]">
                  Nhận xét đã gửi ({data.comments.length})
                </h3>
                <p className="text-[11px] font-semibold text-[#7c5268]">
                  Bấm biểu tượng thùng rác cạnh từng nhận xét không cần thiết để xóa.
                </p>
              </div>
              <button
                type="button"
                disabled={!isOwner || data.comments.length === 0}
                onClick={() =>
                  setInlineResetConfirm({
                    section: 'comments',
                    title: `Reset & Xóa tất cả Nhận xét lớp ${data.teacher.classId}`,
                    detail: `Xóa sạch toàn bộ ${data.comments.length} nhận xét đã gửi của lớp ${data.teacher.classId}?`,
                    count: data.comments.length,
                  })
                }
                aria-label={`Reset và xóa tất cả nhận xét lớp ${data.teacher.classId}`}
                className={`inline-flex items-center justify-center gap-1 min-h-[36px] rounded-full px-3 py-1.5 text-[11px] font-bold whitespace-nowrap transition-colors ${
                  !isOwner || data.comments.length === 0
                    ? 'bg-pink-50 text-[#a37d92] cursor-not-allowed'
                    : 'bg-rose-100 hover:bg-rose-200 text-rose-800'
                }`}
              >
                {!isOwner ? (
                  <>
                    <Lock className="w-3 h-3" aria-hidden="true" />
                    Chỉ Owner
                  </>
                ) : (
                  <>
                    <RotateCcw className="w-3 h-3" aria-hidden="true" />
                    Reset / Xóa tất cả
                  </>
                )}
              </button>
            </div>
            {data.comments.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-pink-200 bg-[#fffafd] px-4 py-6 text-center text-xs font-semibold text-[#7c5268]">
                Chưa có nhận xét nào trong lớp {data.teacher.classId}.
              </div>
            ) : (
              <div className="space-y-2.5 max-h-[540px] overflow-y-auto pr-1">
                {data.comments.slice(0, 20).map((c) => {
                  const targetLabel =
                    c.targetType === 'ALL'
                      ? 'Cả lớp'
                      : c.studentIds.length === 1
                      ? `Riêng bé ${studentNameMap[c.studentIds[0]] || c.studentIds[0]}`
                      : `Riêng ${c.studentIds.length} bé`;
                  return (
                    <div
                      key={c.id}
                      data-testid={`comment-row-${c.id}`}
                      className="rounded-2xl bg-[#fff7fa] border border-pink-100 p-3.5 flex items-start justify-between gap-2.5"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-bold text-[#be185d] mb-1">{targetLabel}</div>
                        <p className="text-sm font-medium text-[#3b1d2e] leading-relaxed">{c.content}</p>
                        <div className="mt-1.5 text-[11px] font-semibold text-[#7c5268] tabular-nums">
                          {c.authorName} · {c.createdAt.slice(0, 10)}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          const res = onDeleteComment(c.id);
                          setFeedback({
                            type: res.ok ? 'ok' : 'err',
                            text: res.message || (res.ok ? 'Đã xóa nhận xét.' : 'Không xóa được.'),
                          });
                        }}
                        aria-label={`Xóa nhận xét ${targetLabel}: ${c.content.slice(0, 30)}`}
                        title="Xóa nhận xét này"
                        className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-full text-rose-600 hover:bg-rose-100 shrink-0 transition-colors"
                      >
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {/* ==================== TAB 2: KẾ HOẠCH HỌC TẬP TUẦN (EXCEL / PDF / HÌNH ẢNH) ==================== */}
      {activeTab === 'studyPlan' && (
        <TeacherStudyPlanTab
          classId={data.teacher.classId}
          studyPlans={data.studyPlans}
          isOwner={isOwner}
          onSaveStudyPlan={onSaveStudyPlan}
          onUpdateDayEnrichment={onUpdateStudyPlanDayEnrichment}
          onDeleteStudyPlan={onDeleteStudyPlan}
          onDeleteStudyPlanLesson={onDeleteStudyPlanLesson}
          onResetStudyPlans={() => handleResetSectionAction('studyPlans')}
          onFeedback={setFeedback}
        />
      )}

      {/* ==================== TAB 4: LỊCH TRƯỜNG/LỚP, NHIỆM VỤ & ẢNH LỚP ==================== */}
      {activeTab === 'calendar' && (
        <div className="space-y-5">
          <div
            className="inline-flex items-center gap-1 p-1 rounded-2xl bg-white border border-pink-200 shadow-2xs"
            role="tablist"
            aria-label="Chọn mục quản lý Lịch và Nhiệm vụ"
          >
            <button
              type="button"
              role="tab"
              aria-selected={calendarSubTab === 'school'}
              onClick={() => setCalendarSubTab('school')}
              className={`min-h-[40px] rounded-xl px-4 py-1.5 text-xs sm:text-sm font-bold transition-colors whitespace-nowrap ${
                calendarSubTab === 'school'
                  ? 'bg-pink-600 text-white'
                  : 'text-[#6b4258] hover:bg-pink-50'
              }`}
            >
              Lịch trường & Hoạt động ({data.calendarDocs.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={calendarSubTab === 'tasks'}
              onClick={() => setCalendarSubTab('tasks')}
              className={`min-h-[40px] rounded-xl px-4 py-1.5 text-xs sm:text-sm font-bold transition-colors whitespace-nowrap ${
                calendarSubTab === 'tasks'
                  ? 'bg-pink-600 text-white'
                  : 'text-[#6b4258] hover:bg-pink-50'
              }`}
            >
              Nhiệm vụ & Ảnh lớp ({data.tasks.length})
            </button>
          </div>

          {calendarSubTab === 'school' && (
            <TeacherCalendarTab
              classId={data.teacher.classId}
              calendarDocs={data.calendarDocs}
              activities={data.activities}
              tasks={data.tasks}
              isOwner={isOwner}
              resolveDocUrl={resolveCalendarDocUrl}
              onUploadCalendarDoc={onUploadCalendarDoc}
              onDeleteCalendarDoc={onDeleteCalendarDoc}
              onCreateActivity={onCreateActivity}
              onImportPresetMilestones={onImportPresetMilestones}
              onDeleteActivity={onDeleteActivity}
              onDeleteTask={onDeleteTask}
              onResetSection={(sectionKey) => handleResetSectionAction(sectionKey)}
              onFeedback={setFeedback}
            />
          )}

          {calendarSubTab === 'tasks' && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Cột 1: Đăng nhiệm vụ tuần */}
            <section className="rounded-3xl bg-white border border-pink-200 p-5 sm:p-6 shadow-[0_8px_24px_rgba(219,39,119,0.06)] space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-lg font-bold text-[#9d174d]">
                  📝 Đăng nhiệm vụ tuần ({data.tasks.length})
                </h2>
                <button
                  type="button"
                  disabled={!isOwner || data.tasks.length === 0}
                  onClick={() =>
                    setInlineResetConfirm({
                      section: 'tasks',
                      title: `Reset & Xóa tất cả Nhiệm vụ tuần lớp ${data.teacher.classId}`,
                      detail: `Xóa toàn bộ ${data.tasks.length} nhiệm vụ tuần đã đăng của lớp ${data.teacher.classId}?`,
                      count: data.tasks.length,
                    })
                  }
                  aria-label={`Reset và xóa tất cả nhiệm vụ tuần lớp ${data.teacher.classId}`}
                  className={`inline-flex items-center justify-center gap-1 min-h-[36px] rounded-full px-3 py-1.5 text-[11px] font-bold whitespace-nowrap transition-colors ${
                    !isOwner || data.tasks.length === 0
                      ? 'bg-pink-50 text-[#a37d92] cursor-not-allowed'
                      : 'bg-rose-100 hover:bg-rose-200 text-rose-800'
                  }`}
                >
                  {!isOwner ? (
                    <>
                      <Lock className="w-3 h-3" aria-hidden="true" />
                      Chỉ Owner
                    </>
                  ) : (
                    <>
                      <RotateCcw className="w-3 h-3" aria-hidden="true" />
                      Reset / Xóa tất cả
                    </>
                  )}
                </button>
              </div>
            <form onSubmit={handleSubmitTask} className="space-y-3.5">
              <div>
                <label htmlFor="task-title" className="block text-xs font-bold text-[#7c5268] mb-1">
                  Tiêu đề nhiệm vụ
                </label>
                <input
                  id="task-title"
                  type="text"
                  value={taskTitle}
                  onChange={(e) => setTaskTitle(e.target.value)}
                  placeholder="Ví dụ: Luyện nói Unit 7 cùng ba mẹ"
                  className="w-full min-h-[44px] rounded-2xl border-2 border-pink-200 bg-[#fffafd] px-4 py-2 text-sm font-semibold focus:border-pink-500 focus:outline-none"
                />
              </div>
              <div>
                <label htmlFor="task-desc" className="block text-xs font-bold text-[#7c5268] mb-1">
                  Hướng dẫn chi tiết
                </label>
                <textarea
                  id="task-desc"
                  rows={2}
                  value={taskDesc}
                  onChange={(e) => setTaskDesc(e.target.value)}
                  placeholder="Mô tả ngắn gọn để phụ huynh hỗ trợ bé..."
                  className="w-full rounded-2xl border-2 border-pink-200 bg-[#fffafd] px-4 py-2.5 text-sm font-medium focus:border-pink-500 focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="task-due" className="block text-xs font-bold text-[#7c5268] mb-1">
                    Hạn nộp
                  </label>
                  <input
                    id="task-due"
                    type="date"
                    value={taskDue}
                    onChange={(e) => setTaskDue(e.target.value)}
                    className="w-full min-h-[44px] rounded-2xl border-2 border-pink-200 bg-[#fffafd] px-3 py-2 text-sm font-bold focus:border-pink-500 focus:outline-none"
                  />
                </div>
                <div>
                  <label htmlFor="task-color" className="block text-xs font-bold text-[#7c5268] mb-1">
                    Màu giấy ghi chú
                  </label>
                  <select
                    id="task-color"
                    value={taskColor}
                    onChange={(e) => setTaskColor(e.target.value as NoteColor)}
                    className="w-full min-h-[44px] rounded-2xl border-2 border-pink-200 bg-[#fffafd] px-3 py-2 text-sm font-bold focus:border-pink-500 focus:outline-none"
                  >
                    {(Object.keys(NOTE_COLOR_STYLES) as NoteColor[]).map((k) => (
                      <option key={k} value={k}>
                        {NOTE_COLOR_STYLES[k].label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <button
                type="submit"
                className="w-full min-h-[46px] rounded-full bg-gradient-to-r from-pink-500 to-rose-600 px-5 py-2.5 text-sm font-bold text-white hover:from-pink-600 hover:to-rose-700"
              >
                Đăng nhiệm vụ cho cả lớp 📌
              </button>
            </form>

            <div className="pt-3 border-t border-pink-100 space-y-2">
              {data.tasks.map((t) => {
                const due = formatDueCountdown(t.dueDate);
                return (
                  <div
                    key={t.id}
                    className="rounded-2xl bg-[#fff7fa] border border-pink-100 px-3.5 py-2.5 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-[#3b1d2e] truncate">{t.title}</div>
                      <div className="text-xs font-semibold text-[#7c5268]">
                        Hạn {t.dueDate} · {due.label}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onDeleteTask(t.id)}
                      aria-label={`Xóa nhiệm vụ ${t.title}`}
                      className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-full text-rose-600 hover:bg-rose-100 shrink-0"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Cột 2: Tải ảnh lớp học (nén 1280px + gắn thẻ) */}
          <section className="rounded-3xl bg-white border border-pink-200 p-5 sm:p-6 shadow-[0_8px_24px_rgba(219,39,119,0.06)] space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-bold text-[#9d174d]">
                📷 Đăng ảnh lớp học ({data.photos.length})
              </h2>
              <button
                type="button"
                disabled={!isOwner || data.photos.length === 0}
                onClick={() =>
                  setInlineResetConfirm({
                    section: 'photos',
                    title: `Reset & Xóa tất cả Ảnh lớp ${data.teacher.classId}`,
                    detail: `Xóa toàn bộ ${data.photos.length} ảnh lớp học đã đăng của lớp ${data.teacher.classId}?`,
                    count: data.photos.length,
                  })
                }
                aria-label={`Reset và xóa tất cả ảnh lớp ${data.teacher.classId}`}
                className={`inline-flex items-center justify-center gap-1 min-h-[36px] rounded-full px-3 py-1.5 text-[11px] font-bold whitespace-nowrap transition-colors ${
                  !isOwner || data.photos.length === 0
                    ? 'bg-pink-50 text-[#a37d92] cursor-not-allowed'
                    : 'bg-rose-100 hover:bg-rose-200 text-rose-800'
                }`}
              >
                {!isOwner ? (
                  <>
                    <Lock className="w-3 h-3" aria-hidden="true" />
                    Chỉ Owner
                  </>
                ) : (
                  <>
                    <RotateCcw className="w-3 h-3" aria-hidden="true" />
                    Reset / Xóa tất cả
                  </>
                )}
              </button>
            </div>
            <p className="text-xs font-semibold text-[#7c5268]">
              Ảnh tự nén cạnh dài 1280px ngay trên máy, lưu riêng tư và chỉ hiển thị với đúng phụ huynh của các bé được gắn thẻ.
            </p>
            <form onSubmit={handleSubmitPhotos} className="space-y-3.5">
              <div>
                <label htmlFor="photo-caption" className="block text-xs font-bold text-[#7c5268] mb-1">
                  Chú thích khoảnh khắc
                </label>
                <input
                  id="photo-caption"
                  type="text"
                  value={photoCaption}
                  onChange={(e) => setPhotoCaption(e.target.value)}
                  placeholder="Ví dụ: Tiết thực hành Science ESL hôm nay"
                  className="w-full min-h-[44px] rounded-2xl border-2 border-pink-200 bg-[#fffafd] px-4 py-2 text-sm font-semibold focus:border-pink-500 focus:outline-none"
                />
              </div>

              <div>
                <div className="text-xs font-bold text-[#7c5268] mb-1.5">
                  Gắn thẻ các bé có trong ảnh ({photoTags.length} bé):
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {data.students.map((s) => {
                    const picked = photoTags.includes(s.studentId);
                    return (
                      <button
                        key={s.studentId}
                        type="button"
                        onClick={() => toggleId(photoTags, s.studentId, setPhotoTags)}
                        className={`rounded-full border px-3 py-1.5 text-xs font-bold min-h-[36px] ${
                          picked
                            ? 'bg-pink-600 border-pink-600 text-white'
                            : 'bg-white border-pink-200 text-[#5c364b] hover:bg-pink-50'
                        }`}
                      >
                        {s.fullName}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="cursor-pointer rounded-2xl border-2 border-dashed border-pink-300 bg-[#fff7fa] hover:bg-pink-50 px-4 py-4 flex items-center justify-center gap-2 text-sm font-bold text-pink-700 min-h-[50px]">
                  <ImagePlus className="w-4 h-4" aria-hidden="true" />
                  {compressing
                    ? 'Đang nén ảnh xuống 1280px...'
                    : pendingImages.length > 0
                      ? `Đã chọn & nén ${pendingImages.length} ảnh`
                      : 'Chọn một hoặc nhiều ảnh'}
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    className="sr-only"
                    onChange={(e) => handleSelectPhotos(e.target.files)}
                  />
                </label>
              </div>

              <button
                type="submit"
                disabled={compressing}
                className="w-full min-h-[46px] rounded-full bg-gradient-to-r from-pink-500 to-rose-600 px-5 py-2.5 text-sm font-bold text-white hover:from-pink-600 hover:to-rose-700 disabled:opacity-50"
              >
                Lưu ảnh riêng tư cho bé đã gắn thẻ 📷
              </button>
            </form>

            {data.photos.length > 0 && (
              <div className="pt-3 border-t border-pink-100 space-y-2">
                {data.photos.map((p) => (
                  <div
                    key={p.id}
                    className="rounded-2xl bg-[#fff7fa] border border-pink-100 px-3.5 py-2.5 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-[#3b1d2e] truncate">{p.caption}</div>
                      <div className="text-xs font-semibold text-[#7c5268] tabular-nums">
                        Gắn thẻ {p.taggedStudentIds.length} bé · {p.createdAt.slice(0, 10)}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const res = onDeletePhoto(p.id);
                        setFeedback({
                          type: res.ok ? 'ok' : 'err',
                          text: res.message || (res.ok ? 'Đã xóa ảnh.' : 'Không xóa được.'),
                        });
                      }}
                      aria-label={`Xóa ảnh ${p.caption}`}
                      title="Xóa ảnh này"
                      className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-full text-rose-600 hover:bg-rose-100 shrink-0 transition-colors"
                    >
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ==================== TAB 5: QUẢN TRỊ (PASSWORD, RESET DỮ LIỆU & PHÂN QUYỀN OWNER) ==================== */}
      {activeTab === 'passwords' && (
        <div className="space-y-4">
          <div
            role="tablist"
            aria-label="Chức năng quản trị lớp học"
            className="flex flex-wrap sm:inline-flex w-full sm:w-auto rounded-2xl sm:rounded-full bg-white border border-pink-200 p-1 shadow-[0_6px_18px_rgba(219,39,119,0.06)] gap-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={adminSubTab === 'passwords'}
              onClick={() => {
                setAdminSubTab('passwords');
                setFeedback(null);
              }}
              className={`flex-1 sm:flex-none min-h-[42px] rounded-xl sm:rounded-full px-3.5 py-2 text-xs sm:text-sm font-bold transition-colors whitespace-nowrap ${
                adminSubTab === 'passwords'
                  ? 'bg-pink-600 text-white shadow-xs'
                  : 'text-[#7c5268] hover:bg-pink-50 hover:text-pink-700'
              }`}
            >
              🔑 Password & HS ({data.students.length})
            </button>
            <button
              type="button"
              role="tab"
              data-testid="admin-subtab-sheets"
              aria-selected={adminSubTab === 'sheets'}
              onClick={() => {
                setAdminSubTab('sheets');
                setFeedback(null);
              }}
              className={`flex-1 sm:flex-none min-h-[42px] rounded-xl sm:rounded-full px-3.5 py-2 text-xs sm:text-sm font-bold transition-colors whitespace-nowrap ${
                adminSubTab === 'sheets'
                  ? 'bg-emerald-600 text-white shadow-xs'
                  : 'text-[#7c5268] hover:bg-emerald-50 hover:text-emerald-800'
              }`}
            >
              📤 Tạo hàng loạt &amp; Google Sheet
              {pendingSheetAccounts.length > 0 ? ` (${pendingSheetAccounts.length})` : ''}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={adminSubTab === 'classes'}
              onClick={() => {
                setAdminSubTab('classes');
                setFeedback(null);
              }}
              className={`flex-1 sm:flex-none min-h-[42px] rounded-xl sm:rounded-full px-3.5 py-2 text-xs sm:text-sm font-bold transition-colors whitespace-nowrap ${
                adminSubTab === 'classes'
                  ? 'bg-[#1c314e] text-white shadow-xs'
                  : 'text-[#7c5268] hover:bg-slate-100 hover:text-[#1c314e]'
              }`}
            >
              🏫 Lớp học ({data.classes.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={adminSubTab === 'reset'}
              onClick={() => {
                setAdminSubTab('reset');
                setFeedback(null);
              }}
              className={`flex-1 sm:flex-none min-h-[42px] rounded-xl sm:rounded-full px-3.5 py-2 text-xs sm:text-sm font-bold transition-colors whitespace-nowrap ${
                adminSubTab === 'reset'
                  ? 'bg-rose-600 text-white shadow-xs'
                  : 'text-[#7c5268] hover:bg-rose-50 hover:text-rose-700'
              }`}
            >
              🧹 Reset &amp; Xóa
            </button>
            <button
              type="button"
              role="tab"
              data-testid="admin-subtab-roles"
              aria-selected={adminSubTab === 'roles'}
              onClick={() => {
                setAdminSubTab('roles');
                setFeedback(null);
              }}
              className={`flex-1 sm:flex-none min-h-[42px] rounded-xl sm:rounded-full px-3.5 py-2 text-xs sm:text-sm font-bold transition-colors whitespace-nowrap ${
                adminSubTab === 'roles'
                  ? 'bg-amber-600 text-white shadow-xs'
                  : 'text-[#7c5268] hover:bg-amber-50 hover:text-amber-800'
              }`}
            >
              👑 Phân quyền ({data.admins.length})
            </button>
          </div>

          {pendingSheetAccounts.length > 0 && adminSubTab !== 'sheets' && (
            <div className="rounded-2xl bg-emerald-50 border border-emerald-200 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs font-bold text-emerald-950">
              <span>
                Đang có <strong>{pendingSheetAccounts.length} tài khoản &amp; mật khẩu mới</strong> chờ ghi về Google Sheet “Tài khoản sổ liên lạc điện tử”.
              </span>
              <button
                type="button"
                onClick={() => setAdminSubTab('sheets')}
                className="rounded-full bg-emerald-600 hover:bg-emerald-700 px-3.5 py-1.5 text-xs font-bold text-white whitespace-nowrap self-start sm:self-center"
              >
                Mở đồng bộ Google Sheet →
              </button>
            </div>
          )}

          {adminSubTab === 'sheets' && (
            <div className="space-y-5">
              <GoogleSheetsSyncPanel
                pendingAccounts={pendingSheetAccounts}
                onClearPendingAccounts={onClearPendingSheetAccounts}
                onFeedback={setFeedback}
                linkedSheet={linkedSheet}
                onLinkedSheetChange={handleLinkedSheetChange}
              />
              <BulkAccountUploadPanel
                classId={data.teacher.classId}
                isOwner={isOwner}
                onBulkCreateAccounts={onBulkCreateAccounts}
                onFeedback={setFeedback}
              />
            </div>
          )}

          {adminSubTab === 'passwords' && (
            <section className="rounded-3xl bg-white border border-pink-200 p-5 sm:p-6 shadow-[0_8px_24px_rgba(219,39,119,0.06)] space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-lg font-bold text-[#9d174d]">🔑 Quản lý Học sinh & Password · Lớp {data.teacher.classId}</h2>
                  <p className="text-xs font-semibold text-[#7c5268] mt-0.5">
                    Thêm học sinh trực tiếp hoặc đặt lại Password từng bé. Password mới chỉ hiện duy nhất 1 lần.
                  </p>
                </div>
                <button
                  type="button"
                  disabled={data.students.length === 0}
                  onClick={() => setShowBulkConfirm(true)}
                  className="inline-flex items-center justify-center gap-1.5 rounded-full bg-rose-100 hover:bg-rose-200 disabled:opacity-50 disabled:cursor-not-allowed px-4 py-2.5 text-xs font-bold text-rose-800 min-h-[42px] whitespace-nowrap shrink-0"
                >
                  <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                  Tạo mới cho cả lớp
                </button>
              </div>

              {/* Form thêm học sinh mới trực tiếp vào lớp hiện tại */}
              <form
                onSubmit={handleAddStudentSubmit}
                className="rounded-2xl bg-[#fff7fa] border border-pink-200 p-4 flex flex-col sm:flex-row items-stretch sm:items-end gap-3"
              >
                <div className="flex-1 min-w-0">
                  <label
                    htmlFor="add-student-fullname"
                    className="block text-xs font-bold text-[#7c5268] mb-1"
                  >
                    Thêm học sinh mới vào lớp {data.teacher.classId}
                  </label>
                  <input
                    id="add-student-fullname"
                    data-testid="add-student-name-input"
                    type="text"
                    required
                    value={newStudentName}
                    onChange={(e) => setNewStudentName(e.target.value)}
                    placeholder="Họ và tên (có thể kèm biệt danh, VD: Trần Gia Huy (Lucas))"
                    className="w-full min-h-[42px] rounded-full border-2 border-pink-200 bg-white px-4 py-1.5 text-xs sm:text-sm font-semibold text-[#3b1d2e] focus:border-pink-500 focus:outline-none"
                  />
                </div>
                <div className="sm:w-44">
                  <label
                    htmlFor="add-student-pin"
                    className="block text-xs font-bold text-[#7c5268] mb-1"
                  >
                    Password (tùy chọn)
                  </label>
                  <input
                    id="add-student-pin"
                    data-testid="add-student-pin-input"
                    type="text"
                    inputMode="numeric"
                    value={newStudentPin}
                    onChange={(e) => setNewStudentPin(e.target.value)}
                    placeholder="Trống = tự tạo 6 số"
                    className="w-full min-h-[42px] rounded-full border-2 border-pink-200 bg-white px-3.5 py-1.5 text-xs font-bold tabular-nums text-[#3b1d2e] focus:border-pink-500 focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  data-testid="add-student-submit-btn"
                  className="inline-flex items-center justify-center gap-1.5 rounded-full bg-pink-600 hover:bg-pink-700 px-5 py-2 text-xs font-bold text-white min-h-[42px] whitespace-nowrap shrink-0 transition-colors"
                >
                  <UserPlus className="w-4 h-4" aria-hidden="true" />
                  Thêm học sinh
                </button>
              </form>

              {data.students.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-pink-200 bg-[#fffafd] p-6 text-center space-y-3">
                  <p className="text-sm font-bold text-[#3b1d2e]">
                    Chưa có học sinh nào trong lớp {data.teacher.classId}
                  </p>
                  <p className="text-xs font-medium text-[#7c5268] max-w-md mx-auto">
                    Cô có thể thêm từng học sinh ngay ở khung phía trên, hoặc sang mục <strong>Nhập điểm</strong> để tải lên file Excel điểm tự động tạo danh sách cả lớp.
                  </p>
                  <button
                    type="button"
                    onClick={() => setActiveTab('grades')}
                    className="inline-flex items-center justify-center rounded-full bg-pink-600 hover:bg-pink-700 px-5 py-2.5 text-xs font-bold text-white min-h-[42px]"
                  >
                    Sang mục Nhập điểm tạo lớp mới
                  </button>
                </div>
              ) : (
                <div className="divide-y divide-pink-100">
                  {data.students.map((s) => (
                    <div
                      key={s.studentId}
                      className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="text-sm font-bold text-[#3b1d2e] flex items-center gap-2">
                          <span>{s.fullName}</span>
                          {s.isLocked && (
                            <span className="inline-flex items-center gap-1 text-xs font-bold text-rose-700">
                              <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                              Đang tạm khóa
                            </span>
                          )}
                        </div>
                        <div className="text-xs font-medium text-[#7c5268] font-mono">
                          {s.studentId}
                          {s.failedAttempts > 0 ? ` · Sai ${s.failedAttempts}/5 lần` : ''}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <label htmlFor={`pin-input-${s.studentId}`} className="sr-only">
                          Password mới cho {s.fullName}
                        </label>
                        <input
                          id={`pin-input-${s.studentId}`}
                          type="text"
                          inputMode="numeric"
                          value={customPins[s.studentId] || ''}
                          onChange={(e) =>
                            setCustomPins((prev) => ({ ...prev, [s.studentId]: e.target.value }))
                          }
                          placeholder="Trống = tự tạo 6 số"
                          className="w-44 min-h-[42px] rounded-full border-2 border-pink-200 bg-[#fffafd] px-3.5 py-1.5 text-xs font-bold tabular-nums focus:border-pink-500 focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={() => handleResetSinglePin(s.studentId)}
                          className="min-h-[42px] rounded-full bg-pink-600 hover:bg-pink-700 px-4 py-1.5 text-xs font-bold text-white whitespace-nowrap"
                        >
                          Đặt lại
                        </button>
                        {isOwner && (
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmDeleteStudent({
                                studentId: s.studentId,
                                fullName: s.fullName,
                              })
                            }
                            aria-label={`Xóa học sinh ${s.fullName}`}
                            title="Xóa học sinh này khỏi lớp"
                            className="min-h-[42px] min-w-[42px] rounded-full bg-rose-50 hover:bg-rose-100 text-rose-700 flex items-center justify-center shrink-0 transition-colors"
                          >
                            <Trash2 className="w-4 h-4" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}

          {adminSubTab === 'classes' && (
            <TeacherClassesPanel
              data={data}
              onCreateClass={onCreateClass}
              onSwitchClass={onSwitchClass}
              onFeedback={setFeedback}
            />
          )}

          {adminSubTab === 'reset' && (
            <TeacherDataResetPanel
              data={data}
              onResetSection={handleResetSectionAction}
              onResetAll={handleResetAllAction}
              onNavigateTab={handleJumpFromReset}
            />
          )}

          {adminSubTab === 'roles' && (
            <TeacherAdminRolesPanel
              data={data}
              onAddStudent={onAddStudent}
              onCreateAdminAccount={onCreateAdminAccount}
              onUpdateAdminRole={onUpdateAdminRole}
              onDeleteAdminAccount={onDeleteAdminAccount}
              onOpenSelfPasswordModal={() => setShowSelfPasswordModal(true)}
              onFeedback={setFeedback}
            />
          )}
        </div>
      )}

      {/* Modal xác nhận tạo mới Password cả lớp */}
      {showBulkConfirm && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="bulk-reset-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#3b1d2e]/65 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md rounded-3xl bg-white border-2 border-pink-200 p-6 shadow-2xl">
            <h3 id="bulk-reset-title" className="text-lg font-bold text-rose-800">
              Xác nhận tạo mới Password cả lớp
            </h3>
            <p className="mt-2 text-sm font-medium text-[#5c364b] leading-relaxed">
              Thao tác này sẽ thay đổi Password của toàn bộ <strong>{data.students.length} học sinh</strong> lớp {data.teacher.classId}. Các Password cũ sẽ hết hiệu lực ngay.
            </p>
            <div className="mt-4">
              <label htmlFor="bulk-confirm-input" className="block text-xs font-bold text-[#7c5268] mb-1.5">
                Gõ <strong>XAC NHAN</strong> để tiếp tục:
              </label>
              <input
                id="bulk-confirm-input"
                type="text"
                value={bulkConfirmInput}
                onChange={(e) => setBulkConfirmInput(e.target.value)}
                placeholder="XAC NHAN"
                className="w-full min-h-[44px] rounded-2xl border-2 border-pink-200 px-4 py-2 text-sm font-bold uppercase focus:border-pink-500 focus:outline-none"
              />
            </div>
            <div className="mt-5 flex gap-2.5">
              <button
                type="button"
                onClick={handleConfirmBulkReset}
                className="flex-1 min-h-[44px] rounded-full bg-rose-600 hover:bg-rose-700 px-4 py-2 text-sm font-bold text-white"
              >
                Tạo mới ngay
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowBulkConfirm(false);
                  setBulkConfirmInput('');
                }}
                className="min-h-[44px] rounded-full bg-pink-100 hover:bg-pink-200 px-5 py-2 text-sm font-bold text-pink-800"
              >
                Hủy
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal hiển thị Password 1 LẦN DUY NHẤT */}
      {oneTimeModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="onetime-pin-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#3b1d2e]/65 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md rounded-3xl bg-white border-2 border-pink-200 p-6 shadow-2xl max-h-[85vh] overflow-y-auto">
            <h3 id="onetime-pin-title" className="text-lg font-bold text-[#9d174d]">
              🔑 Password mới (chỉ hiện 1 lần)
            </h3>
            <p className="mt-1.5 text-xs font-semibold text-rose-800 leading-relaxed">
              Vì lý do bảo mật, hệ thống chỉ lưu bản mã hóa và không thể xem lại sau khi đóng. Cô hãy sao chép gửi ngay cho phụ huynh nhé!
            </p>
            <div className="mt-4 divide-y divide-pink-100 border-y border-pink-100">
              {oneTimeModal.map((row) => (
                <div key={row.fullName} className="py-2.5 flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-[#3b1d2e]">{row.fullName}</span>
                  <span className="font-mono text-base font-bold text-pink-700 tabular-nums">
                    {row.oneTimePin}
                  </span>
                </div>
              ))}
            </div>
            <div className="mt-5 flex flex-col sm:flex-row gap-2.5">
              <button
                type="button"
                onClick={copyAllPins}
                className="flex-1 min-h-[44px] rounded-full bg-pink-100 hover:bg-pink-200 px-4 py-2 text-sm font-bold text-pink-800 inline-flex items-center justify-center gap-1.5"
              >
                <Copy className="w-4 h-4" aria-hidden="true" />
                {copiedOneTime ? 'Đã sao chép!' : 'Sao chép danh sách'}
              </button>
              <button
                type="button"
                onClick={() => setOneTimeModal(null)}
                className="flex-1 min-h-[44px] rounded-full bg-pink-600 hover:bg-pink-700 px-4 py-2 text-sm font-bold text-white"
              >
                Đã lưu · Đóng
              </button>
            </div>
            {pendingSheetAccounts.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setOneTimeModal(null);
                  openGoogleSheetsPanel();
                }}
                className="mt-2.5 w-full min-h-[42px] rounded-full bg-emerald-600 hover:bg-emerald-700 px-4 py-2 text-xs sm:text-sm font-bold text-white inline-flex items-center justify-center gap-1.5"
              >
                <FileSpreadsheet className="w-4 h-4" aria-hidden="true" />
                Ghi {pendingSheetAccounts.length} tài khoản về Google Sheet ngay →
              </button>
            )}
          </div>
        </div>
      )}

      {/* Modal xác nhận Reset trực tiếp trong từng mục (Điểm / Nhận xét / Nhiệm vụ / Ảnh) */}
      {inlineResetConfirm && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="inline-reset-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#3b1d2e]/65 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md rounded-3xl bg-white border-2 border-rose-200 p-6 shadow-2xl space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-2xl bg-rose-100 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5 text-rose-700" aria-hidden="true" />
              </div>
              <div>
                <h3 id="inline-reset-modal-title" className="text-lg font-bold text-rose-900">
                  {inlineResetConfirm.title}
                </h3>
                <p className="mt-1 text-sm font-medium text-[#5c364b] leading-relaxed">
                  {inlineResetConfirm.detail}
                </p>
              </div>
            </div>
            <div className="flex gap-2.5">
              <button
                type="button"
                onClick={() => {
                  handleResetSectionAction(inlineResetConfirm.section);
                  setInlineResetConfirm(null);
                }}
                className="flex-1 min-h-[44px] rounded-full bg-rose-600 hover:bg-rose-700 px-4 py-2 text-sm font-bold text-white"
              >
                Xóa ngay ({inlineResetConfirm.count})
              </button>
              <button
                type="button"
                onClick={() => setInlineResetConfirm(null)}
                className="min-h-[44px] rounded-full bg-pink-100 hover:bg-pink-200 px-5 py-2 text-sm font-bold text-pink-800"
              >
                Hủy
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal xác nhận xóa 1 học sinh khỏi lớp (Owner) */}
      {confirmDeleteStudent && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-student-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#3b1d2e]/65 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md rounded-3xl bg-white border-2 border-rose-200 p-6 shadow-2xl space-y-4">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-2xl bg-rose-100 flex items-center justify-center shrink-0">
                <AlertTriangle className="w-5 h-5 text-rose-700" aria-hidden="true" />
              </div>
              <div>
                <h3 id="delete-student-modal-title" className="text-lg font-bold text-rose-900">
                  Xác nhận xóa học sinh
                </h3>
                <p className="mt-1 text-sm font-medium text-[#5c364b] leading-relaxed">
                  Xóa học sinh <strong>{confirmDeleteStudent.fullName}</strong> ({confirmDeleteStudent.studentId}) cùng toàn bộ bảng điểm và nhận xét riêng của bé khỏi lớp {data.teacher.classId}?
                </p>
              </div>
            </div>
            <div className="flex gap-2.5">
              <button
                type="button"
                onClick={() => {
                  const res = onDeleteStudent(confirmDeleteStudent.studentId);
                  setFeedback({
                    type: res.ok ? 'ok' : 'err',
                    text: res.message || (res.ok ? 'Đã xóa học sinh.' : 'Không xóa được học sinh.'),
                  });
                  setConfirmDeleteStudent(null);
                }}
                className="flex-1 min-h-[44px] rounded-full bg-rose-600 hover:bg-rose-700 px-4 py-2 text-sm font-bold text-white"
              >
                Xóa học sinh
              </button>
              <button
                type="button"
                onClick={() => setConfirmDeleteStudent(null)}
                className="min-h-[44px] rounded-full bg-pink-100 hover:bg-pink-200 px-5 py-2 text-sm font-bold text-pink-800"
              >
                Hủy
              </button>
            </div>
          </div>
        </div>
      )}

      {showSelfPasswordModal && (
        <TeacherSelfPasswordModal
          username={data.teacher.username}
          displayName={data.teacher.displayName}
          adminRole={data.teacher.adminRole}
          onChangePassword={onChangeMyPassword}
          onClose={() => setShowSelfPasswordModal(false)}
        />
      )}

      {/* Thanh điều hướng dưới màn hình dạng viên thuốc */}
      <nav
        aria-label="Điều hướng quản lý giáo viên"
        className="fixed bottom-3 left-1/2 -translate-x-1/2 z-40 w-[calc(100%-20px)] max-w-lg rounded-full bg-white/95 backdrop-blur-md border-2 border-pink-200 p-1.5 shadow-[0_12px_32px_rgba(219,39,119,0.18)] flex items-center justify-around gap-0.5"
      >
        {navItems.map((item) => {
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                setActiveTab(item.id);
                setFeedback(null);
              }}
              aria-current={active ? 'page' : undefined}
              className={`flex-1 min-h-[48px] rounded-full px-1.5 py-1 flex flex-col items-center justify-center gap-0.5 text-[10px] sm:text-[11px] font-bold transition-colors whitespace-nowrap ${
                active
                  ? 'bg-pink-100 text-pink-700'
                  : 'text-[#7c5268] hover:text-pink-700'
              }`}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
};
