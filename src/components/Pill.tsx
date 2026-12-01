import type { ItemStatus, Role } from '../data/types';
import { ROLE_LABEL } from '../data/types';

const STATUS_COLORS: Record<ItemStatus, string> = {
  예약완료: 'green',
  결제필요: 'amber',
  확정: 'blue',
  검토중: 'gray',
};

export function Pill({ tone, children }: { tone: string; children: React.ReactNode }) {
  return (
    <span
      className="text-[11px] font-medium px-1.5 py-0.5 rounded shrink-0 whitespace-nowrap"
      style={{ backgroundColor: `var(--pill-${tone}-bg)`, color: `var(--pill-${tone}-text)` }}
    >
      {children}
    </span>
  );
}

export const StatusPill = ({ status }: { status: ItemStatus }) => (
  <Pill tone={STATUS_COLORS[status] ?? 'gray'}>{status}</Pill>
);

const ROLE_TONES: Record<Role, string> = { manager: 'purple', editor: 'blue', viewer: 'gray' };

export const RolePill = ({ role }: { role: Role }) => <Pill tone={ROLE_TONES[role]}>{ROLE_LABEL[role]}</Pill>;
