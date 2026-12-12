import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Check, Clock, Copy, Share2, Users } from 'lucide-react';
import { api } from '../../lib/api.js';
import { formatMoney } from '../../lib/format.js';
import { useI18n } from '../../lib/i18n.jsx';
import { shareLink } from '../../lib/share.js';
import { useBuyer } from '../../lib/buyer.jsx';
import MarketHeader from '../../components/market/MarketHeader.jsx';
import Button from '../../components/ui/Button.jsx';
import { useToast } from '../../components/ui/Toast.jsx';

/** «غرفة الصحاب»: one shopper opens a room for their area, friends join from the shared link, everyone gets a delivery coupon when it closes. */
const MSG = {
  rooms_off: 'غرفة الصحاب مش شغالة دلوقتي',
  already_in_room: 'انت في غرفة مفتوحة بالفعل. خلّصها الأول',
  room_cooldown: 'خدت مكافأة غرفة قريب. جرّب تاني كمان كام يوم',
  room_closed: 'الغرفة دي اتقفلت',
  room_full: 'الغرفة اكتملت',
  room_not_found: 'الغرفة دي مش موجودة',
  need_more: 'استنى لحد ما يدخل صاحب واحد على الأقل',
  rate_limited: 'محاولات كتير. جرّب كمان شوية',
};
const errText = (e) => MSG[e?.code] || e?.message || 'حصل خطأ، جرّب تاني';
const goLogin = (path) => { try { sessionStorage.setItem('twist.after.login', path); } catch { /* private mode */ } };

function useLeft(closesAt, live) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { if (!live) return undefined; const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, [live]);
  const ms = Math.max(0, new Date(closesAt).getTime() - now);
  const p = (n) => String(n).padStart(2, '0');
  const s = Math.floor(ms / 1000);
  return { ms, text: `${p(Math.floor(s / 3600))}:${p(Math.floor((s % 3600) / 60))}:${p(s % 60)}` };
}

function Copyable({ text }) {
  const toast = useToast();
  const [ok, setOk] = useState(false);
  const copy = async () => { try { await navigator.clipboard.writeText(text); setOk(true); toast({ title: 'اتنسخ' }); setTimeout(() => setOk(false), 2000); } catch { /* shown on screen */ } };
  return <button type="button" onClick={copy} className="inline-flex items-center gap-2 rounded-xl border border-line bg-surface px-3 py-2 font-mono text-base font-bold" dir="ltr">{text}{ok ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4 text-muted" />}</button>;
}

/** Start a room: pick the area, get a link. */
function Create() {
  const nav = useNavigate();
  const acc = useBuyer()?.buyer;
  const [areas, setAreas] = useState([]);
  const [pick, setPick] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [cfg, setCfg] = useState(undefined);
  useEffect(() => { api('/growth/config').then((r) => setCfg(r.rooms || { on: false })).catch(() => setCfg({ on: false })); }, []);
  useEffect(() => { api('/marketplace/delivery-areas').then((d) => setAreas((d?.areas || []).filter((a, i, arr) => a.city && arr.findIndex((x) => x.city === a.city) === i).sort((a, b) => String(a.city).localeCompare(String(b.city), 'ar')))).catch(() => {}); }, []);
  useEffect(() => { if (acc) api('/growth/rooms/mine').then((r) => { if (r.room) nav(`/room/${r.room.code}`, { replace: true }); }).catch(() => {}); }, [acc, nav]);
  const go = async () => {
    const a = areas.find((x) => x.city === pick); if (!a) return;
    setBusy(true); setErr('');
    try { const r = await api('/growth/rooms', { method: 'POST', body: { governorate: a.governorate && a.governorate !== '*' ? a.governorate : 'Qalyubia', city: a.city } }); nav(`/room/${r.room.code}`); }
    catch (e) { setErr(errText(e)); } finally { setBusy(false); }
  };
  if (cfg === undefined) return <p className="text-muted">لحظة...</p>;
  if (!cfg.on) return <p className="rounded-2xl bg-secondary p-5 text-center">غرفة الصحاب مش شغالة دلوقتي. جرّب تاني قريب.</p>;
  const top = cfg.tiers?.[cfg.tiers.length - 1]?.off || 0;
  return (
    <div className="overflow-hidden rounded-3xl border border-line bg-elevated p-5 sm:p-6">
      <div className="text-center"><span className="text-5xl" aria-hidden="true">👯</span>
        <h1 className="mt-2 font-display text-2xl font-bold">اطلب مع صحابك ووفّروا سوا</h1>
        <p className="mt-2 text-muted">افتح غرفة لمنطقتك وابعت الرابط لصحابك. كل ما حد يدخل، خصم التوصيل بيكبر{top ? ` لحد ${top} جنيه لكل واحد` : ''}.</p></div>
      <ol className="mt-5 space-y-2 text-sm">
        <li className="rounded-xl bg-surface p-3"><b>١.</b> اختار منطقتك وافتح الغرفة</li>
        <li className="rounded-xl bg-surface p-3"><b>٢.</b> ابعت الرابط لصحابك على واتساب</li>
        <li className="rounded-xl bg-surface p-3"><b>٣.</b> لما الغرفة تقفل كل واحد بياخد كوبون خصم، واطلبوا بقى</li>
      </ol>
      <div className="mt-5 space-y-3">
        {!acc ? (
          <><Button to="/account" size="lg" full onClick={() => goLogin('/room')}>سجّل دخول وافتح غرفة</Button><p className="text-center text-[12.5px] text-muted">حساب جوجل كفاية.</p></>
        ) : (
          <>
            <label className="block text-sm font-semibold">منطقتك
              <select value={pick} onChange={(e) => { setPick(e.target.value); setErr(''); }} className="mt-1.5 h-12 w-full rounded-xl border border-line bg-surface px-3 text-base">
                <option value="">اختار المنطقة</option>
                {areas.map((a) => <option key={a.id ?? a.city} value={a.city}>{a.city}</option>)}
              </select>
            </label>
            {err && <p role="alert" className="text-sm text-danger">{err}</p>}
            <Button size="lg" full loading={busy} disabled={!pick} onClick={go}>افتح الغرفة</Button>
            <p className="text-center text-[12.5px] text-muted">الغرفة بتفضل مفتوحة {cfg.hours} ساعة. لو اتقفلت وانت لوحدك مفيش أي حاجة بتتخصم منك.</p>
          </>
        )}
      </div>
    </div>
  );
}

function Tiers({ room, lang }) {
  return (
    <div className="grid grid-cols-3 gap-2 text-center">
      {room.tiers.map((t) => {
        const reached = room.count >= t.n && room.count >= 2;
        const current = room.off === t.off && room.count >= 2 && reached && (!room.tiers.find((x) => x.n > t.n && room.count >= x.n));
        return (
          <div key={t.n} className={`rounded-2xl border p-2.5 ${current ? 'border-brand bg-brand/10' : reached ? 'border-emerald-300 bg-emerald-50' : 'border-line bg-surface'}`}>
            <p className="text-[12px] text-muted">{t.n === Math.max(...room.tiers.map((x) => x.n)) ? `${t.n} أو أكتر` : `${t.n} أصحاب`}</p>
            <p className="font-display text-xl font-extrabold">{formatMoney(t.off, lang)}</p>
            <p className="text-[11px] text-muted">خصم لكل واحد</p>
          </div>
        );
      })}
    </div>
  );
}

function View({ code }) {
  const { lang } = useI18n();
  const toast = useToast();
  const acc = useBuyer()?.buyer;
  const [room, setRoom] = useState(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => api(`/growth/rooms/${encodeURIComponent(code)}`).then((r) => { setRoom(r.room); setErr(''); }).catch((e) => setErr(errText(e))), [code]);
  useEffect(() => { load(); }, [load, acc?.id]);
  const open = room?.status === 'open';
  useEffect(() => { if (!open) return undefined; const t = setInterval(load, 15000); return () => clearInterval(t); }, [open, load]);
  const left = useLeft(room?.closesAt, open);
  useEffect(() => { if (open && room && left.ms === 0) load(); }, [open, room, left.ms, load]);

  const act = async (path) => {
    setBusy(true);
    try { const r = await api(`/growth/rooms/${encodeURIComponent(code)}/${path}`, { method: 'POST', body: {} }); setRoom(r.room); }
    catch (e) { toast({ title: errText(e), tone: 'error' }); } finally { setBusy(false); }
  };
  if (err && !room) return <p role="alert" className="rounded-2xl bg-secondary p-5 text-center">{err}</p>;
  if (!room) return <p className="text-muted">لحظة...</p>;

  const link = `${window.location.origin}/room/${room.code}`;
  const top = room.tiers[room.tiers.length - 1]?.off || 0;
  const share = async () => {
    const how = await shareLink({ title: 'غرفة الصحاب من Twist', text: `👯 ${room.mine.joined && room.mine.host ? 'فتحت' : `${room.hostName} فتح`} غرفة طلب جماعي من Twist بنها لمنطقة ${room.city}! ادخل معانا والخصم بيكبر مع كل واحد (لحد ${top} جنيه). الغرفة بتقفل كمان ${left.text.slice(0, 5)} ساعة، ادخل بسرعة:`, url: link });
    if (how === 'copied') toast({ title: 'اتنسخ الرابط' });
  };
  const slots = Array.from({ length: room.max }, (_, i) => room.members[i] || null);
  const pct = Math.min(100, Math.round((room.count / Math.max(2, Math.min(room.max, 4))) * 100));

  return (
    <div className="overflow-hidden rounded-3xl border border-line bg-elevated p-5 sm:p-6">
      <div className="text-center">
        <span className="text-4xl" aria-hidden="true">{room.status === 'done' ? '🎉' : '👯'}</span>
        <h1 className="mt-1 font-display text-2xl font-bold">{room.status === 'open' ? `غرفة ${room.hostName} لمنطقة ${room.city}` : room.status === 'done' ? 'الغرفة اكتملت!' : 'الغرفة قفلت'}</h1>
        {open && <p className="mt-1 inline-flex items-center gap-1.5 rounded-full bg-surface px-3 py-1 text-sm font-bold" dir="ltr"><Clock className="h-4 w-4 text-brand" aria-hidden="true" />{left.text}</p>}
      </div>

      <div className="mt-5">
        <div className="flex items-center justify-between text-sm"><span className="inline-flex items-center gap-1.5 font-semibold"><Users className="h-4 w-4" aria-hidden="true" />{room.count} من {room.max} دخلوا</span>
          {open && room.off > 0 && <span className="font-bold text-emerald-700">دلوقتي: خصم {formatMoney(room.off, lang)}</span>}</div>
        <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-surface" role="progressbar" aria-valuenow={pct} aria-valuemin="0" aria-valuemax="100"><div className="h-full rounded-full bg-brand transition-all" style={{ width: `${pct}%` }} /></div>
        <div className="mt-3 flex flex-wrap gap-2">
          {slots.map((m, i) => m
            ? <span key={i} title={m.name} className={`grid h-10 w-10 place-items-center rounded-full text-sm font-bold ${m.host ? 'bg-brand text-white' : 'bg-emerald-100 text-emerald-800'}`}>{m.name.slice(0, 1)}</span>
            : <span key={i} className="grid h-10 w-10 place-items-center rounded-full border border-dashed border-line text-muted" aria-hidden="true">+</span>)}
        </div>
        {open && <p className="mt-2 text-[13px] text-muted">{room.count < 2 ? 'محتاجين صاحب واحد على الأقل علشان الخصم يشتغل.' : room.next ? `لو دخل صاحب كمان الخصم يبقى ${formatMoney(room.next.off, lang)} لكل واحد.` : 'وصلتوا لأعلى خصم 🎯'}</p>}
      </div>

      <div className="mt-5"><Tiers room={room} lang={lang} /></div>

      <div className="mt-5 space-y-3">
        {open && !room.mine.joined && (acc
          ? <Button size="lg" full loading={busy} onClick={() => act('join')}>ادخل الغرفة</Button>
          : <><Button to="/account" size="lg" full onClick={() => goLogin(`/room/${room.code}`)}>سجّل دخول وادخل الغرفة</Button><p className="text-center text-[12.5px] text-muted">حساب جوجل كفاية، وهترجع هنا لوحدك.</p></>)}
        {open && room.mine.joined && (
          <>
            <Button size="lg" full icon={Share2} onClick={share}>ابعت الرابط لصحابك</Button>
            <div className="flex justify-center"><Copyable text={link} /></div>
            {room.mine.host && room.count >= 2 && <Button size="lg" full variant="outline" loading={busy} onClick={() => act('close')}>كفاية كده، اقفل الغرفة</Button>}
            <p className="text-center text-[12.5px] text-muted">لما الغرفة تقفل بتاخد كوبونك هنا وفي حسابك. لو اتقفلت وانت لوحدك مفيش حاجة بتتخصم.</p>
          </>
        )}
        {room.status === 'done' && room.mine.code && (
          <div className="space-y-3 rounded-2xl bg-emerald-50 p-4 text-center">
            <p className="font-bold">🎁 كوبونك: خصم {formatMoney(room.mine.value, lang)}</p>
            <Copyable text={room.mine.code} />
            <p className="text-[13px] text-muted">صالح {room.couponDays} يوم{room.min ? `، للطلبات من ${formatMoney(room.min, lang)}` : ''}، وهيتطبّق في السلة.</p>
            <Button to="/search" size="lg" full>اطلب دلوقتي</Button>
          </div>
        )}
        {room.status === 'done' && !room.mine.joined && <p className="rounded-2xl bg-secondary p-4 text-center">الغرفة دي اكتملت. افتح غرفتك انت وابعتها لصحابك.</p>}
        {room.status === 'expired' && <p className="rounded-2xl bg-secondary p-4 text-center">الغرفة قفلت من غير ما حد يدخل مع صاحبها، فمفيش كوبونات. تقدر تفتح غرفة جديدة.</p>}
        {room.status !== 'open' && <Button to="/room" size="lg" full variant="outline">افتح غرفة جديدة</Button>}
      </div>
    </div>
  );
}

export default function Room() {
  const { code } = useParams();
  return (
    <div className="min-h-dvh"><MarketHeader />
      <main className="container max-w-xl py-8 sm:py-12">{code ? <View code={code} /> : <Create />}</main>
    </div>
  );
}
