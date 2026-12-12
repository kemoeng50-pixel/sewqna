import { Check, Package, Truck } from 'lucide-react';
import { formatMoney } from '../../lib/format.js';
import { cx } from '../ui/cx.js';

/**
 * Shown only when the basket mixes stores with different delivery times. The shopper picks: everything in ONE shipment that arrives with the
 * slowest store (one delivery fee), or one shipment per delivery time (each arrives on its own day, each with its own fee).
 */
const when = (n, ar) => (n <= 1 ? (ar ? 'خلال يوم' : 'within 1 day') : ar ? `خلال ${n} ${n <= 10 ? 'أيام' : 'يوم'}` : `within ${n} days`);

export default function ShipmentChoice({ mixed, mode, onMode, stores, lang }) {
  const ar = lang === 'ar';
  if (!mixed) return null;
  const nameOf = (slug) => stores[slug] || slug;
  const money = (o) => (o.pending ? (ar ? 'هنبلغك بالمصاريف' : 'We will tell you the cost') : o.fee > 0 ? formatMoney(o.fee, lang) : (ar ? 'مجاني' : 'Free'));
  const extra = mixed.split.pending || mixed.together.pending ? 0 : mixed.split.fee - mixed.together.fee;
  const slowest = Object.entries(mixed.stores).sort((a, b) => b[1] - a[1])[0];
  const cards = [
    {
      key: 'together', icon: Package, title: ar ? 'شحنة واحدة' : 'One shipment', tag: extra > 0 ? (ar ? 'الأوفر' : 'Cheaper') : null,
      lines: [ar ? `كل طلباتك توصلك مع بعض ${when(mixed.together.days, ar)}` : `Everything arrives together ${when(mixed.together.days, ar)}`, ar ? `المحل الأبطأ (${nameOf(slowest[0])}) هو اللي بيحدد الميعاد` : `The slowest store (${nameOf(slowest[0])}) sets the date`],
      fee: mixed.together,
    },
    {
      key: 'split', icon: Truck, title: ar ? 'شحنتين منفصلتين' : 'Separate shipments', tag: ar ? 'الأسرع' : 'Faster',
      lines: mixed.split.groups.map((g) => `${g.slugs.map(nameOf).join(ar ? ' و' : ' & ')}: ${when(g.days, ar)}`),
      fee: mixed.split, note: extra > 0 ? (ar ? `+ ${formatMoney(extra, lang)} عن الشحنة الواحدة، لأن كل شحنة ليها مندوب` : `+ ${formatMoney(extra, lang)} vs one shipment, as each has its own courier`) : null,
    },
  ];
  return (
    <section className="rounded-2xl border border-brand/30 bg-elevated p-4" aria-labelledby="ship-choice-title">
      <h2 id="ship-choice-title" className="text-[15px] font-bold">{ar ? 'المحلات دي مواعيد توصيلها مختلفة' : 'These stores deliver on different days'}</h2>
      <p className="mt-1 text-[12.5px] leading-relaxed text-muted">{ar ? 'كل محل بيجهّز طلبه ويسلّمه في ميعاده. اختار الأنسب ليك:' : 'Each store prepares and hands over its order on its own schedule. Pick what suits you:'}</p>
      <div className="mt-3 grid gap-2.5" role="radiogroup" aria-label={ar ? 'طريقة الشحن' : 'Shipping choice'}>
        {cards.map((c) => {
          const on = mode === c.key; const Icon = c.icon;
          return (
            <button key={c.key} type="button" role="radio" aria-checked={on} onClick={() => onMode(c.key)}
              className={cx('flex w-full items-start gap-3 rounded-2xl p-3.5 text-start ring-1 transition active:scale-[0.99]', on ? 'bg-brand/10 ring-2 ring-brand' : 'bg-surface ring-line hover:bg-fg/[0.04]')}>
              <span className={cx('mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-xl', on ? 'bg-brand text-white' : 'bg-secondary text-brand')}>{on ? <Check className="h-5 w-5" strokeWidth={2.5} /> : <Icon className="h-5 w-5" />}</span>
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-2"><strong className="text-sm">{c.title}</strong>{c.tag && <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-800">{c.tag}</span>}</span>
                <span className="mt-1 block space-y-0.5 text-[13px] leading-5 text-muted">{c.lines.map((l) => <span key={l} className="block">{l}</span>)}</span>
                <span className="mt-1.5 block text-[13px] font-semibold">{ar ? 'رسوم التوصيل: ' : 'Delivery fee: '}<bdi>{money(c.fee)}</bdi></span>
                {c.note && <span className="mt-0.5 block text-[12px] text-muted">{c.note}</span>}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}
