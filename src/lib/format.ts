export const formatKRW = (n: number) => '₩' + (Number(n) || 0).toLocaleString('ko-KR');

/** Collaborator colors, restrained like the design reference. Index is stored per member. */
export const MEMBER_COLORS = ['#2383E2', '#9065B0', '#0F7B6C', '#D9730D', '#AD1A72', '#64473A', '#DFAB01', '#E03E3E'];

export const memberColor = (index: number | undefined) =>
  MEMBER_COLORS[(index ?? 0) % MEMBER_COLORS.length];

export const initialOf = (name: string) => (name.trim()[0] ?? '?').toUpperCase();

export const isValidEmail = (email: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
