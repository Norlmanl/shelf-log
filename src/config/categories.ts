export type CategoryId = "media" | "manga" | "novel" | "study" | "hidden";

export type SerialStatus = "" | "ongoing" | "completed" | "dropped";

export const SERIAL_STATUS_OPTIONS: { id: Exclude<SerialStatus, "">; label: string }[] = [
  { id: "ongoing", label: "连载中" },
  { id: "completed", label: "已完结" },
  { id: "dropped", label: "太监" },
];

export function getSerialStatusLabel(status: string): string {
  const found = SERIAL_STATUS_OPTIONS.find((s) => s.id === status);
  return found ? found.label : "";
}

export function nextSerialStatus(current: SerialStatus): SerialStatus {
  if (current === "ongoing") return "completed";
  if (current === "completed") return "dropped";
  if (current === "dropped") return "ongoing";
  return "ongoing";
}

export interface CategoryPlaceholders {
  title: string;
  unitCount: string;
  groupName: string;
  unitName: string;
  durationLabel: string;
  duration: string;
  customGenre: string;
}

export interface CategoryConfig {
  id: CategoryId;
  label: string;
  groupUnit: string;
  itemUnit: string;
  hasSub: boolean;
  supportsSerialStatus: boolean;
  isHidden?: boolean;
  subCategories?: string[];
  presetGenres: string[];
  placeholders: CategoryPlaceholders;
}

export const CATEGORIES: CategoryConfig[] = [
  {
    id: "media",
    label: "影视剧",
    groupUnit: "季",
    itemUnit: "集",
    hasSub: true,
    supportsSerialStatus: true,
    subCategories: ["全部", "电视剧", "电影", "短剧", "动画"],
    presetGenres: [
      "悬疑",
      "动作",
      "科幻",
      "奇幻",
      "剧情",
      "喜剧",
      "爱情",
      "犯罪",
      "治愈",
      "惊悚",
      "历史",
      "纪录片",
    ],
    placeholders: {
      title: "例如：隐秘的角落 / 葬送的芙莉莲",
      unitCount: "留空表示暂无集数",
      groupName: "如：第一季",
      unitName: "默认：第 1 集、第 2 集…",
      durationLabel: "时长（选填）",
      duration: "如：45 分钟/集 或 130 分钟",
      customGenre: "输入新题材名，如：赛博朋克",
    },
  },
  {
    id: "manga",
    label: "漫画",
    groupUnit: "卷",
    itemUnit: "话",
    hasSub: false,
    supportsSerialStatus: true,
    presetGenres: ["热血", "悬疑", "奇幻", "日常", "恋爱", "科幻", "搞笑", "治愈"],
    placeholders: {
      title: "例如：迷宫饭 / 钢之炼金术师",
      unitCount: "留空表示暂无话数",
      groupName: "如：第 1 卷 / 单行本 1",
      unitName: "默认：第 1 话、第 2 话…",
      durationLabel: "作者 / 规格（选填）",
      duration: "如：九井谅子 / 全 14 卷",
      customGenre: "输入新题材名，如：美食、硬核奇幻",
    },
  },
  {
    id: "novel",
    label: "小说",
    groupUnit: "卷",
    itemUnit: "章",
    hasSub: false,
    supportsSerialStatus: true,
    presetGenres: ["悬疑", "科幻", "奇幻", "武侠", "历史", "都市", "言情", "推理"],
    placeholders: {
      title: "例如：三体 / 诡秘之主",
      unitCount: "留空表示暂无章节",
      groupName: "如：第一部 / 地球往事",
      unitName: "默认：第 1 章、第 2 章…",
      durationLabel: "作者 / 字数（选填）",
      duration: "如：刘慈欣 / 约 30 万字",
      customGenre: "输入新题材名，如：硬科幻、群像",
    },
  },
  {
    id: "study",
    label: "习题 / Past Paper",
    groupUnit: "套卷",
    itemUnit: "题",
    hasSub: false,
    supportsSerialStatus: false,
    presetGenres: ["数学", "物理", "化学", "计算机", "英语", "经济", "真题", "错题本"],
    placeholders: {
      title: "例如：CIE 9709 Pure Math 1 / 考研数学一",
      unitCount: "留空表示整套打卡，不展开小题",
      groupName: "如：2024 May Paper 12",
      unitName: "如：Q（生成 Q 1、Q 2…）",
      durationLabel: "限时 / 满分（选填）",
      duration: "如：75 分钟 · 75 分",
      customGenre: "输入新标签，如：微积分、错题重做",
    },
  },
  {
    id: "hidden",
    label: "隐藏文件夹",
    groupUnit: "分组",
    itemUnit: "条目",
    hasSub: false,
    supportsSerialStatus: true,
    isHidden: true,
    presetGenres: ["私密", "影视", "漫画", "小说", "文档", "备忘"],
    placeholders: {
      title: "例如：私人收藏 / 隐藏记录",
      unitCount: "留空表示暂无子条目",
      groupName: "如：第一组 / 卷 1",
      unitName: "默认：第 1 条目、第 2 条目…",
      durationLabel: "备注 / 规格（选填）",
      duration: "如：时长或简短备注",
      customGenre: "输入新标签，如：归档",
    },
  },
];

export function getCategoryConfig(id: string): CategoryConfig {
  return CATEGORIES.find((c) => c.id === id) ?? CATEGORIES[0];
}
