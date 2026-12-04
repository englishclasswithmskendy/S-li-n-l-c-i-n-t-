import { useCallback, useEffect, useMemo, useState } from 'react';
import { ParsedBulkAccountRow } from './core/accountBulkParser';
import { CalendarDocScope, PresetCalendarMilestone } from './core/calendarLibrary';
import { ActivityCategory, APP_TITLE, NoteColor } from './core/config';
import {
  ADMIN_ROLE_LABELS,
  AdminRole,
  ContactBookEngine,
  createSeededDemoEngine,
  PersistedTeacherCredential,
  ResetAllMode,
  ResetSectionKey,
} from './core/contactBookEngine';
import { AccountSheetExportRow } from './core/googleWorkspace';
import {
  buildSampleRosterWorkbookBuffer,
  GradeWorkbookPreview,
  triggerBlobDownload,
  XLSX_MIME_TYPE,
} from './core/gradeParser';
import {
  StudyPlanDay,
  StudyPlanIllustration,
  StudyPlanSourceType,
} from './core/studyPlanParser';
import { DeliverablesStudio } from './components/DeliverablesStudio';
import { LoginView } from './components/LoginView';
import { ParentPortal } from './components/ParentPortal';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';
import { TeacherFirstPasswordModal } from './components/TeacherFirstPasswordModal';
import { TeacherPortal } from './components/TeacherPortal';

type TopSection = 'app' | 'code' | 'guide';

interface AuthState {
  token: string;
  role: 'PARENT' | 'TEACHER';
  mustChangePassword: boolean;
  displayName: string;
}

const TEACHER_CRED_HASHES_STORAGE_KEY = 'msphung_teacher_cred_hashes_v1';

function loadPersistedTeacherHashes(): PersistedTeacherCredential[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(TEACHER_CRED_HASHES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as PersistedTeacherCredential[]) : [];
  } catch {
    return [];
  }
}

function savePersistedTeacherHashes(records: PersistedTeacherCredential[]) {
  if (typeof window === 'undefined') return;
  try {
    // Chỉ lưu bản băm kèm muối (passwordHash + salt), tuyệt đối không lưu mật khẩu rõ
    window.localStorage.setItem(TEACHER_CRED_HASHES_STORAGE_KEY, JSON.stringify(records));
  } catch {
    // ignore quota errors
  }
}

export default function App() {
  const [engine] = useState<ContactBookEngine>(() =>
    createSeededDemoEngine({
      autoGenerateOwnerPassword: true,
      persistedTeachers: loadPersistedTeacherHashes(),
    })
  );
  const [revision, setRevision] = useState(0);
  const [section, setSection] = useState<TopSection>('app');
  const [auth, setAuth] = useState<AuthState | null>(null);
  const [previewStudentId, setPreviewStudentId] = useState<string | null>(null);
  // Hàng đợi tài khoản & mật khẩu mới CHỈ giữ trong RAM (không lưu localStorage) để đẩy về Google Sheet
  const [pendingSheetAccounts, setPendingSheetAccounts] = useState<AccountSheetExportRow[]>([]);

  const bump = useCallback(() => setRevision((r) => r + 1), []);

  const persistTeacherHashes = useCallback(() => {
    savePersistedTeacherHashes(engine.exportPersistedTeacherCredentials());
  }, [engine]);

  const enqueueSheetAccounts = useCallback((rows: AccountSheetExportRow[]) => {
    if (!rows.length) return;
    setPendingSheetAccounts((prev) => [...rows, ...prev]);
  }, []);

  const handleLoginParent = useCallback(
    (classId: string, studentName: string, pin: string) => {
      const res = engine.loginParent(classId, studentName, pin);
      if (!res.ok) return { ok: false, message: res.message };
      setPreviewStudentId(null);
      setAuth({
        token: res.token,
        role: 'PARENT',
        mustChangePassword: false,
        displayName: res.user.fullName,
      });
      bump();
      return { ok: true };
    },
    [engine, bump]
  );

  const handleLoginTeacher = useCallback(
    (classId: string, username: string, password: string) => {
      const res = engine.loginTeacher(classId, username, password);
      if (!res.ok) return { ok: false, message: res.message };
      setPreviewStudentId(null);
      setAuth({
        token: res.token,
        role: 'TEACHER',
        mustChangePassword: res.mustChangePassword,
        displayName: res.user.displayName,
      });
      bump();
      return { ok: true };
    },
    [engine, bump]
  );

  const handleSetupInitialOwnerPassword = useCallback(
    (classId: string, newPassword: string) => {
      const res = engine.setupInitialOwnerPassword(classId, newPassword);
      if (!res.ok) return { ok: false, message: res.message };
      persistTeacherHashes();
      setPreviewStudentId(null);
      setAuth({
        token: res.token,
        role: 'TEACHER',
        mustChangePassword: false,
        displayName: res.user.displayName,
      });
      bump();
      return { ok: true };
    },
    [engine, persistTeacherHashes, bump]
  );

  const handleLogout = useCallback(() => {
    if (auth?.token) {
      engine.logoutSession(auth.token);
    }
    setPreviewStudentId(null);
    setPendingSheetAccounts([]);
    setAuth(null);
    bump();
  }, [auth, engine, bump]);

  const handleChangeTeacherPassword = useCallback(
    (currentPwd: string, newPwd: string) => {
      if (!auth) return { ok: false, message: 'Chưa đăng nhập.' };
      const res = engine.changeTeacherPassword(auth.token, currentPwd, newPwd);
      if (res.ok) {
        persistTeacherHashes();
        setAuth((prev) => (prev ? { ...prev, mustChangePassword: false } : null));
        bump();
      }
      return res;
    },
    [auth, engine, persistTeacherHashes, bump]
  );

  const parentData = useMemo(() => {
    if (!auth || auth.role !== 'PARENT') return null;
    try {
      return engine.getParentDashboard(auth.token);
    } catch {
      return null;
    }
  }, [auth, engine, revision]);

  const teacherData = useMemo(() => {
    if (!auth || auth.role !== 'TEACHER' || auth.mustChangePassword) return null;
    try {
      return engine.getTeacherBootstrap(auth.token);
    } catch {
      return null;
    }
  }, [auth, engine, revision]);

  const previewStudentData = useMemo(() => {
    if (!auth || auth.role !== 'TEACHER' || auth.mustChangePassword || !previewStudentId) {
      return null;
    }
    try {
      return engine.getStudentDashboardForTeacher(auth.token, previewStudentId);
    } catch {
      return null;
    }
  }, [auth, engine, previewStudentId, revision]);

  const availableClasses = useMemo(
    () => engine.listAvailableClassIds(),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [engine, revision]
  );

  // Chỉ tài khoản Owner (đã hoàn tất đổi mật khẩu lần đầu) mới được xem mã nguồn Apps Script
  const isOwnerLoggedIn = Boolean(
    auth &&
      auth.role === 'TEACHER' &&
      !auth.mustChangePassword &&
      teacherData?.teacher.adminRole === 'OWNER'
  );

  useEffect(() => {
    if (section === 'code' && !isOwnerLoggedIn) {
      setSection('app');
    }
  }, [section, isOwnerLoggedIn]);

  const resolvePhotoUrl = useCallback(
    (photoId: string) => {
      if (!auth) return null;
      const res = engine.getPhotoData(auth.token, photoId);
      return res.ok ? res.dataUrl : null;
    },
    [auth, engine]
  );

  const resolveCalendarDocUrl = useCallback(
    (docId: string) => {
      if (!auth) return null;
      const res = engine.getCalendarDocData(auth.token, docId);
      return res.ok ? res.dataUrl : null;
    },
    [auth, engine]
  );

  const handleSaveGrades = useCallback(
    (term: string, preview: GradeWorkbookPreview) => {
      if (!auth) return { ok: false, message: 'Phiên đăng nhập đã hết hạn.' };
      const res = engine.saveGradesBatch(auth.token, {
        term,
        records: preview.validRecords,
      });
      if (res.ok) {
        if (res.createdStudents && res.createdStudents.length > 0) {
          const nowIso = new Date().toISOString();
          const cls = teacherData?.teacher.classId || '5I3';
          enqueueSheetAccounts(
            res.createdStudents.map((st) => ({
              createdAt: nowIso,
              classId: cls,
              roleLabel: 'Học sinh',
              fullName: st.fullName,
              loginId: st.studentId,
              password: st.oneTimePin,
              status: 'Tạo từ file điểm',
              createdBy: auth.displayName,
            }))
          );
        }
        bump();
      }
      return {
        ok: res.ok,
        message: res.message,
        createdStudents: res.ok ? res.createdStudents : undefined,
      };
    },
    [auth, engine, teacherData, enqueueSheetAccounts, bump]
  );

  const handleAddComment = useCallback(
    (payload: { content: string; targetType: 'ALL' | 'SELECTED'; studentIds: string[] }) => {
      if (!auth) return { ok: false, message: 'Phiên đăng nhập đã hết hạn.' };
      const res = engine.addComment(auth.token, payload);
      if (res.ok) bump();
      return res;
    },
    [auth, engine, bump]
  );

  const handleAddCommentsBatch = useCallback(
    (items: Array<{ studentId: string; content: string; commentDate?: string }>) => {
      if (!auth) return { ok: false, message: 'Phiên đăng nhập đã hết hạn.' };
      const res = engine.addCommentsBatch(auth.token, items);
      if (res.ok) bump();
      return res;
    },
    [auth, engine, bump]
  );

  const handleCreateTask = useCallback(
    (payload: { title: string; description: string; dueDate: string; noteColor: NoteColor }) => {
      if (!auth) return { ok: false, message: 'Phiên đăng nhập đã hết hạn.' };
      const res = engine.createTask(auth.token, payload);
      if (res.ok) bump();
      return res;
    },
    [auth, engine, bump]
  );

  const handleDeleteTask = useCallback(
    (taskId: string) => {
      if (!auth) return;
      engine.deleteTask(auth.token, taskId);
      bump();
    },
    [auth, engine, bump]
  );

  const handleCreateActivity = useCallback(
    (payload: {
      title: string;
      eventDate: string;
      timeLabel: string;
      category: ActivityCategory;
      location: string;
      note: string;
      isDeadline: boolean;
    }) => {
      if (!auth) return { ok: false, message: 'Phiên đăng nhập đã hết hạn.' };
      const res = engine.createActivity(auth.token, payload);
      if (res.ok) bump();
      return res;
    },
    [auth, engine, bump]
  );

  const handleDeleteActivity = useCallback(
    (activityId: string) => {
      if (!auth) return;
      engine.deleteActivity(auth.token, activityId);
      bump();
    },
    [auth, engine, bump]
  );

  const handleUploadCalendarDoc = useCallback(
    (payload: {
      scope: CalendarDocScope;
      title: string;
      academicYear: string;
      note: string;
      fileName: string;
      mimeType: string;
      dataUrl: string;
      fileSizeBytes?: number;
    }) => {
      if (!auth) return { ok: false, message: 'Phiên đăng nhập đã hết hạn.' };
      const res = engine.uploadCalendarDocument(auth.token, payload);
      if (res.ok) bump();
      return res;
    },
    [auth, engine, bump]
  );

  const handleDeleteCalendarDoc = useCallback(
    (docId: string) => {
      if (!auth) return { ok: false, message: 'Phiên đăng nhập đã hết hạn.' };
      const res = engine.deleteCalendarDocument(auth.token, docId);
      if (res.ok) bump();
      return res;
    },
    [auth, engine, bump]
  );

  const handleImportPresetMilestones = useCallback(
    (items: PresetCalendarMilestone[]) => {
      if (!auth) return { ok: false, message: 'Phiên đăng nhập đã hết hạn.' };
      const res = engine.addActivitiesBatch(auth.token, items);
      if (res.ok) bump();
      return res;
    },
    [auth, engine, bump]
  );

  const handleSaveStudyPlan = useCallback(
    (payload: {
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
    }) => {
      if (!auth) return { ok: false, message: 'Phiên đăng nhập đã hết hạn.' };
      const res = engine.saveWeeklyStudyPlan(auth.token, payload);
      if (res.ok) bump();
      return res;
    },
    [auth, engine, bump]
  );

  const handleUpdateStudyPlanDayEnrichment = useCallback(
    (payload: {
      planId: string;
      dayOfWeek: 2 | 3 | 4 | 5 | 6;
      teacherNote: string;
      illustrations: StudyPlanIllustration[];
    }) => {
      if (!auth) return { ok: false, message: 'Phiên đăng nhập đã hết hạn.' };
      const res = engine.updateStudyPlanDayEnrichment(auth.token, payload);
      if (res.ok) bump();
      return res;
    },
    [auth, engine, bump]
  );

  const handleDeleteStudyPlan = useCallback(
    (planId: string) => {
      if (!auth) return { ok: false, message: 'Phiên đăng nhập đã hết hạn.' };
      const res = engine.deleteWeeklyStudyPlan(auth.token, planId);
      if (res.ok) bump();
      return res;
    },
    [auth, engine, bump]
  );

  const handleUploadPhotos = useCallback(
    (payload: {
      caption: string;
      taggedStudentIds: string[];
      images: Array<{ name: string; base64: string }>;
    }) => {
      if (!auth) return { ok: false, message: 'Phiên đăng nhập đã hết hạn.' };
      const res = engine.uploadPhotosBatch(auth.token, payload);
      if (res.ok) bump();
      return res;
    },
    [auth, engine, bump]
  );

  const handleResetStudentPin = useCallback(
    (studentId: string, customPin: string) => {
      if (!auth) return { ok: false, message: 'Phiên đăng nhập đã hết hạn.' };
      const res = engine.resetStudentPassword(auth.token, studentId, customPin);
      if (res.ok) {
        if (res.oneTimePin) {
          enqueueSheetAccounts([
            {
              createdAt: new Date().toISOString(),
              classId: teacherData?.teacher.classId || '5I3',
              roleLabel: 'Học sinh',
              fullName: res.fullName || studentId,
              loginId: studentId,
              password: res.oneTimePin,
              status: 'Đặt lại mật khẩu',
              createdBy: auth.displayName,
            },
          ]);
        }
        bump();
      }
      return res;
    },
    [auth, engine, teacherData, enqueueSheetAccounts, bump]
  );

  const handleBulkResetPins = useCallback(
    (confirmPhrase: string) => {
      if (!auth) return { ok: false, message: 'Phiên đăng nhập đã hết hạn.' };
      const res = engine.bulkResetClassPasswords(auth.token, confirmPhrase);
      if (res.ok) {
        if (res.results && res.results.length > 0) {
          const nowIso = new Date().toISOString();
          const cls = teacherData?.teacher.classId || '5I3';
          enqueueSheetAccounts(
            res.results.map((r) => ({
              createdAt: nowIso,
              classId: cls,
              roleLabel: 'Học sinh',
              fullName: r.fullName,
              loginId: r.studentId,
              password: r.oneTimePin,
              status: 'Cấp lại mật khẩu cả lớp',
              createdBy: auth.displayName,
            }))
          );
        }
        bump();
      }
      return res;
    },
    [auth, engine, teacherData, enqueueSheetAccounts, bump]
  );

  const handleSetSchoolYearStart = useCallback(
    (startDateIso: string) => {
      if (!auth) return { ok: false, message: 'Phiên đăng nhập đã hết hạn.' };
      const res = engine.setSchoolYearStart(auth.token, startDateIso);
      if (res.ok) bump();
      return res;
    },
    [auth, engine, bump]
  );

  const handleResetClassSection = useCallback(
    (sectionKey: ResetSectionKey) => {
      if (!auth) return { ok: false, section: sectionKey, deletedCount: 0, message: 'Phiên đăng nhập đã hết hạn.' };
      try {
        const res = engine.resetClassSection(auth.token, sectionKey);
        if (res.ok) {
          if (sectionKey === 'students') {
            setPreviewStudentId(null);
          }
          bump();
        }
        return res;
      } catch (err) {
        return {
          ok: false,
          section: sectionKey,
          deletedCount: 0,
          message: err instanceof Error ? err.message : 'Không có quyền thực hiện thao tác này.',
        };
      }
    },
    [auth, engine, bump]
  );

  const handleResetAllClassData = useCallback(
    (payload: { mode: ResetAllMode; password: string }) => {
      if (!auth) return { ok: false, message: 'Phiên đăng nhập đã hết hạn.' };
      try {
        const res = engine.resetAllClassData(auth.token, payload);
        if (res.ok) {
          if (payload.mode === 'all') {
            setPreviewStudentId(null);
          }
          bump();
        }
        return res;
      } catch (err) {
        return {
          ok: false,
          message: err instanceof Error ? err.message : 'Không có quyền thực hiện thao tác này.',
        };
      }
    },
    [auth, engine, bump]
  );

  const handleCreateClass = useCallback(
    (payload: {
      classId: string;
      className?: string;
      schoolYearStart?: string;
      copySchoolCalendar?: boolean;
      switchToNewClass?: boolean;
    }) => {
      if (!auth) return { ok: false, message: 'Phiên đăng nhập đã hết hạn.' };
      try {
        const res = engine.createClass(auth.token, payload);
        if (res.ok) {
          persistTeacherHashes();
          setPreviewStudentId(null);
          bump();
        }
        return res;
      } catch (err) {
        return {
          ok: false,
          message: err instanceof Error ? err.message : 'Chỉ tài khoản Owner mới được tạo lớp học mới.',
        };
      }
    },
    [auth, engine, persistTeacherHashes, bump]
  );

  const handleSwitchClass = useCallback(
    (targetClassId: string) => {
      if (!auth) return { ok: false, message: 'Phiên đăng nhập đã hết hạn.' };
      const res = engine.switchTeacherClass(auth.token, targetClassId);
      if (res.ok) {
        setPreviewStudentId(null);
        bump();
      }
      return res;
    },
    [auth, engine, bump]
  );

  const handleAddStudent = useCallback(
    (payload: { fullName: string; customPin?: string }) => {
      if (!auth) return { ok: false, message: 'Phiên đăng nhập đã hết hạn.' };
      const res = engine.addStudent(auth.token, payload);
      if (res.ok) {
        enqueueSheetAccounts([
          {
            createdAt: new Date().toISOString(),
            classId: teacherData?.teacher.classId || '5I3',
            roleLabel: 'Học sinh',
            fullName: res.fullName,
            loginId: res.studentId,
            password: res.oneTimePin,
            status: 'Tạo mới',
            createdBy: auth.displayName,
          },
        ]);
        bump();
      }
      return res;
    },
    [auth, engine, teacherData, enqueueSheetAccounts, bump]
  );

  const handleMarkNotificationRead = useCallback(
    (notificationId: string) => {
      if (!auth || auth.role !== 'PARENT') return;
      const res = engine.markNotificationRead(auth.token, notificationId);
      if (res.ok) bump();
    },
    [auth, engine, bump]
  );

  const handleMarkAllNotificationsRead = useCallback(() => {
    if (!auth || auth.role !== 'PARENT') return;
    const res = engine.markAllNotificationsRead(auth.token);
    if (res.ok) bump();
  }, [auth, engine, bump]);

  const handleDeleteComment = useCallback(
    (commentId: string) => {
      if (!auth) return { ok: false, message: 'Phiên đăng nhập đã hết hạn.' };
      const res = engine.deleteComment(auth.token, commentId);
      if (res.ok) bump();
      return res;
    },
    [auth, engine, bump]
  );

  const handleDeleteGradeRecord = useCallback(
    (recordKey: string) => {
      if (!auth) return { ok: false, message: 'Phiên đăng nhập đã hết hạn.' };
      const res = engine.deleteGradeRecord(auth.token, recordKey);
      if (res.ok) bump();
      return res;
    },
    [auth, engine, bump]
  );

  const handleDeletePhoto = useCallback(
    (photoId: string) => {
      if (!auth) return { ok: false, message: 'Phiên đăng nhập đã hết hạn.' };
      const res = engine.deletePhoto(auth.token, photoId);
      if (res.ok) bump();
      return res;
    },
    [auth, engine, bump]
  );

  const handleDeleteStudyPlanLesson = useCallback(
    (payload: { planId: string; dayOfWeek: 2 | 3 | 4 | 5 | 6; lessonId: string }) => {
      if (!auth) return { ok: false, message: 'Phiên đăng nhập đã hết hạn.' };
      const res = engine.deleteStudyPlanLesson(auth.token, payload);
      if (res.ok) bump();
      return res;
    },
    [auth, engine, bump]
  );

  const handleDeleteStudent = useCallback(
    (studentId: string) => {
      if (!auth) return { ok: false, message: 'Phiên đăng nhập đã hết hạn.' };
      try {
        const res = engine.deleteStudent(auth.token, studentId);
        if (res.ok) {
          setPreviewStudentId((prev) => (prev === studentId ? null : prev));
          bump();
        }
        return res;
      } catch (err) {
        return {
          ok: false,
          message: err instanceof Error ? err.message : 'Chỉ tài khoản Owner mới được xóa học sinh.',
        };
      }
    },
    [auth, engine, bump]
  );

  const handleCreateAdminAccount = useCallback(
    (payload: {
      username: string;
      displayName: string;
      adminRole: AdminRole;
      tempPassword?: string;
    }) => {
      if (!auth) return { ok: false, message: 'Phiên đăng nhập đã hết hạn.' };
      try {
        const res = engine.createAdminAccount(auth.token, payload);
        if (res.ok) {
          persistTeacherHashes();
          enqueueSheetAccounts([
            {
              createdAt: res.account.updatedAt,
              classId: res.account.classId,
              roleLabel: ADMIN_ROLE_LABELS[res.account.adminRole],
              fullName: res.account.displayName,
              loginId: res.account.username,
              password: res.oneTimePassword,
              status: 'Tạo mới',
              createdBy: auth.displayName,
            },
          ]);
          bump();
        }
        return res;
      } catch (err) {
        return {
          ok: false,
          message: err instanceof Error ? err.message : 'Chỉ tài khoản Owner mới được tạo tài khoản quản trị.',
        };
      }
    },
    [auth, engine, persistTeacherHashes, enqueueSheetAccounts, bump]
  );

  const handleUpdateAdminRole = useCallback(
    (payload: { username: string; adminRole: AdminRole }) => {
      if (!auth) return { ok: false, message: 'Phiên đăng nhập đã hết hạn.' };
      try {
        const res = engine.updateAdminRole(auth.token, payload);
        if (res.ok) {
          persistTeacherHashes();
          bump();
        }
        return res;
      } catch (err) {
        return {
          ok: false,
          message: err instanceof Error ? err.message : 'Chỉ tài khoản Owner mới được phân quyền tài khoản.',
        };
      }
    },
    [auth, engine, persistTeacherHashes, bump]
  );

  const handleDeleteAdminAccount = useCallback(
    (username: string) => {
      if (!auth) return { ok: false, message: 'Phiên đăng nhập đã hết hạn.' };
      try {
        const res = engine.deleteAdminAccount(auth.token, username);
        if (res.ok) {
          persistTeacherHashes();
          bump();
        }
        return res;
      } catch (err) {
        return {
          ok: false,
          message: err instanceof Error ? err.message : 'Chỉ tài khoản Owner mới được xóa tài khoản quản trị.',
        };
      }
    },
    [auth, engine, persistTeacherHashes, bump]
  );

  const handleBulkCreateAccounts = useCallback(
    (rows: ParsedBulkAccountRow[]) => {
      if (!auth) {
        return {
          ok: false,
          createdAccounts: [],
          skippedCount: 0,
          errors: ['Phiên đăng nhập đã hết hạn.'],
          message: 'Phiên đăng nhập đã hết hạn.',
        };
      }
      const res = engine.bulkCreateAccounts(auth.token, rows);
      if (res.createdAccounts.length > 0) {
        persistTeacherHashes();
        enqueueSheetAccounts(
          res.createdAccounts.map((acc) => ({
            createdAt: acc.createdAt,
            classId: acc.classId,
            roleLabel: acc.roleLabel,
            fullName: acc.fullName,
            loginId: acc.loginId,
            password: acc.password,
            status: 'Tạo đồng loạt',
            createdBy: acc.createdBy,
          }))
        );
        bump();
      }
      return res;
    },
    [auth, engine, persistTeacherHashes, enqueueSheetAccounts, bump]
  );

  return (
    <div className="min-h-screen flex flex-col">
      <OfflineIndicator />

      {/* Top Bar Contract: 3 vùng gọn gàng, một hàng, <= 56px trên mobile */}
      <header className="sticky top-0 z-30 h-14 bg-white/90 backdrop-blur-md border-b border-pink-200/80">
        <div className="mx-auto max-w-6xl h-full px-4 flex items-center justify-between gap-4">
          {/* Zone 1: Brand wordmark 1 dòng */}
          <button
            type="button"
            onClick={() => setSection('app')}
            className="text-base font-bold text-[#9d174d] tracking-tight whitespace-nowrap shrink-0"
          >
            {APP_TITLE}
          </button>

          {/* Zone 2: Clean single-line navigation links */}
          <nav aria-label="Điều hướng chính" className="flex items-center gap-4 sm:gap-6 text-xs sm:text-sm font-bold">
            <button
              type="button"
              onClick={() => setSection('app')}
              className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
                section === 'app'
                  ? 'border-pink-600 text-pink-700'
                  : 'border-transparent text-[#7c5268] hover:text-pink-700'
              }`}
            >
              Sổ liên lạc
            </button>
            {isOwnerLoggedIn && (
              <button
                type="button"
                data-testid="nav-apps-script-btn"
                onClick={() => setSection('code')}
                className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
                  section === 'code'
                    ? 'border-pink-600 text-pink-700'
                    : 'border-transparent text-[#7c5268] hover:text-pink-700'
                }`}
              >
                Mã Apps Script
              </button>
            )}
            <button
              type="button"
              onClick={() => setSection('guide')}
              className={`hidden sm:inline-block whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
                section === 'guide'
                  ? 'border-pink-600 text-pink-700'
                  : 'border-transparent text-[#7c5268] hover:text-pink-700'
              }`}
            >
              Hướng dẫn
            </button>
          </nav>

          {/* Zone 3: Single primary action (PWA install or Excel download) */}
          <div className="flex items-center shrink-0">
            <PWAInstallButton compact />
            <button
              type="button"
              onClick={() => {
                const classCode = teacherData?.teacher.classId || '5I3';
                const buf = buildSampleRosterWorkbookBuffer(classCode);
                triggerBlobDownload(new Uint8Array(buf), `DanhSach_${classCode}.xlsx`, XLSX_MIME_TYPE);
              }}
              className="hidden md:inline-flex items-center rounded-full bg-pink-600 hover:bg-pink-700 px-3.5 py-2 text-xs font-bold text-white transition-colors whitespace-nowrap shrink-0 ml-2"
            >
              Tải Excel mẫu
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {section === 'app' && !auth && (
          <LoginView
            availableClasses={availableClasses}
            initialOwnerPassword={engine.getInitialOwnerPassword()}
            onLoginParent={handleLoginParent}
            onLoginTeacher={handleLoginTeacher}
            onSetupInitialOwnerPassword={handleSetupInitialOwnerPassword}
          />
        )}

        {section === 'app' && auth && auth.role === 'PARENT' && parentData && (
          <ParentPortal
            data={parentData}
            resolvePhotoUrl={resolvePhotoUrl}
            resolveCalendarDocUrl={resolveCalendarDocUrl}
            onMarkNotificationRead={handleMarkNotificationRead}
            onMarkAllNotificationsRead={handleMarkAllNotificationsRead}
            onLogout={handleLogout}
          />
        )}

        {section === 'app' && auth && auth.role === 'TEACHER' && auth.mustChangePassword && (
          <TeacherFirstPasswordModal
            displayName={auth.displayName}
            onChangePassword={handleChangeTeacherPassword}
            onLogout={handleLogout}
          />
        )}

        {section === 'app' &&
          auth &&
          auth.role === 'TEACHER' &&
          !auth.mustChangePassword &&
          teacherData &&
          previewStudentId &&
          previewStudentData && (
            <ParentPortal
              data={previewStudentData}
              resolvePhotoUrl={resolvePhotoUrl}
              resolveCalendarDocUrl={resolveCalendarDocUrl}
              onLogout={() => setPreviewStudentId(null)}
              teacherPreview={{
                teacherDisplayName: teacherData.teacher.displayName,
                students: teacherData.students.map((s) => ({
                  studentId: s.studentId,
                  fullName: s.fullName,
                })),
                selectedStudentId: previewStudentId,
                onSelectStudent: (sid) => setPreviewStudentId(sid),
                onExitPreview: () => setPreviewStudentId(null),
              }}
            />
          )}

        {section === 'app' &&
          auth &&
          auth.role === 'TEACHER' &&
          !auth.mustChangePassword &&
          teacherData &&
          (!previewStudentId || !previewStudentData) && (
            <TeacherPortal
              data={teacherData}
              resolveCalendarDocUrl={resolveCalendarDocUrl}
              onPreviewStudent={(sid) => setPreviewStudentId(sid)}
              onSaveGrades={handleSaveGrades}
              onDeleteGradeRecord={handleDeleteGradeRecord}
              onAddComment={handleAddComment}
              onAddCommentsBatch={handleAddCommentsBatch}
              onDeleteComment={handleDeleteComment}
              onUploadCalendarDoc={handleUploadCalendarDoc}
              onDeleteCalendarDoc={handleDeleteCalendarDoc}
              onImportPresetMilestones={handleImportPresetMilestones}
              onSaveStudyPlan={handleSaveStudyPlan}
              onUpdateStudyPlanDayEnrichment={handleUpdateStudyPlanDayEnrichment}
              onDeleteStudyPlan={handleDeleteStudyPlan}
              onDeleteStudyPlanLesson={handleDeleteStudyPlanLesson}
              onCreateTask={handleCreateTask}
              onDeleteTask={handleDeleteTask}
              onCreateActivity={handleCreateActivity}
              onDeleteActivity={handleDeleteActivity}
              onUploadPhotos={handleUploadPhotos}
              onDeletePhoto={handleDeletePhoto}
              onResetStudentPin={handleResetStudentPin}
              onBulkResetPins={handleBulkResetPins}
              onAddStudent={handleAddStudent}
              onDeleteStudent={handleDeleteStudent}
              onCreateClass={handleCreateClass}
              onSwitchClass={handleSwitchClass}
              onCreateAdminAccount={handleCreateAdminAccount}
              onUpdateAdminRole={handleUpdateAdminRole}
              onDeleteAdminAccount={handleDeleteAdminAccount}
              onBulkCreateAccounts={handleBulkCreateAccounts}
              onChangeMyPassword={handleChangeTeacherPassword}
              pendingSheetAccounts={pendingSheetAccounts}
              onClearPendingSheetAccounts={() => setPendingSheetAccounts([])}
              onResetClassSection={handleResetClassSection}
              onResetAllClassData={handleResetAllClassData}
              onSetSchoolYearStart={handleSetSchoolYearStart}
              onLogout={handleLogout}
            />
          )}

        {(section === 'code' || section === 'guide') && (
          <DeliverablesStudio
            key={`${section}-${isOwnerLoggedIn ? 'owner' : 'public'}`}
            initialView={isOwnerLoggedIn ? section : 'guide'}
            canViewAppsScript={isOwnerLoggedIn}
          />
        )}
      </main>
    </div>
  );
}
