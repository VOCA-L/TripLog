import { initialOf, memberColor } from '../lib/format';

interface Props {
  name: string;
  color: number;
  size?: number;
  online?: boolean;
  title?: string;
  ring?: boolean;
}

export function Avatar({ name, color, size = 24, online, title, ring }: Props) {
  return (
    <div className="relative shrink-0" title={title ?? name}>
      <div
        className="rounded-full flex items-center justify-center font-semibold text-white"
        style={{
          width: size,
          height: size,
          fontSize: Math.max(9, Math.round(size * 0.42)),
          backgroundColor: memberColor(color),
          border: ring ? '1px solid var(--bg-canvas)' : undefined,
        }}
      >
        {initialOf(name)}
      </div>
      {online && (
        <span
          className="absolute -bottom-0.5 -right-0.5 w-2 h-2 rounded-full"
          style={{ backgroundColor: '#2ECC71', border: '1px solid var(--bg-canvas)' }}
        />
      )}
    </div>
  );
}
