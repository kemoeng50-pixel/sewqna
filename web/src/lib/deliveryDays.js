import { useEffect, useState } from 'react';
import { api } from './api.js';

/** Each store's promised delivery time in days for the stores in the basket (slug -> days). Not set / not loaded yet = 1 day (24 hours). */
export function useDeliveryDays(slugs) {
  const key = [...new Set(slugs)].sort().join(',');
  const [days, setDays] = useState({});
  useEffect(() => {
    if (!key) return undefined;
    let alive = true;
    api('/marketplace/cart-check', { method: 'POST', body: { slugs: key.split(',') } }).then((r) => { if (alive && r?.days) setDays(r.days); }).catch(() => {});
    return () => { alive = false; };
  }, [key]);
  return days;
}

export function daysText(n, ar) {
  const d = Math.max(1, Number(n) || 1);
  if (d === 1) return ar ? 'توصيل خلال يوم' : 'Delivery within 1 day';
  return ar ? `توصيل خلال ${d} ${d <= 10 ? 'أيام' : 'يوم'}` : `Delivery within ${d} days`;
}
