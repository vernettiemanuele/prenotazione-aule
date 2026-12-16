// Stato di un'aula in una fascia: colore + icona + testo (SPEC §6.1, accessibilità).
import type { RoomState } from "@/lib/booking/status";
import { BookIcon, CheckIcon, ClockIcon, LockIcon, PersonIcon } from "./icons";

export type { RoomState };

const STATES: Record<RoomState, { label: string; className: string; Icon: typeof CheckIcon }> = {
  free: { label: "Libera", className: "bg-free-bg text-free-ink border-free-line border-solid", Icon: CheckIcon },
  lesson: { label: "Lezione", className: "bg-lesson-bg text-lesson-ink border-lesson-line border-solid", Icon: BookIcon },
  busy: { label: "Occupata", className: "bg-busy-bg text-busy-ink border-busy-line border-solid", Icon: PersonIcon },
  pending: {
    label: "In attesa",
    className: "bg-pending-bg text-pending-ink border-pending-line border-dashed",
    Icon: ClockIcon,
  },
  off: { label: "Non prenotabile", className: "bg-off-bg text-off-ink border-off-line border-solid", Icon: LockIcon },
};

export function StatusBadge({ state, label }: { state: RoomState; label?: string }) {
  const { label: defaultLabel, className, Icon } = STATES[state];
  return (
    <span
      className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border px-2.5 py-0.5 text-[13px] font-semibold ${className}`}
    >
      <Icon size={14} />
      {label ?? defaultLabel}
    </span>
  );
}
