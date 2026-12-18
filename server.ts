import dotenv from 'dotenv';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;
// Có thể ghi đè qua biến môi trường, tránh hard-code model đã lỗi thời.
const AI_MODEL = process.env.GEMINI_MODEL || 'gemini-2.5-flash';
const AI_TIMEOUT_MS = Number(process.env.GEMINI_TIMEOUT_MS || 20000);

let aiClient: GoogleGenAI | null = null;
function getAiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  if (!aiClient) {
    aiClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return aiClient;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, aiConfigured: Boolean(getAiClient()) });
  });

  app.post('/api/imperial/memorial', async (req, res) => {
    const ai = getAiClient();
    if (!ai) {
      res.status(503).json({
        error: 'GEMINI_API_KEY chưa được cấu hình. Trò chơi đang dùng văn bản tấu chương chuẩn từ Engine.',
        code: 'AI_UNAVAILABLE',
      });
      return;
    }

    const {
      dynastyName,
      eraName,
      year,
      month,
      emperorTitle,
      emperorName,
      officialName,
      department,
      officialTraits,
      memorialTitle,
      baseSummary,
      treasury,
      morale,
      stability,
      taxRate,
    } = req.body ?? {};

    if (!memorialTitle || !officialName || !department) {
      res.status(400).json({ error: 'Thiếu dữ liệu tấu chương.', code: 'BAD_REQUEST' });
      return;
    }

    try {
      const prompt = [
        `Triều đại: ${dynastyName ?? 'Đại Thịnh'}, Niên hiệu ${eraName ?? 'Thái Bình'} năm ${year ?? 1}, tháng ${month ?? 1}.`,
        `Quân chủ: ${emperorTitle ?? 'Hoàng thượng'} ${emperorName ?? ''}.`,
        `Vị quan tấu trình: ${officialName} (${department}), tính cách: ${Array.isArray(officialTraits) ? officialTraits.join(', ') : 'Điềm đạm'}.`,
        `Chỉ số hiện tại: Quốc khố ${treasury ?? 0} lượng, Dân tâm ${morale ?? 70}/100, Ổn định ${stability ?? 75}/100, Thuế suất ${taxRate ?? 15}%.`,
        `Tiêu đề sự việc: ${memorialTitle}.`,
        `Nội dung gốc từ Game Engine: ${baseSummary}`,
        `Hãy viết lại lời bẩm tấu trước triều đường (courtSpeech, 2-3 câu ngắn gọn, trang trọng cổ phong) và bản tóm tắt sớ tấu (formalMemorial, 2-3 câu cô đọng, đúng bối cảnh số liệu trên, không bịa thêm số liệu mới).`,
      ].join('\n');

      const response = await Promise.race([
        ai.models.generateContent({
          model: AI_MODEL,
          contents: prompt,
          config: {
            systemInstruction:
              'Bạn là Sử quan biên soạn văn phong cổ phong Việt-Hoa trang trọng cho game mô phỏng triều đình. Luôn viết bằng tiếng Việt chuẩn mực, súc tích, không thêm dấu ngoặc kép thừa, không tự ý thay đổi số liệu.',
            thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                courtSpeech: {
                  type: Type.STRING,
                  description: 'Lời bẩm tấu trực tiếp của đại thần tại thiết triều (2-3 câu).',
                },
                formalMemorial: {
                  type: Type.STRING,
                  description: 'Nội dung tấu chương viết theo thể văn hành chính cổ phong (2-3 câu).',
                },
              },
              required: ['courtSpeech', 'formalMemorial'],
            },
          },
        }),
        new Promise<never>((_, reject) =>
          setTimeout(() => reject(new Error('AI_TIMEOUT')), AI_TIMEOUT_MS)
        ),
      ]);

      const raw = (response.text ?? '').trim();
      const parsed = JSON.parse(raw) as { courtSpeech?: string; formalMemorial?: string };

      if (!parsed.courtSpeech || !parsed.formalMemorial) {
        res.status(502).json({ error: 'Phản hồi AI không đầy đủ.', code: 'INVALID_AI_OUTPUT' });
        return;
      }

      res.json({
        courtSpeech: parsed.courtSpeech,
        formalMemorial: parsed.formalMemorial,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Lỗi kết nối Gemini API';
      res.status(502).json({ error: message, code: 'AI_REQUEST_FAILED' });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`De Vuong Chi Lo server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
