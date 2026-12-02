import { useEffect, useState, useSyncExternalStore } from 'react';
import { useSession } from '../data/RepoContext';
import type { AccountStatus, Trip, UserAccount } from '../data/types';
import { roleOf } from '../data/types';
import { formatTripPeriod } from '../lib/dates';
import { relativeTime } from '../lib/dates';
import { openExternal } from '../lib/openExternal';
import { SPARK_LIMITS, nextQuotaReset, usage, type UsageDay } from '../lib/usage';
import { useUi } from '../state/ui';
import { Modal } from './Modal';
import { runManualUpdateCheck } from './UpdateBanner';
import { isTauri } from '../lib/env';

type Section = 'general' | 'usage' | 'access' | 'trips';

export function SettingsModal() {
  const ui = useUi();
  const { isOwner } = useSession();
  const [section, setSection] = useState<Section>('usage');
  const sections: [Section, string][] = [
    ['general', '⚙️ 일반'],
    ['usage', '📊 사용량'],
    ...(isOwner
      ? ([
          ['access', '🔐 사용자 승인'],
          ['trips', '🗂 전체 여행'],
        ] as [Section, string][])
      : []),
  ];

  return (
    <Modal open={ui.settingsOpen} onClose={() => ui.setSettings(false)} width={720}>
      <div className="flex min-h-[460px] max-h-[80vh]">
        <nav className="w-[180px] shrink-0 p-2 space-y-0.5" style={{ backgroundColor: 'var(--bg-sidebar)', borderRight: '1px solid var(--border)' }}>
          <div className="px-2 py-1.5 text-[11px] font-semibold" style={{ color: 'var(--text-muted)' }}>
            설정
          </div>
          {sections.map(([key, label]) => (
            <div key={key}>
              {key === 'access' && (
                <div className="px-2 pt-3 pb-1 text-[10.5px] font-semibold" style={{ color: 'var(--text-muted)' }}>
                  앱 관리자 전용
                </div>
              )}
            <button
              key={key}
              onClick={() => setSection(key)}
              className="w-full text-left px-2 py-1.5 rounded-md text-[13px] hover-bg"
              style={{
                backgroundColor: section === key ? 'var(--bg-active)' : undefined,
                fontWeight: section === key ? 600 : 400,
              }}
            >
              {label}
            </button>
            </div>
          ))}
        </nav>
        <div className="flex-1 min-w-0 overflow-y-auto p-6 relative">
          <button
            onClick={() => ui.setSettings(false)}
            className="absolute top-3 right-3 text-[13px] px-1.5 py-0.5 rounded hover-bg"
            style={{ color: 'var(--text-muted)' }}
          >
            ✕
          </button>
          {section === 'general' ? (
            <General />
          ) : section === 'access' && isOwner ? (
            <AccessPage />
          ) : section === 'trips' && isOwner ? (
            <AllTripsPage />
          ) : (
            <UsagePage />
          )}
        </div>
      </div>
    </Modal>
  );
}

function General() {
  const { me, demo, signOut } = useSession();
  const ui = useUi();
  return (
    <div className="space-y-6">
      <h2 className="text-[16px] font-semibold">일반</h2>
      <Row label="계정" desc={demo ? '데모 모드에서는 로그인하지 않습니다.' : 'Google 계정으로 로그인되어 있어요.'}>
        <div className="text-[13px]">{me.email}</div>
      </Row>
      <Row label="테마" desc="라이트 / 다크 모드">
        <button onClick={ui.toggleTheme} className="field w-auto text-[12.5px] hover-bg">
          {ui.theme === 'light' ? '☀️ 라이트' : '🌙 다크'}
        </button>
      </Row>
      <Row label="지도 스타일" desc="컬러: 도로·공원·물이 색으로 구분돼요. 미니멀: 회색 톤의 차분한 지도">
        <div className="flex gap-1">
          {(
            [
              ['color', '🗺️ 컬러'],
              ['minimal', '⬜ 미니멀'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              onClick={() => ui.setMapStyle(key)}
              className="field w-auto text-[12.5px] hover-bg"
              style={ui.mapStyle === key ? { borderColor: 'var(--accent)', color: 'var(--accent)' } : undefined}
            >
              {label}
            </button>
          ))}
        </div>
      </Row>
      <VersionRow />
      {!demo && (
        <Row label="로그아웃" desc="이 기기에서 로그아웃합니다.">
          <button
            onClick={() => {
              ui.setSettings(false);
              void signOut();
            }}
            className="text-[12.5px] px-2.5 py-1 rounded hover-bg"
            style={{ color: 'var(--danger)', border: '1px solid var(--border)' }}
          >
            로그아웃
          </button>
        </Row>
      )}
    </div>
  );
}

function VersionRow() {
  const ui = useUi();
  const [version, setVersion] = useState<string>(__APP_VERSION__);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!isTauri()) return;
    import('@tauri-apps/api/app')
      .then((m) => m.getVersion())
      .then(setVersion)
      .catch(() => undefined);
  }, []);
  return (
    <Row label="버전" desc={isTauri() ? '새 버전은 앱을 켤 때 자동으로 확인해요.' : '브라우저 개발 모드에서는 업데이트를 확인하지 않아요.'}>
      <div className="flex items-center gap-2">
        <span className="text-[13px] tabular-nums">v{version}</span>
        {isTauri() && (
          <button
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              const r = await runManualUpdateCheck().catch(() => 'none' as const);
              setBusy(false);
              if (r === 'none') ui.toast('최신 버전이에요.');
              else ui.setSettings(false);
            }}
            className="field w-auto text-[12.5px] hover-bg"
          >
            {busy ? '확인 중...' : '업데이트 확인'}
          </button>
        )}
      </div>
    </Row>
  );
}

function Row({ label, desc, children }: { label: string; desc: string; children: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 pb-4" style={{ borderBottom: '1px solid var(--border)' }}>
      <div>
        <div className="text-[13.5px] font-medium">{label}</div>
        <div className="text-[12px]" style={{ color: 'var(--text-muted)' }}>
          {desc}
        </div>
      </div>
      {children}
    </div>
  );
}

const fmt = (n: number) => n.toLocaleString('ko-KR');

function Meter({ label, used, limit, hint }: { label: string; used: number; limit: number; hint: string }) {
  const pct = Math.min(100, (used / limit) * 100);
  const color = pct >= 90 ? 'var(--danger)' : pct >= 70 ? '#D9730D' : 'var(--accent)';
  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between">
        <span className="text-[13px] font-medium">{label}</span>
        <span className="text-[12.5px] tabular-nums">
          <b>{fmt(used)}</b>
          <span style={{ color: 'var(--text-muted)' }}> / {fmt(limit)}</span>
          <span className="ml-2" style={{ color: 'var(--text-muted)' }}>
            {pct < 0.1 && used > 0 ? '<0.1' : pct.toFixed(1)}%
          </span>
        </span>
      </div>
      <div className="h-2 rounded-full overflow-hidden" style={{ backgroundColor: 'var(--bg-active)' }}>
        <div className="h-full rounded-full transition-all" style={{ width: `${Math.max(pct, used > 0 ? 0.6 : 0)}%`, backgroundColor: color }} />
      </div>
      <div className="text-[11.5px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
        남은 양 {fmt(Math.max(0, limit - used))} · {hint}
      </div>
    </div>
  );
}

function UsagePage() {
  const { repo, demo } = useSession();
  const [shared, setShared] = useState<UsageDay | null | undefined>(undefined);
  const [err, setErr] = useState<string | null>(null);

  // The shared counter is read only while this page is open (1 read + live updates).
  useEffect(() => repo.watchUsage(setShared, (e) => setErr(e.message)), [repo]);

  // Re-render when this device counts something new.
  const version = useSyncExternalStore(
    (l) => usage.subscribe(l),
    () => JSON.stringify(usage.unsent),
  );
  const unsent = JSON.parse(version) as ReturnType<() => typeof usage.unsent>;

  const reads = (shared?.reads ?? 0) + unsent.reads;
  const writes = (shared?.writes ?? 0) + unsent.writes;
  const deletes = (shared?.deletes ?? 0) + unsent.deletes;

  const reset = nextQuotaReset();
  const resetText = reset.toLocaleString('ko-KR', { month: 'long', day: 'numeric', weekday: 'short', hour: 'numeric', minute: '2-digit' });
  const projectId = import.meta.env.VITE_FIREBASE_PROJECT_ID;
  const consoleUrl = projectId
    ? `https://console.firebase.google.com/project/${projectId}/firestore/databases/-default-/usage`
    : 'https://console.firebase.google.com';

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-[16px] font-semibold">Firebase 사용량</h2>
        <p className="text-[12.5px] mt-1 leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
          TripLog를 쓰는 모든 사람이 같은 무료 Firebase 한도를 함께 씁니다. 오늘 사용량은{' '}
          <b>{resetText}</b>에 0으로 초기화돼요 (미국 태평양 시간 자정).
        </p>
      </div>

      {err && (
        <div className="text-[12px] px-2.5 py-1.5 rounded" style={{ backgroundColor: 'var(--pill-amber-bg)', color: 'var(--pill-amber-text)' }}>
          사용량을 불러오지 못했어요: {err}
        </div>
      )}

      <div className="space-y-5">
        <Meter label="읽기 (Read)" used={reads} limit={SPARK_LIMITS.reads} hint="여행 열기, 다른 사람의 변경 받기" />
        <Meter label="쓰기 (Write)" used={writes} limit={SPARK_LIMITS.writes} hint="일정·댓글·투표 저장, 접속 표시" />
        <Meter label="삭제 (Delete)" used={deletes} limit={SPARK_LIMITS.deletes} hint="일정·후보지·여행 삭제" />
      </div>

      <div className="text-[11.5px] leading-relaxed space-y-1" style={{ color: 'var(--text-muted)' }}>
        <p>
          {shared === undefined
            ? '불러오는 중...'
            : shared
              ? `마지막 집계 ${relativeTime(shared.updatedAt)}`
              : '오늘은 아직 집계된 사용량이 없어요.'}
          {unsent.reads + unsent.writes + unsent.deletes > 0 && ' · 이 기기에서 아직 보내지 않은 사용량 포함'}
        </p>
        <p>
          ⚠️ 이 숫자는 <b>앱이 직접 센 추정치</b>예요. 각 기기가 몇 분마다 모아서 올리기 때문에 조금 늦게 반영되고,
          보안 규칙 확인이나 재연결 같은 일부 사용량은 대략으로만 셉니다. 정확한 값은 Firebase 콘솔에서 볼 수 있어요
          (프로젝트 소유자만 접근 가능).
        </p>
        {demo && <p>데모 모드라 예시 숫자가 표시됩니다.</p>}
      </div>

      <div>
        <h3 className="text-[13.5px] font-semibold mb-2">하루 무료 한도 (Spark 요금제)</h3>
        <div className="rounded-md overflow-hidden text-[12.5px]" style={{ border: '1px solid var(--border)' }}>
          {[
            ['문서 읽기', `${fmt(SPARK_LIMITS.reads)}회 / 일`],
            ['문서 쓰기', `${fmt(SPARK_LIMITS.writes)}회 / 일`],
            ['문서 삭제', `${fmt(SPARK_LIMITS.deletes)}회 / 일`],
            ['저장 용량', '1 GiB (전체)'],
            ['네트워크 전송', '10 GiB / 월'],
          ].map(([k, v], i) => (
            <div
              key={k}
              className="flex justify-between px-3 py-2"
              style={{ borderTop: i ? '1px solid var(--border)' : undefined, backgroundColor: i % 2 ? 'var(--bg-sidebar)' : undefined }}
            >
              <span style={{ color: 'var(--text-secondary)' }}>{k}</span>
              <span className="tabular-nums font-medium">{v}</span>
            </div>
          ))}
        </div>
        <p className="text-[11.5px] mt-2" style={{ color: 'var(--text-muted)' }}>
          한도를 넘어도 요금이 나가지 않아요. 그날 초기화 시각까지 읽기나 쓰기가 멈출 뿐입니다.
        </p>
      </div>

      <button
        onClick={() => void openExternal(consoleUrl)}
        className="text-[12.5px] px-2.5 py-1.5 rounded hover-bg"
        style={{ color: 'var(--accent)', border: '1px solid var(--border)' }}
      >
        Firebase 콘솔에서 정확한 사용량 보기 ↗
      </button>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Owner only: approve who may use this Firebase project
// ---------------------------------------------------------------------------

const STATUS_LABEL: Record<AccountStatus, string> = { pending: '승인 대기', approved: '승인됨', blocked: '차단됨' };

function AccessPage() {
  const { repo, me, config } = useSession();
  const ui = useUi();
  const [accounts, setAccounts] = useState<UserAccount[] | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => repo.watchAccounts(setAccounts, (e) => setErr(e.message)), [repo]);

  const set = (a: UserAccount, status: AccountStatus, msg: string) =>
    repo
      .setAccountStatus(a.uid, status)
      .then(() => ui.toast(msg))
      .catch((e: Error) => setErr(e.message));

  const groups: [AccountStatus, UserAccount[]][] = (['pending', 'approved', 'blocked'] as AccountStatus[]).map((st) => [
    st,
    (accounts ?? []).filter((a) => a.status === st),
  ]);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-[16px] font-semibold">사용자 승인</h2>
        <p className="text-[12.5px] mt-1 leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
          내 Firebase를 쓸 수 있는 사람을 정합니다. 승인되지 않은 계정은 Google 로그인은 되지만, 여행 데이터를 전혀 읽거나 쓸 수 없어요
          (보안 규칙에서 차단).
        </p>
      </div>

      <label className="flex items-start gap-3 p-3 rounded-md cursor-pointer" style={{ border: '1px solid var(--border)' }}>
        <input
          type="checkbox"
          checked={config.autoApproveInvited}
          onChange={(e) => repo.setAutoApprove(e.target.checked).catch((er: Error) => setErr(er.message))}
          className="mt-0.5"
        />
        <span>
          <span className="text-[13px] font-medium block">여행에 초대받은 사람은 자동 승인</span>
          <span className="text-[12px]" style={{ color: 'var(--text-muted)' }}>
            승인된 사람이 여행에 초대하면 따로 승인하지 않아도 바로 쓸 수 있어요. 끄면 초대받은 사람도 여기서 직접 승인해야 합니다.
          </span>
        </span>
      </label>

      {err && (
        <div className="text-[12px] px-2.5 py-1.5 rounded" style={{ backgroundColor: 'var(--pill-amber-bg)', color: 'var(--pill-amber-text)' }}>
          {err}
        </div>
      )}

      {accounts === null && <div className="text-[12.5px]" style={{ color: 'var(--text-muted)' }}>불러오는 중...</div>}

      {groups.map(([st, list]) =>
        list.length === 0 && st !== 'pending' ? null : (
          <div key={st}>
            <div className="text-[11px] font-semibold mb-1.5" style={{ color: 'var(--text-muted)' }}>
              {STATUS_LABEL[st]} {list.length}명
            </div>
            {list.length === 0 && (
              <div className="text-[12.5px] px-2 py-1.5" style={{ color: 'var(--text-muted)' }}>
                기다리는 사람이 없어요.
              </div>
            )}
            <div className="space-y-0.5">
              {list.map((a) => (
                <div key={a.uid} className="flex items-center gap-2.5 px-2 py-1.5 rounded-md hover-bg">
                  <div className="flex-1 min-w-0">
                    <div className="text-[13px] font-medium truncate">
                      {a.name} {a.uid === me.uid && <span style={{ color: 'var(--text-muted)' }}>(나 · 관리자)</span>}
                    </div>
                    <div className="text-[11.5px] truncate" style={{ color: 'var(--text-muted)' }}>
                      {a.email} · 신청 {relativeTime(a.requestedAt)}
                      {a.viaInvite ? ' · 초대로 자동 승인' : ''}
                    </div>
                  </div>
                  {a.uid !== me.uid && (
                    <div className="flex items-center gap-1 shrink-0">
                      {a.status !== 'approved' && (
                        <button onClick={() => set(a, 'approved', `${a.email} 승인했어요.`)} className="btn-primary text-[12px] px-2.5 py-1">
                          승인
                        </button>
                      )}
                      {a.status !== 'blocked' && (
                        <button
                          onClick={() => set(a, 'blocked', `${a.email} 차단했어요.`)}
                          className="text-[12px] px-2.5 py-1 rounded hover-bg"
                          style={{ color: 'var(--danger)' }}
                        >
                          {a.status === 'pending' ? '거절' : '차단'}
                        </button>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        ),
      )}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Owner only: every trip, with delete (no invites / member changes here — that's each trip's Manager)
// ---------------------------------------------------------------------------

function AllTripsPage() {
  const { repo, me } = useSession();
  const ui = useUi();
  const [trips, setTrips] = useState<Trip[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => repo.watchAllTrips(setTrips, (e) => setErr(e.message)), [repo]);

  const remove = async (t: Trip) => {
    const manager = t.members[t.managerUid];
    const ok = confirm(
      `"${t.title || '제목 없음'}" 여행을 삭제할까요?
` +
        `Manager: ${manager?.name ?? '알 수 없음'} (${manager?.email ?? ''}) · 멤버 ${t.memberUids.length}명

` +
        '모든 멤버에게서 사라지고 되돌릴 수 없어요.',
    );
    if (!ok) return;
    setBusy(t.id);
    setErr(null);
    try {
      // As the trip's Manager we can clean up everything; otherwise remove the trip and its invites.
      if (t.managerUid === me.uid) await repo.deleteTrip(t);
      else await repo.adminDeleteTrip(t);
      ui.toast('여행을 삭제했어요.');
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-[16px] font-semibold">전체 여행</h2>
        <p className="text-[12.5px] mt-1 leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
          이 TripLog의 모든 여행이에요. 앱 관리자는 여행을 <b>삭제</b>할 수 있어요.
          초대, 멤버 변경, 일정 열람은 각 여행의 Manager와 멤버만 할 수 있어요.
        </p>
      </div>

      {err && (
        <div className="text-[12px] px-2.5 py-1.5 rounded" style={{ backgroundColor: 'var(--pill-amber-bg)', color: 'var(--pill-amber-text)' }}>
          {err}
        </div>
      )}
      {trips === null && <div className="text-[12.5px]" style={{ color: 'var(--text-muted)' }}>불러오는 중...</div>}
      {trips?.length === 0 && <div className="text-[12.5px]" style={{ color: 'var(--text-muted)' }}>아직 여행이 없어요.</div>}

      <div className="space-y-0.5">
        {trips?.map((t) => {
          const manager = t.members[t.managerUid];
          const myRole = roleOf(t, me.uid);
          return (
            <div key={t.id} className="flex items-center gap-3 px-2 py-2 rounded-md hover-bg">
              <span className="text-[20px] shrink-0">{t.emoji}</span>
              <div className="flex-1 min-w-0">
                <div className="text-[13px] font-medium truncate">
                  {t.title || '제목 없음'}
                  {myRole && (
                    <span className="ml-1.5 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      (내가 {myRole === 'manager' ? 'Manager' : myRole === 'editor' ? 'Editor' : 'Viewer'})
                    </span>
                  )}
                </div>
                <div className="text-[11.5px] truncate" style={{ color: 'var(--text-muted)' }}>
                  {formatTripPeriod(t.startDate, t.endDate)} · Manager {manager?.name ?? '?'} ({manager?.email ?? '?'}) · 멤버 {t.memberUids.length}명
                </div>
              </div>
              <button
                disabled={busy === t.id}
                onClick={() => void remove(t)}
                className="text-[12px] px-2.5 py-1 rounded hover-bg shrink-0"
                style={{ color: 'var(--danger)' }}
              >
                {busy === t.id ? '삭제 중...' : '삭제'}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
