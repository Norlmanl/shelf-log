import { useState } from "react";
import { ChevronDown, ChevronUp, EyeOff, Pencil, Slash, Trash2 } from "lucide-react";
import {
  getCategoryConfig,
  getSerialStatusLabel,
  nextSerialStatus,
  type SerialStatus,
} from "../config/categories";
import {
  getGroupProgress,
  getItemProgress,
  itemCanExpand,
  type RecordItem,
} from "../types/record";
import { CoverFrame } from "./CoverFrame";
import { ProgressCircle } from "./ProgressCircle";

interface RecordCardProps {
  item: RecordItem;
  expanded: boolean;
  onToggleExpand: () => void;
  onEditItem: (item: RecordItem) => void;
  onRenameItem: (itemId: string, title: string) => void;
  onUpdateSerialStatus: (itemId: string, status: SerialStatus) => void;
  onDeleteItem: (itemId: string) => void;
  onPreviewCover: (src: string, alt: string) => void;
  onToggleItemDone: (itemId: string, isDone: boolean) => void;
  onAddGroup: (itemId: string, name: string) => void;
  onDeleteGroup: (groupId: string) => void;
  onBatchDeleteGroups: (itemId: string, groupIds: string[]) => void;
  onRenameGroup: (groupId: string, name: string) => void;
  onToggleGroupDone: (groupId: string, isDone: boolean) => void;
  onAddUnit: (groupId: string, name: string) => void;
  onBatchAddUnits: (groupId: string, names: string[]) => void;
  onDeleteUnit: (unitId: string) => void;
  onBatchDeleteUnits: (unitIds: string[]) => void;
  onRenameUnit: (unitId: string, name: string) => void;
  onToggleUnitDone: (unitId: string, isDone: boolean) => void;
}

export function RecordCard({
  item,
  expanded,
  onToggleExpand,
  onEditItem,
  onRenameItem,
  onUpdateSerialStatus,
  onDeleteItem,
  onPreviewCover,
  onToggleItemDone,
  onAddGroup,
  onDeleteGroup,
  onBatchDeleteGroups,
  onRenameGroup,
  onToggleGroupDone,
  onAddUnit,
  onBatchAddUnits,
  onDeleteUnit,
  onBatchDeleteUnits,
  onRenameUnit,
  onToggleUnitDone,
}: RecordCardProps) {
  const cat = getCategoryConfig(item.category);
  const progress = getItemProgress(item);
  const progressPct = Math.round(progress * 100);
  const canExpand = itemCanExpand(item);
  const isExpanded = expanded && canExpand;
  const totalUnits = item.groups.reduce((acc, g) => acc + g.units.length, 0);
  const serialLabel = getSerialStatusLabel(item.serialStatus);

  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});
  const [editingKey, setEditingKey] = useState<string | null>(null);
  const [editingText, setEditingText] = useState("");
  const [batchGroupId, setBatchGroupId] = useState<string | null>(null);
  const [batchCount, setBatchCount] = useState("10");
  const [batchDelGroupId, setBatchDelGroupId] = useState<string | null>(null);
  const [batchDelUnitCount, setBatchDelUnitCount] = useState("5");
  const [batchDelSeasonsOpen, setBatchDelSeasonsOpen] = useState(false);
  const [batchDelSeasonCount, setBatchDelSeasonCount] = useState("2");

  const startEdit = (key: string, current: string) => {
    setEditingKey(key);
    setEditingText(current);
  };

  const commitEdit = (type: "item" | "group" | "unit", id: string, fallback: string) => {
    const val = editingText.trim() || fallback;
    setEditingKey(null);
    if (val === fallback) return;
    if (type === "item") onRenameItem(id, val);
    else if (type === "group") onRenameGroup(id, val);
    else onRenameUnit(id, val);
  };

  const handleSafeDeleteGroup = (group: RecordItem["groups"][number]) => {
    if (item.groups.length <= 1) return;
    if (group.units.length > 0) {
      const ok = window.confirm(
        `「${group.name}」下包含 ${group.units.length} ${cat.itemUnit}记录，确定删除整${cat.groupUnit}吗？`
      );
      if (!ok) return;
    }
    onDeleteGroup(group.id);
  };

  const handleSubmitBatchAdd = (group: RecordItem["groups"][number]) => {
    const count = Math.min(200, Math.max(1, parseInt(batchCount || "0", 10) || 0));
    if (count <= 0) {
      setBatchGroupId(null);
      return;
    }
    const start = group.units.length + 1;
    const names = Array.from(
      { length: count },
      (_, idx) => `第 ${start + idx} ${cat.itemUnit}`
    );
    onBatchAddUnits(group.id, names);
    setCollapsedGroups((prev) => ({ ...prev, [group.id]: false }));
    setBatchGroupId(null);
    setBatchCount("10");
  };

  const handleSubmitBatchDeleteUnits = (group: RecordItem["groups"][number]) => {
    const count = Math.min(
      group.units.length,
      Math.max(1, parseInt(batchDelUnitCount || "0", 10) || 0)
    );
    if (count <= 0) {
      setBatchDelGroupId(null);
      return;
    }
    const targets = group.units.slice(-count);
    const doneCount = targets.filter((u) => u.isDone).length;
    if (doneCount > 0) {
      const ok = window.confirm(
        `待删除的末尾 ${count} ${cat.itemUnit}中包含 ${doneCount} ${cat.itemUnit}已读记录，确定批量删除吗？`
      );
      if (!ok) return;
    }
    onBatchDeleteUnits(targets.map((u) => u.id));
    setBatchDelGroupId(null);
    setBatchDelUnitCount("5");
  };

  const handleSubmitBatchDeleteGroups = () => {
    const maxRemovable = item.groups.length - 1;
    if (maxRemovable <= 0) {
      setBatchDelSeasonsOpen(false);
      return;
    }
    const count = Math.min(
      maxRemovable,
      Math.max(1, parseInt(batchDelSeasonCount || "0", 10) || 0)
    );
    const targets = item.groups.slice(-count);
    const totalSubUnits = targets.reduce((acc, g) => acc + g.units.length, 0);
    if (totalSubUnits > 0) {
      const ok = window.confirm(
        `待删除的末尾 ${count} ${cat.groupUnit}中共包含 ${totalSubUnits} ${cat.itemUnit}记录，确定批量删除吗？`
      );
      if (!ok) return;
    }
    onBatchDeleteGroups(
      item.id,
      targets.map((g) => g.id)
    );
    setBatchDelSeasonsOpen(false);
    setBatchDelSeasonCount("2");
  };

  const handleAddUnitToLastGroup = () => {
    const lastGroup = item.groups[item.groups.length - 1];
    if (!lastGroup) return;
    const nextNum = lastGroup.units.length + 1;
    onAddUnit(lastGroup.id, `第 ${nextNum} ${cat.itemUnit}`);
    setCollapsedGroups((prev) => ({ ...prev, [lastGroup.id]: false }));
  };

  const handleRemoveLastGroup = () => {
    if (item.groups.length <= 1) return;
    const lastGroup = item.groups[item.groups.length - 1];
    handleSafeDeleteGroup(lastGroup);
  };

  return (
    <div className="bg-white dark:bg-zinc-900 border border-zinc-200 dark:border-zinc-800 rounded-xl overflow-hidden transition">
      {/* Main Item Row */}
      <div className="flex items-center justify-between gap-3 px-3.5 py-2.5">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={() => onToggleItemDone(item.id, progress < 1)}
            title="单击切换整部完成状态"
            className="p-1 -m-1 rounded hover:opacity-75 cursor-pointer text-zinc-900 dark:text-zinc-100"
          >
            <ProgressCircle progress={progress} size={17} />
          </button>

          <CoverFrame
            src={item.coverDataUrl}
            alt={item.title}
            onPreview={onPreviewCover}
          />

          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              {editingKey === `i:${item.id}` ? (
                <input
                  autoFocus
                  value={editingText}
                  onChange={(e) => setEditingText(e.target.value)}
                  onBlur={() => commitEdit("item", item.id, item.title)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") commitEdit("item", item.id, item.title);
                    if (e.key === "Escape") setEditingKey(null);
                  }}
                  className="px-1.5 py-0.5 text-sm font-medium rounded bg-zinc-50 dark:bg-zinc-950 border border-zinc-900 dark:border-zinc-300 focus:outline-none w-56"
                />
              ) : (
                <span
                  onDoubleClick={() => startEdit(`i:${item.id}`, item.title)}
                  title="双击修改主标题"
                  className="editable-text text-sm font-medium cursor-text truncate"
                >
                  {item.title}
                </span>
              )}
              {item.isHidden && (
                <span
                  title="隐藏记录（按 Ctrl+Shift+H 隐藏）"
                  className="text-[11px] px-1.5 py-0.5 rounded border border-dashed border-zinc-400 dark:border-zinc-500 text-zinc-500 dark:text-zinc-400 inline-flex items-center gap-1"
                >
                  <EyeOff className="w-2.5 h-2.5" />
                  隐藏
                </span>
              )}
              {item.subCategory && (
                <span className="text-[11px] px-1.5 py-0.5 rounded border border-zinc-200 dark:border-zinc-700 text-zinc-500 dark:text-zinc-400">
                  {item.subCategory}
                </span>
              )}
              {cat.supportsSerialStatus && serialLabel && (
                <button
                  type="button"
                  onClick={() =>
                    onUpdateSerialStatus(
                      item.id,
                      nextSerialStatus(item.serialStatus)
                    )
                  }
                  title="单击切换连载状态（连载中 → 已完结 → 太监）"
                  className={`text-[11px] px-1.5 py-0.5 rounded inline-flex items-center gap-1 cursor-pointer transition hover:opacity-80 ${
                    item.serialStatus === "ongoing"
                      ? "border border-dashed border-zinc-400 dark:border-zinc-500 text-zinc-700 dark:text-zinc-300"
                      : item.serialStatus === "completed"
                      ? "border border-solid border-zinc-700 dark:border-zinc-300 text-zinc-900 dark:text-zinc-100 font-medium"
                      : "border border-dotted border-zinc-400 dark:border-zinc-600 text-zinc-500 dark:text-zinc-400"
                  }`}
                >
                  {item.serialStatus === "dropped" && (
                    <Slash className="w-2.5 h-2.5" />
                  )}
                  {serialLabel}
                </button>
              )}
            </div>
            <div className="flex items-center gap-1.5 flex-wrap mt-1">
              {item.genres.map((g) => (
                <span
                  key={g}
                  className="text-[11px] px-1.5 py-0.5 rounded bg-zinc-100 dark:bg-zinc-800 text-zinc-600 dark:text-zinc-400"
                >
                  {g}
                </span>
              ))}
              {item.duration && (
                <span className="text-[11px] text-zinc-500 dark:text-zinc-400">
                  {item.duration}
                </span>
              )}
            </div>
            {item.note && (
              <p className="text-[11px] text-zinc-500 dark:text-zinc-400 mt-1 line-clamp-2">
                {item.note}
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <span className="text-xs text-zinc-500 dark:text-zinc-400 tabular-nums mr-1">
            {item.groups.length} {cat.groupUnit}
            {totalUnits > 0 ? ` · ${totalUnits} ${cat.itemUnit}` : ""}
            {` · ${progressPct}%`}
          </span>

          <button
            type="button"
            disabled={!canExpand}
            onClick={onToggleExpand}
            title={
              canExpand
                ? "展开/收起"
                : `单${cat.groupUnit}且暂无${cat.itemUnit}数，无法展开（可点 +${cat.itemUnit} 添加）`
            }
            className={`w-7 h-7 rounded-md border border-zinc-200 dark:border-zinc-800 flex items-center justify-center transition ${
              canExpand
                ? "hover:bg-zinc-100 dark:hover:bg-zinc-800 cursor-pointer"
                : "opacity-30 cursor-not-allowed"
            }`}
          >
            {isExpanded ? (
              <ChevronUp className="w-3.5 h-3.5" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5" />
            )}
          </button>

          <button
            type="button"
            onClick={handleAddUnitToLastGroup}
            title={`加一${cat.itemUnit}`}
            className="px-2 h-7 rounded-md border border-zinc-200 dark:border-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-xs font-medium cursor-pointer"
          >
            +{cat.itemUnit}
          </button>

          <button
            type="button"
            onClick={() =>
              onAddGroup(item.id, `第 ${item.groups.length + 1} ${cat.groupUnit}`)
            }
            title={`加一${cat.groupUnit}`}
            className="px-2 h-7 rounded-md border border-zinc-200 dark:border-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-xs font-medium cursor-pointer"
          >
            +{cat.groupUnit}
          </button>

          {item.groups.length > 1 && (
            <>
              <button
                type="button"
                onClick={handleRemoveLastGroup}
                title={`删掉最后一${cat.groupUnit}（撤销多按）`}
                className="px-2 h-7 rounded-md border border-zinc-200 dark:border-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-500 hover:text-red-500 text-xs font-medium cursor-pointer"
              >
                -{cat.groupUnit}
              </button>
              {batchDelSeasonsOpen ? (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleSubmitBatchDeleteGroups();
                  }}
                  className="inline-flex items-center gap-1"
                >
                  <input
                    autoFocus
                    type="number"
                    min={1}
                    max={item.groups.length - 1}
                    value={batchDelSeasonCount}
                    onChange={(e) => setBatchDelSeasonCount(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Escape") setBatchDelSeasonsOpen(false);
                    }}
                    className="w-11 h-7 px-1 text-xs rounded border border-zinc-900 dark:border-zinc-300 bg-zinc-50 dark:bg-zinc-950 text-center"
                  />
                  <button
                    type="submit"
                    className="px-1.5 h-7 rounded bg-red-600 text-white text-[11px] cursor-pointer"
                  >
                    删
                  </button>
                </form>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setBatchDelSeasonsOpen(true);
                    setBatchDelSeasonCount(String(Math.min(2, item.groups.length - 1)));
                  }}
                  title={`批量删除末尾多${cat.groupUnit}`}
                  className="px-1.5 h-7 rounded-md border border-zinc-200 dark:border-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-500 hover:text-red-500 text-[11px] cursor-pointer"
                >
                  -N{cat.groupUnit}
                </button>
              )}
            </>
          )}

          <button
            type="button"
            onClick={() => onEditItem(item)}
            title="编辑信息 / 更换封面"
            className="w-7 h-7 rounded-md text-zinc-400 hover:text-zinc-900 dark:hover:text-zinc-100 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center justify-center cursor-pointer"
          >
            <Pencil className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => {
              if (window.confirm(`确定删除「${item.title}」及其全部记录吗？`)) {
                onDeleteItem(item.id);
              }
            }}
            title="删除整条记录"
            className="w-7 h-7 rounded-md text-zinc-400 hover:text-red-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center justify-center cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Expanded Groups & Units */}
      {isExpanded && (
        <div className="border-t border-zinc-200 dark:border-zinc-800 bg-zinc-50/70 dark:bg-zinc-950/50 px-3.5 py-2.5 space-y-2">
          {item.groups.map((g) => {
            const gp = getGroupProgress(g);
            const gCanExpand = g.units.length > 0;
            const gExpanded = gCanExpand && !collapsedGroups[g.id];
            const gEditKey = `g:${g.id}`;

            return (
              <div
                key={g.id}
                className="rounded-lg border border-zinc-200 dark:border-zinc-800 bg-white dark:bg-zinc-900/80"
              >
                <div className="flex items-center justify-between gap-2 px-3 py-1.5">
                  <div className="flex items-center gap-2 min-w-0">
                    <button
                      type="button"
                      onClick={() => onToggleGroupDone(g.id, gp < 1)}
                      title={`单击切换本${cat.groupUnit}状态`}
                      className="cursor-pointer hover:opacity-75 text-zinc-900 dark:text-zinc-100"
                    >
                      <ProgressCircle progress={gp} size={15} />
                    </button>

                    {editingKey === gEditKey ? (
                      <input
                        autoFocus
                        value={editingText}
                        onChange={(e) => setEditingText(e.target.value)}
                        onBlur={() => commitEdit("group", g.id, g.name)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") commitEdit("group", g.id, g.name);
                          if (e.key === "Escape") setEditingKey(null);
                        }}
                        className="px-1.5 py-0.5 text-xs rounded bg-zinc-50 dark:bg-zinc-950 border border-zinc-900 dark:border-zinc-300 focus:outline-none w-52"
                      />
                    ) : (
                      <span
                        onDoubleClick={() => startEdit(gEditKey, g.name)}
                        title="双击修改名称"
                        className="editable-text text-xs font-medium cursor-text truncate"
                      >
                        {g.name}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="text-xs text-zinc-500 dark:text-zinc-400 tabular-nums">
                      {g.units.length} {cat.itemUnit}
                    </span>
                    <button
                      type="button"
                      disabled={!gCanExpand}
                      onClick={() =>
                        setCollapsedGroups((prev) => ({
                          ...prev,
                          [g.id]: !prev[g.id],
                        }))
                      }
                      title={
                        gCanExpand
                          ? "展开/收起"
                          : `暂无${cat.itemUnit}数（点 + 可添加）`
                      }
                      className={`w-6 h-6 rounded border border-zinc-200 dark:border-zinc-800 flex items-center justify-center ${
                        gCanExpand
                          ? "cursor-pointer hover:bg-zinc-100 dark:hover:bg-zinc-800"
                          : "opacity-30 cursor-not-allowed"
                      }`}
                    >
                      {gExpanded ? (
                        <ChevronUp className="w-3 h-3" />
                      ) : (
                        <ChevronDown className="w-3 h-3" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onAddUnit(g.id, `第 ${g.units.length + 1} ${cat.itemUnit}`);
                        setCollapsedGroups((prev) => ({ ...prev, [g.id]: false }));
                      }}
                      title={`在本${cat.groupUnit}加一${cat.itemUnit}`}
                      className="w-6 h-6 rounded border border-zinc-200 dark:border-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-xs font-medium flex items-center justify-center cursor-pointer"
                    >
                      +
                    </button>
                    {batchGroupId === g.id ? (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          handleSubmitBatchAdd(g);
                        }}
                        className="inline-flex items-center gap-1"
                      >
                        <input
                          autoFocus
                          type="number"
                          min={1}
                          max={200}
                          value={batchCount}
                          onChange={(e) => setBatchCount(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Escape") setBatchGroupId(null);
                          }}
                          className="w-12 h-6 px-1 text-xs rounded border border-zinc-900 dark:border-zinc-300 bg-zinc-50 dark:bg-zinc-950 text-center"
                        />
                        <button
                          type="submit"
                          className="px-1.5 h-6 rounded bg-zinc-900 text-white dark:bg-zinc-100 dark:text-zinc-900 text-[11px] cursor-pointer"
                        >
                          加
                        </button>
                      </form>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setBatchDelGroupId(null);
                          setBatchGroupId(g.id);
                          setBatchCount("10");
                        }}
                        title={`批量添加多${cat.itemUnit}`}
                        className="px-1.5 h-6 rounded border border-zinc-200 dark:border-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-[11px] text-zinc-600 dark:text-zinc-400 cursor-pointer"
                      >
                        +N
                      </button>
                    )}
                    {g.units.length > 0 &&
                      (batchDelGroupId === g.id ? (
                        <form
                          onSubmit={(e) => {
                            e.preventDefault();
                            handleSubmitBatchDeleteUnits(g);
                          }}
                          className="inline-flex items-center gap-1"
                        >
                          <input
                            autoFocus
                            type="number"
                            min={1}
                            max={g.units.length}
                            value={batchDelUnitCount}
                            onChange={(e) => setBatchDelUnitCount(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === "Escape") setBatchDelGroupId(null);
                            }}
                            className="w-12 h-6 px-1 text-xs rounded border border-zinc-900 dark:border-zinc-300 bg-zinc-50 dark:bg-zinc-950 text-center"
                          />
                          <button
                            type="submit"
                            className="px-1.5 h-6 rounded bg-red-600 text-white text-[11px] cursor-pointer"
                          >
                            删
                          </button>
                        </form>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setBatchGroupId(null);
                            setBatchDelGroupId(g.id);
                            setBatchDelUnitCount(String(Math.min(5, g.units.length)));
                          }}
                          title={`批量删除末尾多${cat.itemUnit}`}
                          className="px-1.5 h-6 rounded border border-zinc-200 dark:border-zinc-800 hover:bg-zinc-100 dark:hover:bg-zinc-800 text-[11px] text-zinc-500 hover:text-red-500 cursor-pointer"
                        >
                          -N
                        </button>
                      ))}
                    <button
                      type="button"
                      disabled={item.groups.length <= 1}
                      onClick={() => handleSafeDeleteGroup(g)}
                      title={
                        item.groups.length <= 1
                          ? `至少保留 1 ${cat.groupUnit}`
                          : `删除此${cat.groupUnit}`
                      }
                      className={`w-6 h-6 rounded border border-zinc-200 dark:border-zinc-800 text-xs flex items-center justify-center ${
                        item.groups.length <= 1
                          ? "opacity-25 cursor-not-allowed"
                          : "hover:bg-zinc-100 dark:hover:bg-zinc-800 text-zinc-500 hover:text-red-500 cursor-pointer"
                      }`}
                    >
                      ×
                    </button>
                  </div>
                </div>

                {gExpanded && (
                  <div className="border-t border-zinc-200 dark:border-zinc-800 px-3 py-1.5 space-y-1">
                    {g.units.map((u) => {
                      const uEditKey = `u:${u.id}`;
                      return (
                        <div
                          key={u.id}
                          className="flex items-center justify-between gap-2 py-0.5 pl-4"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <button
                              type="button"
                              onClick={() => onToggleUnitDone(u.id, !u.isDone)}
                              title="单击切换已读/未读"
                              className="cursor-pointer hover:opacity-75 text-zinc-900 dark:text-zinc-100"
                            >
                              <ProgressCircle
                                progress={u.isDone ? 1 : 0}
                                size={14}
                              />
                            </button>

                            {editingKey === uEditKey ? (
                              <input
                                autoFocus
                                value={editingText}
                                onChange={(e) => setEditingText(e.target.value)}
                                onBlur={() => commitEdit("unit", u.id, u.name)}
                                onKeyDown={(e) => {
                                  if (e.key === "Enter")
                                    commitEdit("unit", u.id, u.name);
                                  if (e.key === "Escape") setEditingKey(null);
                                }}
                                className="px-1.5 py-0.5 text-xs rounded bg-zinc-50 dark:bg-zinc-950 border border-zinc-900 dark:border-zinc-300 focus:outline-none w-52"
                              />
                            ) : (
                              <span
                                onDoubleClick={() => startEdit(uEditKey, u.name)}
                                title="双击修改名称"
                                className={`editable-text text-xs cursor-text truncate ${
                                  u.isDone
                                    ? "text-zinc-400 dark:text-zinc-500"
                                    : "text-zinc-900 dark:text-zinc-100"
                                }`}
                              >
                                {u.name}
                              </span>
                            )}
                          </div>

                          <button
                            type="button"
                            onClick={() => onDeleteUnit(u.id)}
                            title={`删除此${cat.itemUnit}（撤销多加）`}
                            className="w-5 h-5 rounded text-xs text-zinc-400 hover:text-red-500 hover:bg-zinc-100 dark:hover:bg-zinc-800 flex items-center justify-center cursor-pointer shrink-0"
                          >
                            ×
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
