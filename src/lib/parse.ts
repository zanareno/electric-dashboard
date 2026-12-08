import * as XLSX from 'xlsx'

export type Reading = { t: number; cons: number; inj: number; consNet: number | null; injNet: number | null }
export type Dataset = { readings: Reading[]; cpe?: string; intervalMin: number; fileName: string; hasInjection: boolean; hasNet: boolean; estimated: number }

const norm = (s: unknown) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim()

function num(v: unknown): number | null {
  if (v == null || v === '' || v === '-') return null
  if (typeof v === 'number') return isFinite(v) ? v : null
  const s = String(v).trim().replace(/\s/g, '')
  if (!s || s === '-') return null
  const n = Number(s.includes(',') ? s.replace(/\./g, '').replace(',', '.') : s)
  return isFinite(n) ? n : null
}

/** returns [y, m(0-based), d] */
function parseDate(v: unknown): [number, number, number] | null {
  if (v instanceof Date) return [v.getFullYear(), v.getMonth(), v.getDate()]
  if (typeof v === 'number') { const d = XLSX.SSF.parse_date_code(v); return d ? [d.y, d.m - 1, d.d] : null }
  const s = String(v ?? '').trim()
  let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/)
  if (m) return [+m[1], +m[2] - 1, +m[3]]
  m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})/)
  if (m) return [+m[3], +m[2] - 1, +m[1]]
  return null
}

/** minutes since midnight */
function parseTime(v: unknown): number | null {
  if (v instanceof Date) return v.getHours() * 60 + v.getMinutes()
  if (typeof v === 'number') return Math.round((v % 1) * 1440)
  const m = String(v ?? '').match(/(\d{1,2}):(\d{2})/)
  return m ? +m[1] * 60 + +m[2] : null
}

function pick(headers: string[], tests: RegExp[], not?: RegExp): number {
  for (const t of tests) {
    const i = headers.findIndex((h) => t.test(h) && !(not && not.test(h)))
    if (i >= 0) return i
  }
  return -1
}

export async function parseFile(file: File): Promise<Dataset> {
  const buf = await file.arrayBuffer()
  const wb = XLSX.read(buf, { type: 'array', cellDates: true })
  let best: Dataset | null = null
  for (const name of wb.SheetNames) {
    const rows = XLSX.utils.sheet_to_json<unknown[]>(wb.Sheets[name], { header: 1, raw: true, defval: null })
    const ds = parseRows(rows, file.name)
    if (ds && (!best || ds.readings.length > best.readings.length)) best = ds
  }
  if (!best || best.readings.length === 0) throw new Error('Não encontrei leituras neste ficheiro. É o Excel de “Leituras / Diagrama de carga” exportado do Balcão Digital da E-Redes?')
  return best
}

export function parseRows(rows: unknown[][], fileName: string): Dataset | null {
  let cpe: string | undefined
  let intervalMin = 0
  let hi = -1
  for (let i = 0; i < Math.min(rows.length, 60); i++) {
    const r = (rows[i] || []).map(norm)
    if (r[0] === 'cpe' && rows[i][1]) cpe = String(rows[i][1])
    if (r[0] === 'intervalo') { const m = r[1]?.match(/(\d+)/); if (m) intervalMin = +m[1] }
    if (r.some((c) => /^data\b/.test(c) || c === 'date') && r.some((c) => /consumo|ativa|kwh?\b|energia|import/.test(c))) { hi = i; break }
  }
  if (hi < 0) return null
  const H = rows[hi].map(norm)
  const iDate = H.findIndex((c) => /^data\b|^date/.test(c))
  const iTime = H.findIndex((c) => /^hora|^time/.test(c))
  const iCons = pick(H, [/consumo registado/, /consumo.*ativa/, /consumo/, /import/, /energia|kwh|kw/], /inje|estado|ic\b/)
  const iInj = pick(H, [/injec?cao registada/, /inje/, /export/], /estado|medid/)
  const iConsNet = pick(H, [/consumo medido na ic/])
  const iInjNet = pick(H, [/inje.*medid.* ic/, /inje.*na ic/])
  if (iDate < 0 || iCons < 0) return null
  const isPower = (h: string) => /\(kw\)|\bkw\b/.test(h) && !/kwh/.test(h)
  const iEst = H.findIndex((c, i) => c === 'estado' && i > iCons)

  type Raw = { day: [number, number, number]; min: number; cons: number; inj: number; cn: number | null; inn: number | null; est: boolean }
  const raw: Raw[] = []
  for (let i = hi + 1; i < rows.length; i++) {
    const r = rows[i]
    if (!r) continue
    const d = parseDate(r[iDate])
    if (!d) continue
    let min = iTime >= 0 ? parseTime(r[iTime]) : (r[iDate] instanceof Date ? parseTime(r[iDate]) : parseTime(String(r[iDate])))
    if (min == null) min = 0
    const c = num(r[iCons])
    if (c == null && (iInj < 0 || num(r[iInj]) == null)) continue
    raw.push({ day: d, min, cons: c ?? 0, inj: iInj >= 0 ? num(r[iInj]) ?? 0 : 0, cn: iConsNet >= 0 ? num(r[iConsNet]) ?? 0 : null, inn: iInjNet >= 0 ? num(r[iInjNet]) ?? 0 : null, est: iEst >= 0 && /estim/.test(norm(r[iEst])) })
  }
  if (!raw.length) return null
  // interval: metadata, else most common step
  if (!intervalMin) {
    const steps = new Map<number, number>()
    for (let i = 1; i < Math.min(raw.length, 500); i++) { const s = raw[i].min - raw[i - 1].min; if (s > 0) steps.set(s, (steps.get(s) || 0) + 1) }
    intervalMin = [...steps.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] || (iTime >= 0 ? 15 : 1440)
  }
  // E-Redes labels each reading with the END of its interval (00:15 … 24:00/00:00)
  const endLabelled = iTime >= 0 && raw[0].min === intervalMin
  const powerCons = isPower(H[iCons])
  const f = powerCons ? intervalMin / 60 : 1
  const readings: Reading[] = raw.map((x) => {
    const t = new Date(x.day[0], x.day[1], x.day[2], 0, x.min - (endLabelled ? intervalMin : 0)).getTime()
    return { t, cons: x.cons * f, inj: x.inj * f, consNet: x.cn == null ? null : x.cn * f, injNet: x.inn == null ? null : x.inn * f }
  }).sort((a, b) => a.t - b.t)
  return {
    readings, cpe, intervalMin, fileName,
    hasInjection: readings.some((r) => r.inj > 0),
    hasNet: iConsNet >= 0,
    estimated: raw.filter((x) => x.est).length,
  }
}
