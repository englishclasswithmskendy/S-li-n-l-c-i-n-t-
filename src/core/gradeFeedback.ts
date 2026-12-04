import { ScoreValue } from './gradeParser';

export interface GradeTopics {
  cw1: string;
  cw2: string;
  cw3: string;
  cw4: string;
  midTerm: string;
  finalScore: string;
}

export const DEFAULT_GRADE_TOPICS: GradeTopics = {
  cw1: 'Bài kiểm tra thường xuyên 1',
  cw2: 'Bài kiểm tra thường xuyên 2',
  cw3: 'Bài kiểm tra thường xuyên 3',
  cw4: 'Bài kiểm tra thường xuyên 4',
  midTerm: 'Kiểm tra Giữa kỳ',
  finalScore: 'Kiểm tra Cuối kỳ',
};

export const DEFAULT_SUBJECT_TOPICS: Record<string, GradeTopics> = {
  'english esl': {
    cw1: 'Từ vựng & Phát âm Unit 5',
    cw2: 'Ngữ pháp Thì quá khứ',
    cw3: 'Đọc hiểu truyện ngắn',
    cw4: 'Viết đoạn văn miêu tả',
    midTerm: 'Nghe – Đọc – Viết Giữa kỳ',
    finalScore: 'Tổng hợp 4 kỹ năng Cuối kỳ',
  },
  flyers: {
    cw1: 'Listening Part 1–3',
    cw2: 'Reading & Writing Part 1–4',
    cw3: 'Speaking · Kể chuyện tranh',
    cw4: 'Từ vựng Weather & Travel',
    midTerm: 'Thi thử Flyers Giữa kỳ',
    finalScore: 'Thi thử Flyers 3 kỹ năng',
  },
  'science esl': {
    cw1: 'Thực hành Hạt nảy mầm',
    cw2: 'Từ vựng Khoa học Tự nhiên',
    cw3: 'Báo cáo Quan sát thực địa',
    cw4: 'Poster Dự án nhóm STEM',
    midTerm: 'Lý thuyết & Thí nghiệm GK',
    finalScore: 'Đánh giá Dự án & Kiến thức CK',
  },
};

export function resolveGradeTopics(
  subject: string,
  partial?: Partial<GradeTopics>
): GradeTopics {
  const key = String(subject || '').trim().toLowerCase();
  const base = DEFAULT_SUBJECT_TOPICS[key] || DEFAULT_GRADE_TOPICS;
  return {
    cw1: (partial?.cw1 || '').trim() || base.cw1,
    cw2: (partial?.cw2 || '').trim() || base.cw2,
    cw3: (partial?.cw3 || '').trim() || base.cw3,
    cw4: (partial?.cw4 || '').trim() || base.cw4,
    midTerm: (partial?.midTerm || '').trim() || base.midTerm,
    finalScore: (partial?.finalScore || '').trim() || base.finalScore,
  };
}

export interface FeedbackScoreItem {
  subject: string;
  columnLabel: string;
  topic: string;
  score: number;
}

export interface StudentAutoFeedbackDraft {
  studentId: string;
  studentName: string;
  term: string;
  level: 'needs_focus' | 'reinforce' | 'excellent';
  levelLabel: string;
  weakItems: FeedbackScoreItem[];
  reinforceItems: FeedbackScoreItem[];
  strongItems: FeedbackScoreItem[];
  excusedItems: Array<{ subject: string; columnLabel: string; topic: string }>;
  suggestedComment: string;
}

export interface GradeFeedbackSourceRow {
  studentId: string;
  studentName: string;
  subject: string;
  cw1: ScoreValue;
  cw2: ScoreValue;
  cw3: ScoreValue;
  cw4: ScoreValue;
  midTerm: ScoreValue;
  finalScore: ScoreValue;
  topics?: Partial<GradeTopics>;
}

const SCORE_FIELDS: Array<{
  key: keyof GradeTopics;
  label: string;
}> = [
  { key: 'cw1', label: 'TX 1' },
  { key: 'cw2', label: 'TX 2' },
  { key: 'cw3', label: 'TX 3' },
  { key: 'cw4', label: 'TX 4' },
  { key: 'midTerm', label: 'Giữa kỳ' },
  { key: 'finalScore', label: 'Cuối kỳ' },
];

function formatItemList(items: FeedbackScoreItem[], maxCount = 4): string {
  const sliced = items.slice(0, maxCount);
  const text = sliced
    .map((it) => `${it.subject} – ${it.topic} (${it.score})`)
    .join('; ');
  return items.length > maxCount ? `${text} và ${items.length - maxCount} phần khác` : text;
}

/**
 * Tự động phân tích điểm số + tên nội dung kiểm tra của từng học sinh để tạo gợi ý nhận xét
 * về các nội dung con cần cải thiện / củng cố, gửi cho giáo viên xem & xác nhận đăng.
 */
export function generateAutoFeedbackForStudents(
  records: GradeFeedbackSourceRow[],
  term: string
): StudentAutoFeedbackDraft[] {
  const grouped = new Map<string, { studentName: string; rows: GradeFeedbackSourceRow[] }>();

  for (const rec of records) {
    const sid = rec.studentId.trim().toLowerCase();
    if (!grouped.has(sid)) {
      grouped.set(sid, { studentName: rec.studentName, rows: [] });
    }
    grouped.get(sid)!.rows.push(rec);
  }

  const drafts: StudentAutoFeedbackDraft[] = [];
  const cleanTerm = term.trim() || 'Kỳ học hiện tại';

  for (const [studentId, group] of grouped.entries()) {
    const weakItems: FeedbackScoreItem[] = [];
    const reinforceItems: FeedbackScoreItem[] = [];
    const strongItems: FeedbackScoreItem[] = [];
    const excusedItems: Array<{ subject: string; columnLabel: string; topic: string }> = [];

    for (const row of group.rows) {
      const topics = resolveGradeTopics(row.subject, row.topics);
      for (const field of SCORE_FIELDS) {
        const val = row[field.key];
        const topic = topics[field.key] || field.label;
        if (val === 'E') {
          excusedItems.push({ subject: row.subject, columnLabel: field.label, topic });
          continue;
        }
        if (typeof val === 'number') {
          const item: FeedbackScoreItem = {
            subject: row.subject,
            columnLabel: field.label,
            topic,
            score: val,
          };
          if (val < 7) {
            weakItems.push(item);
          } else if (val < 8.5) {
            reinforceItems.push(item);
          } else if (val >= 9) {
            strongItems.push(item);
          }
        }
      }
    }

    // Sắp xếp nội dung điểm thấp nhất lên trước để ưu tiên cải thiện
    weakItems.sort((a, b) => a.score - b.score);
    reinforceItems.sort((a, b) => a.score - b.score);
    strongItems.sort((a, b) => b.score - a.score);

    let level: StudentAutoFeedbackDraft['level'];
    let levelLabel: string;
    const parts: string[] = [];

    if (weakItems.length > 0) {
      level = 'needs_focus';
      levelLabel = 'Cần lưu ý ôn tập';
      parts.push(
        `[${cleanTerm}] Ba mẹ cùng con ưu tiên ôn tập và cải thiện các nội dung: ${formatItemList(weakItems)}.`
      );
      if (reinforceItems.length > 0) {
        parts.push(
          `Ngoài ra con có thể luyện thêm nhẹ phần ${formatItemList(reinforceItems, 2)}.`
        );
      }
      if (strongItems.length > 0) {
        parts.push(
          `Cô khen con đã làm tốt ở phần ${strongItems[0].subject} – ${strongItems[0].topic} (${strongItems[0].score}), mình phát huy tiếp nhé 💛`
        );
      } else {
        parts.push(
          'Ba mẹ dành 10–15 phút mỗi tối cùng con xem lại bài và từ vựng, cô sẽ kèm thêm cho con trên lớp nhé 💛'
        );
      }
    } else if (reinforceItems.length > 0) {
      level = 'reinforce';
      levelLabel = 'Củng cố thêm';
      parts.push(
        `[${cleanTerm}] Con nắm kiến thức khá ổn! Để bài làm chắc chắn hơn nữa, ba mẹ gợi ý con ôn thêm phần: ${formatItemList(reinforceItems)}.`
      );
      if (strongItems.length > 0) {
        parts.push(
          `Điểm sáng nổi bật của con là ${formatItemList(strongItems, 2)} 🌟`
        );
      }
    } else {
      level = 'excellent';
      levelLabel = 'Phong độ rất tốt';
      if (strongItems.length > 0) {
        parts.push(
          `[${cleanTerm}] Cô khen con giữ phong độ học tập rất xuất sắc, đặc biệt ở các nội dung: ${formatItemList(strongItems, 3)} 🌟`
        );
        parts.push('Con tiếp tục duy trì thói quen đọc và ôn bài đều đặn nhé!');
      } else {
        parts.push(
          `[${cleanTerm}] Con đang duy trì tiến độ học tập ổn định. Ba mẹ tiếp tục đồng hành cùng con chuẩn bị cho các bài kiểm tra tiếp theo nhé 🌸`
        );
      }
    }

    if (excusedItems.length > 0) {
      const exList = excusedItems
        .slice(0, 2)
        .map((e) => `${e.subject} – ${e.topic}`)
        .join(', ');
      parts.push(`Lưu ý: con có buổi miễn/vắng có phép ở phần ${exList}, ba mẹ cho con xem lại kiến thức bài này nhé.`);
    }

    drafts.push({
      studentId,
      studentName: group.studentName,
      term: cleanTerm,
      level,
      levelLabel,
      weakItems,
      reinforceItems,
      strongItems,
      excusedItems,
      suggestedComment: parts.join(' '),
    });
  }

  const priorityOrder: Record<StudentAutoFeedbackDraft['level'], number> = {
    needs_focus: 0,
    reinforce: 1,
    excellent: 2,
  };
  drafts.sort((a, b) => {
    const diff = priorityOrder[a.level] - priorityOrder[b.level];
    if (diff !== 0) return diff;
    return b.weakItems.length - a.weakItems.length;
  });

  return drafts;
}
