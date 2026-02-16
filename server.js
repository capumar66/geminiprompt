import express from 'express';
import { GoogleGenAI } from '@google/genai';
import { Marked } from 'marked';
import { asBlob } from 'html-docx-js-typescript';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3002;

app.use(express.json({ limit: '10mb' }));
app.use(express.static(path.join(__dirname, 'public')));

// Gemini client
const apiKey = process.env.GEMINI_API_KEY;
let ai = null;
if (!apiKey) {
    console.warn('⚠️  GEMINI_API_KEY not set. The /api/generate endpoint will fail until you set it.');
} else {
    ai = new GoogleGenAI({ apiKey });
}

const marked = new Marked();

// ── Generate endpoint ──────────────────────────────────────────────
app.post('/api/generate', async (req, res) => {
    try {
        if (!ai) {
            return res.status(500).json({ error: 'Gemini API key is not configured. Please set GEMINI_API_KEY environment variable.' });
        }

        const { prompt, plainText } = req.body;
        if (!prompt || !prompt.trim()) {
            return res.status(400).json({ error: 'Prompt is required.' });
        }

        // When plain text mode is requested, instruct the model to avoid markdown
        const finalPrompt = plainText
            ? `${prompt}\n\n[IMPORTANT: Respond in plain text only. Do NOT use any Markdown formatting such as headers (#), bold (**), italic (*), lists (- or *), code blocks (\`), links, or tables. Use only plain text.]`
            : prompt;

        const response = await ai.models.generateContent({
            model: 'gemini-3-flash-preview',
            contents: finalPrompt,
        });

        const markdown = response.text ?? '';
        res.json({ markdown });
    } catch (err) {
        console.error('Gemini API error:', err);
        res.status(500).json({ error: err.message || 'Failed to generate content.' });
    }
});

// ── DOCX export endpoint ───────────────────────────────────────────
app.post('/api/docx', async (req, res) => {
    try {
        const { markdown } = req.body;
        if (!markdown) {
            return res.status(400).json({ error: 'Markdown content is required.' });
        }

        const htmlContent = await marked.parse(markdown);

        // Wrap in a full HTML document for html-docx
        const fullHtml = `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <style>
          body { font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; line-height: 1.6; color: #222; }
          h1 { font-size: 24pt; color: #1a1a2e; border-bottom: 2px solid #e94560; padding-bottom: 6pt; }
          h2 { font-size: 18pt; color: #16213e; }
          h3 { font-size: 14pt; color: #0f3460; }
          code { font-family: 'Courier New', monospace; background: #f0f0f0; padding: 2px 6px; border-radius: 3px; font-size: 10pt; }
          pre { background: #f5f5f5; padding: 12px; border-radius: 6px; border: 1px solid #ddd; overflow-x: auto; }
          pre code { background: none; padding: 0; }
          table { border-collapse: collapse; width: 100%; margin: 12px 0; }
          th, td { border: 1px solid #ccc; padding: 8px 12px; text-align: left; }
          th { background: #e94560; color: white; }
          blockquote { border-left: 4px solid #e94560; margin: 12px 0; padding: 8px 16px; background: #fafafa; }
          ul, ol { margin: 8px 0; padding-left: 24px; }
          li { margin: 4px 0; }
        </style>
      </head>
      <body>${htmlContent}</body>
      </html>`;

        const docxResult = await asBlob(fullHtml);
        const buffer = Buffer.isBuffer(docxResult)
            ? docxResult
            : Buffer.from(docxResult instanceof ArrayBuffer ? docxResult : await docxResult.arrayBuffer());

        res.set({
            'Content-Type': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
            'Content-Disposition': 'attachment; filename="gemini-output.docx"',
            'Content-Length': buffer.length,
        });
        res.send(buffer);
    } catch (err) {
        console.error('DOCX generation error:', err);
        res.status(500).json({ error: err.message || 'Failed to generate DOCX.' });
    }
});

app.listen(PORT, () => {
    console.log(`🚀 Server running at http://localhost:${PORT}`);
});
