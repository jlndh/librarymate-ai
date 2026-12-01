import fs from "node:fs";
import path from "node:path";
import { GoogleGenAI, Type } from "@google/genai";

const catalogPath = path.join(process.cwd(), "src", "lib", "real-books-catalog.json");
const envPath = path.join(process.cwd(), ".env.local");

const envText = fs.readFileSync(envPath, "utf8");
const apiKey = envText.match(/GEMINI_API_KEY\s*=\s*([^\r\n#]+)/)[1].trim();
const ai = new GoogleGenAI({ apiKey });

const VI_RE = /[àáạảãăắằẳẵặâấầẩẫậđèéẹẻẽêếềểễệìíịỉĩòóọỏõôốồổỗộơớờởỡợùúụủũưứừửữựỳýỵỷỹ]/i;

function isVietnamese(str) {
  const words = (str || "").trim().split(/\s+/).filter(Boolean);
  if (words.length < 8) return false;
  const viCount = words.filter((w) => VI_RE.test(w)).length;
  return viCount / words.length >= 0.25;
}

async function translateBatch(items) {
  const payload = items.map((b) => ({
    id: b.id,
    title: b.title,
    author: b.author,
    category: b.category,
    rawSummary: b.summary,
  }));

  const resp = await ai.models.generateContent({
    model: "gemini-3.5-flash-lite",
    contents: `Hãy dịch và biên tập mượt mà phần mô tả của các cuốn sách sau sang tiếng Việt tự nhiên, lôi cuốn, chuẩn văn phong giới thiệu sách thư viện (mỗi cuốn khoảng 3-4 câu).
Danh sách sách:
${JSON.stringify(payload)}`,
    config: {
      temperature: 0.25,
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          translations: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                id: { type: Type.STRING },
                summaryVi: { type: Type.STRING },
              },
              required: ["id", "summaryVi"],
            },
          },
        },
        required: ["translations"],
      },
    },
  });

  const parsed = JSON.parse(resp.text || "{}");
  return parsed.translations || [];
}

async function main() {
  const books = JSON.parse(fs.readFileSync(catalogPath, "utf8"));
  const needTranslation = books.filter((b) => !isVietnamese(b.summary));
  console.log(`Found ${needTranslation.length}/${books.length} books needing Vietnamese translation...`);

  const mapVi = new Map();
  for (let i = 0; i < needTranslation.length; i += 10) {
    const chunk = needTranslation.slice(i, i + 10);
    const translatedList = await translateBatch(chunk);
    for (const item of translatedList) {
      mapVi.set(item.id, item.summaryVi);
    }
    console.log(`Translated ${Math.min(i + 10, needTranslation.length)}/${needTranslation.length}...`);
  }

  let updatedCount = 0;
  for (const b of books) {
    if (mapVi.has(b.id)) {
      b.summary = mapVi.get(b.id);
      updatedCount++;
    }
  }

  fs.writeFileSync(catalogPath, JSON.stringify(books, null, 2), "utf8");
  console.log(`Saved ${updatedCount} Vietnamese descriptions to real-books-catalog.json!`);

  let liveSynced = 0;
  for (const b of books) {
    if (mapVi.has(b.id)) {
      const r = await fetch(`http://127.0.0.1:3000/api/books/${b.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ summary: b.summary }),
      });
      if (r.ok) liveSynced++;
    }
  }
  console.log(`Synced ${liveSynced} Vietnamese descriptions to live SQLite DB on localhost:3000!`);
}

main();
