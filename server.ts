import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function resolvePort(): number {
  const idx = process.argv.indexOf('--port');
  if (idx !== -1 && process.argv[idx + 1]) {
    const cliPort = Number(process.argv[idx + 1]);
    if (Number.isFinite(cliPort) && cliPort > 0) return cliPort;
  }
  const envPort = Number(process.env.PORT);
  if (Number.isFinite(envPort) && envPort > 0) return envPort;
  return 3000;
}

const PORT = resolvePort();
const distDir = path.resolve(__dirname, 'dist');
const distIndexPath = path.join(distDir, 'index.html');
const hasDistBuild = fs.existsSync(distIndexPath);
const isExplicitDev =
  process.env.NODE_ENV === 'development' ||
  process.env.npm_lifecycle_event === 'dev';
const isProduction =
  process.env.NODE_ENV === 'production' ||
  (!isExplicitDev && hasDistBuild);

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

const STUDY_PLAN_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    title: {
      type: Type.STRING,
      description: 'Vietnamese title, e.g. "Kế hoạch học tập tuần 8 · Kỳ học 2"',
    },
    subtitle: {
      type: Type.STRING,
      description: 'Subtitle including program/class/teacher if present',
    },
    termNumber: {
      type: Type.INTEGER,
      description: 'Academic term number 1..4',
    },
    weekNumber: {
      type: Type.INTEGER,
      description: 'Week number in term 1..8',
    },
    dateRangeLabel: {
      type: Type.STRING,
      description: 'Date range string such as "30/11/2026 – 04/12/2026"',
    },
    holidayBanner: {
      type: Type.STRING,
      description: 'Short summary if any holiday or summative test week applies',
    },
    days: {
      type: Type.ARRAY,
      description: 'All 5 school days Monday (2) through Friday (6)',
      items: {
        type: Type.OBJECT,
        properties: {
          dayOfWeek: {
            type: Type.INTEGER,
            description: '2 for Monday (Thứ 2), 3 for Tuesday, 4 for Wednesday, 5 for Thursday, 6 for Friday',
          },
          dateLabel: {
            type: Type.STRING,
            description: 'Short date such as "30/11" or "01/12"',
          },
          isHoliday: {
            type: Type.BOOLEAN,
            description: 'True if school is closed / holiday on this day',
          },
          holidayTitle: {
            type: Type.STRING,
            description: 'e.g. "NGHỈ LỄ" if holiday',
          },
          holidaySubtitle: {
            type: Type.STRING,
            description: 'Holiday name in Vietnamese / English if holiday',
          },
          teacherNote: {
            type: Type.STRING,
            description: 'Any general daily reminder or note if visible in the document',
          },
          lessons: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                period: {
                  type: Type.STRING,
                  description: 'Period label such as "Tiết 4 - 5" or empty string',
                },
                subject: {
                  type: Type.STRING,
                  description: 'Subject name such as "English ESL+", "Science ESL", "Flyers", "Academic English"',
                },
                subjectVi: {
                  type: Type.STRING,
                  description: 'Vietnamese subject subtitle if shown',
                },
                contentEn: {
                  type: Type.STRING,
                  description: 'Primary lesson content / English text',
                },
                contentVi: {
                  type: Type.STRING,
                  description: 'Vietnamese translation or explanation of lesson content if present',
                },
                assignments: {
                  type: Type.STRING,
                  description: 'Homework / assignments if present',
                },
                parentsSupport: {
                  type: Type.STRING,
                  description: 'Parent support notes if present',
                },
                isSummativeTest: {
                  type: Type.BOOLEAN,
                  description: 'True if this lesson is a Summative Test / exam / kiểm tra định kỳ',
                },
              },
            },
          },
        },
      },
    },
  },
};

function mountStaticProduction(app: express.Express) {
  app.use(express.static(distDir));
  app.use((req, res, next) => {
    if (req.method !== 'GET' || req.path.startsWith('/api/')) {
      next();
      return;
    }
    if (fs.existsSync(distIndexPath)) {
      res.sendFile(distIndexPath);
      return;
    }
    res.status(503).send('Application build not found. Run npm run build first.');
  });
}

async function createServer() {
  const app = express();
  app.use(express.json({ limit: '16mb' }));

  app.get('/api/health', (_req, res) => {
    res.status(200).json({ ok: true });
  });

  app.post('/api/study-plan/scan', async (req, res) => {
    try {
      const { fileName, mimeType, base64Data } = req.body || {};
      if (!base64Data || typeof base64Data !== 'string') {
        res.status(400).json({
          ok: false,
          message: 'Thiếu dữ liệu tệp cần quét.',
        });
        return;
      }

      const allowedMimes = [
        'application/pdf',
        'image/png',
        'image/jpeg',
        'image/webp',
      ];
      const normalizedMime = String(mimeType || '').toLowerCase();
      if (!allowedMimes.includes(normalizedMime)) {
        res.status(400).json({
          ok: false,
          message: 'API quét AI chỉ hỗ trợ tệp PDF hoặc Hình ảnh (.png, .jpg, .webp).',
        });
        return;
      }

      const ai = getGeminiClient();
      if (!ai) {
        res.status(503).json({
          ok: false,
          code: 'NO_API_KEY',
          message:
            'Chưa cấu hình khóa GEMINI_API_KEY trên máy chủ để quét tự động tệp PDF/Ảnh. Vui lòng kiểm tra mục Settings > Secrets.',
        });
        return;
      }

      const pureBase64 = base64Data.includes(',')
        ? base64Data.split(',')[1]
        : base64Data;

      const prompt = [
        'Bạn là trợ lý trích xuất Kế hoạch học tập tuần / Phiếu báo bài cho giáo viên tiểu học (song ngữ Anh – Việt).',
        `Tên tệp tải lên: ${String(fileName || 'study-plan')}`,
        'Hãy quét chính xác toàn bộ nội dung trong tệp đính kèm (PDF hoặc hình ảnh) và trả về JSON theo đúng schema.',
        'Quy tắc quan trọng:',
        '- Luôn trích đủ 5 ngày từ Thứ 2 (dayOfWeek=2) đến Thứ 6 (dayOfWeek=6).',
        '- Giữ nguyên cả nội dung tiếng Anh (contentEn) và tiếng Việt (contentVi) nếu tệp có song ngữ.',
        '- Nếu ngày nào là ngày nghỉ lễ (Nghỉ lễ / School closed / Holiday), đặt isHoliday=true và điền holidayTitle, holidaySubtitle.',
        '- Nếu tiết học nào là kiểm tra định kỳ / SUMMATIVE TEST / Speaking Test / Final Exam, đặt isSummativeTest=true.',
        '- Trích xuất chính xác Bài tập về nhà (assignments) và Hỗ trợ từ Phụ huynh (parentsSupport) nếu có.',
        '- Không bịa thêm nội dung không xuất hiện trong tệp.',
      ].join('\n');

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: {
          parts: [
            {
              inlineData: {
                mimeType: normalizedMime,
                data: pureBase64,
              },
            },
            { text: prompt },
          ],
        },
        config: {
          responseMimeType: 'application/json',
          responseSchema: STUDY_PLAN_RESPONSE_SCHEMA,
        },
      });

      const rawText = (response.text ?? '').trim();
      if (!rawText) {
        res.status(502).json({
          ok: false,
          message: 'Không nhận được dữ liệu trích xuất từ tệp. Cô vui lòng thử lại với ảnh/PDF rõ nét hơn.',
        });
        return;
      }

      const parsed = JSON.parse(rawText);
      res.json({ ok: true, plan: parsed });
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Lỗi máy chủ khi quét tệp kế hoạch học tập.';
      res.status(500).json({
        ok: false,
        message: `Không thể quét tệp bằng AI: ${msg}`,
      });
    }
  });

  const httpServer = http.createServer(app);

  if (!isProduction) {
    try {
      const { createServer: createViteServer } = await import('vite');
      const disableHmr = process.env.DISABLE_HMR === 'true';
      const vite = await createViteServer({
        server: {
          middlewareMode: true,
          hmr: disableHmr ? false : { server: httpServer },
          watch: disableHmr ? null : undefined,
        },
        appType: 'spa',
      });
      app.use(vite.middlewares);
    } catch (err) {
      if (hasDistBuild) {
        console.warn('Vite dev middleware unavailable, falling back to static dist/:', err);
        mountStaticProduction(app);
      } else {
        throw err;
      }
    }
  } else {
    mountStaticProduction(app);
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(
      `Server listening on http://0.0.0.0:${PORT} (mode=${isProduction ? 'production' : 'development'})`
    );
  });

  const shutdown = () => {
    httpServer.close(() => process.exit(0));
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

createServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
