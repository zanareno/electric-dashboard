import type { Reading } from './parse'

export type Source = 'reg' | 'ic'
export type Tariff = 'simples' | 'bi' | 'tri'
/** €/kWh, energy only. `fora`/`vazio` are the two-period prices; `triP`/`triC`/`triV` the three-period ones. */
export type Prices = { tariff: Tariff; simples: number; fora: number; vazio: number; triP: number; triC: number; triV: number; venda: number; irs: number; kva: number; potDia: number; familia: boolean }
export const DEFAULT_PRICES: Prices = { tariff: 'simples', simples: 0.165, fora: 0.205, vazio: 0.105, triP: 0.255, triC: 0.19, triV: 0.105, venda: 0.05, irs: 0.25, kva: 6.9, potDia: 0.33, familia: false }

const DAY = 86400000
export const dayKey = (t: number) => { const d = new Date(t); return new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime() }
const weekKey = (t: number) => { const d = new Date(dayKey(t)); const w = (d.getDay() + 6) % 7; d.setDate(d.getDate() - w); return d.getTime() }
const monthKey = (t: number) => { const d = new Date(t); return new Date(d.getFullYear(), d.getMonth(), 1).getTime() }

const isSummer = (t: number) => { const d = new Date(t); const jan = new Date(d.getFullYear(), 0, 1).getTimezoneOffset(); return d.getTimezoneOffset() < jan }

export type Period = 'vazio' | 'cheias' | 'ponta'
/** Ciclo diário (Portugal). Vazio 22h–8h; ponta inverno 9h–10h30 e 18h–20h30, verão 10h30–13h e 19h30–21h. */
export function period(t: number): Period {
  const d = new Date(t); const m = d.getHours() * 60 + d.getMinutes()
  if (m >= 22 * 60 || m < 8 * 60) return 'vazio'
  const p = isSummer(t) ? [[630, 780], [1170, 1260]] : [[540, 630], [1080, 1230]]
  return p.some(([a, b]) => m >= a && m < b) ? 'ponta' : 'cheias'
}

/** Price of one kWh at time t under a tariff. */
export function priceAt(t: number, p: Prices, tariff: Tariff = p.tariff): number {
  if (tariff === 'simples') return p.simples
  const per = period(t)
  if (tariff === 'bi') return per === 'vazio' ? p.vazio : p.fora
  return per === 'vazio' ? p.triV : per === 'ponta' ? p.triP : p.triC
}

export function series(rs: Reading[], src: Source) {
  return rs.map((r) => ({ t: r.t, c: src === 'ic' && r.consNet != null ? r.consNet : r.cons, i: src === 'ic' && r.injNet != null ? r.injNet : r.inj }))
}
export type Pt = ReturnType<typeof series>[number]

export type Gran = 'dia' | 'semana' | 'mes'
export function bucket(pts: Pt[], g: Gran) {
  const k = g === 'dia' ? dayKey : g === 'semana' ? weekKey : monthKey
  const m = new Map<number, { t: number; c: number; i: number; vazio: number; cheias: number; ponta: number }>()
  for (const p of pts) {
    const key = k(p.t); const b = m.get(key) || { t: key, c: 0, i: 0, vazio: 0, cheias: 0, ponta: 0 }
    b.c += p.c; b.i += p.i; b[period(p.t)] += p.c; m.set(key, b)
  }
  return [...m.values()].sort((a, b) => a.t - b.t).map((b) => ({ t: b.t, cons: b.c, inj: -b.i, injAbs: b.i, vazio: b.vazio, cheias: b.cheias, ponta: b.ponta, fora: b.cheias + b.ponta }))
}

export function analyse(pts: Pt[], intervalMin: number, prices: Prices) {
  const h = intervalMin / 60
  const days = bucket(pts, 'dia')
  const nDays = days.length || 1
  const cons = pts.reduce((s, p) => s + p.c, 0)
  const inj = pts.reduce((s, p) => s + p.i, 0)
  let peak = pts[0]
  for (const p of pts) if (p.c > peak.c) peak = p

  // profile by hour (avg kW) for weekdays / weekend
  const prof = Array.from({ length: 24 }, (_, hr) => ({ hr, wc: 0, wi: 0, wn: 0, ec: 0, ei: 0, en: 0 }))
  const heat = Array.from({ length: 7 }, () => Array.from({ length: 24 }, () => ({ s: 0, n: 0 })))
  const per = { vazio: 0, cheias: 0, ponta: 0 }
  const hourly = new Map<number, number>()
  for (const p of pts) {
    const d = new Date(p.t); const hr = d.getHours(); const dow = (d.getDay() + 6) % 7
    const o = prof[hr]
    if (dow >= 5) { o.ec += p.c; o.ei += p.i; o.en++ } else { o.wc += p.c; o.wi += p.i; o.wn++ }
    heat[dow][hr].s += p.c / h; heat[dow][hr].n++
    per[period(p.t)] += p.c
    if (hr < 6) { const hk = Math.floor(p.t / 3600000); hourly.set(hk, (hourly.get(hk) || 0) + p.c) }
  }
  const profile = prof.map((o) => ({
    hr: o.hr,
    uteisC: o.wn ? o.wc / o.wn / h : 0, uteisI: o.wn ? o.wi / o.wn / h : 0,
    fdsC: o.en ? o.ec / o.en / h : 0, fdsI: o.en ? o.ei / o.en / h : 0,
    allC: (o.wn + o.en) ? (o.wc + o.ec) / (o.wn + o.en) / h : 0, allI: (o.wn + o.en) ? (o.wi + o.ei) / (o.wn + o.en) / h : 0,
  }))
  const heatmap = heat.map((row) => row.map((c) => (c.n ? c.s / c.n : 0)))

  // base load: median over nights (0h–6h, no sun) of the lowest hourly energy (kWh in 1h = kW)
  const perDayMin = new Map<number, number>()
  for (const [hk, v] of hourly) { const dk = dayKey(hk * 3600000); perDayMin.set(dk, Math.min(perDayMin.get(dk) ?? Infinity, v)) }
  const mins = [...perDayMin.values()].sort((a, b) => a - b)
  const baseKW = mins.length ? mins[Math.floor(mins.length / 2)] : 0

  const wkd = days.filter((d) => { const w = new Date(d.t).getDay(); return w !== 0 && w !== 6 })
  const wke = days.filter((d) => { const w = new Date(d.t).getDay(); return w === 0 || w === 6 })
  const avg = (a: typeof days) => (a.length ? a.reduce((s, d) => s + d.cons, 0) / a.length : 0)
  const sorted = [...days].sort((a, b) => b.cons - a.cons)
  const busiestHour = profile.reduce((a, b) => (b.allC > a.allC ? b : a), profile[0])
  const sunInj = pts.filter((p) => { const hr = new Date(p.t).getHours(); return hr >= 11 && hr < 17 }).reduce((s, p) => s + p.i, 0)

  const costs = {
    simples: cons * prices.simples,
    bi: per.vazio * prices.vazio + (per.cheias + per.ponta) * prices.fora,
    tri: per.vazio * prices.triV + per.cheias * prices.triC + per.ponta * prices.triP,
  }
  const cost = costs[prices.tariff]
  // phantom load priced hour by hour over one reference day of the last date
  const ref = pts.length ? dayKey(pts[pts.length - 1].t) : dayKey(Date.now())
  let phantomDay = 0
  for (let hh = 0; hh < 24; hh++) phantomDay += baseKW * priceAt(ref + hh * 3600000 + 1800000, prices)
  return {
    days, nDays, cons, inj, perDay: cons / nDays, injPerDay: inj / nDays,
    peakKW: peak ? peak.c / h : 0, peakT: peak?.t ?? 0,
    baseKW, profile, heatmap, per,
    avgWeekday: avg(wkd), avgWeekend: avg(wke),
    top: sorted.slice(0, 5), low: sorted[sorted.length - 1],
    busiestHour: busiestHour.hr, sunShare: inj ? sunInj / inj : 0,
    costs, cost, costPerDay: cost / nDays, revenue: inj * prices.venda,
    phantomYearKWh: baseKW * 8760, phantomYearCost: phantomDay * 365,
    from: pts[0]?.t ?? 0, to: pts[pts.length - 1]?.t ?? 0,
  }
}
export type Analysis = ReturnType<typeof analyse>
export { DAY }

/** IRS on surplus sales (PT): Category B; up to 1000 €/year excluded (CIRS art. 12.º n.º 11);
 *  above that, simplified regime taxes 15% of the excess at the marginal rate. Returns the tax for the period. */
export const SALE_EXEMPT = 1000
export const SALE_COEF = 0.15
export function saleTax(revenue: number, nDays: number, rate: number) {
  if (!nDays) return { tax: 0, yearSale: 0, yearTax: 0 }
  const yearSale = (revenue / nDays) * 365
  const yearTax = Math.max(0, yearSale - SALE_EXEMPT) * SALE_COEF * rate
  return { tax: (yearTax * nDays) / 365, yearSale, yearTax }
}

/** Estimated bill (mainland PT, 2026): energy + contracted power + VAT.
 *  VAT: 6% on the first 200 kWh per 30 days (300 for large families) when power ≤ 6.9 kVA, 23% on the rest;
 *  power term at 6% up to 3.45 kVA (simplified: whole term), 23% above. */
export const KVA = [1.15, 2.3, 3.45, 4.6, 5.75, 6.9, 10.35, 13.8, 17.25, 20.7]
export function bill(a: { cons: number; nDays: number; costs: Record<Tariff, number> }, p: Prices, tariff: Tariff = p.tariff) {
  const energy = a.costs[tariff]
  const kva = p.kva ?? DEFAULT_PRICES.kva
  const power = (p.potDia ?? DEFAULT_PRICES.potDia) * a.nDays
  const limit = ((p.familia ? 300 : 200) * a.nDays) / 30
  const reducedKWh = kva <= 6.9 ? Math.min(a.cons, limit) : 0
  const avg = a.cons ? energy / a.cons : 0
  const vatEnergy = reducedKWh * avg * 0.06 + (a.cons - reducedKWh) * avg * 0.23
  const vatPower = power * (kva <= 3.45 ? 0.06 : 0.23)
  const vat = vatEnergy + vatPower
  return { energy, power, vat, vatEnergy, vatPower, reducedKWh, total: energy + power + vat }
}
