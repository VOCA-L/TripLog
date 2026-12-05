import { useEffect, useState } from 'react';

/** Phone-sized screens (and narrow desktop windows) get the mobile layout. */
export const MOBILE_QUERY = '(max-width: 767px)';

export function useIsMobile(): boolean {
  const get = () => typeof window !== 'undefined' && window.matchMedia(MOBILE_QUERY).matches;
  const [mobile, setMobile] = useState(get);
  useEffect(() => {
    const mq = window.matchMedia(MOBILE_QUERY);
    const on = () => setMobile(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, []);
  return mobile;
}

/** Touch phone browser (not just a narrow window): used to pick redirect sign-in. */
export const isPhoneBrowser = () =>
  typeof navigator !== 'undefined' && /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
