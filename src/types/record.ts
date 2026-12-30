import type { CategoryId, SerialStatus } from "../config/categories";

export interface UnitRecord {
  id: string;
  groupId: string;
  name: string;
  isDone: boolean;
  sortOrder: number;
}

export interface GroupRecord {
  id: string;
  itemId: string;
  name: string;
  isDone: boolean;
  sortOrder: number;
  units: UnitRecord[];
}

export interface RecordItem {
  id: string;
  category: CategoryId;
  subCategory: string;
  title: string;
  duration: string;
  note: string;
  serialStatus: SerialStatus;
  isHidden: boolean;
  genres: string[];
  coverDataUrl: string;
  createdAt: number;
  updatedAt: number;
  groups: GroupRecord[];
}

export interface GenreItem {
  name: string;
  isHidden: boolean;
}

export interface AppStatePayload {
  items: RecordItem[];
  genresByCategory: Record<string, GenreItem[]>;
}

export interface CoverSearchResult {
  thumbUrl: string;
  fullUrl: string;
  title: string;
}

export interface MetadataSearchCandidate {
  source: string;
  externalId: string;
  title: string;
  originalTitle: string;
  year: string;
  subCategory: string;
  coverUrl: string;
  summary: string;
  episodeHint: string;
  isAdult?: boolean;
}

export interface MetadataDetailResult {
  title: string;
  originalTitle: string;
  subCategory: string;
  serialStatus: SerialStatus;
  duration: string;
  summary: string;
  genres: string[];
  coverUrl: string;
  groups: CreateGroupInput[];
  isAdult?: boolean;
}

export interface CreateGroupInput {
  name: string;
  units: string[];
}

export interface CreateItemPayload {
  category: CategoryId;
  subCategory: string;
  title: string;
  duration: string;
  note: string;
  serialStatus: SerialStatus;
  isHidden: boolean;
  genres: string[];
  coverDataUrl: string;
  groups: CreateGroupInput[];
}

export interface UpdateItemPayload {
  id: string;
  category: CategoryId;
  subCategory: string;
  title: string;
  duration: string;
  note: string;
  serialStatus: SerialStatus;
  isHidden: boolean;
  genres: string[];
  coverDataUrl: string | null;
}

export function getGroupProgress(group: GroupRecord): number {
  if (!group.units || group.units.length === 0) {
    return group.isDone ? 1 : 0;
  }
  const done = group.units.filter((u) => u.isDone).length;
  return done / group.units.length;
}

export function getItemProgress(item: RecordItem): number {
  let total = 0;
  let done = 0;
  for (const g of item.groups) {
    if (g.units && g.units.length > 0) {
      total += g.units.length;
      done += g.units.filter((u) => u.isDone).length;
    } else {
      total += 1;
      done += g.isDone ? 1 : 0;
    }
  }
  return total === 0 ? 0 : done / total;
}

export function itemCanExpand(item: RecordItem): boolean {
  return item.groups.length > 1 || item.groups.some((g) => g.units.length > 0);
}
