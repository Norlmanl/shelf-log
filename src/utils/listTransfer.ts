import {
  CATEGORIES,
  getCategoryConfig,
  getSerialStatusLabel,
  type CategoryId,
  type SerialStatus,
} from "../config/categories";
import {
  getItemProgress,
  type CreateItemPayload,
  type RecordItem,
} from "../types/record";

function escapeCsvCell(value: string): string {
  if (/[",\r\n]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

function getItemDoneCounts(item: RecordItem): { done: number; total: number } {
  let done = 0;
  let total = 0;
  for (const g of item.groups) {
    if (g.units.length > 0) {
      total += g.units.length;
      done += g.units.filter((u) => u.isDone).length;
    } else {
      total += 1;
      done += g.isDone ? 1 : 0;
    }
  }
  return { done, total };
}

/** Export human-readable & re-importable UTF-8 BOM CSV list for Excel / archival */
export function buildListCsv(items: RecordItem[]): string {
  const header = [
    "分类",
    "形式",
    "名称",
    "连载状态",
    "进度百分比",
    "分组数",
    "子条目总数",
    "已读数",
    "题材",
    "时长/规格",
    "备注",
    "分组明细",
    "隐藏",
  ];

  const rows = items.map((item) => {
    const cat = getCategoryConfig(item.category);
    const pct = `${Math.round(getItemProgress(item) * 100)}%`;
    const { done } = getItemDoneCounts(item);
    const totalUnits = item.groups.reduce((acc, g) => acc + g.units.length, 0);
    const groupDetail = item.groups
      .map((g) => `${g.name}(${g.units.length})`)
      .join(" | ");

    return [
      cat.label,
      item.subCategory,
      item.title,
      getSerialStatusLabel(item.serialStatus),
      pct,
      String(item.groups.length),
      String(totalUnits),
      String(done),
      item.genres.join(" / "),
      item.duration,
      item.note,
      groupDetail,
      item.isHidden ? "是" : "否",
    ]
      .map(escapeCsvCell)
      .join(",");
  });

  // Prepend UTF-8 BOM so Excel opens Chinese characters cleanly
  return "\uFEFF" + [header.join(","), ...rows].join("\r\n");
}

/** Export human-readable Markdown checklist for retrospective review */
export function buildListMarkdown(items: RecordItem[]): string {
  const dateStr = new Date().toISOString().slice(0, 10);
  const lines: string[] = [
    `# ShelfLog 记录清单（${dateStr}）`,
    "",
    `> 共导出 ${items.length} 条记录`,
    "",
  ];

  for (const cat of CATEGORIES) {
    const catItems = items.filter((i) => i.category === cat.id);
    if (catItems.length === 0) continue;

    lines.push(`## ${cat.label}（${catItems.length}）`);
    lines.push("");

    for (const item of catItems) {
      const p = getItemProgress(item);
      const pct = Math.round(p * 100);
      const icon = p <= 0 ? "○" : p >= 1 ? "●" : "◐";
      const meta: string[] = [];
      if (item.subCategory) meta.push(item.subCategory);
      const serial = getSerialStatusLabel(item.serialStatus);
      if (serial) meta.push(serial);
      if (item.genres.length > 0) meta.push(item.genres.join("/"));
      if (item.duration) meta.push(item.duration);
      const metaText = meta.length > 0 ? ` — ${meta.join(" · ")}` : "";

      lines.push(`- ${icon} **${item.title}**（${pct}%）${metaText}`);
      if (item.note) {
        lines.push(`  - 备注：${item.note}`);
      }
      for (const g of item.groups) {
        const gDone = g.units.filter((u) => u.isDone).length;
        const gInfo =
          g.units.length > 0
            ? `${gDone}/${g.units.length} ${cat.itemUnit}`
            : g.isDone
            ? "已读"
            : "未读";
        lines.push(`  - ${g.name}（${gInfo}）`);
      }
    }
    lines.push("");
  }

  return lines.join("\n");
}

function parseCsvRows(text: string): string[][] {
  const clean = text.replace(/^\uFEFF/, "");
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (inQuotes) {
      if (ch === '"') {
        if (clean[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        cell += ch;
      }
    } else {
      if (ch === '"') {
        inQuotes = true;
      } else if (ch === ",") {
        row.push(cell);
        cell = "";
      } else if (ch === "\r" || ch === "\n") {
        if (ch === "\r" && clean[i + 1] === "\n") i++;
        row.push(cell);
        if (row.some((c) => c.trim() !== "")) rows.push(row);
        row = [];
        cell = "";
      } else {
        cell += ch;
      }
    }
  }
  row.push(cell);
  if (row.some((c) => c.trim() !== "")) rows.push(row);
  return rows;
}

function resolveCategoryId(raw: string): CategoryId {
  const v = raw.trim();
  const byLabel = CATEGORIES.find((c) => c.label === v || c.id === v);
  if (byLabel) return byLabel.id;
  if (v.includes("漫")) return "manga";
  if (v.includes("小说")) return "novel";
  if (v.includes("习题") || v.toLowerCase().includes("paper")) return "study";
  return "media";
}

function resolveSerialStatus(raw: string): SerialStatus {
  const v = raw.trim();
  if (v === "连载中" || v === "ongoing") return "ongoing";
  if (v === "已完结" || v === "completed") return "completed";
  if (v === "太监" || v === "dropped") return "dropped";
  return "";
}

/** Parse exported ShelfLog CSV back into CreateItemPayload[] + done counts */
export function parseListCsv(csvText: string): {
  items: CreateItemPayload[];
  doneCounts: number[];
} {
  const rows = parseCsvRows(csvText);
  if (rows.length < 2) {
    throw new Error("CSV 清单为空或格式不正确");
  }

  const dataRows = rows.slice(1);
  const items: CreateItemPayload[] = [];
  const doneCounts: number[] = [];

  for (const r of dataRows) {
    const title = (r[2] ?? "").trim();
    if (!title) continue;

    const category = resolveCategoryId(r[0] ?? "");
    const cat = getCategoryConfig(category);
    const subCategory = cat.hasSub ? (r[1] ?? "").trim() || "电视剧" : "";
    const serialStatus = cat.supportsSerialStatus
      ? resolveSerialStatus(r[3] ?? "")
      : "";
    const groupCount = Math.max(1, parseInt(r[5] ?? "1", 10) || 1);
    const totalUnits = Math.max(0, parseInt(r[6] ?? "0", 10) || 0);
    const done = Math.max(0, parseInt(r[7] ?? "0", 10) || 0);
    const genres = (r[8] ?? "")
      .split(/[\/,，]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    const duration = (r[9] ?? "").trim();
    const note = (r[10] ?? "").trim();
    const detail = (r[11] ?? "").trim();
    const hiddenRaw = (r[12] ?? "").trim().toLowerCase();
    const isHidden =
      hiddenRaw === "是" ||
      hiddenRaw === "true" ||
      hiddenRaw === "1" ||
      (r[0] ?? "").includes("隐藏");

    let groups: { name: string; units: string[] }[] = [];
    if (detail) {
      const parts = detail.split("|").map((s) => s.trim()).filter(Boolean);
      groups = parts.map((p, idx) => {
        const m = p.match(/^(.*)\((\d+)\)$/);
        const gName = m ? m[1].trim() : p || `第 ${idx + 1} ${cat.groupUnit}`;
        const uCount = m ? parseInt(m[2], 10) || 0 : 0;
        const units = Array.from(
          { length: uCount },
          (_, ui) => `第 ${ui + 1} ${cat.itemUnit}`
        );
        return { name: gName, units };
      });
    }

    if (groups.length === 0) {
      const perGroup =
        totalUnits > 0 ? Math.ceil(totalUnits / groupCount) : 0;
      let remaining = totalUnits;
      groups = Array.from({ length: groupCount }, (_, gi) => {
        const count = Math.min(perGroup, remaining);
        remaining = Math.max(0, remaining - count);
        return {
          name: `第 ${gi + 1} ${cat.groupUnit}`,
          units: Array.from(
            { length: count },
            (_, ui) => `第 ${ui + 1} ${cat.itemUnit}`
          ),
        };
      });
    }

    items.push({
      category,
      subCategory,
      title,
      duration,
      note,
      serialStatus,
      isHidden,
      genres,
      coverDataUrl: "",
      groups,
    });
    doneCounts.push(done);
  }

  if (items.length === 0) {
    throw new Error("未在 CSV 文件中识别到有效记录");
  }
  return { items, doneCounts };
}
