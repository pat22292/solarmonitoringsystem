"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { CloseIcon } from "@/components/icons";
import {
  CONDITION_MESSAGE_TOKENS,
  conditionStorageLabel,
  defaultCondition,
  deleteCondition,
  formatConditionSummary,
  loadConditions,
  saveCondition,
  type NotificationCondition,
  type CompareOperator,
} from "@/lib/notification-conditions";

const OP_OPTIONS: CompareOperator[] = ["=", "<", ">"];

function operatorLabel(op: CompareOperator): string {
  if (op === "=") return "is (=)";
  if (op === "<") return "less than (<)";
  return "greater than (>)";
}

type Props = {
  open: boolean;
  onClose: () => void;
  onChanged: (conditions: NotificationCondition[]) => void;
};

export function NotificationConditionsPanel({ open, onClose, onChanged }: Props) {
  const [conditions, setConditions] = useState<NotificationCondition[]>([]);
  const [editing, setEditing] = useState<NotificationCondition | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setLoading(true);
    void loadConditions().then((items) => {
      if (cancelled) return;
      setConditions(items);
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        if (editing) setEditing(null);
        else onClose();
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [open, editing, onClose]);

  async function refresh(next?: NotificationCondition[]) {
    const items = next ?? (await loadConditions());
    setConditions(items);
    onChanged(items);
  }

  async function handleSave() {
    if (!editing) return;
    const trimmed: NotificationCondition = {
      ...editing,
      name: editing.name.trim(),
      message: editing.message.trim(),
      updatedAt: Date.now(),
    };
    if (!trimmed.message) return;
    await saveCondition(trimmed);
    const items = await loadConditions();
    setEditing(null);
    await refresh(items);
  }

  async function handleDelete(id: string) {
    await deleteCondition(id);
    const items = await loadConditions();
    if (editing?.id === id) setEditing(null);
    await refresh(items);
  }

  async function handleToggleEnabled(condition: NotificationCondition) {
    const updated = { ...condition, enabled: !condition.enabled, updatedAt: Date.now() };
    await saveCondition(updated);
    const items = await loadConditions();
    await refresh(items);
  }

  if (!open || typeof document === "undefined") return null;

  const isEditingExisting = editing ? conditions.some((c) => c.id === editing.id) : false;

  return (
    <>
      {createPortal(
        <div className="fixed inset-0 z-[1000] overflow-y-auto bg-[#030912]/75 p-4 backdrop-blur-md">
          <div
            className="flex min-h-full items-center justify-center py-6"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget && !editing) onClose();
            }}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Custom voice notification conditions"
              className="panel rise-in relative my-auto flex w-full max-w-3xl flex-col overflow-hidden"
              style={{ maxHeight: "min(88vh, 860px)" }}
            >
              <div className="flex items-start justify-between gap-4 border-b border-white/[0.07] p-5 sm:p-6">
                <div>
                  <p className="text-xs font-semibold tracking-[0.16em] text-solar-gold uppercase">
                    Voice notifications
                  </p>
                  <h2 className="mt-1 text-xl font-bold text-white sm:text-2xl">
                    Custom conditions
                  </h2>
                  <p className="mt-1 text-sm text-solar-muted">
                    Create rules using a device time window, PV harvest, battery, and load. When all
                    enabled rules match (and the time is inside the window), the voice alert speaks your
                    message. {conditionStorageLabel()}.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close conditions"
                  className="rounded-full p-2 text-solar-muted transition-colors hover:bg-white/5 hover:text-white"
                >
                  <CloseIcon className="h-5 w-5" />
                </button>
              </div>

              <div className="overflow-y-auto p-5 sm:p-6">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <p className="text-sm text-solar-muted">
                    {conditions.length === 0
                      ? "No custom notifications yet."
                      : `${conditions.length} notification${conditions.length === 1 ? "" : "s"} on this device`}
                  </p>
                  <button
                    type="button"
                    onClick={() => setEditing(defaultCondition())}
                    className="primary-button h-10 px-4 text-sm"
                  >
                    + Add notification
                  </button>
                </div>

                {loading ? (
                  <p className="mt-5 text-sm text-solar-muted">Loading notifications…</p>
                ) : null}

                <div className="mt-4 space-y-3">
                  {conditions.map((condition) => (
                    <div
                      key={condition.id}
                      className="panel-soft flex flex-col gap-3 p-4 sm:flex-row sm:items-start sm:justify-between"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="font-semibold text-white">
                            {condition.name || "Untitled notification"}
                          </p>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                              condition.enabled
                                ? "bg-solar-mint/10 text-solar-mint"
                                : "bg-white/5 text-solar-muted"
                            }`}
                          >
                            {condition.enabled ? "Enabled" : "Disabled"}
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-solar-gold/90">
                          {formatConditionSummary(condition)}
                        </p>
                        <p className="mt-2 text-sm text-solar-muted">{condition.message}</p>
                        <p className="mt-1 text-[11px] text-solar-muted/70">
                          Cooldown: {condition.cooldownMinutes} min
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <button
                          type="button"
                          onClick={() => void handleToggleEnabled(condition)}
                          className="pill h-9 px-3 text-xs"
                        >
                          {condition.enabled ? "Disable" : "Enable"}
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditing({ ...condition })}
                          className="pill h-9 px-3 text-xs hover:border-solar-cyan/40 hover:text-solar-cyan"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDelete(condition.id)}
                          className="pill h-9 px-3 text-xs hover:border-red-400/40 hover:text-red-300"
                        >
                          Delete
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>,
        document.body,
      )}

      {editing
        ? createPortal(
            <div className="fixed inset-0 z-[1010] overflow-y-auto bg-[#030912]/70 p-4 backdrop-blur-md">
              <div
                className="flex min-h-full items-center justify-center py-6"
                onMouseDown={(event) => {
                  if (event.target === event.currentTarget) setEditing(null);
                }}
              >
                <div
                  role="dialog"
                  aria-modal="true"
                  aria-label={isEditingExisting ? "Edit voice notification" : "Add voice notification"}
                  className={`panel rise-in relative my-auto flex w-full max-w-2xl flex-col overflow-hidden border ${
                    isEditingExisting
                      ? "border-solar-cyan/25 shadow-[0_0_0_1px_rgba(34,211,238,0.08)]"
                      : "border-solar-gold/25 shadow-[0_0_0_1px_rgba(251,191,36,0.08)]"
                  }`}
                  style={{ maxHeight: "min(90vh, 900px)" }}
                >
                  <div
                    className={`flex items-start justify-between gap-4 border-b p-5 sm:p-6 ${
                      isEditingExisting
                        ? "border-solar-cyan/15 bg-solar-cyan/[0.04]"
                        : "border-solar-gold/15 bg-solar-gold/[0.04]"
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <p
                          className={`text-xs font-semibold tracking-[0.16em] uppercase ${
                            isEditingExisting ? "text-solar-cyan" : "text-solar-gold"
                          }`}
                        >
                          {isEditingExisting ? "Editing notification" : "New notification"}
                        </p>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-semibold tracking-wide uppercase ${
                            isEditingExisting
                              ? "bg-solar-cyan/10 text-solar-cyan"
                              : "bg-solar-gold/10 text-solar-gold"
                          }`}
                        >
                          {isEditingExisting ? "Edit mode" : "Create mode"}
                        </span>
                      </div>
                      <h3 className="mt-1 text-xl font-bold text-white sm:text-2xl">
                        {isEditingExisting ? "Edit voice notification" : "Add voice notification"}
                      </h3>
                      <p className="mt-1 text-sm text-solar-muted">
                        {isEditingExisting
                          ? `Update the rules or message for "${editing.name.trim() || "Untitled notification"}".`
                          : "Set the condition rules and the voice message that should play when they match."}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setEditing(null)}
                      aria-label="Close notification editor"
                      className="rounded-full p-2 text-solar-muted transition-colors hover:bg-white/5 hover:text-white"
                    >
                      <CloseIcon className="h-5 w-5" />
                    </button>
                  </div>

                  <div className="overflow-y-auto p-5 sm:p-6">
                    <div className="grid gap-4">
                      <label className="grid gap-1.5 text-sm">
                        <span className="text-solar-muted">Name (optional)</span>
                        <input
                          value={editing.name}
                          onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                          placeholder="e.g. High PV but battery not full"
                          className={`h-11 rounded-xl border border-white/10 bg-[#081423] px-3 text-white outline-none ${
                            isEditingExisting ? "focus:border-solar-cyan/50" : "focus:border-solar-gold/50"
                          }`}
                        />
                      </label>

                      <RuleRow
                        label="PV harvest (kW)"
                        enabled={editing.pv.enabled}
                        operator={editing.pv.operator}
                        value={String(editing.pv.value)}
                        onEnabled={(v) => setEditing({ ...editing, pv: { ...editing.pv, enabled: v } })}
                        onOperator={(v) => setEditing({ ...editing, pv: { ...editing.pv, operator: v } })}
                        onValue={(v) =>
                          setEditing({
                            ...editing,
                            pv: { ...editing.pv, value: v === "" ? 0 : Number(v) },
                          })
                        }
                        inputType="number"
                        step="0.1"
                      />
                      <RuleRow
                        label="Battery SOC (%)"
                        enabled={editing.batterySoc.enabled}
                        operator={editing.batterySoc.operator}
                        value={String(editing.batterySoc.value)}
                        onEnabled={(v) =>
                          setEditing({ ...editing, batterySoc: { ...editing.batterySoc, enabled: v } })
                        }
                        onOperator={(v) =>
                          setEditing({ ...editing, batterySoc: { ...editing.batterySoc, operator: v } })
                        }
                        onValue={(v) =>
                          setEditing({
                            ...editing,
                            batterySoc: { ...editing.batterySoc, value: v === "" ? 0 : Number(v) },
                          })
                        }
                        inputType="number"
                        step="1"
                      />
                      <RuleRow
                        label="Load being consumed (kW)"
                        enabled={editing.load.enabled}
                        operator={editing.load.operator}
                        value={String(editing.load.value)}
                        onEnabled={(v) => setEditing({ ...editing, load: { ...editing.load, enabled: v } })}
                        onOperator={(v) => setEditing({ ...editing, load: { ...editing.load, operator: v } })}
                        onValue={(v) =>
                          setEditing({
                            ...editing,
                            load: { ...editing.load, value: v === "" ? 0 : Number(v) },
                          })
                        }
                        inputType="number"
                        step="0.1"
                      />
                      <RuleRow
                        label="Grid power (kW, import/export magnitude)"
                        enabled={editing.grid.enabled}
                        operator={editing.grid.operator}
                        value={String(editing.grid.value)}
                        onEnabled={(v) => setEditing({ ...editing, grid: { ...editing.grid, enabled: v } })}
                        onOperator={(v) => setEditing({ ...editing, grid: { ...editing.grid, operator: v } })}
                        onValue={(v) =>
                          setEditing({
                            ...editing,
                            grid: { ...editing.grid, value: v === "" ? 0 : Number(v) },
                          })
                        }
                        inputType="number"
                        step="0.1"
                      />
                      <div className="grid gap-2 rounded-xl border border-white/[0.07] bg-black/10 p-3 sm:grid-cols-[auto_minmax(0,1fr)_minmax(0,140px)_minmax(0,140px)] sm:items-center">
                        <label className="flex items-center gap-2 text-sm text-white">
                          <input
                            type="checkbox"
                            checked={editing.time.enabled}
                            onChange={(e) =>
                              setEditing({ ...editing, time: { ...editing.time, enabled: e.target.checked } })
                            }
                            className="h-4 w-4"
                          />
                          <span className="sm:hidden">Use</span>
                        </label>
                        <span className={`text-sm ${editing.time.enabled ? "text-white" : "text-solar-muted"}`}>
                          Device time window (24h)
                        </span>
                        <label className="grid gap-1 text-xs text-solar-muted">
                          <span>Start</span>
                          <input
                            type="time"
                            value={editing.time.start ?? editing.time.value ?? "00:00"}
                            onChange={(e) =>
                              setEditing({ ...editing, time: { ...editing.time, start: e.target.value } })
                            }
                            disabled={!editing.time.enabled}
                            className="h-10 rounded-lg border border-white/10 bg-[#081423] px-3 text-sm text-white outline-none disabled:opacity-50"
                          />
                        </label>
                        <label className="grid gap-1 text-xs text-solar-muted">
                          <span>End</span>
                          <input
                            type="time"
                            value={editing.time.end ?? editing.time.value ?? "23:59"}
                            onChange={(e) =>
                              setEditing({ ...editing, time: { ...editing.time, end: e.target.value } })
                            }
                            disabled={!editing.time.enabled}
                            className="h-10 rounded-lg border border-white/10 bg-[#081423] px-3 text-sm text-white outline-none disabled:opacity-50"
                          />
                        </label>
                      </div>

                      <label className="grid gap-1.5 text-sm">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-solar-muted">Voice message</span>
                          <span className="text-[11px] text-solar-muted/70">
                            Use placeholders to insert live API values
                          </span>
                        </div>
                        <textarea
                          value={editing.message}
                          onChange={(e) => setEditing({ ...editing, message: e.target.value })}
                          rows={3}
                          placeholder="Example: Battery is {batterySoc}% and load is {loadKw} kilowatts."
                          className={`rounded-xl border border-white/10 bg-[#081423] px-3 py-2 text-white outline-none ${
                            isEditingExisting ? "focus:border-solar-cyan/50" : "focus:border-solar-gold/50"
                          }`}
                        />
                        <div className="flex flex-wrap gap-2 pt-1">
                          {CONDITION_MESSAGE_TOKENS.map((item) => (
                            <button
                              key={item.token}
                              type="button"
                              title={`${item.description} (${item.token})`}
                              onClick={() =>
                                setEditing({
                                  ...editing,
                                  message: editing.message
                                    ? `${editing.message}${editing.message.endsWith(" ") ? "" : " "}${item.token}`
                                    : item.token,
                                })
                              }
                              className={`rounded-full border px-2.5 py-1 text-[11px] transition-colors ${
                                isEditingExisting
                                  ? "border-solar-cyan/20 bg-solar-cyan/5 text-solar-cyan hover:border-solar-cyan/40"
                                  : "border-solar-gold/20 bg-solar-gold/5 text-solar-gold hover:border-solar-gold/40"
                              }`}
                            >
                              + {item.label}
                            </button>
                          ))}
                        </div>
                        <p className="text-[11px] text-solar-muted/70">
                          Available: {CONDITION_MESSAGE_TOKENS.map((item) => item.token).join(", ")}
                        </p>
                      </label>

                      <div className="grid gap-4 sm:grid-cols-2">
                        <label className="grid gap-1.5 text-sm">
                          <span className="text-solar-muted">Cooldown (minutes)</span>
                          <input
                            type="number"
                            min={1}
                            step={1}
                            value={String(editing.cooldownMinutes)}
                            onChange={(e) =>
                              setEditing({
                                ...editing,
                                cooldownMinutes: Math.max(1, Number(e.target.value) || 1),
                              })
                            }
                            className={`h-11 rounded-xl border border-white/10 bg-[#081423] px-3 text-white outline-none ${
                              isEditingExisting ? "focus:border-solar-cyan/50" : "focus:border-solar-gold/50"
                            }`}
                          />
                        </label>
                        <label className="flex items-center gap-3 self-end rounded-xl border border-white/10 bg-[#081423] px-3 py-3 text-sm text-white">
                          <input
                            type="checkbox"
                            checked={editing.enabled}
                            onChange={(e) => setEditing({ ...editing, enabled: e.target.checked })}
                            className="h-4 w-4"
                          />
                          Notification enabled
                        </label>
                      </div>

                      <div className="flex flex-wrap justify-end gap-3 pt-2">
                        <button
                          type="button"
                          onClick={() => setEditing(null)}
                          className="pill h-10 px-4 text-sm"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleSave()}
                          disabled={!editing.message.trim()}
                          className={`h-10 px-5 text-sm font-semibold text-[#08111d] disabled:opacity-50 ${
                            isEditingExisting
                              ? "rounded-full bg-solar-cyan hover:brightness-110"
                              : "primary-button"
                          }`}
                        >
                          {isEditingExisting ? "Save changes" : "Create notification"}
                        </button>
                      </div>
                      <p className="text-[11px] text-solar-muted/70">
                        Tip: set PV &gt; 2.5, Battery &lt; 100, Time 10:00–14:00, and a message like
                        &quot;Don&apos;t open heavy loads yet because the battery is not full yet.&quot;
                        The notification will only play during that time window.
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>,
            document.body,
          )
        : null}
    </>
  );
}

function RuleRow(props: {
  label: string;
  enabled: boolean;
  operator: CompareOperator;
  value: string;
  onEnabled: (v: boolean) => void;
  onOperator: (v: CompareOperator) => void;
  onValue: (v: string) => void;
  inputType: "number" | "time";
  step?: string;
}) {
  return (
    <div className="grid gap-2 rounded-xl border border-white/[0.07] bg-black/10 p-3 sm:grid-cols-[auto_minmax(0,1fr)_140px_minmax(0,140px)] sm:items-center">
      <label className="flex items-center gap-2 text-sm text-white">
        <input
          type="checkbox"
          checked={props.enabled}
          onChange={(e) => props.onEnabled(e.target.checked)}
          className="h-4 w-4"
        />
        <span className="sm:hidden">Use</span>
      </label>
      <span className={`text-sm ${props.enabled ? "text-white" : "text-solar-muted"}`}>
        {props.label}
      </span>
      <select
        value={props.operator}
        onChange={(e) => props.onOperator(e.target.value as CompareOperator)}
        disabled={!props.enabled}
        className="h-10 rounded-lg border border-white/10 bg-[#081423] px-2 text-sm text-white outline-none disabled:opacity-50"
      >
        {OP_OPTIONS.map((op) => (
          <option key={op} value={op}>
            {operatorLabel(op)}
          </option>
        ))}
      </select>
      <input
        type={props.inputType}
        step={props.step}
        value={props.value}
        onChange={(e) => props.onValue(e.target.value)}
        disabled={!props.enabled}
        className="h-10 rounded-lg border border-white/10 bg-[#081423] px-3 text-sm text-white outline-none disabled:opacity-50"
      />
    </div>
  );
}
