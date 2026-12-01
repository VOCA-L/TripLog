import { useEffect, useRef, useState } from 'react';

/**
 * Local draft for a field that other people may edit at the same time.
 *  - While the field is focused, remote updates do not overwrite what the user is typing.
 *  - Typing is written after a short pause (one write per pause, not per keystroke),
 *    which keeps Firestore writes well within the free daily quota.
 *  - On blur, any pending change is written immediately.
 */
export function useSyncedField<T>(remote: T, commit: (v: T) => void, delay = 500) {
  const [draft, setDraft] = useState<T>(remote);
  const focused = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pending = useRef<{ v: T } | null>(null);
  const commitRef = useRef(commit);
  commitRef.current = commit;

  useEffect(() => {
    if (!focused.current) setDraft(remote);
  }, [remote]);

  const flush = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    if (pending.current) {
      commitRef.current(pending.current.v);
      pending.current = null;
    }
  };

  useEffect(() => flush, []);

  return {
    value: draft,
    onChange: (v: T) => {
      setDraft(v);
      pending.current = { v };
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(flush, delay);
    },
    onFocus: () => {
      focused.current = true;
    },
    onBlur: () => {
      focused.current = false;
      flush();
    },
  };
}
