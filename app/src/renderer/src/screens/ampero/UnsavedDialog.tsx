import { useAmpero } from "@/state/ampero";

/** "Save the changes?" when a patch change would drop edits, made on the pedal or here. */
export function UnsavedDialog() {
  const target = useAmpero((s) => s.pendingSwitch);
  const current = useAmpero((s) => s.current);
  const names = useAmpero((s) => s.names);
  const saving = useAmpero((s) => s.saving);
  const answer = useAmpero((s) => s.answerPending);
  if (target === null || current === null) return null;
  const label = (i: number) => `${String(i + 1).padStart(2, "0")} ${names[i]?.trim() ?? ""}`;
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/60" role="presentation">
      <div role="alertdialog" aria-modal="true" aria-labelledby="unsaved-title" className="glass-float w-[26rem] rounded-2xl p-5 shadow-2xl">
        <h2 id="unsaved-title" className="text-lg font-semibold">
          Save the changes to {label(current)}?
        </h2>
        <p className="mt-2 text-sm text-silkscreen-2">
          This patch has changes that are not saved on the pedal. Going to {label(target)} drops them unless you save. Save writes slot {current + 1}.
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" onClick={() => void answer("cancel")} className="rounded-pill px-3 py-2 text-silkscreen-2 hover:text-silkscreen">
            Cancel
          </button>
          <button type="button" onClick={() => void answer("discard")} className="rounded-pill bg-white/10 px-4 py-2 hover:bg-white/20">
            Don't save
          </button>
          <button type="button" autoFocus disabled={saving} onClick={() => void answer("save")} className="rounded-pill bg-white px-4 py-2 font-semibold text-black disabled:opacity-50">
            {saving ? "Saving…" : "Save"}
          </button>
        </div>
      </div>
    </div>
  );
}
