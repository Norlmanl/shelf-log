import type { CategoryId, SerialStatus } from "../config/categories";

export interface ParsedShareText {
  title: string;
  subCategory: string;
  serialStatus: SerialStatus;
  unitCount: number | null;
  duration: string;
  genres: string[];
  note: string;
}

/**
 * Pure local parser for pasted share copy from short-drama / novel / video apps
 * (e.g. 红果短剧, 番茄小说, 起点, 哔哩哔哩). Zero network requests, zero scraping.
 */
export function parseShareText(
  rawText: string,
  category: CategoryId,
  existingGenres: string[]
): ParsedShareText {
  const cleaned = rawText.replace(/\r\n/g, "\n").trim();
  const lines = cleaned
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);

  // 1. Extract title: prefer 《...》 or 【...】, fallback to first non-URL line
  let title = "";
  const bookQuote = cleaned.match(/《([^》]{1,60})》/);
  if (bookQuote?.[1]) {
    title = bookQuote[1].trim();
  } else {
    const bracketQuote = cleaned.match(/【([^】]{2,50})】/);
    if (
      bracketQuote?.[1] &&
      !/红果|番茄|抖音|快手|短剧|热播|推荐|免费/.test(bracketQuote[1])
    ) {
      title = bracketQuote[1].trim();
    }
  }
  if (!title) {
    const firstCandidate = lines.find((l) => !/^https?:\/\//i.test(l)) ?? "";
    title = firstCandidate
      .replace(/^(分享|推荐|正在看|我正在看|快来看)[:：]?\s*/i, "")
      .replace(/https?:\/\/\S+/gi, "")
      .replace(/[|｜].*$/, "")
      .trim()
      .slice(0, 60);
  }

  // 2. Detect unit count (集 / 话 / 章)
  let unitCount: number | null = null;
  const countPatterns = [
    /(?:全|共)\s*(\d{1,4})\s*[集话章回]/,
    /更新至第?\s*(\d{1,4})\s*[集话章回]/,
    /(\d{1,4})\s*[集话章回]\s*(?:全|完结)/,
  ];
  for (const re of countPatterns) {
    const m = cleaned.match(re);
    if (m?.[1]) {
      const n = parseInt(m[1], 10);
      if (n > 0 && n <= 3000) {
        unitCount = n;
        break;
      }
    }
  }

  // 3. Detect serial status
  let serialStatus: SerialStatus = "";
  if (/(?:已完结|全\s*\d+\s*[集话章回]|完结|大结局)/.test(cleaned)) {
    serialStatus = "completed";
  } else if (/(?:连载中|更新至|持续更新|热播中|更至)/.test(cleaned)) {
    serialStatus = "ongoing";
  } else if (/(?:太监|断更|烂尾|坑了)/.test(cleaned)) {
    serialStatus = "dropped";
  }

  // 4. Detect subCategory for media (especially 红果短剧 / 微短剧)
  let subCategory = "";
  if (category === "media") {
    if (
      /(?:短剧|微短剧|红果|竖屏剧|爽剧)/.test(cleaned) ||
      (unitCount !== null && unitCount >= 40 && unitCount <= 200 && /集/.test(cleaned))
    ) {
      subCategory = "短剧";
    } else if (/(?:动画|动漫|番剧|国漫|日漫)/.test(cleaned)) {
      subCategory = "动画";
    } else if (/(?:电影|剧场版|院线|大片)/.test(cleaned)) {
      subCategory = "电影";
    } else if (/(?:电视剧|连续剧|美剧|韩剧|日剧|英剧|国剧)/.test(cleaned)) {
      subCategory = "电视剧";
    }
  }

  // 5. Extract duration or author
  let duration = "";
  const durMatch = cleaned.match(/(\d{1,3}\s*分钟(?:\/集)?|\d+(?:\.\d+)?\s*小时)/);
  if (durMatch?.[1]) {
    duration = durMatch[1].replace(/\s+/g, " ");
  } else {
    const authorMatch = cleaned.match(/(?:作者|主演|导演)[：:]\s*([^\n，,。；;]{1,24})/);
    if (authorMatch?.[1]) {
      duration = authorMatch[1].trim();
    }
  }

  // 6. Match existing genres directly from text
  const genres: string[] = [];
  for (const g of existingGenres) {
    if (g && cleaned.includes(g) && !genres.includes(g)) {
      genres.push(g);
    }
  }

  // 7. Build clean summary note (strip noisy share URLs / promo tails)
  const note = lines
    .map((l) => l.replace(/https?:\/\/\S+/gi, "").trim())
    .filter((l) => l.length > 0 && !/^(复制此口令|打开.*App|点击链接)/i.test(l))
    .join("\n")
    .trim();

  return {
    title,
    subCategory,
    serialStatus,
    unitCount,
    duration,
    genres,
    note,
  };
}
