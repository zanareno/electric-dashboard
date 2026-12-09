import type { Dataset, Reading } from './parse'
// deterministic pseudo-random
let s = 7
const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647)
export function sampleDataset(solar = true): Dataset {
  s = 7
  const end = new Date(); end.setHours(0, 0, 0, 0)
  const start = end.getTime() - 120 * 86400000
  const rs: Reading[] = []
  let boiler = 0
  for (let t = start; t < end.getTime(); t += 900000) {
    const d = new Date(t); const h = d.getHours() + d.getMinutes() / 60; const we = d.getDay() === 0 || d.getDay() === 6
    const doy = Math.floor((t - start) / 86400000); const winter = 0.6 + 0.6 * (doy / 120)
    let kw = 0.16 + 0.04 * rnd()
    if (h >= 7 && h < 9) kw += 0.6 * rnd()
    if (h >= 19 && h < 23) kw += (0.7 + 0.8 * rnd()) * winter
    if (we && h >= 10 && h < 19) kw += 0.5 * rnd()
    if (h >= 12.5 && h < 13.5) kw += 1.4 * rnd()
    if (rnd() < 0.01) boiler = 4
    if (boiler > 0) { kw += 2; boiler-- }
    const sun = Math.max(0, Math.sin(((h - 7.5) / 10) * Math.PI)) * (1.9 - 0.9 * doy / 120) * (0.4 + 0.6 * rnd())
    const net = solar ? kw - sun : kw
    const cons = Math.max(0, net) * 0.25, inj = Math.max(0, -net) * 0.25
    rs.push({ t, cons, inj, consNet: cons, injNet: inj })
  }
  return { readings: rs, intervalMin: 15, fileName: 'dados-de-exemplo.xlsx', hasInjection: solar, hasNet: false, estimated: 0, cpe: 'Exemplo' }
}
