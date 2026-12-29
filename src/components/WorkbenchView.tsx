import { useEffect, useMemo, useRef, useState } from "react";
import {
  Plus,
  Search,
  ChevronUp,
  ChevronDown,
  Play,
  AlarmClockPlus,
  FastForward,
  ShieldCheck,
  CalendarClock,
  Cpu,
  HardDrive,
  Gamepad2,
  Loader2,
  GripVertical,
  Lock,
} from "lucide-react";
import {
  DAYS_PT,
  PLACEMENT_LABELS,
  formatCountdown,
  getRuleTriggerSlot,
  type AppRule,
  type AppSnapshot,
} from "../types";
import { RuleInspector } from "./RuleInspector";

type RuleStatusFilter = "all" | "active" | "scheduled";

interface WorkbenchViewProps {
  snapshot: AppSnapshot;
  selectedRuleId: string | null;
  draftNewRule: AppRule | null;
  migrationHint: { entryId: string; entryName: string } | null;
  onSelectRule: (ruleId: string | null) => void;
  onStartNewRule: () => void;
  onCancelNewRule: () => void;
  onSaveRule: (rule: AppRule) => Promise<void>;
  onDeleteRule: (ruleId: string) => Promise<void>;
  onToggleRule: (ruleId: string, enabled: boolean) => Promise<void>;
  onReorderRule: (ruleId: string, newOrder: number) => Promise<void>;
  onRunRule: (ruleId: string) => Promise<void>;
  onCloseRule: (ruleId: string) => Promise<void>;
  onToggleHoliday: () => Promise<void>;
  onTogglePauseAll: () => Promise<void>;
  onActivateIsolation: (profileId: string) => Promise<void>;
  onSnoozeClose: (ruleId: string, mins: number) => Promise<void>;
  onDismissClose: (ruleId: string) => Promise<void>;
  onLaunchQueuedNow: (ruleId: string) => Promise<void>;
  onSnoozeLaunch: (ruleId: string, mins: number) => Promise<void>;
  onSkipLaunchToday: (ruleId: string) => Promise<void>;
  onGoToScanner: () => void;
  onGoToCompanions: () => void;
  onAfterMigrateDisable?: (entryId: string) => Promise<void>;
}

function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
}

export function WorkbenchView({
  snapshot,
  selectedRuleId,
  draftNewRule,
  migrationHint,
  onSelectRule,
  onStartNewRule,
  onCancelNewRule,
  onSaveRule,
  onDeleteRule,
  onToggleRule,
  onReorderRule,
  onRunRule,
  onCloseRule,
  onToggleHoliday,
  onTogglePauseAll,
  onActivateIsolation,
  onSnoozeClose,
  onDismissClose,
  onLaunchQueuedNow,
  onSnoozeLaunch,
  onSkipLaunchToday,
  onGoToScanner,
  onGoToCompanions,
  onAfterMigrateDisable,
}: WorkbenchViewProps) {
  const {
    config,
    statuses,
    pendingLaunches,
    pendingWarnings,
    processTriggerStatuses,
  } = snapshot;
  const [search, setSearch] = useState("");
  const [profileFilter, setProfileFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<RuleStatusFilter>("all");
  const [viewRightMode, setViewRightMode] = useState<"inspector" | "timeline">(
    "inspector"
  );
  const [busyIsolation, setBusyIsolation] = useState(false);

  // Pointer-based same-time-slot Drag & Drop state (100% WebView2-safe)
  const [dragState, setDragState] = useState<{
    ruleId: string;
    slotKey: string;
    slotLabel: string;
    overRuleId: string | null;
    insertPos: "before" | "after";
  } | null>(null);
  const dragStateRef = useRef(dragState);
  dragStateRef.current = dragState;
  const rowRefs = useRef<Map<string, HTMLDivElement>>(new Map());

  const now = new Date();
  const todayIsoWeekday = now.getDay() === 0 ? 7 : now.getDay();
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  const nowPercent = (nowMinutes / 1440) * 100;
  const dayLabel = DAYS_PT.find((d) => d.id === todayIsoWeekday)?.label ?? "";

  const statusMap = useMemo(() => {
    const m = new Map<string, (typeof statuses)[number]>();
    for (const s of statuses) m.set(s.ruleId, s);
    return m;
  }, [statuses]);

  const profileMap = useMemo(() => {
    const m = new Map<string, (typeof config.profiles)[number]>();
    for (const p of config.profiles) m.set(p.id, p);
    return m;
  }, [config.profiles]);

  const triggerStatusMap = useMemo(() => {
    const m = new Map<string, (typeof processTriggerStatuses)[number]>();
    for (const s of processTriggerStatuses) m.set(s.triggerId, s);
    return m;
  }, [processTriggerStatuses]);

  const primaryIsolationProfile = useMemo(
    () => config.profiles.find((p) => p.isIsolationMode && p.enabled) ?? null,
    [config.profiles]
  );

  // Strict chronological trigger-time order (mirrors Rust storage.rs)
  const sortedRules = useMemo(() => {
    return [...config.rules].sort((a, b) => {
      const sa = getRuleTriggerSlot(a);
      const sb = getRuleTriggerSlot(b);
      if (sa.groupRank !== sb.groupRank) return sa.groupRank - sb.groupRank;
      if (sa.minutes !== sb.minutes) return sa.minutes - sb.minutes;
      if (a.launchOrder !== b.launchOrder) return a.launchOrder - b.launchOrder;
      return a.name.toLowerCase().localeCompare(b.name.toLowerCase());
    });
  }, [config.rules]);

  // Precompute same-time-slot min/max launchOrder bounds for each slotKey
  const slotBoundsMap = useMemo(() => {
    const map = new Map<
      string,
      { min: number; max: number; count: number; label: string }
    >();
    for (const r of sortedRules) {
      const slot = getRuleTriggerSlot(r);
      const existing = map.get(slot.key);
      if (!existing) {
        map.set(slot.key, {
          min: r.launchOrder,
          max: r.launchOrder,
          count: 1,
          label: slot.label,
        });
      } else {
        existing.min = Math.min(existing.min, r.launchOrder);
        existing.max = Math.max(existing.max, r.launchOrder);
        existing.count += 1;
      }
    }
    return map;
  }, [sortedRules]);

  // Search + Profile base filter (for accurate tab counts)
  const baseFilteredRules = useMemo(() => {
    const q = search.trim().toLowerCase();
    return sortedRules.filter((r) => {
      if (profileFilter !== "all" && r.profileId !== profileFilter) return false;
      if (!q) return true;
      return r.name.toLowerCase().includes(q);
    });
  }, [sortedRules, search, profileFilter]);

  const filterCounts = useMemo(() => {
    let active = 0;
    let scheduled = 0;
    for (const r of baseFilteredRules) {
      const st = statusMap.get(r.id);
      if (st?.isRunning) {
        active += 1;
      } else if (r.scheduleMode !== "manualOnly") {
        scheduled += 1;
      }
    }
    return {
      all: baseFilteredRules.length,
      active,
      scheduled,
    };
  }, [baseFilteredRules, statusMap]);

  const visibleRules = useMemo(() => {
    if (statusFilter === "active") {
      return baseFilteredRules.filter((r) => statusMap.get(r.id)?.isRunning);
    }
    if (statusFilter === "scheduled") {
      return baseFilteredRules.filter(
        (r) => !statusMap.get(r.id)?.isRunning && r.scheduleMode !== "manualOnly"
      );
    }
    return baseFilteredRules;
  }, [baseFilteredRules, statusFilter, statusMap]);

  // Global pointer listeners while dragging a rule within its time slot
  useEffect(() => {
    if (!dragState) return;

    const handlePointerMove = (e: PointerEvent) => {
      const current = dragStateRef.current;
      if (!current) return;

      let bestId: string | null = null;
      let bestPos: "before" | "after" = "before";
      let bestDist = Infinity;

      for (const r of visibleRules) {
        if (getRuleTriggerSlot(r).key !== current.slotKey) continue;
        const el = rowRefs.current.get(r.id);
        if (!el) continue;
        const rect = el.getBoundingClientRect();
        const midY = rect.top + rect.height / 2;
        const dist = Math.abs(e.clientY - midY);
        if (dist < bestDist) {
          bestDist = dist;
          bestId = r.id;
          bestPos = e.clientY < midY ? "before" : "after";
        }
      }

      if (
        bestId !== current.overRuleId ||
        bestPos !== current.insertPos
      ) {
        setDragState((prev) =>
          prev ? { ...prev, overRuleId: bestId, insertPos: bestPos } : null
        );
      }
    };

    const handlePointerUp = () => {
      const current = dragStateRef.current;
      setDragState(null);
      if (!current || !current.overRuleId || current.overRuleId === current.ruleId) {
        return;
      }

      const draggedRule = sortedRules.find((r) => r.id === current.ruleId);
      const targetRule = sortedRules.find((r) => r.id === current.overRuleId);
      if (!draggedRule || !targetRule) return;
      if (getRuleTriggerSlot(draggedRule).key !== getRuleTriggerSlot(targetRule).key) {
        return;
      }

      const bounds = slotBoundsMap.get(current.slotKey);
      if (!bounds) return;

      let desiredOrder = targetRule.launchOrder;
      if (
        draggedRule.launchOrder < targetRule.launchOrder &&
        current.insertPos === "before"
      ) {
        desiredOrder = Math.max(bounds.min, targetRule.launchOrder - 1);
      } else if (
        draggedRule.launchOrder > targetRule.launchOrder &&
        current.insertPos === "after"
      ) {
        desiredOrder = Math.min(bounds.max, targetRule.launchOrder + 1);
      }

      if (desiredOrder !== draggedRule.launchOrder) {
        onReorderRule(draggedRule.id, desiredOrder);
      }
    };

    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", handlePointerUp);
    window.addEventListener("pointercancel", handlePointerUp);
    return () => {
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerUp);
      window.removeEventListener("pointercancel", handlePointerUp);
    };
  }, [Boolean(dragState), visibleRules, sortedRules, slotBoundsMap, onReorderRule]);

  const selectedRule = useMemo(() => {
    if (draftNewRule) return draftNewRule;
    if (selectedRuleId) {
      return (
        config.rules.find((r) => r.id === selectedRuleId) ??
        sortedRules[0] ??
        null
      );
    }
    return sortedRules[0] ?? null;
  }, [draftNewRule, selectedRuleId, config.rules, sortedRules]);

  const selectedRuleSlotRange = useMemo(() => {
    if (!selectedRule || draftNewRule) return null;
    const slot = getRuleTriggerSlot(selectedRule);
    const bounds = slotBoundsMap.get(slot.key);
    if (!bounds) return null;
    return bounds;
  }, [selectedRule, draftNewRule, slotBoundsMap]);

  const todayTimeline = useMemo(() => {
    const items: Array<{
      rule: AppRule;
      color: string;
      startPct: number;
      widthPct: number;
      label: string;
    }> = [];

    for (const rule of sortedRules) {
      if (!rule.enabled || rule.scheduleMode === "manualOnly") continue;
      const prof = rule.profileId ? profileMap.get(rule.profileId) : null;
      if (prof && !prof.enabled) continue;
      const color = prof?.color ?? "#E5A91A";

      if (rule.scheduleMode === "alwaysOnStartup") {
        const w = rule.schedules[0];
        if (w && w.days.length > 0 && !w.days.includes(todayIsoWeekday)) continue;
        const endM = w?.endTime ? toMinutes(w.endTime) : 1440;
        items.push({
          rule,
          color,
          startPct: 0,
          widthPct: Math.max(5, (endM / 1440) * 100),
          label: w?.endTime ? `Boot → ${w.endTime}` : "Sempre no boot",
        });
        continue;
      }

      for (const win of rule.schedules) {
        if (!win.days.includes(todayIsoWeekday)) continue;
        const startM = toMinutes(win.startTime);
        const endM = win.endTime
          ? toMinutes(win.endTime) > startM
            ? toMinutes(win.endTime)
            : 1440
          : rule.scheduleMode === "exactTime"
            ? Math.min(1440, startM + 45)
            : 1440;
        const startPct = (startM / 1440) * 100;
        const widthPct = Math.max(4, ((endM - startM) / 1440) * 100);
        items.push({
          rule,
          color,
          startPct,
          widthPct,
          label:
            rule.scheduleMode === "exactTime"
              ? `Pontual ${win.startTime}`
              : win.endTime
                ? `${win.startTime}–${win.endTime}`
                : `${win.startTime}+`,
        });
      }
    }
    return items.sort((a, b) => a.startPct - b.startPct);
  }, [sortedRules, profileMap, todayIsoWeekday]);

  const isHoliday = config.settings.holidayMode;
  const isPausedAll = config.settings.pauseAllMode;
  const isNormal = !isHoliday && !isPausedAll;
  const isCreating = draftNewRule !== null;

  const renderRuleRow = (rule: AppRule) => {
    const st = statusMap.get(rule.id);
    const prof = rule.profileId ? profileMap.get(rule.profileId) : null;
    const isSelected =
      !isCreating &&
      viewRightMode === "inspector" &&
      selectedRule?.id === rule.id;
    const placementMode = rule.windowPlacement?.mode ?? "none";

    const slot = getRuleTriggerSlot(rule);
    const bounds = slotBoundsMap.get(slot.key) ?? {
      min: rule.launchOrder,
      max: rule.launchOrder,
      count: 1,
      label: slot.label,
    };
    const canReorder = bounds.count > 1;
    const canMoveUp = canReorder && rule.launchOrder > bounds.min;
    const canMoveDown = canReorder && rule.launchOrder < bounds.max;

    const isDraggingThis = dragState?.ruleId === rule.id;
    const isDifferentSlotWhileDragging =
      dragState !== null && dragState.slotKey !== slot.key;
    const isDropTarget =
      dragState !== null &&
      dragState.overRuleId === rule.id &&
      dragState.ruleId !== rule.id &&
      dragState.slotKey === slot.key;

    const timeSummary =
      rule.scheduleMode === "alwaysOnStartup"
        ? "Ao iniciar"
        : rule.scheduleMode === "manualOnly"
          ? "Manual"
          : rule.schedules[0]
            ? `${rule.schedules[0].startTime}${
                rule.autoClose && rule.schedules[0].endTime
                  ? `–${rule.schedules[0].endTime}`
                  : ""
              }`
            : "Sem janela";

    return (
      <div
        key={rule.id}
        ref={(el) => {
          if (el) rowRefs.current.set(rule.id, el);
          else rowRefs.current.delete(rule.id);
        }}
        className="relative"
      >
        {/* Top drop insertion line */}
        {isDropTarget && dragState.insertPos === "before" && (
          <div
            className="absolute -top-1 left-1 right-1 h-0.5 rounded-full z-20 pointer-events-none"
            style={{ backgroundColor: "var(--bf-accent)" }}
          />
        )}

        <div
          onClick={() => {
            if (dragState) return;
            onCancelNewRule();
            onSelectRule(rule.id);
            setViewRightMode("inspector");
          }}
          className="group rounded-lg px-2 py-2 transition cursor-pointer flex items-center justify-between gap-2 select-none"
          style={{
            backgroundColor: isDraggingThis
              ? "var(--bf-accent-soft)"
              : isSelected
                ? "var(--bf-elevated)"
                : "var(--bf-canvas)",
            border: `1px solid ${
              isDraggingThis
                ? "var(--bf-accent)"
                : isSelected
                  ? "var(--bf-accent-border)"
                  : "var(--bf-border)"
            }`,
            opacity: isDifferentSlotWhileDragging
              ? 0.38
              : isDraggingThis
                ? 0.85
                : rule.enabled
                  ? 1
                  : 0.55,
          }}
        >
          <div className="flex items-center gap-1.5 min-w-0 flex-1">
            {/* Drag handle (same-time slot only) or Fixed-time indicator */}
            <div
              className="flex items-center gap-1 shrink-0"
              onClick={(e) => e.stopPropagation()}
            >
              {canReorder ? (
                <button
                  type="button"
                  onPointerDown={(e) => {
                    if (e.button !== 0) return;
                    e.preventDefault();
                    setDragState({
                      ruleId: rule.id,
                      slotKey: slot.key,
                      slotLabel: slot.label,
                      overRuleId: rule.id,
                      insertPos: "before",
                    });
                  }}
                  className="p-0.5 rounded cursor-grab active:cursor-grabbing touch-none"
                  style={{ color: "var(--bf-text-muted)" }}
                  title={`Arraste para reordenar entre apps de ${slot.label}`}
                >
                  <GripVertical className="w-3.5 h-3.5" />
                </button>
              ) : (
                <span
                  className="p-0.5 opacity-35"
                  style={{ color: "var(--bf-text-muted)" }}
                  title={`Ordem definida pelo horário (${slot.label}). Só regras que disparam juntas podem trocar de posição.`}
                >
                  <Lock className="w-3 h-3" />
                </span>
              )}

              {/* Compact order index + same-slot up/down controls */}
              <div className="flex flex-col items-center w-6">
                {canReorder && (
                  <button
                    type="button"
                    disabled={!canMoveUp}
                    onClick={() => onReorderRule(rule.id, rule.launchOrder - 1)}
                    className="p-0 rounded opacity-45 group-hover:opacity-100 disabled:opacity-15 cursor-pointer disabled:cursor-default"
                    style={{ color: "var(--bf-text-secondary)" }}
                    title={`Subir na fila de ${slot.label}`}
                  >
                    <ChevronUp className="w-3 h-3" />
                  </button>
                )}
                <span
                  className="font-mono text-[10px] font-bold leading-tight tabular"
                  style={{
                    color: isSelected
                      ? "var(--bf-accent)"
                      : "var(--bf-text-muted)",
                  }}
                >
                  #{rule.launchOrder}
                </span>
                {canReorder && (
                  <button
                    type="button"
                    disabled={!canMoveDown}
                    onClick={() => onReorderRule(rule.id, rule.launchOrder + 1)}
                    className="p-0 rounded opacity-45 group-hover:opacity-100 disabled:opacity-15 cursor-pointer disabled:cursor-default"
                    style={{ color: "var(--bf-text-secondary)" }}
                    title={`Descer na fila de ${slot.label}`}
                  >
                    <ChevronDown className="w-3 h-3" />
                  </button>
                )}
              </div>
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 min-w-0">
                <span
                  className="w-1.5 h-1.5 rounded-full shrink-0"
                  style={{
                    backgroundColor: st?.isRunning
                      ? "var(--bf-mint)"
                      : st?.queuedForLaunch
                        ? "var(--bf-accent)"
                        : st?.pausedByHoliday
                          ? "var(--bf-amber)"
                          : "var(--bf-border-strong)",
                  }}
                  title={st?.isRunning ? "Em execução" : "Agendado"}
                />
                <span
                  className="text-xs font-semibold truncate"
                  style={{ color: "var(--bf-text)" }}
                >
                  {rule.name}
                </span>
              </div>

              <div
                className="flex items-center gap-1.5 text-[11px] truncate mt-0.5"
                style={{ color: "var(--bf-text-muted)" }}
              >
                <span
                  className="font-mono tabular font-medium"
                  style={{
                    color: canReorder
                      ? "var(--bf-accent)"
                      : "var(--bf-text-secondary)",
                  }}
                >
                  {timeSummary}
                </span>
                {placementMode !== "none" && (
                  <>
                    <span>·</span>
                    <span className="truncate">
                      {PLACEMENT_LABELS[placementMode]}
                    </span>
                  </>
                )}
                {prof && (
                  <>
                    <span>·</span>
                    <span className="truncate">{prof.name}</span>
                  </>
                )}
              </div>
            </div>
          </div>

          <div
            className="flex items-center gap-1.5 shrink-0"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              role="switch"
              aria-checked={rule.enabled}
              data-checked={rule.enabled}
              onClick={() => onToggleRule(rule.id, !rule.enabled)}
              className="bf-switch scale-[0.82]"
              title={rule.enabled ? "Desativar regra" : "Ativar regra"}
            >
              <span className="bf-switch-thumb" />
            </button>
          </div>
        </div>

        {/* Bottom drop insertion line */}
        {isDropTarget && dragState.insertPos === "after" && (
          <div
            className="absolute -bottom-1 left-1 right-1 h-0.5 rounded-full z-20 pointer-events-none"
            style={{ backgroundColor: "var(--bf-accent)" }}
          />
        )}
      </div>
    );
  };

  return (
    <div className="flex h-full w-full min-w-0 overflow-hidden">
      {/* LEFT MASTER PANE — Live Queue & Routine List */}
      <section
        className="w-[345px] xl:w-[380px] shrink-0 flex flex-col h-full min-h-0"
        style={{
          backgroundColor: "var(--bf-pane)",
          borderRight: "1px solid var(--bf-border)",
        }}
      >
        {/* Master Header */}
        <div
          className="px-4 py-3.5 flex items-center justify-between gap-2 shrink-0"
          style={{ borderBottom: "1px solid var(--bf-border)" }}
        >
          <div className="min-w-0">
            <h1
              className="text-sm font-bold tracking-tight truncate"
              style={{ color: "var(--bf-text)" }}
            >
              Fila & Rotina Ativa
            </h1>
            <p
              className="text-[11px] font-mono tabular truncate"
              style={{ color: "var(--bf-text-muted)" }}
            >
              {dayLabel} ·{" "}
              {now.toLocaleTimeString("pt-BR", {
                hour: "2-digit",
                minute: "2-digit",
              })}{" "}
              · gap {config.settings.launchGapSecs}s
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              onStartNewRule();
              setViewRightMode("inspector");
            }}
            className="bf-btn-primary inline-flex items-center gap-1 px-2.5 py-1.5 text-xs cursor-pointer shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            Novo
          </button>
        </div>

        {/* Tactile Mode Switcher + Search + Status Filter Tabs */}
        <div
          className="px-3 py-2.5 space-y-2 shrink-0"
          style={{ borderBottom: "1px solid var(--bf-border)" }}
        >
          <div className="grid grid-cols-3 gap-1.5 text-[11px] font-semibold">
            <button
              type="button"
              onClick={async () => {
                if (isPausedAll) await onTogglePauseAll();
                if (isHoliday) await onToggleHoliday();
              }}
              className="py-1.5 rounded-md transition cursor-pointer"
              style={
                isNormal
                  ? {
                      backgroundColor: "var(--bf-elevated)",
                      border: "1px solid var(--bf-accent-border)",
                      color: "var(--bf-accent)",
                    }
                  : {
                      backgroundColor: "var(--bf-canvas)",
                      border: "1px solid var(--bf-border)",
                      color: "var(--bf-text-muted)",
                    }
              }
            >
              Normal
            </button>
            <button
              type="button"
              onClick={onToggleHoliday}
              className="py-1.5 rounded-md transition cursor-pointer"
              style={
                isHoliday && !isPausedAll
                  ? {
                      backgroundColor: "var(--bf-amber-soft)",
                      border: "1px solid var(--bf-amber-border)",
                      color: "var(--bf-amber)",
                    }
                  : {
                      backgroundColor: "var(--bf-canvas)",
                      border: "1px solid var(--bf-border)",
                      color: "var(--bf-text-muted)",
                    }
              }
              title="Pausa apenas perfis de Trabalho"
            >
              Feriado
            </button>
            <button
              type="button"
              onClick={onTogglePauseAll}
              className="py-1.5 rounded-md transition cursor-pointer"
              style={
                isPausedAll
                  ? {
                      backgroundColor: "var(--bf-coral-soft)",
                      border: "1px solid var(--bf-coral-border)",
                      color: "var(--bf-coral)",
                    }
                  : {
                      backgroundColor: "var(--bf-canvas)",
                      border: "1px solid var(--bf-border)",
                      color: "var(--bf-text-muted)",
                    }
              }
              title="Pausa todos os perfis e regras"
            >
              Pausa Total
            </button>
          </div>

          {/* Search + Profile Filter + 24h View Toggle */}
          <div className="flex items-center gap-1.5">
            <div className="relative flex-1 min-w-0">
              <Search
                className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2"
                style={{ color: "var(--bf-text-muted)" }}
              />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filtrar regras..."
                className="bf-input w-full pl-8 pr-2 py-1 text-xs"
              />
            </div>

            <select
              value={profileFilter}
              onChange={(e) => setProfileFilter(e.target.value)}
              aria-label="Filtrar por perfil"
              className="bf-input px-2 py-1 text-xs max-w-[105px]"
            >
              <option value="all">Perfis</option>
              {config.profiles.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() =>
                setViewRightMode((m) =>
                  m === "timeline" ? "inspector" : "timeline"
                )
              }
              className="p-1.5 rounded-md transition cursor-pointer shrink-0"
              style={
                viewRightMode === "timeline"
                  ? {
                      backgroundColor: "var(--bf-accent)",
                      color: "var(--bf-accent-ink)",
                    }
                  : {
                      backgroundColor: "var(--bf-canvas)",
                      border: "1px solid var(--bf-border)",
                      color: "var(--bf-text-secondary)",
                    }
              }
              title="Alternar Linha do Tempo 24h"
            >
              <CalendarClock className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* Status Filter Tabs: Todos · Ativos · Agendados */}
          <div
            className="grid grid-cols-3 gap-1 p-1 rounded-lg text-[11px] font-medium"
            style={{
              backgroundColor: "var(--bf-canvas)",
              border: "1px solid var(--bf-border)",
            }}
          >
            {(
              [
                { id: "all", label: "Todos", count: filterCounts.all },
                { id: "active", label: "Ativos", count: filterCounts.active },
                {
                  id: "scheduled",
                  label: "Agendados",
                  count: filterCounts.scheduled,
                },
              ] as const
            ).map((tab) => {
              const active = statusFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className="py-1 px-1.5 rounded-md flex items-center justify-center gap-1 transition cursor-pointer"
                  style={
                    active
                      ? {
                          backgroundColor: "var(--bf-elevated)",
                          color: "var(--bf-text)",
                          fontWeight: 700,
                        }
                      : {
                          backgroundColor: "transparent",
                          color: "var(--bf-text-muted)",
                        }
                  }
                >
                  <span>{tab.label}</span>
                  <span
                    className="font-mono text-[10px] tabular"
                    style={{
                      color: active
                        ? "var(--bf-accent)"
                        : "var(--bf-text-muted)",
                    }}
                  >
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Scrollable Unified Chronological List */}
        <div className="flex-1 overflow-y-auto p-2.5 space-y-3">
          {/* Active Launch Queue */}
          {pendingLaunches.length > 0 && (
            <div className="space-y-1.5">
              <div
                className="px-1.5 text-[10px] font-mono font-bold tracking-wider"
                style={{ color: "var(--bf-accent)" }}
              >
                NA FILA AGORA ({pendingLaunches.length})
              </div>
              {pendingLaunches.map((l) => (
                <div
                  key={l.ruleId}
                  className="rounded-lg p-2.5 space-y-2"
                  style={{
                    backgroundColor: "var(--bf-elevated)",
                    border: "1px solid var(--bf-accent-border)",
                  }}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p
                        className="text-xs font-semibold truncate"
                        style={{ color: "var(--bf-text)" }}
                      >
                        {l.ruleName}
                      </p>
                      <p
                        className="text-[11px] truncate"
                        style={{ color: "var(--bf-text-secondary)" }}
                      >
                        {l.queueTotal > 1
                          ? `Fila ${l.queuePosition}/${l.queueTotal} · `
                          : ""}
                        {l.reason}
                      </p>
                    </div>
                    <span
                      className="font-mono text-xs font-bold tabular shrink-0"
                      style={{ color: "var(--bf-accent)" }}
                    >
                      {formatCountdown(l.remainingSecs)}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-1">
                    <button
                      type="button"
                      onClick={() => onLaunchQueuedNow(l.ruleId)}
                      className="bf-btn-primary py-1 text-[11px] inline-flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <Play className="w-3 h-3" />
                      Abrir
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        onSnoozeLaunch(
                          l.ruleId,
                          config.settings.defaultSnoozeMins || 15
                        )
                      }
                      className="bf-btn-secondary py-1 text-[11px] inline-flex items-center justify-center gap-1 cursor-pointer"
                    >
                      <AlarmClockPlus className="w-3 h-3" />+
                      {config.settings.defaultSnoozeMins || 15}m
                    </button>
                    <button
                      type="button"
                      onClick={() => onSkipLaunchToday(l.ruleId)}
                      className="py-1 rounded-md text-[11px] font-medium inline-flex items-center justify-center gap-1 cursor-pointer"
                      style={{
                        backgroundColor: "var(--bf-coral-soft)",
                        color: "var(--bf-coral)",
                      }}
                    >
                      <FastForward className="w-3 h-3" />
                      Pular
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Pending Close Warnings */}
          {pendingWarnings.length > 0 && (
            <div className="space-y-1.5">
              <div
                className="px-1.5 text-[10px] font-mono font-bold tracking-wider"
                style={{ color: "var(--bf-coral)" }}
              >
                ENCERRANDO EM BREVE ({pendingWarnings.length})
              </div>
              {pendingWarnings.map((w) => (
                <div
                  key={w.ruleId}
                  className="rounded-lg p-2.5 space-y-2"
                  style={{
                    backgroundColor: "var(--bf-coral-soft)",
                    border: "1px solid var(--bf-coral-border)",
                  }}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p
                        className="text-xs font-semibold truncate"
                        style={{ color: "var(--bf-text)" }}
                      >
                        {w.ruleName}
                      </p>
                      <p
                        className="text-[11px]"
                        style={{ color: "var(--bf-text-secondary)" }}
                      >
                        Fecha às {w.scheduledCloseAt}
                      </p>
                    </div>
                    <span
                      className="font-mono text-xs font-bold tabular shrink-0"
                      style={{ color: "var(--bf-coral)" }}
                    >
                      {formatCountdown(w.remainingSecs)}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        onSnoozeClose(
                          w.ruleId,
                          config.settings.defaultSnoozeMins || 15
                        )
                      }
                      className="bf-btn-secondary py-1 text-[11px] cursor-pointer"
                    >
                      Adiar +{config.settings.defaultSnoozeMins || 15}m
                    </button>
                    <button
                      type="button"
                      onClick={() => onDismissClose(w.ruleId)}
                      className="py-1 rounded-md text-[11px] font-semibold inline-flex items-center justify-center gap-1 cursor-pointer"
                      style={{
                        backgroundColor: "var(--bf-mint-soft)",
                        color: "var(--bf-mint)",
                      }}
                    >
                      <ShieldCheck className="w-3 h-3" />
                      Manter hoje
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Dragging Hint Banner */}
          {dragState && (
            <div
              className="rounded-lg px-2.5 py-1.5 text-[11px] font-medium"
              style={{
                backgroundColor: "var(--bf-accent-soft)",
                border: "1px solid var(--bf-accent-border)",
                color: "var(--bf-accent)",
              }}
            >
              Reordenando no horário <strong className="font-mono">{dragState.slotLabel}</strong> — solte sobre outra regra do mesmo horário.
            </div>
          )}

          {/* Unified Rules List (strict chronological trigger order) */}
          <div className="space-y-1.5">
            {visibleRules.length === 0 ? (
              <div
                className="rounded-lg p-5 text-center space-y-2.5"
                style={{
                  backgroundColor: "var(--bf-canvas)",
                  border: "1px dashed var(--bf-border-strong)",
                }}
              >
                <p className="text-xs" style={{ color: "var(--bf-text-muted)" }}>
                  {config.rules.length === 0
                    ? "Nenhuma regra configurada ainda."
                    : statusFilter === "active"
                      ? "Nenhum aplicativo em execução agora."
                      : statusFilter === "scheduled"
                        ? "Nenhuma regra aguardando horário."
                        : "Nenhuma regra corresponde ao filtro."}
                </p>
                {config.rules.length === 0 && (
                  <button
                    type="button"
                    onClick={onGoToScanner}
                    className="bf-btn-secondary inline-flex items-center gap-1.5 px-3 py-1.5 text-xs cursor-pointer"
                  >
                    <HardDrive className="w-3.5 h-3.5" />
                    Escanear Startup Windows
                  </button>
                )}
              </div>
            ) : (
              visibleRules.map(renderRuleRow)
            )}
          </div>

          {/* Process Triggers Summary */}
          {config.processTriggers.length > 0 && statusFilter === "all" && (
            <div className="space-y-1.5 pt-2">
              <div
                className="px-1.5 text-[10px] font-mono tracking-wider"
                style={{ color: "var(--bf-text-muted)" }}
              >
                GATILHOS POR PROCESSO ({config.processTriggers.length})
              </div>
              {config.processTriggers.map((trig) => {
                const tst = triggerStatusMap.get(trig.id);
                return (
                  <button
                    key={trig.id}
                    type="button"
                    onClick={onGoToCompanions}
                    className="w-full text-left rounded-lg px-2.5 py-2 flex items-center justify-between gap-2 transition cursor-pointer"
                    style={{
                      backgroundColor: "var(--bf-canvas)",
                      border: "1px solid var(--bf-border)",
                    }}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 text-xs font-medium">
                        <Cpu
                          className="w-3.5 h-3.5 shrink-0"
                          style={{
                            color: tst?.triggerIsRunning
                              ? "var(--bf-mint)"
                              : "var(--bf-text-muted)",
                          }}
                        />
                        <span
                          className="font-mono truncate"
                          style={{ color: "var(--bf-text)" }}
                        >
                          {trig.triggerProcessName}
                        </span>
                      </div>
                      <p
                        className="text-[11px] truncate mt-0.5"
                        style={{ color: "var(--bf-text-muted)" }}
                      >
                        {trig.companions.length} auxiliar(es) · {trig.name}
                      </p>
                    </div>
                    <span
                      className="font-mono text-[10px] font-bold shrink-0"
                      style={{
                        color: tst?.triggerIsRunning
                          ? "var(--bf-mint)"
                          : "var(--bf-text-muted)",
                      }}
                    >
                      {tst?.triggerIsRunning ? "ATIVO" : "IDLE"}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Quick Gamer Isolation Trigger Footer */}
        {primaryIsolationProfile && (
          <div
            className="p-2.5 shrink-0"
            style={{ borderTop: "1px solid var(--bf-border)" }}
          >
            <button
              type="button"
              disabled={busyIsolation}
              onClick={async () => {
                setBusyIsolation(true);
                try {
                  await onActivateIsolation(primaryIsolationProfile.id);
                } finally {
                  setBusyIsolation(false);
                }
              }}
              className="w-full py-2 px-3 rounded-lg text-xs font-semibold flex items-center justify-between transition cursor-pointer disabled:opacity-50"
              style={{
                backgroundColor: "var(--bf-coral-soft)",
                border: "1px solid var(--bf-coral-border)",
                color: "var(--bf-coral)",
              }}
            >
              <span className="inline-flex items-center gap-2 truncate">
                {busyIsolation ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Gamepad2 className="w-3.5 h-3.5" />
                )}
                <span className="truncate">
                  Ativar {primaryIsolationProfile.name}
                </span>
              </span>
              <span className="font-mono text-[10px] shrink-0">ISOLAR</span>
            </button>
          </div>
        )}
      </section>

      {/* RIGHT DETAIL PANE — Live Rule Inspector or 24h Routine Timeline */}
      <section className="flex-1 min-w-0 h-full overflow-hidden flex flex-col">
        {viewRightMode === "timeline" && !isCreating ? (
          <div className="flex-1 overflow-y-auto p-6 space-y-5">
            <div
              className="flex flex-wrap items-center justify-between gap-3 pb-4"
              style={{ borderBottom: "1px solid var(--bf-border)" }}
            >
              <div>
                <h2
                  className="text-lg font-semibold tracking-tight"
                  style={{ color: "var(--bf-text)" }}
                >
                  Linha do Tempo de Hoje ({dayLabel})
                </h2>
                <p
                  className="text-xs mt-0.5"
                  style={{ color: "var(--bf-text-muted)" }}
                >
                  Clique em qualquer barra para abrir e editar a regra no inspetor.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setViewRightMode("inspector")}
                className="bf-btn-secondary px-3 py-1.5 text-xs cursor-pointer"
              >
                Voltar ao Inspetor
              </button>
            </div>

            {todayTimeline.length === 0 ? (
              <div
                className="rounded-xl p-10 text-center"
                style={{
                  backgroundColor: "var(--bf-surface)",
                  border: "1px dashed var(--bf-border-strong)",
                }}
              >
                <p className="text-sm" style={{ color: "var(--bf-text-muted)" }}>
                  Nenhuma janela agendada para {dayLabel.toLowerCase()}.
                </p>
              </div>
            ) : (
              <div
                className="rounded-xl p-5 space-y-3"
                style={{
                  backgroundColor: "var(--bf-surface)",
                  border: "1px solid var(--bf-border)",
                }}
              >
                <div className="relative space-y-2.5 pt-6 pb-1">
                  <div
                    className="absolute top-0 left-0 right-0 flex justify-between text-[10px] font-mono tabular pointer-events-none"
                    style={{ color: "var(--bf-text-muted)" }}
                  >
                    {["00h", "04h", "08h", "12h", "16h", "20h", "24h"].map((h) => (
                      <span key={h}>{h}</span>
                    ))}
                  </div>

                  {/* Current time hairline */}
                  <div
                    className="absolute top-5 bottom-0 w-px z-10 pointer-events-none"
                    style={{
                      left: `${nowPercent}%`,
                      backgroundColor: "var(--bf-coral)",
                    }}
                  >
                    <div
                      className="w-2 h-2 rounded-full -translate-x-[3.5px] -translate-y-1"
                      style={{ backgroundColor: "var(--bf-coral)" }}
                    />
                  </div>

                  {todayTimeline.map((item, idx) => (
                    <button
                      key={`${item.rule.id}-${idx}`}
                      type="button"
                      onClick={() => {
                        onSelectRule(item.rule.id);
                        setViewRightMode("inspector");
                      }}
                      className="w-full relative h-9 rounded-md overflow-hidden cursor-pointer block"
                      style={{ backgroundColor: "var(--bf-field)" }}
                    >
                      <div
                        className="absolute top-1 bottom-1 rounded px-2.5 flex items-center justify-between text-xs font-semibold truncate"
                        style={{
                          left: `${item.startPct}%`,
                          width: `${Math.min(100 - item.startPct, item.widthPct)}%`,
                          backgroundColor: item.color,
                          color: "#111210",
                        }}
                        title={`${item.rule.name} (${item.label})`}
                      >
                        <span className="truncate font-bold">
                          #{item.rule.launchOrder} {item.rule.name}
                        </span>
                        <span className="font-mono text-[10px] ml-2 shrink-0 hidden sm:inline opacity-85">
                          {item.label}
                        </span>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : selectedRule || isCreating ? (
          <RuleInspector
            initialRule={isCreating ? draftNewRule : selectedRule}
            status={
              !isCreating && selectedRule
                ? statusMap.get(selectedRule.id) ?? null
                : null
            }
            slotRange={selectedRuleSlotRange}
            profiles={config.profiles}
            defaultTemplate={config.settings.defaultRuleTemplate}
            nextLaunchOrder={config.rules.length + 1}
            totalRules={config.rules.length}
            migrationHint={isCreating ? migrationHint : null}
            onSave={onSaveRule}
            onDelete={onDeleteRule}
            onRunNow={onRunRule}
            onCloseNow={onCloseRule}
            onCancelNew={isCreating ? onCancelNewRule : undefined}
            onAfterMigrateDisable={onAfterMigrateDisable}
          />
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center p-10 text-center space-y-4">
            <div className="max-w-md space-y-2">
              <h2
                className="text-lg font-semibold tracking-tight"
                style={{ color: "var(--bf-text)" }}
              >
                Configure sua primeira rotina de inicialização
              </h2>
              <p className="text-sm" style={{ color: "var(--bf-text-muted)" }}>
                Crie regras com ordem automática por horário, posicionamento visual por monitor ou PowerToys Workspaces — ou importe direto do Startup nativo do Windows.
              </p>
            </div>
            <div className="flex items-center gap-2.5 pt-1">
              <button
                type="button"
                onClick={onStartNewRule}
                className="bf-btn-primary inline-flex items-center gap-1.5 px-4 py-2 text-xs cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Criar Primeira Regra
              </button>
              <button
                type="button"
                onClick={onGoToScanner}
                className="bf-btn-secondary inline-flex items-center gap-1.5 px-4 py-2 text-xs cursor-pointer"
              >
                <HardDrive className="w-4 h-4" />
                Escanear Startup do Windows
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
