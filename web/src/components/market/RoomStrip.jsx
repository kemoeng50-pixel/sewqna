import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft } from 'lucide-react';
import { api } from '../../lib/api.js';

let cached; // one /growth/config call per page load
/** Slim card that invites the shopper to open a «غرفة الصحاب» (shown only while the admin has the tool on). */
export default function RoomStrip({ className = '' }) {
  const [cfg, setCfg] = useState(cached);
  useEffect(() => {
    if (cached !== undefined) return undefined;
    let live = true;
    api('/growth/config').then((r) => { cached = r.rooms || { on: false }; if (live) setCfg(cached); }).catch(() => {});
    return () => { live = false; };
  }, []);
  if (!cfg?.on) return null;
  const top = cfg.tiers?.[cfg.tiers.length - 1]?.off || 0;
  return (
    <Link to="/room" className={`mb-5 flex items-center gap-3.5 rounded-2xl border border-brand/20 bg-gradient-to-r from-brand/5 via-brand/10 to-transparent p-4 transition active:scale-[.99] ${className}`}>
      <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand text-base text-white shadow-sm" aria-hidden="true">👯</span>
      <div className="min-w-0 flex-1 text-xs sm:text-sm">
        <p className="font-bold text-fg">اطلب مع صحابك ووفّروا الشحن</p>
        <p className="mt-0.5 text-muted">افتح غرفة وابعت الرابط{top ? `، والخصم لحد ${top} جنيه لكل واحد` : ''}</p>
      </div>
      <ChevronLeft className="h-5 w-5 shrink-0 text-brand" aria-hidden="true" />
    </Link>
  );
}
