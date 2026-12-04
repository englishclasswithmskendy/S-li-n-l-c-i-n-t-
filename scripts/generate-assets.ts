import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import * as XLSX from 'xlsx';

// ==================== 1. TẠO PNG ICONS CHUẨN (192, 512, MASKABLE 512, APPLE 180) ====================
function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function renderBrandIconPng(size: number, maskable: boolean): Buffer {
  const raw = Buffer.alloc((size * 4 + 1) * size);
  const pad = maskable ? 0.24 : 0.14;
  const bookLeft = size * (pad + 0.04);
  const bookRight = size * (1 - pad - 0.04);
  const bookTop = size * pad;
  const bookBottom = size * (1 - pad);
  const spineRight = bookLeft + (bookRight - bookLeft) * 0.19;
  const cx = (spineRight + bookRight) / 2;
  const cy = bookTop + (bookBottom - bookTop) * 0.42;
  const starR = (bookRight - bookLeft) * 0.22;

  for (let y = 0; y < size; y++) {
    const rowStart = y * (size * 4 + 1);
    raw[rowStart] = 0; // filter byte
    for (let x = 0; x < size; x++) {
      const idx = rowStart + 1 + x * 4;
      const t = (x + y) / (2 * size);
      // Warm rose gradient background (#f472b6 -> #db2777)
      let r = Math.round(244 + (219 - 244) * t);
      let g = Math.round(114 + (39 - 114) * t);
      let b = Math.round(182 + (119 - 182) * t);
      let a = 255;

      // Rounded outer shape for non-maskable icons
      if (!maskable) {
        const corner = size * 0.22;
        const dx = Math.max(corner - x, 0, x - (size - 1 - corner));
        const dy = Math.max(corner - y, 0, y - (size - 1 - corner));
        if (dx * dx + dy * dy > corner * corner) {
          a = 0;
        }
      }

      // Notebook body
      const inBook = x >= bookLeft && x <= bookRight && y >= bookTop && y <= bookBottom;
      if (inBook) {
        const br = size * 0.05;
        const bdx = Math.max(bookLeft + br - x, 0, x - (bookRight - br));
        const bdy = Math.max(bookTop + br - y, 0, y - (bookBottom - br));
        if (bdx * bdx + bdy * bdy <= br * br) {
          if (x <= spineRight) {
            r = 251; g = 207; b = 232; // #fbcfe8 spine
          } else {
            r = 255; g = 255; b = 255; // crisp notebook page
          }
          // Golden star emblem on cover
          const sx = x - cx;
          const sy = y - cy;
          const dist = Math.sqrt(sx * sx + sy * sy);
          const ang = Math.atan2(sy, sx);
          const starWave = starR * (0.68 + 0.32 * Math.cos(5 * (ang + Math.PI / 2)));
          if (dist <= starWave) {
            r = 245; g = 158; b = 11; // #f59e0b
          }
          // Two cute pink horizontal lines below star
          const line1Y = bookTop + (bookBottom - bookTop) * 0.72;
          const line2Y = bookTop + (bookBottom - bookTop) * 0.83;
          const lineH = Math.max(2, size * 0.03);
          if (x > spineRight + size * 0.05 && x < bookRight - size * 0.06 && Math.abs(y - line1Y) <= lineH) {
            r = 249; g = 168; b = 212;
          }
          if (x > spineRight + size * 0.05 && x < bookRight - size * 0.16 && Math.abs(y - line2Y) <= lineH) {
            r = 251; g = 207; b = 232;
          }
        }
      }

      raw[idx] = r;
      raw[idx + 1] = g;
      raw[idx + 2] = b;
      raw[idx + 3] = a;
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

const iconSpecs = [
  { name: 'pwa-192x192.png', size: 192, maskable: false },
  { name: 'pwa-512x512.png', size: 512, maskable: false },
  { name: 'pwa-maskable-512x512.png', size: 512, maskable: true },
  { name: 'apple-touch-icon.png', size: 180, maskable: false },
];

const iconDirs = [
  path.resolve('public'),
  path.resolve('deliverables/pwa-wrapper'),
];

for (const dir of iconDirs) {
  fs.mkdirSync(dir, { recursive: true });
}

for (const spec of iconSpecs) {
  const png = renderBrandIconPng(spec.size, spec.maskable);
  for (const dir of iconDirs) {
    fs.writeFileSync(path.join(dir, spec.name), png);
  }
}

// ==================== 2. TẠO FILE EXCEL MẪU: DanhSach_5I3.xlsx & 2026-2027_5I3_term_2.xlsx ====================
const rosterRows = [
  ['ClassId', 'StudentId', 'FullName', 'Password'],
  ['5I3', 'minhanh.5i3', 'Nguyễn Minh Anh (Annie)', '482915'],
  ['5I3', 'baoanh.5i3', 'Trần Bảo Anh (Annie)', '739204'],
  ['5I3', 'giabao.5i3', 'Lê Gia Bảo (Ben)', '518392'],
  ['5I3', 'khanhlinh.5i3', 'Phạm Khánh Linh (Chloe)', ''],
  ['5I3', 'ducminh.5i3', 'Hoàng Đức Minh (Leo)', '640827'],
  ['5I3', 'thaochi.5i3', 'Vũ Thảo Chi (Mia)', ''],
  ['5I3', 'nhatnam.5i3', 'Đặng Nhật Nam (Noah)', '904716'],
  ['5I3', 'haianh.5i3', 'Bùi Hải Anh (Sophie)', '357148'],
];

const rosterWb = XLSX.utils.book_new();
const rosterWs = XLSX.utils.aoa_to_sheet(rosterRows);
rosterWs['!cols'] = [{ wch: 10 }, { wch: 18 }, { wch: 30 }, { wch: 14 }];
XLSX.utils.book_append_sheet(rosterWb, rosterWs, 'DanhSach');

// File điểm mẫu của trường (2026-2027_5I3_term_2.xlsx)
// Gồm sheet Summary (sẽ bị bỏ qua), 3 sheet môn học (English ESL, Flyers, Science ESL)
// Có thêm 1 dòng học sinh chưa có tài khoản và 1 dòng lỗi điểm ở Science ESL để cô thấy màn hình xem trước hoạt động thật!
const gradeWb = XLSX.utils.book_new();

const summaryRows = [
  ['SCHOOL GRADEBOOK SUMMARY — 2026-2027 TERM 2'],
  ['Class: 5I3', 'Homeroom: Ms. Phụng'],
  [],
  ['Student', 'Email', 'GPA', 'Rank'],
  ['Nguyễn Minh Anh (Annie)', 'minhanh.5i3@school.edu.vn', 9.2, 1],
  ['Trần Bảo Anh (Annie)', 'baoanh.5i3@school.edu.vn', 8.7, 2],
];
XLSX.utils.book_append_sheet(gradeWb, XLSX.utils.aoa_to_sheet(summaryRows), 'Summary');

const englishRows = [
  ['Subject: English ESL', '', 'Teacher: Ms. Phụng', '', 'Class: 5I3'],
  ['Academic Year: 2026-2027 · Term 2'],
  [],
  ['No.', 'Code', 'Full Name', 'Email', 'Coursework 1', 'Coursework 2', 'Coursework 3', 'Coursework 4', 'Mid-term', 'Final', 'Total', 'Grade', 'GPA', 'Rank'],
  [1, '', 'Nguyễn Minh Anh (Annie)', 'minhanh.5i3@school.edu.vn', 9.5, 9, 10, 9.5, 9, 9.5, 9.4, 'A+', 4.0, 1],
  [2, '', 'Trần Bảo Anh (Annie)', 'baoanh.5i3@school.edu.vn', 8.5, 8, 'E', 9, 8.5, 9, 8.6, 'A', 3.7, 2],
  [3, '', 'Lê Gia Bảo (Ben)', 'giabao.5i3@school.edu.vn', 7.5, 8, 7, 8.5, 7.5, 8, 7.8, 'B+', 3.3, 4],
  [4, '', 'Phạm Khánh Linh (Chloe)', 'khanhlinh.5i3@school.edu.vn', 9, 9.5, 9, 'N/A', 9.5, 9, 9.2, 'A+', 4.0, 1],
  [5, '', 'Hoàng Đức Minh (Leo)', 'ducminh.5i3@school.edu.vn', 6.5, 7, 6, 7.5, 6.5, 7, 6.8, 'B', 2.8, 6],
  [6, '', 'Vũ Thảo Chi (Mia)', 'thaochi.5i3@school.edu.vn', 8, 8.5, 9, 8.5, 8, 8.5, 8.4, 'A', 3.6, 3],
  [7, '', 'Đặng Nhật Nam (Noah)', 'nhatnam.5i3@school.edu.vn', 4.5, 5.5, 6, 6.5, 5, 6, 5.6, 'C', 2.2, 8],
  [8, '', 'Bùi Hải Anh (Sophie)', 'haianh.5i3@school.edu.vn', 9, 8.5, 9.5, 9, 9, 9.5, 9.1, 'A+', 3.9, 2],
  [9, '', 'Nguyễn Văn Mới (New)', 'vanmoi.5i3@school.edu.vn', 8, 8, 8, 8, 8, 8, 8.0, 'A', 3.5, 5],
];
XLSX.utils.book_append_sheet(gradeWb, XLSX.utils.aoa_to_sheet(englishRows), 'English ESL');

// Flyers sheet cố tình đảo vị trí cột để chứng minh đọc theo tên tiêu đề, không theo vị trí cố định!
const flyersRows = [
  ['Môn học: Flyers', 'Giáo viên: Mr. David Thompson', 'Class: 5I3'],
  [],
  ['Email', 'Full Name', 'Final', 'Mid-term', 'Coursework 4', 'Coursework 3', 'Coursework 2', 'Coursework 1', 'Total', 'Grade'],
  ['minhanh.5i3@school.edu.vn', 'Nguyễn Minh Anh (Annie)', 9.5, 9, 9.5, 9, 10, 9, 9.3, 'A+'],
  ['baoanh.5i3@school.edu.vn', 'Trần Bảo Anh (Annie)', 8.5, 8, 8.5, 8, 8.5, 9, 8.4, 'A'],
  ['giabao.5i3@school.edu.vn', 'Lê Gia Bảo (Ben)', 8, 7.5, 8, 'N/A', 7.5, 7, 7.6, 'B+'],
  ['khanhlinh.5i3@school.edu.vn', 'Phạm Khánh Linh (Chloe)', 9, 9.5, 9, 9, 9.5, 9, 9.2, 'A+'],
  ['ducminh.5i3@school.edu.vn', 'Hoàng Đức Minh (Leo)', 7, 6.5, 7, 6.5, 7, 6, 6.7, 'B'],
  ['thaochi.5i3@school.edu.vn', 'Vũ Thảo Chi (Mia)', 8.5, 8, 8, 8.5, 'E', 8.5, 8.3, 'A'],
  ['nhatnam.5i3@school.edu.vn', 'Đặng Nhật Nam (Noah)', 6, 5.5, 6, 5, 5.5, 4.5, 5.5, 'C'],
  ['haianh.5i3@school.edu.vn', 'Bùi Hải Anh (Sophie)', 9, 8.5, 9, 9.5, 9, 8.5, 8.9, 'A'],
];
XLSX.utils.book_append_sheet(gradeWb, XLSX.utils.aoa_to_sheet(flyersRows), 'Flyers');

const scienceRows = [
  ['Subject: Science ESL', 'Teacher: Ms. Lan Anh'],
  [],
  ['No.', 'Code', 'Full Name', 'Email', 'Coursework 1', 'Coursework 2', 'Coursework 3', 'Coursework 4', 'Mid-term', 'Final', 'GPA'],
  [1, '', 'Nguyễn Minh Anh (Annie)', 'minhanh.5i3@school.edu.vn', 9, 9.5, 'E', 9, 9, 9.5, 3.9],
  [2, '', 'Trần Bảo Anh (Annie)', 'baoanh.5i3@school.edu.vn', 8, 8.5, 8, 8.5, 8, 8.5, 3.6],
  [3, '', 'Lê Gia Bảo (Ben)', 'giabao.5i3@school.edu.vn', 8.5, 8, 9, 8.5, 8, 8.5, 3.7],
  [4, '', 'Phạm Khánh Linh (Chloe)', 'khanhlinh.5i3@school.edu.vn', 9.5, 9, 9.5, 9, 9.5, '', 3.9],
  [5, '', 'Hoàng Đức Minh (Leo)', 'ducminh.5i3@school.edu.vn', 7, 7.5, 8, 7, 7.5, 7.5, 3.1],
  [6, '', 'Vũ Thảo Chi (Mia)', 'thaochi.5i3@school.edu.vn', 9, 8.5, 9, 9.5, 9, 9, 3.9],
  [7, '', 'Đặng Nhật Nam (Noah)', 'nhatnam.5i3@school.edu.vn', 5.5, 6, 6.5, 6, 5.5, 6.5, 2.5],
  [8, '', 'Bùi Hải Anh (Sophie)', 'haianh.5i3@school.edu.vn', 8.5, 9, 8.5, 9, 8.5, 9, 3.8],
];
XLSX.utils.book_append_sheet(gradeWb, XLSX.utils.aoa_to_sheet(scienceRows), 'Science ESL');

const dlDirs = [
  path.resolve('deliverables'),
  path.resolve('public/downloads'),
];
for (const dir of dlDirs) {
  fs.mkdirSync(dir, { recursive: true });
  XLSX.writeFile(rosterWb, path.join(dir, 'DanhSach_5I3.xlsx'), { bookType: 'xlsx', compression: true });
  XLSX.writeFile(gradeWb, path.join(dir, '2026-2027_5I3_term_2.xlsx'), { bookType: 'xlsx', compression: true });
}

console.log('Generated PWA PNG icons and sample Excel files successfully.');
