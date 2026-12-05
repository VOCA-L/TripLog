import { create } from 'zustand';

export type Theme = 'light' | 'dark';
export type DbView = 'timeline' | 'table' | 'personal';
export type MapStyle = 'color' | 'minimal';
export type ShareTab = 'members' | 'invites' | 'trip';
export type TimeView = 'local' | 'korea';

interface Toast {
  id: number;
  text: string;
}

interface UiState {
  theme: Theme;
  sidebarOpen: boolean;
  peekOpen: boolean;
  /** Right panel width (px) and map height inside it (px); user-resizable, remembered. */
  peekWidth: number;
  /** Map look: colorful streets map or the minimal grey one. */
  mapStyle: MapStyle;
  /** Show schedule times in the destination's time or Korea time. */
  timeView: TimeView;
  /** Mobile: drawer menu (day list, wishlist) and the map tab. */
  mobileMenuOpen: boolean;
  mobileMap: boolean;
  mapHeight: number;
  dbView: DbView;
  /** Selected schedule day (ISO date or 'undated'). */
  activeDay: string | null;
  selectedItemId: string | null;
  cmdOpen: boolean;
  shareOpen: boolean;
  shareTab: ShareTab;
  settingsOpen: boolean;
  toasts: Toast[];

  toggleTheme: () => void;
  setSidebar: (open: boolean) => void;
  togglePeek: () => void;
  setPeekWidth: (w: number) => void;
  setMapStyle: (s: MapStyle) => void;
  setTimeView: (v: TimeView) => void;
  setMobileMenu: (open: boolean) => void;
  setMobileMap: (on: boolean) => void;
  setMapHeight: (h: number) => void;
  setDbView: (v: DbView) => void;
  select: (itemId: string | null, day?: string | null) => void;
  setActiveDay: (day: string | null) => void;
  setCmd: (open: boolean) => void;
  setShare: (open: boolean, tab?: ShareTab) => void;
  setShareTab: (tab: ShareTab) => void;
  setSettings: (open: boolean) => void;
  toast: (text: string) => void;
  resetTripView: () => void;
}

// localStorage can be unavailable (private mode, cleared storage); always guard it.
const load = <T,>(key: string, fallback: T): T => {
  try {
    const v = localStorage.getItem(key);
    return v === null ? fallback : (JSON.parse(v) as T);
  } catch {
    return fallback;
  }
};
const save = (key: string, value: unknown) => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* ignore */
  }
};

const initialTheme: Theme = load<Theme | null>('triplog.theme', null) ??
  (typeof matchMedia !== 'undefined' && matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');

export const applyTheme = (t: Theme) => document.documentElement.setAttribute('data-theme', t);
applyTheme(initialTheme);

let toastSeq = 0;

export const useUi = create<UiState>((set, get) => ({
  theme: initialTheme,
  sidebarOpen: load('triplog.sidebar', true),
  peekOpen: load('triplog.peek', true),
  peekWidth: load('triplog.peekWidth', 440),
  mapStyle: load<MapStyle>('triplog.mapStyle', 'color'),
  timeView: load<TimeView>('triplog.timeView', 'local'),
  mobileMenuOpen: false,
  mobileMap: false,
  mapHeight: load('triplog.mapHeight', 360),
  dbView: 'timeline',
  activeDay: null,
  selectedItemId: null,
  cmdOpen: false,
  shareOpen: false,
  shareTab: 'members',
  settingsOpen: false,
  toasts: [],

  toggleTheme: () => {
    const theme: Theme = get().theme === 'light' ? 'dark' : 'light';
    applyTheme(theme);
    save('triplog.theme', theme);
    set({ theme });
  },
  setSidebar: (open) => {
    save('triplog.sidebar', open);
    set({ sidebarOpen: open });
  },
  togglePeek: () => {
    const peekOpen = !get().peekOpen;
    save('triplog.peek', peekOpen);
    set({ peekOpen });
  },
  setPeekWidth: (peekWidth) => {
    save('triplog.peekWidth', peekWidth);
    set({ peekWidth });
  },
  setMobileMenu: (mobileMenuOpen) => set({ mobileMenuOpen }),
  setMobileMap: (mobileMap) => set({ mobileMap }),
  setTimeView: (timeView) => {
    save('triplog.timeView', timeView);
    set({ timeView });
  },
  setMapStyle: (mapStyle) => {
    save('triplog.mapStyle', mapStyle);
    set({ mapStyle });
  },
  setMapHeight: (mapHeight) => {
    save('triplog.mapHeight', mapHeight);
    set({ mapHeight });
  },
  setDbView: (dbView) => set({ dbView }),
  select: (selectedItemId, day) =>
    set(day === undefined ? { selectedItemId } : { selectedItemId, activeDay: day }),
  setActiveDay: (activeDay) => set({ activeDay }),
  setCmd: (cmdOpen) => set({ cmdOpen }),
  setShare: (shareOpen, tab) => set(tab ? { shareOpen, shareTab: tab } : { shareOpen }),
  setShareTab: (shareTab) => set({ shareTab }),
  setSettings: (settingsOpen) => set({ settingsOpen }),
  toast: (text) => {
    const id = ++toastSeq;
    set({ toasts: [...get().toasts, { id, text }] });
    setTimeout(() => set({ toasts: get().toasts.filter((t) => t.id !== id) }), 2200);
  },
  resetTripView: () =>
    set({ selectedItemId: null, activeDay: null, dbView: 'timeline', cmdOpen: false, shareOpen: false, mobileMap: false, mobileMenuOpen: false }),
}));
