import { useSession } from '../data/RepoContext';
import type { Presence, Role, Trip } from '../data/types';
import { useUi } from '../state/ui';
import { Avatar } from './Avatar';
import { IconMenu, IconMoon, IconPanel, IconSun } from './Icons';
import { RolePill } from './Pill';

interface Props {
  trip: Trip;
  role: Role | null;
  online: Presence[];
  itemTitle: (id: string) => string | undefined;
  onHome: () => void;
}

export function TopBar({ trip, role, online, itemTitle, onHome, mobile }: Props & { mobile?: boolean }) {
  const { me, demo } = useSession();
  const ui = useUi();
  const myColor = trip.members[me.uid]?.color ?? 0;

  return (
    <header
      className="h-11 shrink-0 flex items-center justify-between px-3"
      style={{ backgroundColor: 'var(--bg-canvas)', borderBottom: '1px solid var(--border)' }}
    >
      <div className="flex items-center gap-1.5 min-w-0 text-[13px]">
        {(mobile || !ui.sidebarOpen) && (
          <button
            title={mobile ? '일정 목록 · 후보지' : '사이드바 펼치기'}
            onClick={() => (mobile ? ui.setMobileMenu(true) : ui.setSidebar(true))}
            className="p-1.5 rounded hover-bg"
            style={{ color: 'var(--text-secondary)' }}
          >
            <IconMenu />
          </button>
        )}
        <button
          onClick={onHome}
          title="내 여행 목록으로 돌아가기 (Alt+←)"
          className="flex items-center gap-1 px-1.5 py-0.5 rounded hover-bg"
          style={{ color: 'var(--text-secondary)' }}
        >
          <span aria-hidden>←</span>
          {!mobile && ' 내 여행'}
        </button>
        {!mobile && <span style={{ color: 'var(--text-muted)' }}>/</span>}
        <span className="px-1.5 py-0.5 rounded font-medium truncate">
          {trip.emoji} {trip.title || '제목 없음'}
        </span>
        {role && (
          <span className="ml-1 hidden md:inline-flex">
            <RolePill role={role} />
          </span>
        )}
        {demo && !mobile && (
          <span
            className="ml-1 text-[11px] px-1.5 py-0.5 rounded"
            style={{ backgroundColor: 'var(--pill-amber-bg)', color: 'var(--pill-amber-text)' }}
            title="Firebase를 연결하기 전 체험용 데모입니다. 데이터는 저장되지 않습니다."
          >
            데모 모드
          </span>
        )}
      </div>

      <div className="flex items-center gap-1.5">
        <div className="hidden sm:flex items-center -space-x-1 mr-1.5">
          <Avatar name="나" color={myColor} online ring title="나 · 온라인" />
          {online.map((p) => {
            const editing = p.editingItemId ? itemTitle(p.editingItemId) : undefined;
            return (
              <Avatar
                key={p.uid}
                name={p.name}
                color={p.color}
                online
                ring
                title={editing ? `${p.name} · "${editing}" 수정 중` : `${p.name} · 온라인`}
              />
            );
          })}
        </div>

        <button
          onClick={() => ui.setShare(true, 'members')}
          className="px-2 py-1 rounded text-[13px] font-medium hover-bg"
          title={role === 'manager' ? '멤버 초대, 역할 변경, 내보내기, 여행 삭제 (Manager 전용)' : '이 여행의 멤버 보기'}
        >
          {mobile ? (role === 'manager' ? '⚙' : '👥') : role === 'manager' ? '⚙ 여행 관리' : '👥 멤버'}
        </button>
        <button
          title="라이트/다크 모드 전환"
          onClick={ui.toggleTheme}
          className="p-1.5 rounded hover-bg"
          style={{ color: 'var(--text-secondary)' }}
        >
          {ui.theme === 'light' ? <IconMoon /> : <IconSun />}
        </button>
        {!mobile && <button
          title="사이드 피크 패널 토글"
          onClick={ui.togglePeek}
          className="p-1.5 rounded hover-bg"
          style={{ color: 'var(--text-secondary)' }}
        >
          <IconPanel />
        </button>}
      </div>
    </header>
  );
}
