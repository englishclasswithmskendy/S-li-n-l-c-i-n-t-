export const APP_TITLE = 'Ms Phụng · Sổ liên lạc';
export const SCORE_E_MEANING = 'Miễn / Vắng có phép';
export const DEFAULT_CLASS_ID = '5I3';
export const SESSION_TTL_MS = 6 * 60 * 60 * 1000; // 6 giờ
export const MAX_FAILED_ATTEMPTS = 5;
export const LOCKOUT_MINUTES = 15;

export const QUICK_COMMENT_TEMPLATES: string[] = [
  'Con rất tập trung và tích cực phát biểu hôm nay 🌟',
  'Con hoàn thành bài tập trên lớp đầy đủ, trình bày sạch đẹp ✨',
  'Con hợp tác rất vui vẻ và giúp đỡ bạn cùng nhóm 🤝',
  'Hôm nay con tiến bộ rõ rệt phần phát âm tiếng Anh 👏',
  'Con cần chú ý tập trung hơn trong giờ nghe giảng nhé 💛',
  'Con nhớ ôn thêm từ vựng ở nhà 10 phút tối nay nhé 📖',
];

export type NoteColor = 'pink' | 'yellow' | 'mint' | 'sky';

export const NOTE_COLOR_STYLES: Record<
  NoteColor,
  { label: string; bg: string; border: string; accent: string }
> = {
  pink: {
    label: 'Hồng pastel',
    bg: 'bg-[#ffe4ef]',
    border: 'border-pink-200',
    accent: 'text-pink-800',
  },
  yellow: {
    label: 'Vàng nắng',
    bg: 'bg-[#fef3c7]',
    border: 'border-amber-200',
    accent: 'text-amber-900',
  },
  mint: {
    label: 'Xanh bạc hà',
    bg: 'bg-[#d1fae5]',
    border: 'border-emerald-200',
    accent: 'text-emerald-900',
  },
  sky: {
    label: 'Xanh trời',
    bg: 'bg-[#e0f2fe]',
    border: 'border-sky-200',
    accent: 'text-sky-900',
  },
};

export type ActivityCategory = 'hoc_tap' | 'kiem_tra' | 'ngoai_khoa' | 'su_kien';

export const ACTIVITY_CATEGORY_STYLES: Record<
  ActivityCategory,
  { label: string; icon: string; bg: string; border: string; text: string }
> = {
  hoc_tap: {
    label: 'Học tập',
    icon: '📘',
    bg: 'bg-sky-50',
    border: 'border-sky-200',
    text: 'text-sky-900',
  },
  kiem_tra: {
    label: 'Kiểm tra',
    icon: '✍️',
    bg: 'bg-rose-50',
    border: 'border-rose-200',
    text: 'text-rose-900',
  },
  ngoai_khoa: {
    label: 'Ngoại khóa',
    icon: '🌿',
    bg: 'bg-emerald-50',
    border: 'border-emerald-200',
    text: 'text-emerald-900',
  },
  su_kien: {
    label: 'Sự kiện lớp',
    icon: '🎉',
    bg: 'bg-amber-50',
    border: 'border-amber-200',
    text: 'text-amber-900',
  },
};

export interface SubjectVisual {
  icon: string;
  cardBg: string;
  cardBorder: string;
  titleColor: string;
}

export function getSubjectVisual(subject: string): SubjectVisual {
  const s = subject.toLowerCase();
  if (s.includes('flyers')) {
    return {
      icon: '🚀',
      cardBg: 'bg-[#fdf4ff]',
      cardBorder: 'border-fuchsia-200',
      titleColor: 'text-fuchsia-900',
    };
  }
  if (s.includes('science')) {
    return {
      icon: '🔬',
      cardBg: 'bg-[#ecfdf5]',
      cardBorder: 'border-emerald-200',
      titleColor: 'text-emerald-900',
    };
  }
  if (s.includes('math')) {
    return {
      icon: '🧮',
      cardBg: 'bg-[#fffbeb]',
      cardBorder: 'border-amber-200',
      titleColor: 'text-amber-900',
    };
  }
  if (s.includes('english')) {
    return {
      icon: '📘',
      cardBg: 'bg-[#eff6ff]',
      cardBorder: 'border-blue-200',
      titleColor: 'text-blue-900',
    };
  }
  return {
    icon: '📚',
    cardBg: 'bg-[#fff1f2]',
    cardBorder: 'border-rose-200',
    titleColor: 'text-rose-900',
  };
}

export const DEMO_PHOTO_ASSETS = {
  storytelling: '/src/assets/images/classroom_english_storytelling_1796311061261.jpg',
  science: '/src/assets/images/classroom_science_experiment_1796311061704.jpg',
  posters: '/src/assets/images/classroom_art_posters_1796311064071.jpg',
};
