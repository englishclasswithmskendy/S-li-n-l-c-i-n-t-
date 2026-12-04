import { parseIsoLocalDate } from './academicCalendar';
import {
  CalendarDocScope,
  CalendarDocumentRecord,
  CalendarDocumentSummary,
  isSupportedCalendarFile,
  SAMPLE_SCHOOL_CALENDAR_PDF_PATH,
} from './calendarLibrary';
import {
  ActivityCategory,
  DEMO_PHOTO_ASSETS,
  LOCKOUT_MINUTES,
  MAX_FAILED_ATTEMPTS,
  NoteColor,
  SCORE_E_MEANING,
  SESSION_TTL_MS,
} from './config';
import { GradeTopics, resolveGradeTopics } from './gradeFeedback';
import { ParsedGradeRecord, ScoreValue } from './gradeParser';
import {
  generateRandomHex,
  generateStrongPin,
  hashPassword,
  normalizeKey,
  normalizeText,
  parseStudentName,
  validatePin,
  verifyPassword,
} from './security';
import {
  createSeededWeeklyStudyPlans,
  normalizeScannedStudyPlan,
  StudyPlanDay,
  StudyPlanIllustration,
  StudyPlanSourceType,
  WeeklyStudyPlanRecord,
} from './studyPlanParser';

import {
  BULK_ROLE_LABELS,
  BulkAccountRole,
  ParsedBulkAccountRow,
} from './accountBulkParser';

export interface StudentRecord {
  classId: string;
  studentId: string;
  fullName: string;
  nickname: string;
  normalizedFull: string;
  normalizedNoNick: string;
  normalizedNick: string;
  passwordHash: string;
  salt: string;
  failedAttempts: number;
  lockedUntil: string;
  updatedAt: string;
}

export type AdminRole = 'OWNER' | 'TEACHER_ADMIN' | 'TEACHER';

export const ADMIN_ROLE_LABELS: Record<AdminRole, string> = {
  OWNER: 'Owner',
  TEACHER_ADMIN: 'admin',
  TEACHER: 'Giáo viên',
};

export const OWNER_CANONICAL_USERNAME = 'ms phung';

export function normalizeTeacherUsername(raw: string): string {
  return String(raw ?? '').trim().replace(/\s+/g, ' ').toLowerCase();
}

export function isValidTeacherUsername(username: string): boolean {
  return /^[a-z0-9][a-z0-9._\-\s]{1,34}[a-z0-9]$/.test(username);
}

export function generateStrongTeacherPassword(prefix = 'MP'): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
  const hex = generateRandomHex(8);
  let out = prefix;
  for (let i = 0; i < 6; i++) {
    const byteVal = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
    out += alphabet[byteVal % alphabet.length];
  }
  return out;
}

export interface PersistedTeacherCredential {
  classId: string;
  username: string;
  displayName: string;
  adminRole: AdminRole;
  passwordHash: string;
  salt: string;
  mustChangePassword: boolean;
  updatedAt: string;
}

export interface CreatedAccountSummary {
  classId: string;
  role: BulkAccountRole | 'OWNER';
  roleLabel: string;
  fullName: string;
  loginId: string;
  password: string;
  createdAt: string;
  createdBy: string;
}

export interface TeacherRecord {
  classId: string;
  username: string;
  displayName: string;
  adminRole: AdminRole;
  passwordHash: string;
  salt: string;
  mustChangePassword: boolean;
  failedAttempts: number;
  lockedUntil: string;
  updatedAt: string;
}

export interface AdminAccountView {
  classId: string;
  username: string;
  displayName: string;
  adminRole: AdminRole;
  mustChangePassword: boolean;
  failedAttempts: number;
  isLocked: boolean;
  lockedUntil: string;
  updatedAt: string;
}

export interface GradeRecord {
  recordKey: string;
  classId: string;
  studentId: string;
  subject: string;
  teacherName: string;
  term: string;
  cw1: ScoreValue;
  cw2: ScoreValue;
  cw3: ScoreValue;
  cw4: ScoreValue;
  midTerm: ScoreValue;
  finalScore: ScoreValue;
  topics: GradeTopics;
  updatedAt: string;
}

export interface CommentRecord {
  id: string;
  classId: string;
  targetType: 'ALL' | 'SELECTED';
  studentIds: string[];
  content: string;
  authorName: string;
  createdAt: string;
}

export interface TaskRecord {
  id: string;
  classId: string;
  title: string;
  description: string;
  dueDate: string; // YYYY-MM-DD
  noteColor: NoteColor;
  authorName: string;
  createdAt: string;
}

export interface ActivityRecord {
  id: string;
  classId: string;
  title: string;
  eventDate: string; // YYYY-MM-DD
  timeLabel: string; // e.g. '08:00 – 10:30'
  category: ActivityCategory;
  location: string;
  note: string; // Ghi chú dặn dò phụ huynh
  isDeadline: boolean; // Đánh dấu là mốc deadline quan trọng
  authorName: string;
  createdAt: string;
}

export interface UpcomingDeadlineItem {
  id: string;
  source: 'task' | 'activity';
  title: string;
  dueDate: string; // YYYY-MM-DD
  timeLabel: string;
  note: string;
  authorName: string;
  daysLeft: number;
  countdownLabel: string;
  urgency: 'today' | 'urgent' | 'upcoming';
}

export interface PhotoRecord {
  id: string;
  classId: string;
  privateAssetUrl: string; // Mô phỏng tệp Drive riêng tư (chỉ trả qua getPhotoData sau khi xác thực quyền)
  caption: string;
  taggedStudentIds: string[];
  authorName: string;
  createdAt: string;
}

export interface SessionData {
  token: string;
  role: 'PARENT' | 'TEACHER';
  adminRole?: AdminRole;
  classId: string;
  studentId?: string;
  fullName?: string;
  nickname?: string;
  username?: string;
  displayName?: string;
  mustChangePassword: boolean;
  expiresAt: number;
}

export type ResetSectionKey =
  | 'grades'
  | 'studyPlans'
  | 'comments'
  | 'activities'
  | 'tasks'
  | 'deadlines'
  | 'calendarDocs'
  | 'photos'
  | 'students';

export type ResetAllMode = 'content_only' | 'all';

export interface ResetSectionResult {
  ok: boolean;
  section?: ResetSectionKey;
  deletedCount?: number;
  message: string;
}

export interface ResetAllDeletedSummary {
  grades: number;
  studyPlans: number;
  comments: number;
  activities: number;
  tasks: number;
  calendarDocs: number;
  photos: number;
  students: number;
  totalDeleted: number;
}

export interface ResetAllResult {
  ok: boolean;
  mode?: ResetAllMode;
  deletedSummary?: ResetAllDeletedSummary;
  message: string;
}

export type NotificationCategory =
  | 'grade'
  | 'comment'
  | 'studyPlan'
  | 'activity'
  | 'task'
  | 'calendarDoc'
  | 'photo';

export type ParentNotificationTargetTab = 'home' | 'studyPlan' | 'grades' | 'comments' | 'tasks';

export interface ParentNotificationItem {
  id: string;
  classId: string;
  studentId: string;
  category: NotificationCategory;
  title: string;
  body: string;
  targetTab: ParentNotificationTargetTab;
  createdAt: string;
  readAt: string;
  isRead: boolean;
}

export interface ClassSummary {
  classId: string;
  className: string;
  schoolYearStart: string;
  adminRole: AdminRole;
  studentCount: number;
  gradeCount: number;
  studyPlanCount: number;
  createdAt: string;
}

export interface ParentDashboardResponse {
  ok: true;
  student: {
    classId: string;
    studentId: string;
    fullName: string;
    nickname: string;
  };
  terms: string[];
  grades: Array<{
    subject: string;
    teacherName: string;
    term: string;
    cw1: ScoreValue;
    cw2: ScoreValue;
    cw3: ScoreValue;
    cw4: ScoreValue;
    midTerm: ScoreValue;
    finalScore: ScoreValue;
    topics: GradeTopics;
    updatedAt: string;
  }>;
  comments: Array<{
    id: string;
    isClassWide: boolean;
    content: string;
    authorName: string;
    createdAt: string;
  }>;
  tasks: TaskRecord[];
  activities: ActivityRecord[];
  calendarDocs: CalendarDocumentSummary[];
  studyPlans: WeeklyStudyPlanRecord[];
  photos: Array<{
    id: string;
    caption: string;
    authorName: string;
    createdAt: string;
  }>;
  notifications: ParentNotificationItem[];
  unreadNotificationCount: number;
  scoreEMeaning: string;
  schoolYearStart: string;
}

export interface TeacherStudentView {
  studentId: string;
  fullName: string;
  nickname: string;
  failedAttempts: number;
  isLocked: boolean;
  lockedUntil: string;
}

export interface TeacherBootstrapResponse {
  ok: true;
  teacher: {
    classId: string;
    className: string;
    username: string;
    displayName: string;
    adminRole: AdminRole;
  };
  classes: ClassSummary[];
  admins: AdminAccountView[];
  students: TeacherStudentView[];
  comments: CommentRecord[];
  tasks: TaskRecord[];
  activities: ActivityRecord[];
  calendarDocs: CalendarDocumentSummary[];
  studyPlans: WeeklyStudyPlanRecord[];
  photos: Array<{
    id: string;
    caption: string;
    taggedStudentIds: string[];
    authorName: string;
    createdAt: string;
  }>;
  grades: GradeRecord[];
  gradeCount: number;
  schoolYearStart: string;
}

export class ContactBookEngine {
  private students: StudentRecord[] = [];
  private teachers: TeacherRecord[] = [];
  private grades: GradeRecord[] = [];
  private comments: CommentRecord[] = [];
  private tasks: TaskRecord[] = [];
  private activities: ActivityRecord[] = [];
  private calendarDocs: CalendarDocumentRecord[] = [];
  private studyPlans: WeeklyStudyPlanRecord[] = [];
  private photos: PhotoRecord[] = [];
  private notifications: ParentNotificationItem[] = [];
  private classes: Map<
    string,
    { classId: string; className: string; createdAt: string; createdBy: string }
  > = new Map();
  private schoolYearStartByClass: Map<string, string> = new Map();
  private sessions: Map<string, SessionData> = new Map();
  private initialOwnerPassword: string | null = null;
  private nowFn: () => number;

  constructor(nowFn: () => number = () => Date.now()) {
    this.nowFn = nowFn;
  }

  public setInitialOwnerPasswordInternal(plainPassword: string | null) {
    this.initialOwnerPassword = plainPassword;
  }

  public getInitialOwnerPassword(): string | null {
    return this.initialOwnerPassword;
  }

  public exportPersistedTeacherCredentials(): PersistedTeacherCredential[] {
    return this.teachers.map((t) => ({
      classId: t.classId,
      username: t.username,
      displayName: t.displayName,
      adminRole: t.adminRole,
      passwordHash: t.passwordHash,
      salt: t.salt,
      mustChangePassword: t.mustChangePassword,
      updatedAt: t.updatedAt,
    }));
  }

  public importPersistedTeacherCredentials(records: PersistedTeacherCredential[]) {
    if (!Array.isArray(records)) return;
    for (const r of records) {
      if (!r || typeof r !== 'object') continue;
      const cid = String(r.classId || '').trim().toUpperCase();
      const uname = normalizeTeacherUsername(r.username || '');
      const hash = String(r.passwordHash || '').trim();
      const salt = String(r.salt || '').trim();
      if (!cid || !uname || !hash || !salt) continue;
      const role: AdminRole =
        r.adminRole === 'OWNER'
          ? 'OWNER'
          : r.adminRole === 'TEACHER'
          ? 'TEACHER'
          : 'TEACHER_ADMIN';
      this.ensureClassMeta(cid);
      const existing = this.teachers.find(
        (t) =>
          t.classId === cid &&
          (t.username === uname || t.username.replace(/\s+/g, '') === uname.replace(/\s+/g, ''))
      );
      if (existing) {
        existing.username = uname;
        existing.displayName = String(r.displayName || existing.displayName).trim() || existing.displayName;
        existing.adminRole = role;
        existing.passwordHash = hash;
        existing.salt = salt;
        existing.mustChangePassword = Boolean(r.mustChangePassword);
        existing.updatedAt = String(r.updatedAt || existing.updatedAt);
      } else {
        this.teachers.push({
          classId: cid,
          username: uname,
          displayName: String(r.displayName || uname).trim(),
          adminRole: role,
          passwordHash: hash,
          salt,
          mustChangePassword: Boolean(r.mustChangePassword),
          failedAttempts: 0,
          lockedUntil: '',
          updatedAt: String(r.updatedAt || new Date(this.nowFn()).toISOString()),
        });
      }
      if (role === 'OWNER' && !r.mustChangePassword) {
        this.initialOwnerPassword = null;
      }
    }
  }

  private ensureClassMeta(classId: string, className?: string, createdBy = 'system') {
    const cid = classId.trim().toUpperCase();
    if (!cid) return;
    const existing = this.classes.get(cid);
    if (!existing) {
      this.classes.set(cid, {
        classId: cid,
        className: (className || '').trim() || `Lớp ${cid}`,
        createdAt: new Date(this.nowFn()).toISOString(),
        createdBy,
      });
    } else if (className && className.trim()) {
      existing.className = className.trim();
    }
  }

  public listAvailableClassIds(): string[] {
    const set = new Set<string>();
    for (const cid of this.classes.keys()) set.add(cid);
    for (const t of this.teachers) set.add(t.classId);
    for (const s of this.students) set.add(s.classId);
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }

  public setSchoolYearStartInternal(classId: string, startDateIso: string) {
    const cid = classId.trim().toUpperCase();
    this.ensureClassMeta(cid);
    this.schoolYearStartByClass.set(cid, startDateIso.trim());
  }

  public getSchoolYearStartForClass(classId: string): string {
    return this.schoolYearStartByClass.get(classId.trim().toUpperCase()) || '2026-09-07';
  }

  public addStudentInternal(classId: string, studentId: string, fullName: string, plainPin: string) {
    const parsed = parseStudentName(fullName);
    const salt = generateRandomHex(12);
    const hash = hashPassword(plainPin, salt);
    const cid = classId.trim().toUpperCase();
    this.ensureClassMeta(cid);
    const sid = studentId.trim().toLowerCase();
    const existing = this.students.find((s) => s.classId === cid && s.studentId === sid);
    const rec: StudentRecord = {
      classId: cid,
      studentId: sid,
      fullName: fullName.trim(),
      nickname: parsed.nickname,
      normalizedFull: parsed.normalizedFull,
      normalizedNoNick: parsed.normalizedNoNick,
      normalizedNick: parsed.normalizedNick,
      passwordHash: hash,
      salt,
      failedAttempts: 0,
      lockedUntil: '',
      updatedAt: new Date(this.nowFn()).toISOString(),
    };
    if (existing) {
      Object.assign(existing, rec);
    } else {
      this.students.push(rec);
    }
  }

  public addTeacherInternal(
    classId: string,
    username: string,
    displayName: string,
    plainPassword: string,
    mustChangePassword = true,
    adminRole: AdminRole = 'OWNER'
  ) {
    const cid = classId.trim().toUpperCase();
    const normalized = normalizeTeacherUsername(username);
    this.ensureClassMeta(cid);
    const salt = generateRandomHex(12);
    const hash = hashPassword(plainPassword, salt);
    const existing = this.teachers.find((t) => t.classId === cid && t.username === normalized);
    const rec: TeacherRecord = {
      classId: cid,
      username: normalized,
      displayName: displayName.trim(),
      adminRole,
      passwordHash: hash,
      salt,
      mustChangePassword,
      failedAttempts: 0,
      lockedUntil: '',
      updatedAt: new Date(this.nowFn()).toISOString(),
    };
    if (existing) {
      Object.assign(existing, rec);
    } else {
      this.teachers.push(rec);
    }
  }

  public seedGradeInternal(
    classId: string,
    studentId: string,
    subject: string,
    teacherName: string,
    term: string,
    scores: [ScoreValue, ScoreValue, ScoreValue, ScoreValue, ScoreValue, ScoreValue]
  ) {
    const cid = classId.trim().toUpperCase();
    const sid = studentId.trim().toLowerCase();
    const recordKey = [cid, sid, normalizeKey(subject), normalizeKey(term)].join('|');
    const rec: GradeRecord = {
      recordKey,
      classId: cid,
      studentId: sid,
      subject,
      teacherName,
      term,
      cw1: scores[0],
      cw2: scores[1],
      cw3: scores[2],
      cw4: scores[3],
      midTerm: scores[4],
      finalScore: scores[5],
      topics: resolveGradeTopics(subject),
      updatedAt: new Date(this.nowFn()).toISOString(),
    };
    const idx = this.grades.findIndex((g) => g.recordKey === recordKey);
    if (idx >= 0) {
      this.grades[idx] = rec;
    } else {
      this.grades.push(rec);
    }
  }

  public seedCommentInternal(record: CommentRecord) {
    this.comments.push(record);
  }

  public seedTaskInternal(record: TaskRecord) {
    this.tasks.push(record);
  }

  public seedActivityInternal(record: ActivityRecord) {
    this.activities.push(record);
  }

  public seedCalendarDocInternal(record: CalendarDocumentRecord) {
    this.calendarDocs.unshift(record);
  }

  public seedStudyPlanInternal(record: WeeklyStudyPlanRecord) {
    this.studyPlans.push(record);
  }

  public seedPhotoInternal(record: PhotoRecord) {
    this.photos.push(record);
  }

  public seedNotificationInternal(record: ParentNotificationItem) {
    this.notifications.unshift(record);
  }

  private pushNotificationsForClass(
    classId: string,
    targetStudentIds: string[] | 'ALL',
    payload: {
      category: NotificationCategory;
      title: string;
      body: string;
      targetTab: ParentNotificationTargetTab;
    }
  ) {
    const cid = classId.trim().toUpperCase();
    const recipients =
      targetStudentIds === 'ALL'
        ? this.students.filter((s) => s.classId === cid).map((s) => s.studentId)
        : Array.from(
            new Set(
              targetStudentIds
                .map((id) => String(id || '').trim().toLowerCase())
                .filter((sid) => this.students.some((s) => s.classId === cid && s.studentId === sid))
            )
          );
    const nowIso = new Date(this.nowFn()).toISOString();
    for (const sid of recipients) {
      this.notifications.unshift({
        id: `NTF_${generateRandomHex(4)}`,
        classId: cid,
        studentId: sid,
        category: payload.category,
        title: payload.title,
        body: payload.body,
        targetTab: payload.targetTab,
        createdAt: nowIso,
        readAt: '',
        isRead: false,
      });
    }
  }

  private createSession(data: Omit<SessionData, 'token' | 'expiresAt'>): string {
    const token = generateRandomHex(24);
    this.sessions.set(token, {
      ...data,
      token,
      expiresAt: this.nowFn() + SESSION_TTL_MS,
    });
    return token;
  }

  private requireSession(
    token: string,
    requiredRole: 'PARENT' | 'TEACHER' | null,
    allowMustChangePassword = false
  ): SessionData {
    if (!token) {
      throw new Error('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại nhé.');
    }
    const sess = this.sessions.get(token);
    if (!sess || sess.expiresAt <= this.nowFn()) {
      this.sessions.delete(token);
      throw new Error('Phiên đăng nhập đã hết hạn (quá 6 giờ). Vui lòng đăng nhập lại nhé.');
    }
    if (requiredRole && sess.role !== requiredRole) {
      throw new Error('Bạn không có quyền truy cập chức năng này.');
    }
    if (sess.role === 'TEACHER' && sess.mustChangePassword && !allowMustChangePassword) {
      throw new Error('Cô cần đổi mật khẩu lần đầu trước khi sử dụng các chức năng khác.');
    }
    return sess;
  }

  public loginParent(classIdInput: string, studentNameInput: string, pinInput: string) {
    const classId = String(classIdInput ?? '').trim().toUpperCase();
    const nameQuery = normalizeText(studentNameInput);
    const pin = String(pinInput ?? '').trim();

    if (!classId || !nameQuery || !pin) {
      return {
        ok: false as const,
        code: 'VALIDATION' as const,
        message: 'Phụ huynh vui lòng nhập đủ Lớp, Tên của bé và Password nhé.',
      };
    }

    const candidates = this.students.filter(
      (s) =>
        s.classId === classId &&
        (nameQuery === s.normalizedFull ||
          nameQuery === s.normalizedNoNick ||
          (s.normalizedNick !== '' && nameQuery === s.normalizedNick))
    );

    if (candidates.length === 0) {
      return {
        ok: false as const,
        code: 'INVALID_CREDENTIALS' as const,
        message: 'Chưa tìm thấy thông tin bé phù hợp trong lớp này. Phụ huynh kiểm tra lại Lớp và Tên của bé giúp cô nhé.',
      };
    }

    const nowMs = this.nowFn();
    const unlocked: StudentRecord[] = [];
    const locked: Array<{ student: StudentRecord; remainingMin: number }> = [];

    for (const c of candidates) {
      const lockMs = c.lockedUntil ? new Date(c.lockedUntil).getTime() : 0;
      if (lockMs && lockMs > nowMs) {
        locked.push({ student: c, remainingMin: Math.ceil((lockMs - nowMs) / 60000) });
      } else {
        unlocked.push(c);
      }
    }

    if (unlocked.length === 0 && locked.length > 0) {
      return {
        ok: false as const,
        code: 'LOCKED' as const,
        message: `Tài khoản của bé đang tạm khóa do nhập sai nhiều lần. Phụ huynh thử lại sau ${locked[0].remainingMin} phút hoặc nhắn cô đặt lại Password nhé.`,
      };
    }

    const matched = unlocked.filter((c) => verifyPassword(pin, c.salt, c.passwordHash));

    if (matched.length === 1) {
      const student = matched[0];
      student.failedAttempts = 0;
      student.lockedUntil = '';
      const token = this.createSession({
        role: 'PARENT',
        classId: student.classId,
        studentId: student.studentId,
        fullName: student.fullName,
        nickname: student.nickname,
        mustChangePassword: false,
      });
      return {
        ok: true as const,
        token,
        role: 'PARENT' as const,
        user: {
          classId: student.classId,
          studentId: student.studentId,
          fullName: student.fullName,
          nickname: student.nickname,
        },
      };
    }

    if (matched.length > 1) {
      return {
        ok: false as const,
        code: 'AMBIGUOUS_NAME' as const,
        message: 'Trong lớp có hai bé trùng biệt danh và Password. Phụ huynh vui lòng gõ đầy đủ Họ và tên của bé để đăng nhập chính xác nhé!',
      };
    }

    if (unlocked.length === 1) {
      const target = unlocked[0];
      target.failedAttempts += 1;
      if (target.failedAttempts >= MAX_FAILED_ATTEMPTS) {
        target.lockedUntil = new Date(nowMs + LOCKOUT_MINUTES * 60000).toISOString();
        return {
          ok: false as const,
          code: 'LOCKED' as const,
          message: `Phụ huynh đã nhập sai ${MAX_FAILED_ATTEMPTS} lần. Tài khoản của bé tạm khóa trong ${LOCKOUT_MINUTES} phút để bảo vệ thông tin. Nhắn cô để mở khóa ngay nhé.`,
        };
      }
      const left = MAX_FAILED_ATTEMPTS - target.failedAttempts;
      return {
        ok: false as const,
        code: 'INVALID_CREDENTIALS' as const,
        message: `Password chưa đúng. Phụ huynh còn ${left} lần thử trước khi tài khoản tạm khóa 15 phút.`,
      };
    }

    for (const c of unlocked) {
      c.failedAttempts += 1;
      if (c.failedAttempts >= MAX_FAILED_ATTEMPTS) {
        c.lockedUntil = new Date(nowMs + LOCKOUT_MINUTES * 60000).toISOString();
      }
    }

    return {
      ok: false as const,
      code: 'INVALID_CREDENTIALS' as const,
      message: 'Password chưa khớp với bé nào có biệt danh này. Phụ huynh kiểm tra lại Password hoặc gõ đầy đủ họ tên của bé nhé.',
    };
  }

  public loginTeacher(classIdInput: string, usernameInput: string, passwordInput: string) {
    const classId = String(classIdInput ?? '').trim().toUpperCase();
    const username = normalizeTeacherUsername(usernameInput);
    const spaceless = username.replace(/\s+/g, '');
    const password = String(passwordInput ?? '');

    if (!classId || !username || !password) {
      return {
        ok: false as const,
        code: 'VALIDATION' as const,
        message: 'Cô vui lòng nhập đủ Lớp, Tên đăng nhập và Mật khẩu nhé.',
      };
    }

    const teacher = this.teachers.find(
      (t) =>
        t.classId === classId &&
        (t.username === username || t.username.replace(/\s+/g, '') === spaceless)
    );
    if (!teacher) {
      return {
        ok: false as const,
        code: 'INVALID_CREDENTIALS' as const,
        message: 'Không tìm thấy tài khoản giáo viên cho lớp này.',
      };
    }

    const nowMs = this.nowFn();
    const lockMs = teacher.lockedUntil ? new Date(teacher.lockedUntil).getTime() : 0;
    if (lockMs && lockMs > nowMs) {
      return {
        ok: false as const,
        code: 'LOCKED' as const,
        message: `Tài khoản giáo viên tạm khóa do nhập sai nhiều lần. Vui lòng thử lại sau ${Math.ceil((lockMs - nowMs) / 60000)} phút.`,
      };
    }

    if (verifyPassword(password, teacher.salt, teacher.passwordHash)) {
      teacher.failedAttempts = 0;
      teacher.lockedUntil = '';
      const token = this.createSession({
        role: 'TEACHER',
        adminRole: teacher.adminRole,
        classId: teacher.classId,
        username: teacher.username,
        displayName: teacher.displayName,
        mustChangePassword: teacher.mustChangePassword,
      });
      return {
        ok: true as const,
        token,
        role: 'TEACHER' as const,
        adminRole: teacher.adminRole,
        mustChangePassword: teacher.mustChangePassword,
        user: {
          classId: teacher.classId,
          username: teacher.username,
          displayName: teacher.displayName,
          adminRole: teacher.adminRole,
        },
      };
    }

    teacher.failedAttempts += 1;
    if (teacher.failedAttempts >= MAX_FAILED_ATTEMPTS) {
      teacher.lockedUntil = new Date(nowMs + LOCKOUT_MINUTES * 60000).toISOString();
      return {
        ok: false as const,
        code: 'LOCKED' as const,
        message: `Đã nhập sai ${MAX_FAILED_ATTEMPTS} lần. Tài khoản giáo viên tạm khóa ${LOCKOUT_MINUTES} phút.`,
      };
    }

    return {
      ok: false as const,
      code: 'INVALID_CREDENTIALS' as const,
      message: `Mật khẩu giáo viên chưa đúng (còn ${MAX_FAILED_ATTEMPTS - teacher.failedAttempts} lần thử).`,
    };
  }

  /**
   * Thiết lập mật khẩu tự tạo lần đầu cho tài khoản Owner ("ms phung").
   * Chỉ khả dụng khi Owner chưa từng thiết lập/lưu mật khẩu riêng (initialOwnerPassword !== null).
   */
  public setupInitialOwnerPassword(classIdInput: string, newPasswordInput: string) {
    if (this.initialOwnerPassword === null) {
      return {
        ok: false as const,
        message:
          'Mật khẩu tài khoản Owner đã được thiết lập và lưu trữ. Vui lòng đăng nhập và dùng nút Đổi mật khẩu bên trong cổng quản trị.',
      };
    }
    const next = String(newPasswordInput ?? '').trim();
    if (next.length < 6) {
      return {
        ok: false as const,
        message: 'Mật khẩu tự tạo cần có ít nhất 6 ký tự.',
      };
    }
    const classId = String(classIdInput ?? '5I3').trim().toUpperCase() || '5I3';
    const owner =
      this.teachers.find(
        (t) =>
          t.classId === classId &&
          t.adminRole === 'OWNER' &&
          (t.username === OWNER_CANONICAL_USERNAME || t.username.replace(/\s+/g, '') === 'msphung')
      ) ||
      this.teachers.find((t) => t.adminRole === 'OWNER');

    if (!owner) {
      return { ok: false as const, message: 'Không tìm thấy tài khoản Owner để thiết lập mật khẩu.' };
    }

    const newSalt = generateRandomHex(12);
    const newHash = hashPassword(next, newSalt);
    const nowIso = new Date(this.nowFn()).toISOString();
    for (const t of this.teachers) {
      if (t.username === owner.username) {
        t.salt = newSalt;
        t.passwordHash = newHash;
        t.mustChangePassword = false;
        t.failedAttempts = 0;
        t.lockedUntil = '';
        t.updatedAt = nowIso;
      }
    }
    this.initialOwnerPassword = null;

    const token = this.createSession({
      role: 'TEACHER',
      adminRole: owner.adminRole,
      classId: owner.classId,
      username: owner.username,
      displayName: owner.displayName,
      mustChangePassword: false,
    });

    return {
      ok: true as const,
      token,
      role: 'TEACHER' as const,
      adminRole: owner.adminRole,
      mustChangePassword: false,
      user: {
        classId: owner.classId,
        username: owner.username,
        displayName: owner.displayName,
        adminRole: owner.adminRole,
      },
      message: `Đã tự tạo & lưu mật khẩu cho Owner "${owner.username}" thành công!`,
    };
  }

  public changeTeacherPassword(token: string, currentPassword: string, newPassword: string) {
    const sess = this.requireSession(token, 'TEACHER', true);
    const next = String(newPassword ?? '').trim();
    if (next.length < 6) {
      return { ok: false as const, message: 'Mật khẩu mới cần có ít nhất 6 ký tự.' };
    }
    if (next === currentPassword) {
      return { ok: false as const, message: 'Mật khẩu mới cần khác mật khẩu hiện tại.' };
    }
    const teacher = this.teachers.find(
      (t) => t.classId === sess.classId && t.username === sess.username
    );
    if (!teacher || !verifyPassword(currentPassword, teacher.salt, teacher.passwordHash)) {
      return { ok: false as const, message: 'Mật khẩu hiện tại chưa chính xác.' };
    }

    const newSalt = generateRandomHex(12);
    const newHash = hashPassword(next, newSalt);
    const nowIso = new Date(this.nowFn()).toISOString();
    // Đồng bộ mật khẩu mới cho toàn bộ các lớp mà giáo viên/admin/owner này đang phụ trách
    for (const t of this.teachers) {
      if (t.username === teacher.username) {
        t.salt = newSalt;
        t.passwordHash = newHash;
        t.mustChangePassword = false;
        t.updatedAt = nowIso;
      }
    }
    sess.mustChangePassword = false;
    if (teacher.adminRole === 'OWNER') {
      this.initialOwnerPassword = null;
    }

    return {
      ok: true as const,
      message: `Đổi mật khẩu thành công và đã lưu an toàn cho tài khoản "${teacher.username}"!`,
    };
  }

  public logoutSession(token: string) {
    this.sessions.delete(token);
    return { ok: true as const };
  }

  // ==================== API PHỤ HUYNH (LUÔN LẤY STUDENT TỪ SESSION) ====================

  private buildStudentDashboard(
    classId: string,
    student: { studentId: string; fullName: string; nickname: string }
  ): ParentDashboardResponse {
    const studentId = student.studentId;

    const grades = this.grades
      .filter((g) => g.classId === classId && g.studentId === studentId)
      .map((g) => ({
        subject: g.subject,
        teacherName: g.teacherName,
        term: g.term,
        cw1: g.cw1,
        cw2: g.cw2,
        cw3: g.cw3,
        cw4: g.cw4,
        midTerm: g.midTerm,
        finalScore: g.finalScore,
        topics: g.topics || resolveGradeTopics(g.subject),
        updatedAt: g.updatedAt,
      }));

    const terms = Array.from(new Set(grades.map((g) => g.term))).sort().reverse();

    const comments = this.comments
      .filter(
        (c) =>
          c.classId === classId &&
          (c.targetType === 'ALL' || c.studentIds.includes(studentId))
      )
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((c) => ({
        id: c.id,
        isClassWide: c.targetType === 'ALL',
        content: c.content,
        authorName: c.authorName,
        createdAt: c.createdAt,
      }));

    const tasks = this.tasks
      .filter((t) => t.classId === classId)
      .sort((a, b) => a.dueDate.localeCompare(b.dueDate));

    const activities = this.activities
      .filter((a) => a.classId === classId)
      .sort((a, b) => a.eventDate.localeCompare(b.eventDate));

    const photos = this.photos
      .filter((p) => p.classId === classId && p.taggedStudentIds.includes(studentId))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((p) => ({
        id: p.id,
        caption: p.caption,
        authorName: p.authorName,
        createdAt: p.createdAt,
      }));

    const calendarDocs: CalendarDocumentSummary[] = this.calendarDocs
      .filter((d) => d.classId === classId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((d) => ({
        id: d.id,
        scope: d.scope,
        title: d.title,
        academicYear: d.academicYear,
        note: d.note,
        fileName: d.fileName,
        mimeType: d.mimeType,
        fileSizeBytes: d.fileSizeBytes,
        authorName: d.authorName,
        createdAt: d.createdAt,
      }));

    const studyPlans = this.studyPlans
      .filter((p) => p.classId === classId)
      .sort(
        (a, b) =>
          b.termNumber - a.termNumber ||
          b.weekNumber - a.weekNumber ||
          b.updatedAt.localeCompare(a.updatedAt)
      );

    const notifications = this.notifications
      .filter((n) => n.classId === classId && n.studentId === studentId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map((n) => ({ ...n }));
    const unreadNotificationCount = notifications.filter((n) => !n.isRead).length;

    return {
      ok: true,
      student: {
        classId,
        studentId,
        fullName: student.fullName,
        nickname: student.nickname || '',
      },
      terms,
      grades,
      comments,
      tasks,
      activities,
      calendarDocs,
      studyPlans,
      photos,
      notifications,
      unreadNotificationCount,
      scoreEMeaning: SCORE_E_MEANING,
      schoolYearStart: this.getSchoolYearStartForClass(classId),
    };
  }

  public getParentDashboard(token: string): ParentDashboardResponse {
    const sess = this.requireSession(token, 'PARENT');
    return this.buildStudentDashboard(sess.classId, {
      studentId: sess.studentId!,
      fullName: sess.fullName!,
      nickname: sess.nickname || '',
    });
  }

  public markNotificationRead(token: string, notificationId: string) {
    const sess = this.requireSession(token, 'PARENT');
    const target = this.notifications.find(
      (n) =>
        n.id === notificationId &&
        n.classId === sess.classId &&
        n.studentId === sess.studentId
    );
    if (!target) {
      return { ok: false as const, message: 'Không tìm thấy thông báo cần cập nhật.' };
    }
    if (!target.isRead) {
      target.isRead = true;
      target.readAt = new Date(this.nowFn()).toISOString();
    }
    return { ok: true as const, notification: { ...target } };
  }

  public markAllNotificationsRead(token: string) {
    const sess = this.requireSession(token, 'PARENT');
    const nowIso = new Date(this.nowFn()).toISOString();
    let updatedCount = 0;
    for (const n of this.notifications) {
      if (n.classId === sess.classId && n.studentId === sess.studentId && !n.isRead) {
        n.isRead = true;
        n.readAt = nowIso;
        updatedCount++;
      }
    }
    return { ok: true as const, updatedCount };
  }

  /**
   * Giáo viên xem trực tiếp đúng giao diện sổ liên lạc đang hiển thị trên tài khoản của bất kỳ học sinh nào trong lớp.
   * Bắt buộc kiểm tra quyền TEACHER và cùng ClassId.
   */
  public getStudentDashboardForTeacher(
    token: string,
    studentIdInput: string
  ): ParentDashboardResponse {
    const sess = this.requireSession(token, 'TEACHER');
    const sid = String(studentIdInput || '').trim().toLowerCase();
    const student = this.students.find(
      (s) => s.classId === sess.classId && s.studentId === sid
    );
    if (!student) {
      throw new Error('Không tìm thấy học sinh này trong danh sách lớp.');
    }
    return this.buildStudentDashboard(sess.classId, {
      studentId: student.studentId,
      fullName: student.fullName,
      nickname: student.nickname,
    });
  }

  public getPhotoData(token: string, photoId: string) {
    const sess = this.requireSession(token, null);
    const photo = this.photos.find((p) => p.id === photoId);
    if (!photo || photo.classId !== sess.classId) {
      return { ok: false as const, message: 'Không tìm thấy ảnh hoặc không có quyền truy cập.' };
    }
    if (sess.role === 'PARENT' && !photo.taggedStudentIds.includes(sess.studentId!)) {
      return { ok: false as const, message: 'Ảnh này không gắn thẻ bé nên không thể truy cập.' };
    }
    return {
      ok: true as const,
      id: photo.id,
      dataUrl: photo.privateAssetUrl,
    };
  }

  public getCalendarDocData(token: string, docId: string) {
    const sess = this.requireSession(token, null);
    const doc = this.calendarDocs.find((d) => d.id === docId);
    if (!doc || doc.classId !== sess.classId) {
      return { ok: false as const, message: 'Không tìm thấy tài liệu lịch hoặc không có quyền truy cập.' };
    }
    return {
      ok: true as const,
      id: doc.id,
      fileName: doc.fileName,
      mimeType: doc.mimeType,
      dataUrl: doc.privateAssetUrl,
    };
  }

  // ==================== API GIÁO VIÊN ====================

  public getTeacherBootstrap(token: string): TeacherBootstrapResponse {
    const sess = this.requireSession(token, 'TEACHER');
    const nowMs = this.nowFn();
    const classId = sess.classId;

    const students: TeacherStudentView[] = this.students
      .filter((s) => s.classId === classId)
      .map((s) => {
        const lockMs = s.lockedUntil ? new Date(s.lockedUntil).getTime() : 0;
        return {
          studentId: s.studentId,
          fullName: s.fullName,
          nickname: s.nickname,
          failedAttempts: s.failedAttempts,
          isLocked: Boolean(lockMs && lockMs > nowMs),
          lockedUntil: s.lockedUntil,
        };
      });

    const currentTeacher = this.teachers.find(
      (t) => t.classId === classId && t.username === sess.username
    );
    const liveAdminRole: AdminRole = currentTeacher?.adminRole || sess.adminRole || 'TEACHER_ADMIN';

    const admins: AdminAccountView[] = this.teachers
      .filter((t) => t.classId === classId)
      .map((t) => {
        const lockMs = t.lockedUntil ? new Date(t.lockedUntil).getTime() : 0;
        return {
          classId: t.classId,
          username: t.username,
          displayName: t.displayName,
          adminRole: t.adminRole,
          mustChangePassword: t.mustChangePassword,
          failedAttempts: t.failedAttempts,
          isLocked: Boolean(lockMs && lockMs > nowMs),
          lockedUntil: t.lockedUntil,
          updatedAt: t.updatedAt,
        };
      })
      .sort((a, b) => {
        const rank = (role: AdminRole) => (role === 'OWNER' ? 0 : role === 'TEACHER_ADMIN' ? 1 : 2);
        return rank(a.adminRole) - rank(b.adminRole) || a.username.localeCompare(b.username);
      });

    const classMeta = this.classes.get(classId);
    const teacherClasses: ClassSummary[] = this.teachers
      .filter((t) => t.username === sess.username)
      .map((t) => {
        const meta = this.classes.get(t.classId);
        return {
          classId: t.classId,
          className: meta?.className || `Lớp ${t.classId}`,
          schoolYearStart: this.getSchoolYearStartForClass(t.classId),
          adminRole: t.adminRole,
          studentCount: this.students.filter((s) => s.classId === t.classId).length,
          gradeCount: this.grades.filter((g) => g.classId === t.classId).length,
          studyPlanCount: this.studyPlans.filter((p) => p.classId === t.classId).length,
          createdAt: meta?.createdAt || t.updatedAt,
        };
      })
      .sort((a, b) => a.classId.localeCompare(b.classId));

    return {
      ok: true,
      teacher: {
        classId,
        className: classMeta?.className || `Lớp ${classId}`,
        username: sess.username!,
        displayName: sess.displayName!,
        adminRole: liveAdminRole,
      },
      classes: teacherClasses,
      admins,
      students,
      comments: this.comments
        .filter((c) => c.classId === classId)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
      tasks: this.tasks
        .filter((t) => t.classId === classId)
        .sort((a, b) => a.dueDate.localeCompare(b.dueDate)),
      activities: this.activities
        .filter((a) => a.classId === classId)
        .sort((a, b) => a.eventDate.localeCompare(b.eventDate)),
      calendarDocs: this.calendarDocs
        .filter((d) => d.classId === classId)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .map((d) => ({
          id: d.id,
          scope: d.scope,
          title: d.title,
          academicYear: d.academicYear,
          note: d.note,
          fileName: d.fileName,
          mimeType: d.mimeType,
          fileSizeBytes: d.fileSizeBytes,
          authorName: d.authorName,
          createdAt: d.createdAt,
        })),
      studyPlans: this.studyPlans
        .filter((p) => p.classId === classId)
        .sort(
          (a, b) =>
            b.termNumber - a.termNumber ||
            b.weekNumber - a.weekNumber ||
            b.updatedAt.localeCompare(a.updatedAt)
        ),
      photos: this.photos
        .filter((p) => p.classId === classId)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .map((p) => ({
          id: p.id,
          caption: p.caption,
          taggedStudentIds: p.taggedStudentIds,
          authorName: p.authorName,
          createdAt: p.createdAt,
        })),
      grades: this.grades.filter((g) => g.classId === classId),
      gradeCount: this.grades.filter((g) => g.classId === classId).length,
      schoolYearStart: this.getSchoolYearStartForClass(classId),
    };
  }

  public setSchoolYearStart(token: string, startDateIso: string) {
    const sess = this.requireSession(token, 'TEACHER');
    const clean = String(startDateIso || '').trim();
    if (!parseIsoLocalDate(clean)) {
      return {
        ok: false as const,
        message: 'Ngày bắt đầu năm học chưa hợp lệ (định dạng YYYY-MM-DD).',
      };
    }
    this.schoolYearStartByClass.set(sess.classId, clean);
    return {
      ok: true as const,
      schoolYearStart: clean,
      message: 'Đã cập nhật ngày bắt đầu năm học và tự tính lại 4 Kỳ × 8 Tuần (T2–T6) cho cả lớp!',
    };
  }

  public saveGradesBatch(
    token: string,
    payload: { term: string; records: ParsedGradeRecord[] }
  ) {
    const sess = this.requireSession(token, 'TEACHER');
    const term = String(payload.term || '').trim();
    if (!term) {
      return { ok: false as const, message: 'Vui lòng nhập tên Học kỳ trước khi lưu.' };
    }
    if (!payload.records || payload.records.length === 0) {
      return { ok: false as const, message: 'Không có dòng điểm hợp lệ để lưu.' };
    }

    const studentsBySid = new Map<string, StudentRecord>();
    for (const s of this.students) {
      if (s.classId === sess.classId) {
        studentsBySid.set(s.studentId, s);
      }
    }

    let inserted = 0;
    let updated = 0;
    let skippedUnknown = 0;
    let updatedStudentNames = 0;
    const createdStudents: Array<{ studentId: string; fullName: string; oneTimePin: string }> = [];
    const nowIso = new Date(this.nowFn()).toISOString();

    for (const rec of payload.records) {
      const sid = String(rec.studentId || '').trim().toLowerCase();
      if (!sid) {
        skippedUnknown++;
        continue;
      }

      const incomingName = String(rec.studentName || '').trim();
      let student = studentsBySid.get(sid);

      if (!student) {
        // Tự động đồng bộ học sinh mới từ file điểm vào danh sách lớp (hiển thị ngay ở Nhận xét, Password & Xem sổ học sinh)
        const displayName = incomingName || sid;
        const oneTimePin = generateStrongPin();
        this.addStudentInternal(sess.classId, sid, displayName, oneTimePin);
        student = this.students.find((s) => s.classId === sess.classId && s.studentId === sid);
        if (student) {
          studentsBySid.set(sid, student);
          createdStudents.push({
            studentId: sid,
            fullName: student.fullName,
            oneTimePin,
          });
        }
      } else if (
        incomingName &&
        incomingName.toLowerCase() !== sid &&
        incomingName !== student.fullName
      ) {
        // Đồng bộ lại họ tên mới nhất từ file điểm
        const parsed = parseStudentName(incomingName);
        student.fullName = incomingName;
        student.nickname = parsed.nickname;
        student.normalizedFull = parsed.normalizedFull;
        student.normalizedNoNick = parsed.normalizedNoNick;
        student.normalizedNick = parsed.normalizedNick;
        updatedStudentNames++;
      }

      const recordKey = [sess.classId, sid, normalizeKey(rec.subject), normalizeKey(term)].join('|');
      const next: GradeRecord = {
        recordKey,
        classId: sess.classId,
        studentId: sid,
        subject: rec.subject.trim(),
        teacherName: rec.teacherName.trim(),
        term,
        cw1: rec.cw1,
        cw2: rec.cw2,
        cw3: rec.cw3,
        cw4: rec.cw4,
        midTerm: rec.midTerm,
        finalScore: rec.finalScore,
        topics: resolveGradeTopics(rec.subject, rec.topics),
        updatedAt: nowIso,
      };
      const existingIdx = this.grades.findIndex((g) => g.recordKey === recordKey);
      if (existingIdx >= 0) {
        this.grades[existingIdx] = next;
        updated++;
      } else {
        this.grades.push(next);
        inserted++;
      }
    }

    const syncNotes: string[] = [];
    if (createdStudents.length > 0) {
      syncNotes.push(`đã tự đồng bộ thêm ${createdStudents.length} học sinh mới vào danh sách lớp & mục Nhận xét`);
    }
    if (updatedStudentNames > 0) {
      syncNotes.push(`cập nhật tên cho ${updatedStudentNames} học sinh`);
    }

    const subjectsByStudent = new Map<string, Set<string>>();
    for (const rec of payload.records) {
      const sid = String(rec.studentId || '').trim().toLowerCase();
      if (!sid) continue;
      if (!subjectsByStudent.has(sid)) subjectsByStudent.set(sid, new Set());
      subjectsByStudent.get(sid)!.add(rec.subject.trim());
    }
    for (const [sid, subjSet] of subjectsByStudent.entries()) {
      const subjectList = Array.from(subjSet).join(', ');
      this.pushNotificationsForClass(sess.classId, [sid], {
        category: 'grade',
        title: `Cập nhật điểm ${term}`,
        body: `${sess.displayName} vừa cập nhật điểm môn ${subjectList} cho bé.`,
        targetTab: 'grades',
      });
    }

    return {
      ok: true as const,
      inserted,
      updated,
      skippedUnknown,
      syncedStudentsCount: createdStudents.length,
      updatedStudentNames,
      createdStudents,
      message: `Đã lưu điểm học kỳ "${term}": thêm mới ${inserted}, cập nhật đè ${updated}${
        syncNotes.length > 0 ? ` (${syncNotes.join(', ')})` : ''
      }.`,
    };
  }

  public addComment(
    token: string,
    payload: { content: string; targetType: 'ALL' | 'SELECTED'; studentIds: string[] }
  ) {
    const sess = this.requireSession(token, 'TEACHER');
    const content = String(payload.content || '').trim();
    if (!content) {
      return { ok: false as const, message: 'Vui lòng nhập nội dung nhận xét.' };
    }
    if (payload.targetType === 'SELECTED' && (!payload.studentIds || payload.studentIds.length === 0)) {
      return { ok: false as const, message: 'Vui lòng chọn ít nhất một bé hoặc chọn gửi Cả lớp.' };
    }

    const record: CommentRecord = {
      id: `CMT_${generateRandomHex(4)}`,
      classId: sess.classId,
      targetType: payload.targetType,
      studentIds:
        payload.targetType === 'ALL'
          ? []
          : payload.studentIds.map((id) => id.trim().toLowerCase()),
      content,
      authorName: sess.displayName!,
      createdAt: new Date(this.nowFn()).toISOString(),
    };
    this.comments.unshift(record);
    this.pushNotificationsForClass(
      sess.classId,
      record.targetType === 'ALL' ? 'ALL' : record.studentIds,
      {
        category: 'comment',
        title:
          record.targetType === 'ALL'
            ? `Nhận xét chung mới cho lớp ${sess.classId}`
            : `Nhận xét mới từ ${sess.displayName}`,
        body: content.length > 110 ? `${content.slice(0, 107)}...` : content,
        targetTab: 'comments',
      }
    );
    return { ok: true as const, comment: record };
  }

  public addCommentsBatch(
    token: string,
    items: Array<{ studentId: string; content: string; commentDate?: string }>
  ) {
    const sess = this.requireSession(token, 'TEACHER');
    if (!Array.isArray(items) || items.length === 0) {
      return { ok: false as const, message: 'Không có dòng nhận xét hợp lệ để gửi.' };
    }

    const validSids = new Set(
      this.students.filter((s) => s.classId === sess.classId).map((s) => s.studentId)
    );

    const nowDate = new Date(this.nowFn());
    const todayIso = nowDate.toISOString().slice(0, 10);
    const nowTime = nowDate.toISOString().slice(11);

    let savedCount = 0;
    let skippedUnknown = 0;
    const inserted: CommentRecord[] = [];

    for (const item of items) {
      const sid = String(item.studentId || '').trim().toLowerCase();
      const content = String(item.content || '').trim();
      if (!content) continue;
      if (!validSids.has(sid)) {
        skippedUnknown++;
        continue;
      }
      const cleanDate =
        item.commentDate && /^\d{4}-\d{2}-\d{2}$/.test(item.commentDate.trim())
          ? item.commentDate.trim()
          : todayIso;
      const createdAt =
        cleanDate === todayIso ? nowDate.toISOString() : `${cleanDate}T${nowTime}`;

      const record: CommentRecord = {
        id: `CMT_${generateRandomHex(4)}`,
        classId: sess.classId,
        targetType: 'SELECTED',
        studentIds: [sid],
        content,
        authorName: sess.displayName!,
        createdAt,
      };
      inserted.push(record);
      savedCount++;
    }

    if (savedCount === 0) {
      return {
        ok: false as const,
        message: 'Không tìm thấy học sinh hợp lệ nào trong lớp để lưu nhận xét.',
      };
    }

    // Chèn theo thứ tự ngược để dòng đầu tiên trong file hiện ở trên cùng
    for (let i = inserted.length - 1; i >= 0; i--) {
      this.comments.unshift(inserted[i]);
      const rec = inserted[i];
      this.pushNotificationsForClass(sess.classId, rec.studentIds, {
        category: 'comment',
        title: `Nhận xét mới từ ${sess.displayName}`,
        body: rec.content.length > 110 ? `${rec.content.slice(0, 107)}...` : rec.content,
        targetTab: 'comments',
      });
    }

    return {
      ok: true as const,
      savedCount,
      skippedUnknown,
      message: `Đã gửi đồng loạt ${savedCount} nhận xét riêng cho từng bé${
        skippedUnknown ? ` (bỏ qua ${skippedUnknown} dòng chưa có tài khoản)` : ''
      }! 💌`,
    };
  }

  public createTask(
    token: string,
    payload: { title: string; description: string; dueDate: string; noteColor: NoteColor }
  ) {
    const sess = this.requireSession(token, 'TEACHER');
    const title = String(payload.title || '').trim();
    const dueDate = String(payload.dueDate || '').trim();
    if (!title || !dueDate) {
      return { ok: false as const, message: 'Vui lòng nhập tiêu đề và hạn nộp cho nhiệm vụ.' };
    }
    const record: TaskRecord = {
      id: `TSK_${generateRandomHex(4)}`,
      classId: sess.classId,
      title,
      description: String(payload.description || '').trim(),
      dueDate,
      noteColor: payload.noteColor || 'pink',
      authorName: sess.displayName!,
      createdAt: new Date(this.nowFn()).toISOString(),
    };
    this.tasks.push(record);
    this.pushNotificationsForClass(sess.classId, 'ALL', {
      category: 'task',
      title: `Nhiệm vụ tuần mới: ${title}`,
      body: `Hạn nộp ${dueDate}${record.description ? ` · ${record.description.slice(0, 90)}` : ''}`,
      targetTab: 'tasks',
    });
    return { ok: true as const, task: record };
  }

  public deleteTask(token: string, taskId: string) {
    const sess = this.requireSession(token, 'TEACHER');
    const idx = this.tasks.findIndex((t) => t.id === taskId && t.classId === sess.classId);
    if (idx < 0) return { ok: false as const, message: 'Không tìm thấy nhiệm vụ cần xóa.' };
    this.tasks.splice(idx, 1);
    return { ok: true as const };
  }

  public createActivity(
    token: string,
    payload: {
      title: string;
      eventDate: string;
      timeLabel: string;
      category: ActivityCategory;
      location: string;
      note: string;
      isDeadline: boolean;
    }
  ) {
    const sess = this.requireSession(token, 'TEACHER');
    const title = String(payload.title || '').trim();
    const eventDate = String(payload.eventDate || '').trim();
    if (!title || !parseIsoLocalDate(eventDate)) {
      return {
        ok: false as const,
        message: 'Vui lòng nhập tên hoạt động và chọn ngày diễn ra hợp lệ.',
      };
    }
    const allowedCategories: ActivityCategory[] = ['hoc_tap', 'kiem_tra', 'ngoai_khoa', 'su_kien'];
    const category: ActivityCategory = allowedCategories.includes(payload.category)
      ? payload.category
      : 'hoc_tap';

    const record: ActivityRecord = {
      id: `ACT_${generateRandomHex(4)}`,
      classId: sess.classId,
      title,
      eventDate,
      timeLabel: String(payload.timeLabel || '').trim() || 'Cả ngày',
      category,
      location: String(payload.location || '').trim() || `Lớp ${sess.classId}`,
      note: String(payload.note || '').trim(),
      isDeadline: Boolean(payload.isDeadline),
      authorName: sess.displayName!,
      createdAt: new Date(this.nowFn()).toISOString(),
    };
    this.activities.push(record);
    this.pushNotificationsForClass(sess.classId, 'ALL', {
      category: 'activity',
      title: record.isDeadline
        ? `Mốc deadline mới: ${title}`
        : `Lịch hoạt động mới: ${title}`,
      body: `Ngày ${eventDate} (${record.timeLabel}) · ${record.location}`,
      targetTab: 'tasks',
    });
    return { ok: true as const, activity: record };
  }

  public deleteActivity(token: string, activityId: string) {
    const sess = this.requireSession(token, 'TEACHER');
    const idx = this.activities.findIndex((a) => a.id === activityId && a.classId === sess.classId);
    if (idx < 0) return { ok: false as const, message: 'Không tìm thấy lịch hoạt động cần xóa.' };
    this.activities.splice(idx, 1);
    return { ok: true as const };
  }

  public addActivitiesBatch(
    token: string,
    items: Array<{
      title: string;
      eventDate: string;
      timeLabel: string;
      category: ActivityCategory;
      location: string;
      note: string;
      isDeadline: boolean;
    }>
  ) {
    const sess = this.requireSession(token, 'TEACHER');
    if (!Array.isArray(items) || items.length === 0) {
      return { ok: false as const, message: 'Không có mốc sự kiện nào để nạp vào lịch.' };
    }
    const allowedCategories: ActivityCategory[] = ['hoc_tap', 'kiem_tra', 'ngoai_khoa', 'su_kien'];
    const existingKeys = new Set(
      this.activities
        .filter((a) => a.classId === sess.classId)
        .map((a) => `${a.eventDate}|${normalizeKey(a.title)}`)
    );

    let inserted = 0;
    let skipped = 0;
    const nowIso = new Date(this.nowFn()).toISOString();

    for (const item of items) {
      const title = String(item.title || '').trim();
      const eventDate = String(item.eventDate || '').trim();
      if (!title || !parseIsoLocalDate(eventDate)) continue;

      const key = `${eventDate}|${normalizeKey(title)}`;
      if (existingKeys.has(key)) {
        skipped++;
        continue;
      }
      existingKeys.add(key);

      const category: ActivityCategory = allowedCategories.includes(item.category)
        ? item.category
        : 'su_kien';

      this.activities.push({
        id: `ACT_${generateRandomHex(4)}`,
        classId: sess.classId,
        title,
        eventDate,
        timeLabel: String(item.timeLabel || '').trim() || 'Cả ngày',
        category,
        location: String(item.location || '').trim() || `Lớp ${sess.classId}`,
        note: String(item.note || '').trim(),
        isDeadline: Boolean(item.isDeadline),
        authorName: sess.displayName!,
        createdAt: nowIso,
      });
      inserted++;
    }

    if (inserted > 0) {
      this.pushNotificationsForClass(sess.classId, 'ALL', {
        category: 'activity',
        title: `Cập nhật ${inserted} mốc lịch hoạt động mới`,
        body: `${sess.displayName} vừa thêm ${inserted} sự kiện vào lịch hoạt động lớp ${sess.classId}.`,
        targetTab: 'tasks',
      });
    }

    return {
      ok: true as const,
      inserted,
      skipped,
      message:
        inserted > 0
          ? `Đã nạp ${inserted} mốc lịch hoạt động vào sổ liên lạc${skipped ? ` (${skipped} mốc đã tồn tại được giữ nguyên)` : ''}! 📅`
          : `Tất cả ${skipped} mốc lịch hoạt động này đã có sẵn trong sổ liên lạc của lớp.`,
    };
  }

  public uploadCalendarDocument(
    token: string,
    payload: {
      scope: CalendarDocScope;
      title: string;
      academicYear: string;
      note: string;
      fileName: string;
      mimeType: string;
      dataUrl: string;
      fileSizeBytes?: number;
    }
  ) {
    const sess = this.requireSession(token, 'TEACHER');
    const title = String(payload.title || '').trim();
    const fileName = String(payload.fileName || '').trim();
    const dataUrl = String(payload.dataUrl || '').trim();

    if (!title) {
      return { ok: false as const, message: 'Vui lòng nhập tiêu đề cho lịch hoạt động.' };
    }
    if (!fileName || !dataUrl) {
      return { ok: false as const, message: 'Vui lòng chọn tệp lịch (PDF hoặc ảnh) trước khi đăng.' };
    }

    const check = isSupportedCalendarFile(fileName, payload.mimeType);
    if (!check.ok) {
      return { ok: false as const, message: check.message! };
    }

    const scope: CalendarDocScope = payload.scope === 'CLASS' ? 'CLASS' : 'SCHOOL';
    const record: CalendarDocumentRecord = {
      id: `CAL_${generateRandomHex(4)}`,
      classId: sess.classId,
      scope,
      title,
      academicYear: String(payload.academicYear || '').trim() || '2026–2027',
      note: String(payload.note || '').trim(),
      fileName,
      mimeType: check.normalizedMime,
      privateAssetUrl: dataUrl,
      fileSizeBytes: Number(payload.fileSizeBytes || 0),
      authorName: sess.displayName!,
      createdAt: new Date(this.nowFn()).toISOString(),
    };
    this.calendarDocs.unshift(record);
    this.pushNotificationsForClass(sess.classId, 'ALL', {
      category: 'calendarDoc',
      title: `Tài liệu lịch mới: ${title}`,
      body: `${sess.displayName} vừa đăng ${scope === 'SCHOOL' ? 'Lịch toàn trường' : `Lịch lớp ${sess.classId}`} (${record.academicYear}).`,
      targetTab: 'tasks',
    });
    return {
      ok: true as const,
      document: record,
      message: `Đã đăng ${scope === 'SCHOOL' ? 'Lịch toàn trường' : `Lịch riêng lớp ${sess.classId}`} "${title}" thành công! Phụ huynh đã có thể xem ngay. 🗓️`,
    };
  }

  public deleteCalendarDocument(token: string, docId: string) {
    const sess = this.requireSession(token, 'TEACHER');
    const idx = this.calendarDocs.findIndex((d) => d.id === docId && d.classId === sess.classId);
    if (idx < 0) {
      return { ok: false as const, message: 'Không tìm thấy tài liệu lịch cần xóa.' };
    }
    this.calendarDocs.splice(idx, 1);
    return { ok: true as const, message: 'Đã xóa tài liệu lịch khỏi sổ liên lạc.' };
  }

  public saveWeeklyStudyPlan(
    token: string,
    payload: {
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
    }
  ) {
    const sess = this.requireSession(token, 'TEACHER');
    const normalized = normalizeScannedStudyPlan(
      {
        title: payload.title,
        subtitle: payload.subtitle,
        termNumber: payload.termNumber,
        weekNumber: payload.weekNumber,
        dateRangeLabel: payload.dateRangeLabel,
        holidayBanner: payload.holidayBanner,
        days: payload.days,
      },
      payload.sourceType || 'manual',
      String(payload.sourceFileName || 'KeHoachTuan').trim()
    );

    const hasContent = normalized.days.some(
      (d) =>
        d.isHoliday ||
        d.lessons.length > 0 ||
        d.teacherNote.trim().length > 0 ||
        d.illustrations.length > 0
    );
    if (!hasContent) {
      return {
        ok: false as const,
        message: 'Kế hoạch học tập cần có ít nhất 1 buổi học, ngày nghỉ lễ hoặc ghi chú bài học.',
      };
    }

    const nowIso = new Date(this.nowFn()).toISOString();
    const existingIdx = payload.id
      ? this.studyPlans.findIndex((p) => p.id === payload.id && p.classId === sess.classId)
      : -1;

    if (existingIdx >= 0) {
      const prev = this.studyPlans[existingIdx];
      const updated: WeeklyStudyPlanRecord = {
        ...prev,
        title: normalized.title,
        subtitle: normalized.subtitle,
        termNumber: normalized.termNumber,
        weekNumber: normalized.weekNumber,
        dateRangeLabel: normalized.dateRangeLabel,
        holidayBanner: normalized.holidayBanner,
        sourceType: normalized.sourceType,
        sourceFileName: normalized.sourceFileName,
        days: normalized.days,
        updatedAt: nowIso,
      };
      this.studyPlans[existingIdx] = updated;
      this.pushNotificationsForClass(sess.classId, 'ALL', {
        category: 'studyPlan',
        title: `Cập nhật ${updated.title}`,
        body: `${sess.displayName} vừa cập nhật kế hoạch học tập (${updated.dateRangeLabel || `Kỳ ${updated.termNumber} · Tuần ${updated.weekNumber}`}).`,
        targetTab: 'studyPlan',
      });
      return {
        ok: true as const,
        plan: updated,
        message: `Đã cập nhật "${updated.title}" thành công! Phụ huynh đã có thể xem ngay. 📚`,
      };
    }

    const created: WeeklyStudyPlanRecord = {
      id: `WSP_${generateRandomHex(4)}`,
      classId: sess.classId,
      title: normalized.title,
      subtitle: normalized.subtitle,
      termNumber: normalized.termNumber,
      weekNumber: normalized.weekNumber,
      dateRangeLabel: normalized.dateRangeLabel,
      holidayBanner: normalized.holidayBanner,
      sourceType: normalized.sourceType,
      sourceFileName: normalized.sourceFileName,
      days: normalized.days,
      authorName: sess.displayName!,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
    this.studyPlans.unshift(created);
    this.pushNotificationsForClass(sess.classId, 'ALL', {
      category: 'studyPlan',
      title: `Kế hoạch học tập mới: ${created.title}`,
      body: `${sess.displayName} vừa đăng lịch học từng ngày (${created.dateRangeLabel || `Kỳ ${created.termNumber} · Tuần ${created.weekNumber}`}).`,
      targetTab: 'studyPlan',
    });
    return {
      ok: true as const,
      plan: created,
      message: `Đã đăng "${created.title}" lên sổ liên lạc lớp ${sess.classId}! Phụ huynh đã thấy kế hoạch từng ngày. 📚`,
    };
  }

  public updateStudyPlanDayEnrichment(
    token: string,
    payload: {
      planId: string;
      dayOfWeek: 2 | 3 | 4 | 5 | 6;
      teacherNote: string;
      illustrations: StudyPlanIllustration[];
    }
  ) {
    const sess = this.requireSession(token, 'TEACHER');
    const plan = this.studyPlans.find(
      (p) => p.id === payload.planId && p.classId === sess.classId
    );
    if (!plan) {
      return { ok: false as const, message: 'Không tìm thấy kế hoạch học tập tuần cần cập nhật.' };
    }
    const day = plan.days.find((d) => d.dayOfWeek === payload.dayOfWeek);
    if (!day) {
      return { ok: false as const, message: 'Ngày học không hợp lệ (chỉ hỗ trợ Thứ 2 – Thứ 6).' };
    }

    const cleanNote = String(payload.teacherNote || '').trim();
    const cleanIllustrations: StudyPlanIllustration[] = (payload.illustrations || [])
      .filter((img) => img && String(img.dataUrl || '').trim().length > 0)
      .slice(0, 6)
      .map((img, idx) => ({
        id: img.id || `ill_${generateRandomHex(4)}_${idx}`,
        caption: String(img.caption || '').trim(),
        dataUrl: String(img.dataUrl),
        fileName: img.fileName ? String(img.fileName) : undefined,
      }));

    day.teacherNote = cleanNote;
    day.illustrations = cleanIllustrations;
    plan.updatedAt = new Date(this.nowFn()).toISOString();

    this.pushNotificationsForClass(sess.classId, 'ALL', {
      category: 'studyPlan',
      title: `Ghi chú & minh họa mới · ${day.dayLabelVi}`,
      body: `${sess.displayName} vừa cập nhật ghi chú & ${cleanIllustrations.length} ảnh minh họa trong "${plan.title}".`,
      targetTab: 'studyPlan',
    });

    return {
      ok: true as const,
      plan,
      message: `Đã cập nhật ghi chú & ${cleanIllustrations.length} ảnh minh họa cho ${day.dayLabelVi} (${plan.title})! ✨`,
    };
  }

  public deleteWeeklyStudyPlan(token: string, planId: string) {
    const sess = this.requireSession(token, 'TEACHER');
    const idx = this.studyPlans.findIndex((p) => p.id === planId && p.classId === sess.classId);
    if (idx < 0) {
      return { ok: false as const, message: 'Không tìm thấy kế hoạch học tập tuần cần xóa.' };
    }
    this.studyPlans.splice(idx, 1);
    return { ok: true as const, message: 'Đã xóa kế hoạch học tập tuần khỏi sổ liên lạc.' };
  }

  public uploadPhotosBatch(
    token: string,
    payload: { caption: string; taggedStudentIds: string[]; images: Array<{ name: string; base64: string }> }
  ) {
    const sess = this.requireSession(token, 'TEACHER');
    if (!payload.taggedStudentIds || payload.taggedStudentIds.length === 0) {
      return { ok: false as const, message: 'Vui lòng gắn thẻ ít nhất một bé có trong ảnh.' };
    }
    if (!payload.images || payload.images.length === 0) {
      return { ok: false as const, message: 'Vui lòng chọn ít nhất một ảnh để tải lên.' };
    }

    const tagged = payload.taggedStudentIds.map((id) => id.trim().toLowerCase());
    const created: PhotoRecord[] = [];
    for (const img of payload.images) {
      const rec: PhotoRecord = {
        id: `PHT_${generateRandomHex(4)}`,
        classId: sess.classId,
        privateAssetUrl: img.base64,
        caption: String(payload.caption || '').trim() || `Khoảnh khắc lớp ${sess.classId}`,
        taggedStudentIds: tagged,
        authorName: sess.displayName!,
        createdAt: new Date(this.nowFn()).toISOString(),
      };
      this.photos.unshift(rec);
      created.push(rec);
    }
    this.pushNotificationsForClass(sess.classId, tagged, {
      category: 'photo',
      title: `Có ${created.length} ảnh mới gắn thẻ bé 📷`,
      body: String(payload.caption || '').trim() || `Khoảnh khắc mới của lớp ${sess.classId}`,
      targetTab: 'tasks',
    });
    return { ok: true as const, photos: created };
  }

  public resetStudentPassword(token: string, studentIdInput: string, customPinInput?: string) {
    const sess = this.requireSession(token, 'TEACHER');
    const sid = String(studentIdInput || '').trim().toLowerCase();
    const customPin = String(customPinInput || '').trim();

    let newPin = '';
    if (customPin) {
      const check = validatePin(customPin);
      if (!check.ok) return { ok: false as const, message: check.message! };
      newPin = customPin;
    } else {
      newPin = generateStrongPin();
    }

    const student = this.students.find((s) => s.classId === sess.classId && s.studentId === sid);
    if (!student) {
      return { ok: false as const, message: 'Không tìm thấy học sinh trong lớp này.' };
    }

    const salt = generateRandomHex(12);
    student.salt = salt;
    student.passwordHash = hashPassword(newPin, salt);
    student.failedAttempts = 0;
    student.lockedUntil = '';
    student.updatedAt = new Date(this.nowFn()).toISOString();

    return {
      ok: true as const,
      studentId: student.studentId,
      fullName: student.fullName,
      oneTimePin: newPin,
    };
  }

  public bulkResetClassPasswords(token: string, confirmPhrase: string) {
    const sess = this.requireSession(token, 'TEACHER');
    if (String(confirmPhrase || '').trim().toUpperCase() !== 'XAC NHAN') {
      return { ok: false as const, message: 'Vui lòng xác nhận trước khi đặt lại Password cho cả lớp.' };
    }

    const results: Array<{ studentId: string; fullName: string; oneTimePin: string }> = [];
    for (const s of this.students) {
      if (s.classId !== sess.classId) continue;
      const newPin = generateStrongPin();
      const salt = generateRandomHex(12);
      s.salt = salt;
      s.passwordHash = hashPassword(newPin, salt);
      s.failedAttempts = 0;
      s.lockedUntil = '';
      s.updatedAt = new Date(this.nowFn()).toISOString();
      results.push({ studentId: s.studentId, fullName: s.fullName, oneTimePin: newPin });
    }
    return { ok: true as const, results };
  }

  private requireOwnerSession(token: string): SessionData {
    const sess = this.requireSession(token, 'TEACHER');
    const teacher = this.teachers.find(
      (t) => t.classId === sess.classId && t.username === sess.username
    );
    const liveRole: AdminRole = teacher?.adminRole || sess.adminRole || 'TEACHER_ADMIN';
    if (liveRole !== 'OWNER') {
      throw new Error('Chỉ tài khoản Owner (Chủ sở hữu) mới có quyền thực hiện thao tác này.');
    }
    return sess;
  }

  private revokeParentSessionsForClass(classId: string, studentId?: string) {
    for (const [tok, session] of this.sessions.entries()) {
      if (session.role === 'PARENT' && session.classId === classId) {
        if (!studentId || session.studentId === studentId) {
          this.sessions.delete(tok);
        }
      }
    }
  }

  private revokeTeacherSessions(classId: string, username: string) {
    for (const [tok, session] of this.sessions.entries()) {
      if (
        session.role === 'TEACHER' &&
        session.classId === classId &&
        session.username === username
      ) {
        this.sessions.delete(tok);
      }
    }
  }

  // ==================== XÓA TỪNG HÀNG KHÔNG CẦN THIẾT ====================

  public deleteComment(token: string, commentId: string) {
    const sess = this.requireSession(token, 'TEACHER');
    const idx = this.comments.findIndex((c) => c.id === commentId && c.classId === sess.classId);
    if (idx < 0) return { ok: false as const, message: 'Không tìm thấy nhận xét cần xóa.' };
    this.comments.splice(idx, 1);
    return { ok: true as const, message: 'Đã xóa nhận xét khỏi sổ liên lạc.' };
  }

  public deleteGradeRecord(token: string, recordKey: string) {
    const sess = this.requireSession(token, 'TEACHER');
    const idx = this.grades.findIndex(
      (g) => g.recordKey === recordKey && g.classId === sess.classId
    );
    if (idx < 0) return { ok: false as const, message: 'Không tìm thấy dòng điểm cần xóa.' };
    const [removed] = this.grades.splice(idx, 1);
    return {
      ok: true as const,
      message: `Đã xóa dòng điểm môn ${removed.subject} (${removed.term}).`,
    };
  }

  public deletePhoto(token: string, photoId: string) {
    const sess = this.requireSession(token, 'TEACHER');
    const idx = this.photos.findIndex((p) => p.id === photoId && p.classId === sess.classId);
    if (idx < 0) return { ok: false as const, message: 'Không tìm thấy ảnh cần xóa.' };
    this.photos.splice(idx, 1);
    return { ok: true as const, message: 'Đã xóa ảnh khỏi thư viện lớp.' };
  }

  public deleteStudyPlanLesson(
    token: string,
    payload: { planId: string; dayOfWeek: 2 | 3 | 4 | 5 | 6; lessonId: string }
  ) {
    const sess = this.requireSession(token, 'TEACHER');
    const plan = this.studyPlans.find(
      (p) => p.id === payload.planId && p.classId === sess.classId
    );
    if (!plan) return { ok: false as const, message: 'Không tìm thấy kế hoạch học tập tuần.' };
    const day = plan.days.find((d) => d.dayOfWeek === payload.dayOfWeek);
    if (!day) return { ok: false as const, message: 'Không tìm thấy ngày học tương ứng.' };
    const idx = day.lessons.findIndex((l) => l.id === payload.lessonId);
    if (idx < 0) return { ok: false as const, message: 'Không tìm thấy tiết học cần xóa.' };
    day.lessons.splice(idx, 1);
    plan.updatedAt = new Date(this.nowFn()).toISOString();
    return { ok: true as const, plan, message: `Đã xóa tiết học khỏi ${day.dayLabelVi}.` };
  }

  public deleteStudent(token: string, studentIdInput: string) {
    const sess = this.requireOwnerSession(token);
    const sid = String(studentIdInput || '').trim().toLowerCase();
    const idx = this.students.findIndex(
      (s) => s.classId === sess.classId && s.studentId === sid
    );
    if (idx < 0) {
      return { ok: false as const, message: 'Không tìm thấy học sinh cần xóa trong lớp.' };
    }
    const [removed] = this.students.splice(idx, 1);
    this.grades = this.grades.filter(
      (g) => !(g.classId === sess.classId && g.studentId === sid)
    );
    this.comments = this.comments
      .map((c) => {
        if (c.classId !== sess.classId || c.targetType !== 'SELECTED') return c;
        return { ...c, studentIds: c.studentIds.filter((id) => id !== sid) };
      })
      .filter((c) => !(c.classId === sess.classId && c.targetType === 'SELECTED' && c.studentIds.length === 0));
    this.photos = this.photos
      .map((p) => {
        if (p.classId !== sess.classId) return p;
        return { ...p, taggedStudentIds: p.taggedStudentIds.filter((id) => id !== sid) };
      })
      .filter((p) => !(p.classId === sess.classId && p.taggedStudentIds.length === 0));
    this.notifications = this.notifications.filter(
      (n) => !(n.classId === sess.classId && n.studentId === sid)
    );
    this.revokeParentSessionsForClass(sess.classId, sid);

    return {
      ok: true as const,
      message: `Đã xóa học sinh "${removed.fullName}" cùng điểm và nhận xét riêng của bé khỏi lớp ${sess.classId}.`,
    };
  }

  // ==================== TẠO THÊM LỚP HỌC, CHUYỂN LỚP & THÊM HỌC SINH ====================

  public createClass(
    token: string,
    payload: {
      classId: string;
      className?: string;
      schoolYearStart?: string;
      copySchoolCalendar?: boolean;
      switchToNewClass?: boolean;
    }
  ) {
    const sess = this.requireOwnerSession(token);
    const rawId = String(payload?.classId || '').trim().toUpperCase();
    if (!/^[A-Z0-9][A-Z0-9._-]{1,19}$/.test(rawId)) {
      return {
        ok: false as const,
        message: 'Mã lớp dài 2–20 ký tự, chỉ gồm chữ cái không dấu, số và dấu gạch/chấm (ví dụ: 5I4, 4A1).',
      };
    }

    const exists =
      this.classes.has(rawId) ||
      this.teachers.some((t) => t.classId === rawId) ||
      this.students.some((s) => s.classId === rawId);
    if (exists) {
      return {
        ok: false as const,
        message: `Lớp "${rawId}" đã tồn tại trên hệ thống. Cô có thể chọn lớp này ở bộ chuyển lớp.`,
      };
    }

    const currentOwner = this.teachers.find(
      (t) => t.classId === sess.classId && t.username === sess.username
    );
    if (!currentOwner) {
      return { ok: false as const, message: 'Không tìm thấy thông tin tài khoản giáo viên hiện tại.' };
    }

    const requestedStart = String(payload?.schoolYearStart || '').trim();
    const resolvedStart =
      requestedStart && parseIsoLocalDate(requestedStart)
        ? requestedStart
        : this.getSchoolYearStartForClass(sess.classId);

    const nowIso = new Date(this.nowFn()).toISOString();
    const cleanName = String(payload?.className || '').trim() || `Lớp ${rawId}`;
    this.classes.set(rawId, {
      classId: rawId,
      className: cleanName,
      createdAt: nowIso,
      createdBy: sess.username!,
    });
    this.schoolYearStartByClass.set(rawId, resolvedStart);

    // Cấp đầy đủ quyền OWNER cho giáo viên tạo lớp trên lớp mới
    this.teachers.push({
      classId: rawId,
      username: currentOwner.username,
      displayName: currentOwner.displayName,
      adminRole: 'OWNER',
      passwordHash: currentOwner.passwordHash,
      salt: currentOwner.salt,
      mustChangePassword: false,
      failedAttempts: 0,
      lockedUntil: '',
      updatedAt: nowIso,
    });

    // Tùy chọn sao chép tài liệu Lịch toàn trường sang lớp mới để học sinh lớp mới xem đồng bộ
    if (payload?.copySchoolCalendar !== false) {
      const schoolDocs = this.calendarDocs.filter(
        (d) => d.classId === sess.classId && d.scope === 'SCHOOL'
      );
      for (const doc of schoolDocs) {
        this.calendarDocs.unshift({
          ...doc,
          id: `CAL_${generateRandomHex(4)}`,
          classId: rawId,
          createdAt: nowIso,
        });
      }
    }

    if (payload?.switchToNewClass !== false) {
      sess.classId = rawId;
      sess.adminRole = 'OWNER';
    }

    return {
      ok: true as const,
      classInfo: {
        classId: rawId,
        className: cleanName,
        schoolYearStart: resolvedStart,
        adminRole: 'OWNER' as AdminRole,
        studentCount: 0,
        gradeCount: 0,
        studyPlanCount: 0,
        createdAt: nowIso,
      } as ClassSummary,
      message: `Đã tạo thành công ${cleanName} (${rawId}) với đầy đủ quyền quản trị Owner! Cô có thể thêm học sinh, nhập điểm, kế hoạch tuần, nhận xét và lịch ngay bây giờ.`,
    };
  }

  public switchTeacherClass(token: string, targetClassIdInput: string) {
    const sess = this.requireSession(token, 'TEACHER');
    const targetClassId = String(targetClassIdInput || '').trim().toUpperCase();
    if (!targetClassId) {
      return { ok: false as const, message: 'Vui lòng chọn lớp muốn chuyển sang.' };
    }
    const targetTeacher = this.teachers.find(
      (t) => t.classId === targetClassId && t.username === sess.username
    );
    if (!targetTeacher) {
      return {
        ok: false as const,
        message: `Tài khoản "${sess.username}" chưa được cấp quyền truy cập lớp ${targetClassId}.`,
      };
    }
    sess.classId = targetClassId;
    sess.adminRole = targetTeacher.adminRole;
    return {
      ok: true as const,
      classId: targetClassId,
      adminRole: targetTeacher.adminRole,
      message: `Đã chuyển sang quản lý lớp ${targetClassId}.`,
    };
  }

  public addStudent(
    token: string,
    payload: { fullName: string; studentId?: string; customPin?: string }
  ) {
    const sess = this.requireSession(token, 'TEACHER');
    const fullName = String(payload?.fullName || '').trim();
    if (fullName.length < 2) {
      return { ok: false as const, message: 'Vui lòng nhập họ tên đầy đủ của học sinh.' };
    }

    const customPin = String(payload?.customPin || '').trim();
    let pin = '';
    if (customPin) {
      const check = validatePin(customPin);
      if (!check.ok) return { ok: false as const, message: check.message! };
      pin = customPin;
    } else {
      pin = generateStrongPin();
    }

    let sid = String(payload?.studentId || '').trim().toLowerCase();
    if (!sid) {
      const base = normalizeText(fullName.replace(/\([^)]*\)/g, ''))
        .replace(/[^a-z0-9]+/g, '')
        .slice(0, 18) || 'hocsinh';
      const suffix = sess.classId.toLowerCase();
      sid = `${base}.${suffix}`;
      let counter = 2;
      while (this.students.some((s) => s.classId === sess.classId && s.studentId === sid)) {
        sid = `${base}${counter}.${suffix}`;
        counter++;
      }
    } else if (this.students.some((s) => s.classId === sess.classId && s.studentId === sid)) {
      return {
        ok: false as const,
        message: `Mã học sinh "${sid}" đã tồn tại trong lớp ${sess.classId}.`,
      };
    }

    this.addStudentInternal(sess.classId, sid, fullName, pin);
    return {
      ok: true as const,
      studentId: sid,
      fullName,
      oneTimePin: pin,
      message: `Đã thêm học sinh "${fullName}" (${sid}) vào lớp ${sess.classId}!`,
    };
  }

  // ==================== QUẢN LÝ & PHÂN QUYỀN TÀI KHOẢN OWNER / ADMIN ====================

  public createAdminAccount(
    token: string,
    payload: {
      username: string;
      displayName: string;
      adminRole: AdminRole;
      tempPassword?: string;
    }
  ) {
    const sess = this.requireOwnerSession(token);
    const username = normalizeTeacherUsername(payload?.username || '');
    const displayName = String(payload?.displayName || '').trim();
    const adminRole: AdminRole =
      payload?.adminRole === 'OWNER'
        ? 'OWNER'
        : payload?.adminRole === 'TEACHER'
        ? 'TEACHER'
        : 'TEACHER_ADMIN';
    const rawPass = String(payload?.tempPassword || '').trim();

    if (!isValidTeacherUsername(username)) {
      return {
        ok: false as const,
        message:
          'Tên đăng nhập dài 3–36 ký tự, chỉ gồm chữ thường không dấu, số, khoảng trắng và dấu chấm/gạch (ví dụ: ms phung, co thao).',
      };
    }
    if (!displayName) {
      return { ok: false as const, message: 'Vui lòng nhập tên hiển thị cho tài khoản.' };
    }
    if (
      this.teachers.some(
        (t) =>
          t.classId === sess.classId &&
          (t.username === username || t.username.replace(/\s+/g, '') === username.replace(/\s+/g, ''))
      )
    ) {
      return { ok: false as const, message: `Tên đăng nhập "${username}" đã tồn tại trong lớp ${sess.classId}.` };
    }
    if (rawPass && rawPass.length < 6) {
      return { ok: false as const, message: 'Mật khẩu khởi tạo cần có ít nhất 6 ký tự.' };
    }

    const prefix = adminRole === 'TEACHER' ? 'GV' : adminRole === 'OWNER' ? 'MP' : 'AD';
    const oneTimePassword = rawPass || generateStrongTeacherPassword(prefix);
    const salt = generateRandomHex(12);
    const hash = hashPassword(oneTimePassword, salt);
    const nowIso = new Date(this.nowFn()).toISOString();

    const rec: TeacherRecord = {
      classId: sess.classId,
      username,
      displayName,
      adminRole,
      passwordHash: hash,
      salt,
      mustChangePassword: false,
      failedAttempts: 0,
      lockedUntil: '',
      updatedAt: nowIso,
    };
    this.teachers.push(rec);

    const roleDisplay =
      adminRole === 'OWNER'
        ? 'Owner (Chủ sở hữu)'
        : adminRole === 'TEACHER'
        ? 'Giáo viên'
        : 'admin (Quản trị viên)';

    return {
      ok: true as const,
      oneTimePassword,
      account: {
        classId: rec.classId,
        username: rec.username,
        displayName: rec.displayName,
        adminRole: rec.adminRole,
        mustChangePassword: rec.mustChangePassword,
        failedAttempts: 0,
        isLocked: false,
        lockedUntil: '',
        updatedAt: nowIso,
      } as AdminAccountView,
      message: `Đã tạo tài khoản ${roleDisplay} "${displayName}" (${username}).`,
    };
  }

  public updateAdminRole(
    token: string,
    payload: { username: string; adminRole: AdminRole }
  ) {
    const sess = this.requireOwnerSession(token);
    const targetUsername = normalizeTeacherUsername(payload?.username || '');
    const spaceless = targetUsername.replace(/\s+/g, '');
    const nextRole: AdminRole =
      payload?.adminRole === 'OWNER'
        ? 'OWNER'
        : payload?.adminRole === 'TEACHER'
        ? 'TEACHER'
        : 'TEACHER_ADMIN';

    const target = this.teachers.find(
      (t) =>
        t.classId === sess.classId &&
        (t.username === targetUsername || t.username.replace(/\s+/g, '') === spaceless)
    );
    if (!target) {
      return { ok: false as const, message: 'Không tìm thấy tài khoản quản trị trong lớp.' };
    }

    if (target.adminRole === 'OWNER' && nextRole !== 'OWNER') {
      const ownerCount = this.teachers.filter(
        (t) => t.classId === sess.classId && t.adminRole === 'OWNER'
      ).length;
      if (ownerCount <= 1) {
        return {
          ok: false as const,
          message: 'Lớp phải có ít nhất 1 tài khoản Owner. Hãy chỉ định Owner khác trước khi hạ quyền tài khoản này.',
        };
      }
    }

    target.adminRole = nextRole;
    target.updatedAt = new Date(this.nowFn()).toISOString();
    for (const s of this.sessions.values()) {
      if (s.role === 'TEACHER' && s.classId === sess.classId && s.username === target.username) {
        s.adminRole = nextRole;
      }
    }

    const nextRoleLabel =
      nextRole === 'OWNER'
        ? 'Owner (Chủ sở hữu)'
        : nextRole === 'TEACHER'
        ? 'Giáo viên'
        : 'admin (Quản trị viên)';

    return {
      ok: true as const,
      message: `Đã cập nhật vai trò của "${target.displayName}" thành ${nextRoleLabel}.`,
    };
  }

  public deleteAdminAccount(token: string, usernameInput: string) {
    const sess = this.requireOwnerSession(token);
    const targetUsername = normalizeTeacherUsername(usernameInput || '');
    const spaceless = targetUsername.replace(/\s+/g, '');
    if (
      targetUsername === sess.username ||
      spaceless === String(sess.username || '').replace(/\s+/g, '')
    ) {
      return {
        ok: false as const,
        message: 'Không thể tự xóa tài khoản Owner đang đăng nhập.',
      };
    }

    const idx = this.teachers.findIndex(
      (t) =>
        t.classId === sess.classId &&
        (t.username === targetUsername || t.username.replace(/\s+/g, '') === spaceless)
    );
    if (idx < 0) {
      return { ok: false as const, message: 'Không tìm thấy tài khoản quản trị cần xóa.' };
    }

    const target = this.teachers[idx];
    if (target.adminRole === 'OWNER') {
      const ownerCount = this.teachers.filter(
        (t) => t.classId === sess.classId && t.adminRole === 'OWNER'
      ).length;
      if (ownerCount <= 1) {
        return { ok: false as const, message: 'Không thể xóa tài khoản Owner duy nhất của lớp.' };
      }
    }

    this.teachers.splice(idx, 1);
    this.revokeTeacherSessions(sess.classId, target.username);

    return {
      ok: true as const,
      message: `Đã xóa tài khoản "${target.displayName}" (${target.username}).`,
    };
  }

  /**
   * Tạo đồng loạt tài khoản & mật khẩu cho Học sinh, Giáo viên và admin từ danh sách tải lên.
   * - Học sinh: mọi tài khoản Giáo viên / admin / Owner đều tạo được cho lớp mình quản lý.
   * - Giáo viên & admin: chỉ tài khoản Owner mới được cấp quyền tạo.
   */
  public bulkCreateAccounts(token: string, rows: ParsedBulkAccountRow[]) {
    const sess = this.requireSession(token, 'TEACHER');
    const callerTeacher = this.teachers.find(
      (t) => t.classId === sess.classId && t.username === sess.username
    );
    const callerRole: AdminRole = callerTeacher?.adminRole || sess.adminRole || 'TEACHER';
    const isOwner = callerRole === 'OWNER';

    if (!Array.isArray(rows) || rows.length === 0) {
      return {
        ok: false as const,
        createdAccounts: [] as CreatedAccountSummary[],
        skippedCount: 0,
        errors: ['Danh sách tải lên chưa có dòng hợp lệ nào.'],
        message: 'Danh sách tải lên chưa có dòng hợp lệ nào.',
      };
    }

    const allowedClassIds = new Set(
      this.teachers.filter((t) => t.username === sess.username).map((t) => t.classId)
    );
    allowedClassIds.add(sess.classId);

    const createdAccounts: CreatedAccountSummary[] = [];
    const errors: string[] = [];
    const nowIso = new Date(this.nowFn()).toISOString();

    for (const row of rows) {
      const fullName = String(row.fullName || '').trim();
      if (fullName.length < 2) {
        errors.push(`Dòng ${row.rowNumber}: Thiếu họ và tên hợp lệ.`);
        continue;
      }

      const requestedClass = String(row.classId || sess.classId).trim().toUpperCase() || sess.classId;
      if (!allowedClassIds.has(requestedClass)) {
        errors.push(
          `Dòng ${row.rowNumber} (${fullName}): Tài khoản hiện tại chưa quản lý lớp ${requestedClass}.`
        );
        continue;
      }

      if (row.role === 'STUDENT') {
        let pin = '';
        const customPin = String(row.customPassword || '').trim();
        if (customPin) {
          const check = validatePin(customPin);
          if (!check.ok) {
            errors.push(`Dòng ${row.rowNumber} (${fullName}): ${check.message}`);
            continue;
          }
          pin = customPin;
        } else {
          pin = generateStrongPin();
        }

        let sid = String(row.loginId || '').trim().toLowerCase();
        if (!sid) {
          const base =
            normalizeText(fullName.replace(/\([^)]*\)/g, ''))
              .replace(/[^a-z0-9]+/g, '')
              .slice(0, 18) || 'hocsinh';
          const suffix = requestedClass.toLowerCase();
          sid = `${base}.${suffix}`;
          let counter = 2;
          while (this.students.some((s) => s.classId === requestedClass && s.studentId === sid)) {
            sid = `${base}${counter}.${suffix}`;
            counter++;
          }
        } else if (this.students.some((s) => s.classId === requestedClass && s.studentId === sid)) {
          errors.push(`Dòng ${row.rowNumber} (${fullName}): Mã học sinh "${sid}" đã tồn tại ở lớp ${requestedClass}.`);
          continue;
        }

        this.addStudentInternal(requestedClass, sid, fullName, pin);
        createdAccounts.push({
          classId: requestedClass,
          role: 'STUDENT',
          roleLabel: BULK_ROLE_LABELS.STUDENT,
          fullName,
          loginId: sid,
          password: pin,
          createdAt: nowIso,
          createdBy: sess.displayName || sess.username || 'Giáo viên',
        });
        continue;
      }

      // TEACHER hoặc ADMIN
      if (!isOwner) {
        errors.push(
          `Dòng ${row.rowNumber} (${fullName}): Chỉ tài khoản Owner mới có quyền tạo tài khoản ${BULK_ROLE_LABELS[row.role]}.`
        );
        continue;
      }

      let uname = normalizeTeacherUsername(row.loginId || '');
      if (!uname) {
        const cleanParts = normalizeText(fullName.replace(/\([^)]*\)/g, ''))
          .replace(/[^a-z0-9\s]+/g, ' ')
          .trim()
          .split(/\s+/)
          .filter(Boolean);
        const baseUname =
          cleanParts.length >= 2
            ? `${cleanParts[0]} ${cleanParts[cleanParts.length - 1]}`.slice(0, 28)
            : (cleanParts[0] || (row.role === 'ADMIN' ? 'admin' : 'giaovien')).slice(0, 24);
        uname = baseUname.length >= 3 ? baseUname : `${baseUname}01`;
        let counter = 2;
        while (
          this.teachers.some(
            (t) =>
              t.classId === requestedClass &&
              (t.username === uname || t.username.replace(/\s+/g, '') === uname.replace(/\s+/g, ''))
          )
        ) {
          uname = `${baseUname} ${counter}`;
          counter++;
        }
      } else if (!isValidTeacherUsername(uname)) {
        errors.push(`Dòng ${row.rowNumber} (${fullName}): Tên đăng nhập "${uname}" không hợp lệ.`);
        continue;
      } else if (
        this.teachers.some(
          (t) =>
            t.classId === requestedClass &&
            (t.username === uname || t.username.replace(/\s+/g, '') === uname.replace(/\s+/g, ''))
        )
      ) {
        errors.push(`Dòng ${row.rowNumber} (${fullName}): Tài khoản "${uname}" đã tồn tại ở lớp ${requestedClass}.`);
        continue;
      }

      const rawPass = String(row.customPassword || '').trim();
      if (rawPass && rawPass.length < 6) {
        errors.push(`Dòng ${row.rowNumber} (${fullName}): Mật khẩu tối thiểu 6 ký tự.`);
        continue;
      }
      const password = rawPass || generateStrongTeacherPassword(row.role === 'ADMIN' ? 'AD' : 'GV');
      const targetAdminRole: AdminRole = row.role === 'ADMIN' ? 'TEACHER_ADMIN' : 'TEACHER';

      this.addTeacherInternal(requestedClass, uname, fullName, password, false, targetAdminRole);
      createdAccounts.push({
        classId: requestedClass,
        role: row.role,
        roleLabel: BULK_ROLE_LABELS[row.role],
        fullName,
        loginId: uname,
        password,
        createdAt: nowIso,
        createdBy: sess.displayName || sess.username || 'Owner',
      });
    }

    return {
      ok: createdAccounts.length > 0,
      createdAccounts,
      skippedCount: errors.length,
      errors,
      message:
        createdAccounts.length > 0
          ? `Đã tạo thành công ${createdAccounts.length} tài khoản${
              errors.length > 0 ? ` (bỏ qua ${errors.length} dòng lỗi)` : ''
            }!`
          : errors[0] || 'Không tạo được tài khoản nào từ danh sách.',
    };
  }

  /**
   * Owner xóa & làm mới (reset) từng phần dữ liệu của lớp để tạo mới từ đầu
   * mà không ảnh hưởng tới các phần khác và giữ nguyên tài khoản giáo viên.
   */
  public resetClassSection(token: string, section: ResetSectionKey): ResetSectionResult {
    const sess = this.requireOwnerSession(token);
    const classId = sess.classId;

    switch (section) {
      case 'grades': {
        const before = this.grades.length;
        this.grades = this.grades.filter((g) => g.classId !== classId);
        const deleted = before - this.grades.length;
        return {
          ok: true,
          section,
          deletedCount: deleted,
          message: `Đã xóa sạch ${deleted} bảng điểm môn của lớp ${classId}. Cô có thể tải file điểm mới ngay!`,
        };
      }
      case 'studyPlans': {
        const before = this.studyPlans.length;
        this.studyPlans = this.studyPlans.filter((p) => p.classId !== classId);
        const deleted = before - this.studyPlans.length;
        return {
          ok: true,
          section,
          deletedCount: deleted,
          message: `Đã xóa sạch ${deleted} kế hoạch học tập tuần của lớp ${classId}.`,
        };
      }
      case 'comments': {
        const before = this.comments.length;
        this.comments = this.comments.filter((c) => c.classId !== classId);
        const deleted = before - this.comments.length;
        return {
          ok: true,
          section,
          deletedCount: deleted,
          message: `Đã xóa sạch ${deleted} nhận xét của lớp ${classId}.`,
        };
      }
      case 'activities': {
        const before = this.activities.length;
        this.activities = this.activities.filter((a) => a.classId !== classId);
        const deleted = before - this.activities.length;
        return {
          ok: true,
          section,
          deletedCount: deleted,
          message: `Đã xóa sạch ${deleted} sự kiện trong lịch hoạt động lớp ${classId}.`,
        };
      }
      case 'tasks': {
        const before = this.tasks.length;
        this.tasks = this.tasks.filter((t) => t.classId !== classId);
        const deleted = before - this.tasks.length;
        return {
          ok: true,
          section,
          deletedCount: deleted,
          message: `Đã xóa sạch ${deleted} nhiệm vụ tuần của lớp ${classId}.`,
        };
      }
      case 'deadlines': {
        const beforeTasks = this.tasks.length;
        this.tasks = this.tasks.filter((t) => t.classId !== classId);
        const deletedTasks = beforeTasks - this.tasks.length;

        const beforeActs = this.activities.length;
        this.activities = this.activities.filter(
          (a) => !(a.classId === classId && (a.isDeadline || a.category === 'kiem_tra'))
        );
        const deletedDeadlineActs = beforeActs - this.activities.length;
        const deleted = deletedTasks + deletedDeadlineActs;

        return {
          ok: true,
          section,
          deletedCount: deleted,
          message: `Đã xóa sạch ${deleted} mục ghi chú deadline sắp tới (${deletedTasks} nhiệm vụ tuần & ${deletedDeadlineActs} mốc kiểm tra/deadline) của lớp ${classId}.`,
        };
      }
      case 'calendarDocs': {
        const before = this.calendarDocs.length;
        this.calendarDocs = this.calendarDocs.filter((d) => d.classId !== classId);
        const deleted = before - this.calendarDocs.length;
        return {
          ok: true,
          section,
          deletedCount: deleted,
          message: `Đã xóa sạch ${deleted} tài liệu lịch PDF/Ảnh của lớp ${classId}.`,
        };
      }
      case 'photos': {
        const before = this.photos.length;
        this.photos = this.photos.filter((p) => p.classId !== classId);
        const deleted = before - this.photos.length;
        return {
          ok: true,
          section,
          deletedCount: deleted,
          message: `Đã xóa sạch ${deleted} ảnh lớp học của lớp ${classId}.`,
        };
      }
      case 'students': {
        const beforeStudents = this.students.length;
        this.students = this.students.filter((s) => s.classId !== classId);
        const deletedStudents = beforeStudents - this.students.length;

        const beforeGrades = this.grades.length;
        this.grades = this.grades.filter((g) => g.classId !== classId);
        const deletedGrades = beforeGrades - this.grades.length;

        const beforePhotos = this.photos.length;
        this.photos = this.photos.filter((p) => p.classId !== classId);
        const deletedPhotos = beforePhotos - this.photos.length;

        const beforeSelectedComments = this.comments.length;
        this.comments = this.comments.filter(
          (c) => !(c.classId === classId && c.targetType === 'SELECTED')
        );
        const deletedSelectedComments = beforeSelectedComments - this.comments.length;

        this.notifications = this.notifications.filter((n) => n.classId !== classId);
        this.revokeParentSessionsForClass(classId);

        return {
          ok: true,
          section,
          deletedCount: deletedStudents,
          message: `Đã xóa danh sách ${deletedStudents} học sinh lớp ${classId} (kèm ${deletedGrades} bảng điểm, ${deletedSelectedComments} nhận xét riêng, ${deletedPhotos} ảnh gắn thẻ). Cô có thể tải file điểm hoặc danh sách học sinh mới để tự tạo lại tài khoản!`,
        };
      }
      default:
        return { ok: false, message: 'Mục dữ liệu cần reset không hợp lệ.' };
    }
  }

  /**
   * Owner Reset nội dung (giữ danh sách học sinh) hoặc Xóa tổng toàn bộ dữ liệu cũ của lớp.
   * Bắt buộc xác thực bằng chính mật khẩu đăng nhập của tài khoản Owner.
   * Luôn giữ nguyên tài khoản & phiên đăng nhập của giáo viên.
   */
  public resetAllClassData(
    token: string,
    payload: { mode: ResetAllMode; password: string }
  ): ResetAllResult {
    const sess = this.requireOwnerSession(token);
    const classId = sess.classId;
    const mode: ResetAllMode = payload?.mode === 'all' ? 'all' : 'content_only';
    const rawPassword = String(payload?.password ?? '');

    const ownerTeacher = this.teachers.find(
      (t) => t.classId === classId && t.username === sess.username
    );
    if (!rawPassword || !ownerTeacher || !verifyPassword(rawPassword, ownerTeacher.salt, ownerTeacher.passwordHash)) {
      return {
        ok: false,
        message: 'Mật khẩu xác nhận chưa chính xác. Vui lòng nhập đúng mật khẩu đăng nhập tài khoản Owner của cô.',
      };
    }

    const beforeGrades = this.grades.length;
    this.grades = this.grades.filter((g) => g.classId !== classId);
    const deletedGrades = beforeGrades - this.grades.length;

    const beforePlans = this.studyPlans.length;
    this.studyPlans = this.studyPlans.filter((p) => p.classId !== classId);
    const deletedPlans = beforePlans - this.studyPlans.length;

    const beforeComments = this.comments.length;
    this.comments = this.comments.filter((c) => c.classId !== classId);
    const deletedComments = beforeComments - this.comments.length;

    const beforeActivities = this.activities.length;
    this.activities = this.activities.filter((a) => a.classId !== classId);
    const deletedActivities = beforeActivities - this.activities.length;

    const beforeTasks = this.tasks.length;
    this.tasks = this.tasks.filter((t) => t.classId !== classId);
    const deletedTasks = beforeTasks - this.tasks.length;

    const beforeDocs = this.calendarDocs.length;
    this.calendarDocs = this.calendarDocs.filter((d) => d.classId !== classId);
    const deletedDocs = beforeDocs - this.calendarDocs.length;

    const beforePhotos = this.photos.length;
    this.photos = this.photos.filter((p) => p.classId !== classId);
    const deletedPhotos = beforePhotos - this.photos.length;

    this.notifications = this.notifications.filter((n) => n.classId !== classId);

    let deletedStudents = 0;
    if (mode === 'all') {
      const beforeStudents = this.students.length;
      this.students = this.students.filter((s) => s.classId !== classId);
      deletedStudents = beforeStudents - this.students.length;
      this.schoolYearStartByClass.delete(classId);
      this.revokeParentSessionsForClass(classId);
    }

    const totalDeleted =
      deletedGrades +
      deletedPlans +
      deletedComments +
      deletedActivities +
      deletedTasks +
      deletedDocs +
      deletedPhotos +
      deletedStudents;

    const deletedSummary: ResetAllDeletedSummary = {
      grades: deletedGrades,
      studyPlans: deletedPlans,
      comments: deletedComments,
      activities: deletedActivities,
      tasks: deletedTasks,
      calendarDocs: deletedDocs,
      photos: deletedPhotos,
      students: deletedStudents,
      totalDeleted,
    };

    return {
      ok: true,
      mode,
      deletedSummary,
      message:
        mode === 'all'
          ? `Đã xóa tổng toàn bộ ${totalDeleted} bản ghi dữ liệu cũ của lớp ${classId} (bao gồm ${deletedStudents} học sinh). Tài khoản Owner vẫn được giữ nguyên để cô tạo lớp mới từ đầu!`
          : `Đã reset toàn bộ ${totalDeleted} bản ghi nội dung cũ của lớp ${classId} và giữ nguyên danh sách học sinh cùng Password hiện tại!`,
    };
  }
}

export function formatDueCountdown(dueDateStr: string, nowDate: Date = new Date()): {
  label: string;
  status: 'upcoming' | 'today' | 'overdue';
  daysLeft: number;
} {
  const today = new Date(nowDate.getFullYear(), nowDate.getMonth(), nowDate.getDate());
  const parts = String(dueDateStr).split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) {
    return { label: dueDateStr, status: 'upcoming', daysLeft: 999 };
  }
  const due = new Date(parts[0], parts[1] - 1, parts[2]);
  const diffDays = Math.round((due.getTime() - today.getTime()) / 86400000);
  if (diffDays > 0) return { label: `Còn ${diffDays} ngày`, status: 'upcoming', daysLeft: diffDays };
  if (diffDays === 0) return { label: 'Hạn hôm nay', status: 'today', daysLeft: 0 };
  return { label: `Đã quá hạn ${Math.abs(diffDays)} ngày`, status: 'overdue', daysLeft: diffDays };
}

/**
 * Tổng hợp các mốc deadline sắp tới (từ Nhiệm vụ tuần + Lịch hoạt động đánh dấu deadline/kiểm tra),
 * sắp xếp theo thứ tự gần nhất ở trên cùng để phụ huynh theo dõi dễ dàng.
 */
export function buildUpcomingDeadlines(
  tasks: TaskRecord[],
  activities: ActivityRecord[],
  nowDate: Date = new Date()
): UpcomingDeadlineItem[] {
  const items: UpcomingDeadlineItem[] = [];

  for (const t of tasks) {
    const cd = formatDueCountdown(t.dueDate, nowDate);
    if (cd.daysLeft < 0) continue;
    items.push({
      id: `task-${t.id}`,
      source: 'task',
      title: t.title,
      dueDate: t.dueDate,
      timeLabel: 'Nhiệm vụ tuần',
      note: t.description || 'Hoàn thành và nộp bài đúng hạn giúp cô nhé.',
      authorName: t.authorName,
      daysLeft: cd.daysLeft,
      countdownLabel: cd.daysLeft === 0 ? 'Hôm nay' : `Còn ${cd.daysLeft} ngày`,
      urgency: cd.daysLeft === 0 ? 'today' : cd.daysLeft <= 3 ? 'urgent' : 'upcoming',
    });
  }

  for (const a of activities) {
    if (!a.isDeadline && a.category !== 'kiem_tra') continue;
    const cd = formatDueCountdown(a.eventDate, nowDate);
    if (cd.daysLeft < 0) continue;
    items.push({
      id: `act-${a.id}`,
      source: 'activity',
      title: a.title,
      dueDate: a.eventDate,
      timeLabel: a.timeLabel || 'Lịch lớp',
      note: a.note || `Địa điểm: ${a.location}`,
      authorName: a.authorName,
      daysLeft: cd.daysLeft,
      countdownLabel: cd.daysLeft === 0 ? 'Hôm nay' : `Còn ${cd.daysLeft} ngày`,
      urgency: cd.daysLeft === 0 ? 'today' : cd.daysLeft <= 3 ? 'urgent' : 'upcoming',
    });
  }

  return items.sort((a, b) => a.daysLeft - b.daysLeft || a.dueDate.localeCompare(b.dueDate));
}

function isoDateOffset(daysFromToday: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysFromToday);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export interface SeededEngineOptions {
  ownerInitialPassword?: string;
  autoGenerateOwnerPassword?: boolean;
  persistedTeachers?: PersistedTeacherCredential[];
}

export function createSeededDemoEngine(options?: SeededEngineOptions): ContactBookEngine {
  const engine = new ContactBookEngine();

  // 8 học sinh lớp 5I3 (có 2 bé trùng biệt danh Annie để kiểm chứng phân biệt bằng Password)
  engine.addStudentInternal('5I3', 'minhanh.5i3', 'Nguyễn Minh Anh (Annie)', '482915');
  engine.addStudentInternal('5I3', 'baoanh.5i3', 'Trần Bảo Anh (Annie)', '739204');
  engine.addStudentInternal('5I3', 'giabao.5i3', 'Lê Gia Bảo (Ben)', '518392');
  engine.addStudentInternal('5I3', 'khanhlinh.5i3', 'Phạm Khánh Linh (Chloe)', '826419');
  engine.addStudentInternal('5I3', 'ducminh.5i3', 'Hoàng Đức Minh (Leo)', '640827');
  engine.addStudentInternal('5I3', 'thaochi.5i3', 'Vũ Thảo Chi (Mia)', '295738');
  engine.addStudentInternal('5I3', 'nhatnam.5i3', 'Đặng Nhật Nam (Noah)', '904716');
  engine.addStudentInternal('5I3', 'haianh.5i3', 'Bùi Hải Anh (Sophie)', '357148');

  // Ngày bắt đầu năm học mặc định lớp 5I3 (Thứ 2 ngày 07/09/2026)
  engine.setSchoolYearStartInternal('5I3', '2026-09-07');

  // Tài khoản quản trị lớp 5I3: Owner là "ms phung" (password tự tạo & lưu trữ), kèm tài khoản admin
  const initialOwnerPwd =
    options?.ownerInitialPassword ||
    (options?.autoGenerateOwnerPassword ? generateStrongTeacherPassword('MP') : 'GV5I399');
  engine.addTeacherInternal('5I3', OWNER_CANONICAL_USERNAME, 'Cô Phụng', initialOwnerPwd, true, 'OWNER');
  engine.setInitialOwnerPasswordInternal(initialOwnerPwd);
  engine.addTeacherInternal('5I3', 'trogiang', 'Cô Lan Anh (admin)', 'Admin5I3!', false, 'TEACHER_ADMIN');

  if (options?.persistedTeachers && options.persistedTeachers.length > 0) {
    engine.importPersistedTeacherCredentials(options.persistedTeachers);
  }

  // Điểm số 4 Kỳ học (Kỳ 1, Kỳ 2, Kỳ 3 đang học, Kỳ 4 chưa có điểm)
  engine.seedGradeInternal('5I3', 'minhanh.5i3', 'English ESL', 'Ms. Phụng', '2026-2027 HK1', [8.5, 9, 8.5, 9, 8.5, 9]);
  engine.seedGradeInternal('5I3', 'minhanh.5i3', 'Flyers', 'Mr. David Thompson', '2026-2027 HK1', [8, 8.5, 9, 8.5, 8.5, 9]);
  engine.seedGradeInternal('5I3', 'minhanh.5i3', 'Science ESL', 'Ms. Lan Anh', '2026-2027 HK1', [8.5, 9, 8.5, 9, 8.5, 9]);

  engine.seedGradeInternal('5I3', 'minhanh.5i3', 'English ESL', 'Ms. Phụng', '2026-2027 HK2', [9.5, 9, 10, 9.5, 9, 9.5]);
  engine.seedGradeInternal('5I3', 'minhanh.5i3', 'Flyers', 'Mr. David Thompson', '2026-2027 HK2', [9, 10, 9, 9.5, 9, 9.5]);
  engine.seedGradeInternal('5I3', 'minhanh.5i3', 'Science ESL', 'Ms. Lan Anh', '2026-2027 HK2', [9, 9.5, 'E', 9, 9, '']);

  engine.seedGradeInternal('5I3', 'minhanh.5i3', 'English ESL', 'Ms. Phụng', '2026-2027 HK3', [9, 9.5, '', '', '', '']);
  engine.seedGradeInternal('5I3', 'minhanh.5i3', 'Flyers', 'Mr. David Thompson', '2026-2027 HK3', [8.5, 9, '', '', '', '']);

  engine.seedGradeInternal('5I3', 'baoanh.5i3', 'English ESL', 'Ms. Phụng', '2026-2027 HK1', [8, 8.5, 8, 8.5, 8, 8.5]);
  engine.seedGradeInternal('5I3', 'baoanh.5i3', 'English ESL', 'Ms. Phụng', '2026-2027 HK2', [8.5, 8, 'E', 9, 8.5, 9]);
  engine.seedGradeInternal('5I3', 'baoanh.5i3', 'Flyers', 'Mr. David Thompson', '2026-2027 HK2', [9, 8.5, 8, 8.5, 8, 8.5]);
  engine.seedGradeInternal('5I3', 'baoanh.5i3', 'Science ESL', 'Ms. Lan Anh', '2026-2027 HK2', [8, 8.5, 8, 8.5, 8, 8.5]);

  engine.seedGradeInternal('5I3', 'giabao.5i3', 'English ESL', 'Ms. Phụng', '2026-2027 HK2', [7.5, 8, 7, 8.5, 7.5, 8]);
  engine.seedGradeInternal('5I3', 'nhatnam.5i3', 'English ESL', 'Ms. Phụng', '2026-2027 HK2', [4.5, 5.5, 6, 6.5, 5, 6]);

  // Nhận xét hằng ngày
  engine.seedCommentInternal({
    id: 'CMT_1001',
    classId: '5I3',
    targetType: 'SELECTED',
    studentIds: ['minhanh.5i3'],
    content: 'Hôm nay Annie Minh Anh đọc truyện tiếng Anh rất tự tin, phát âm đuôi rõ ràng và còn giúp bạn ngồi cạnh sửa lỗi ngữ pháp nữa 🌟',
    authorName: 'Cô Phụng',
    createdAt: `${isoDateOffset(0)}T08:45:00.000Z`,
  });
  engine.seedCommentInternal({
    id: 'CMT_1002',
    classId: '5I3',
    targetType: 'SELECTED',
    studentIds: ['baoanh.5i3'],
    content: 'Bảo Anh (Annie) hôm nay vẽ sơ đồ tư duy từ vựng Unit 6 rất sáng tạo và gọn gàng. Cô khen con nhé ✨',
    authorName: 'Cô Phụng',
    createdAt: `${isoDateOffset(0)}T08:30:00.000Z`,
  });
  engine.seedCommentInternal({
    id: 'CMT_1003',
    classId: '5I3',
    targetType: 'ALL',
    studentIds: [],
    content: 'Cả lớp 5I3 tuần này hoàn thành dự án Science ESL rất sôi nổi! Nhờ ba mẹ nhắc các con mang sổ từ vựng vào thứ Sáu nhé 🌸',
    authorName: 'Cô Phụng',
    createdAt: `${isoDateOffset(-1)}T09:15:00.000Z`,
  });

  // Nhiệm vụ tuần
  engine.seedTaskInternal({
    id: 'TSK_2001',
    classId: '5I3',
    title: 'Quay video đọc truyện Unit 6 (2 phút)',
    description: 'Các con chọn 1 trang truyện yêu thích trong sách Flyers, đọc to rõ và nhờ ba mẹ quay gửi cô nhé.',
    dueDate: isoDateOffset(3),
    noteColor: 'pink',
    authorName: 'Cô Phụng',
    createdAt: `${isoDateOffset(-1)}T07:00:00.000Z`,
  });
  engine.seedTaskInternal({
    id: 'TSK_2002',
    classId: '5I3',
    title: 'Hoàn thành phiếu thí nghiệm hạt nảy mầm',
    description: 'Quan sát chậu đậu xanh ở nhà và ghi lại chiều cao thân cây vào bảng trang 14 Science ESL.',
    dueDate: isoDateOffset(0),
    noteColor: 'yellow',
    authorName: 'Ms. Lan Anh',
    createdAt: `${isoDateOffset(-3)}T07:00:00.000Z`,
  });
  engine.seedTaskInternal({
    id: 'TSK_2003',
    classId: '5I3',
    title: 'Ôn tập 15 từ vựng chủ đề Weather & Transport',
    description: 'Ôn lại cách viết chính tả các từ đã làm poster trên lớp để chuẩn bị kiểm tra mini quiz.',
    dueDate: isoDateOffset(-2),
    noteColor: 'mint',
    authorName: 'Cô Phụng',
    createdAt: `${isoDateOffset(-6)}T07:00:00.000Z`,
  });

  // Lịch hoạt động & mốc deadline sắp tới của lớp 5I3
  engine.seedActivityInternal({
    id: 'ACT_4001',
    classId: '5I3',
    title: 'Kiểm tra Speaking & Reading giữa kỳ Flyers',
    eventDate: isoDateOffset(2),
    timeLabel: '08:30 – 10:00',
    category: 'kiem_tra',
    location: 'Phòng học 5I3',
    note: 'Ba mẹ nhắc bé ôn 3 bộ thẻ tranh Unit 5–6 và mang bút chì 2B, gôm tẩy nhé.',
    isDeadline: true,
    authorName: 'Mr. David Thompson',
    createdAt: `${isoDateOffset(-2)}T07:00:00.000Z`,
  });
  engine.seedActivityInternal({
    id: 'ACT_4002',
    classId: '5I3',
    title: 'Hạn nộp Poster Dự án Science ESL (nhóm)',
    eventDate: isoDateOffset(4),
    timeLabel: 'Trước 15:30',
    category: 'hoc_tap',
    location: 'Phòng thí nghiệm STEM',
    note: 'Bé mang theo giấy A3 đã vẽ phần minh họa và bảng ghi chép thực hành hạt nảy mầm.',
    isDeadline: true,
    authorName: 'Ms. Lan Anh',
    createdAt: `${isoDateOffset(-1)}T08:00:00.000Z`,
  });
  engine.seedActivityInternal({
    id: 'ACT_4003',
    classId: '5I3',
    title: 'Ngày hội Kể chuyện tiếng Anh & Trang trí góc đọc',
    eventDate: isoDateOffset(6),
    timeLabel: '09:00 – 11:00',
    category: 'su_kien',
    location: 'Hội trường tầng 2',
    note: 'Các con mặc áo đồng phục lớp 5I3 và mang theo 1 quyển truyện tiếng Anh yêu thích để trao đổi.',
    isDeadline: false,
    authorName: 'Cô Phụng',
    createdAt: `${isoDateOffset(-1)}T09:00:00.000Z`,
  });
  engine.seedActivityInternal({
    id: 'ACT_4004',
    classId: '5I3',
    title: 'Dã ngoại Vườn thực vật & Trò chơi đồng đội',
    eventDate: isoDateOffset(11),
    timeLabel: '07:45 – 15:00',
    category: 'ngoai_khoa',
    location: 'Công viên Thảo Cầm Viên',
    note: 'Ba mẹ chuẩn bị nón rộng vành, bình nước cá nhân và giày thể thao êm chân cho bé.',
    isDeadline: false,
    authorName: 'Cô Phụng',
    createdAt: `${isoDateOffset(0)}T07:30:00.000Z`,
  });

  // Ảnh lớp học (gắn thẻ riêng từng nhóm học sinh để kiểm chứng bảo mật)
  engine.seedPhotoInternal({
    id: 'PHT_3001',
    classId: '5I3',
    privateAssetUrl: DEMO_PHOTO_ASSETS.storytelling,
    caption: 'Giờ kể chuyện tiếng Anh “The Jungle Adventure” cùng cô Phụng 📖',
    taggedStudentIds: ['minhanh.5i3', 'baoanh.5i3', 'giabao.5i3', 'khanhlinh.5i3'],
    authorName: 'Cô Phụng',
    createdAt: `${isoDateOffset(0)}T06:30:00.000Z`,
  });
  engine.seedPhotoInternal({
    id: 'PHT_3002',
    classId: '5I3',
    privateAssetUrl: DEMO_PHOTO_ASSETS.science,
    caption: 'Nhóm thực hành thí nghiệm núi lửa & quan sát hạt đậu xanh 🔬',
    taggedStudentIds: ['minhanh.5i3', 'ducminh.5i3', 'thaochi.5i3'],
    authorName: 'Ms. Lan Anh',
    createdAt: `${isoDateOffset(-1)}T06:00:00.000Z`,
  });
  engine.seedPhotoInternal({
    id: 'PHT_3003',
    classId: '5I3',
    privateAssetUrl: DEMO_PHOTO_ASSETS.posters,
    caption: 'Các bạn khoe poster từ vựng Weather, Food, Transport & Animal ⭐',
    taggedStudentIds: ['baoanh.5i3', 'giabao.5i3', 'nhatnam.5i3', 'haianh.5i3'],
    authorName: 'Cô Phụng',
    createdAt: `${isoDateOffset(-2)}T05:45:00.000Z`,
  });

  // Tài liệu Lịch năm học toàn trường 2026-2027 (IGC Thái Bình Dương - PDF chính thức)
  engine.seedCalendarDocInternal({
    id: 'CAL_2026_SCHOOL',
    classId: '5I3',
    scope: 'SCHOOL',
    title: 'Lịch năm học 2026–2027 · IGC Thái Bình Dương',
    academicYear: '2026–2027',
    note: 'Lịch nghỉ lễ, tuần lễ kiểm tra chương trình Quốc tế, thi học kỳ, Cambridge Checkpoint và các lễ hội toàn trường.',
    fileName: 'School_Year_Calendar_2026-2027.pdf',
    mimeType: 'application/pdf',
    privateAssetUrl: SAMPLE_SCHOOL_CALENDAR_PDF_PATH,
    fileSizeBytes: 540000,
    authorName: 'Cô Phụng',
    createdAt: `${isoDateOffset(-3)}T07:00:00.000Z`,
  });

  // Kế hoạch học tập tuần mẫu (Tuần 8 & Tuần 7 · Kỳ học 2, khớp 2 tệp ví dụ lớp 5I3)
  for (const plan of createSeededWeeklyStudyPlans('5I3')) {
    engine.seedStudyPlanInternal(plan);
  }

  // Thông báo mẫu chưa đọc cho phụ huynh lớp 5I3 khi mở sổ liên lạc lần đầu
  engine.seedNotificationInternal({
    id: 'NTF_DEMO_1',
    classId: '5I3',
    studentId: 'minhanh.5i3',
    category: 'studyPlan',
    title: 'Kế hoạch học tập mới: Tuần 8 · Kỳ học 2',
    body: 'Cô Phụng vừa đăng lịch học từng ngày & lịch Summative Test tuần 30/11 – 04/12.',
    targetTab: 'studyPlan',
    createdAt: `${isoDateOffset(-1)}T16:10:00.000Z`,
    readAt: '',
    isRead: false,
  });
  engine.seedNotificationInternal({
    id: 'NTF_DEMO_2',
    classId: '5I3',
    studentId: 'minhanh.5i3',
    category: 'grade',
    title: 'Cập nhật điểm 2026-2027 HK2',
    body: 'Cô Phụng vừa cập nhật bảng điểm môn English ESL, Flyers và Science ESL cho bé.',
    targetTab: 'grades',
    createdAt: `${isoDateOffset(0)}T07:30:00.000Z`,
    readAt: '',
    isRead: false,
  });
  engine.seedNotificationInternal({
    id: 'NTF_DEMO_3',
    classId: '5I3',
    studentId: 'minhanh.5i3',
    category: 'comment',
    title: 'Nhận xét mới từ Cô Phụng',
    body: 'Hôm nay Annie Minh Anh đọc truyện tiếng Anh rất tự tin, phát âm đuôi rõ ràng và còn giúp bạn ngồi cạnh sửa lỗi ngữ pháp nữa 🌟',
    targetTab: 'comments',
    createdAt: `${isoDateOffset(0)}T08:45:00.000Z`,
    readAt: '',
    isRead: false,
  });
  engine.seedNotificationInternal({
    id: 'NTF_DEMO_4',
    classId: '5I3',
    studentId: 'baoanh.5i3',
    category: 'comment',
    title: 'Nhận xét mới từ Cô Phụng',
    body: 'Bảo Anh (Annie) hôm nay vẽ sơ đồ tư duy từ vựng Unit 6 rất sáng tạo và gọn gàng. Cô khen con nhé ✨',
    targetTab: 'comments',
    createdAt: `${isoDateOffset(0)}T08:30:00.000Z`,
    readAt: '',
    isRead: false,
  });

  return engine;
}
