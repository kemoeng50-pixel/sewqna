import { Router } from 'express';
import { z } from 'zod';
import { h } from '../lib/errors.js';
import { requireBuyer, buyerFromReq } from '../lib/buyers.js';
import { myCredits, getConfig, joinReferral, claimReferral, recordVisit, referralStatus, activeHourDeal, createRoom, joinRoom, closeRoomNow, roomView, myRoom } from '../lib/growth.js';

/** Public side of the growth tools (Admin → النمو): everything answers "off" until admin turns a tool on. */
const r = Router();
const noStore = (res) => res.setHeader('Cache-Control', 'no-store');

r.get('/config', h((_req, res) => {
  noStore(res);
  const c = getConfig();
  res.json({ referral: c.referral.on ? { on: true, inviteeValue: c.referral.inviteeValue, inviteeMin: c.referral.inviteeMin, inviterValue: c.referral.inviterValue, milestoneCount: c.referral.milestoneCount, milestoneValue: c.referral.milestoneValue } : { on: false }, hourDeal: activeHourDeal(),
    rooms: c.rooms.on ? { on: true, hours: c.rooms.hours, max: c.rooms.max, min: c.rooms.min, hostBonus: c.rooms.hostBonus, days: c.rooms.days, tiers: [2, 3, 4].filter((n) => n <= c.rooms.max).map((n) => ({ n, off: n === 2 ? c.rooms.off2 : n === 3 ? c.rooms.off3 : c.rooms.off4 })) } : { on: false } });
}));
r.get('/hour-deal', h((_req, res) => { noStore(res); res.json({ deal: activeHourDeal() }); }));
// the number always comes from the signed-in account, never from the request body: nobody can claim a link for a number that isn't theirs
r.post('/referral/join', requireBuyer, h((req, res) => { noStore(res); res.json(joinReferral(req.buyer.phone, { ip: req.ip })); }));
r.post('/referral/visit', h((req, res) => { noStore(res); const d = z.object({ code: z.string().max(20), vt: z.string().max(64).optional() }).parse(req.body); res.json(recordVisit(d.code, { ip: req.ip, vt: d.vt })); }));
r.post('/referral/claim', requireBuyer, h((req, res) => {
  noStore(res);
  const d = z.object({ code: z.string().max(20), vt: z.string().max(64).optional() }).parse(req.body);
  res.json(claimReferral(d.code, req.buyer.phone, { ip: req.ip, vt: d.vt }));
}));
r.get('/referral/status', h((req, res) => { noStore(res); res.json(referralStatus(String(req.query.token || ''))); }));

r.get('/my-credits', requireBuyer, h((req, res) => { noStore(res); res.json({ items: myCredits(req.buyer.phone) }); }));

/* Friends room: the room page is public (so a friend sees it before signing in); creating / joining / closing need the signed-in account (Google is enough). */
const CODE = z.string().regex(/^[A-Za-z0-9]{4,10}$/);
r.get('/rooms/mine', requireBuyer, h((req, res) => { noStore(res); res.json({ room: myRoom(req.buyer.phone) }); }));
r.post('/rooms', requireBuyer, h((req, res) => {
  noStore(res);
  const d = z.object({ governorate: z.string().trim().min(1).max(40), city: z.string().trim().min(2).max(60) }).parse(req.body);
  res.status(201).json({ room: createRoom(req.buyer.phone, req.buyer.name, d) });
}));
r.get('/rooms/:code', h((req, res) => { noStore(res); res.json({ room: roomView(CODE.parse(req.params.code), buyerFromReq(req)?.phone || null) }); }));
r.post('/rooms/:code/join', requireBuyer, h((req, res) => { noStore(res); res.json({ room: joinRoom(CODE.parse(req.params.code), req.buyer.phone, req.buyer.name) }); }));
r.post('/rooms/:code/close', requireBuyer, h((req, res) => { noStore(res); res.json({ room: closeRoomNow(CODE.parse(req.params.code), req.buyer.phone) }); }));

export default r;
