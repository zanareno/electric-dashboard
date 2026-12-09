import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { Bar, BarChart, CartesianGrid, ReferenceArea, ReferenceLine, Tooltip, XAxis, YAxis, ResponsiveContainer, Area, AreaChart } from 'recharts'
import { Upload, FileSpreadsheet, Sparkles, Sun, Zap, Moon, Gauge, Plug, House, ShieldCheck, FolderOpen, ExternalLink, ChevronRight, TrendingUp, Car, CalendarDays } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Segmented } from '@/components/ui/toggle-group'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { parseFile, type Dataset } from '@/lib/parse'
import { analyse, bucket, series, period, saleTax, bill, KVA, DAY, DEFAULT_PRICES, type Gran, type Prices, type Source, type Analysis, type Tariff } from '@/lib/analysis'
import { sampleDataset } from '@/lib/sample'
import { DICTS, initialLang, storeLang, type Dict, type Lang } from '@/lib/i18n'
import { cn } from '@/lib/utils'

/* ---------------- i18n + formatting ---------------- */

function makeFmt(locale: string) {
  const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
  const nf = (d = 0) => new Intl.NumberFormat(locale, { minimumFractionDigits: d, maximumFractionDigits: d })
  return {
    nf,
    kwh: (v: number, d = v < 10 ? 1 : 0) => `${nf(d).format(v)} kWh`,
    eur: (v: number) => new Intl.NumberFormat(locale, { style: 'currency', currency: 'EUR' }).format(v),
    dShort: (t: number) => new Date(t).toLocaleDateString(locale, { day: 'numeric', month: 'short' }),
    dLong: (t: number) => cap(new Date(t).toLocaleDateString(locale, { weekday: 'long', day: 'numeric', month: 'long' })),
    dRow: (t: number) => cap(new Date(t).toLocaleDateString(locale, { weekday: 'short', day: 'numeric', month: 'short' })),
    mName: (t: number) => cap(new Date(t).toLocaleDateString(locale, { month: 'long', year: 'numeric' })),
    mShort: (t: number) => new Date(t).toLocaleDateString(locale, { month: 'short' }),
    time: (t: number) => new Date(t).toLocaleTimeString(locale, { hour: '2-digit', minute: '2-digit' }),
  }
}
type Ctx = { t: Dict; f: ReturnType<typeof makeFmt> }
const I18n = createContext<Ctx>({ t: DICTS.pt, f: makeFmt('pt-PT') })
const useI18n = () => useContext(I18n)

type Theme = 'light' | 'dark'
type Consent = 'yes' | 'no' | null
const CONSENT = 'consumos-eredes:consent'
function initialConsent(): Consent {
  try { const s = localStorage.getItem(CONSENT); return s === 'yes' || s === 'no' ? s : null } catch { return null }
}
function initialTheme(): Theme {
  try { const s = localStorage.getItem('consumos-eredes:theme'); if (s === 'light' || s === 'dark') return s } catch { /* */ }
  return typeof matchMedia !== 'undefined' && matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'
}

const STORE = 'consumos-eredes:v1'
const SAMPLE = 'dados-de-exemplo.xlsx'
type Range = 'tudo' | '90' | '30' | '7'

/** Joins a new file to the data already loaded for the same CPE; new readings win on overlap. */
function merge(prev: Dataset | null, next: Dataset): { ds: Dataset; added: number } {
  if (!prev || prev.fileName === SAMPLE || (prev.cpe && next.cpe && prev.cpe !== next.cpe) || prev.intervalMin !== next.intervalMin) return { ds: next, added: 0 }
  const m = new Map(prev.readings.map((r) => [r.t, r]))
  const before = m.size
  for (const r of next.readings) m.set(r.t, r)
  const readings = [...m.values()].sort((a, b) => a.t - b.t)
  return {
    ds: { ...next, readings, hasInjection: prev.hasInjection || next.hasInjection, hasNet: prev.hasNet && next.hasNet, estimated: prev.estimated + next.estimated },
    added: m.size - before,
  }
}

function save(ds: Dataset, prices: Prices) {
  try {
    const r = ds.readings
    localStorage.setItem(STORE, JSON.stringify({ ...ds, readings: undefined, prices, t: r.map((x) => x.t / 60000), c: r.map((x) => +x.cons.toFixed(4)), i: r.map((x) => +x.inj.toFixed(4)), cn: ds.hasNet ? r.map((x) => +(x.consNet ?? 0).toFixed(4)) : null, in: ds.hasNet ? r.map((x) => +(x.injNet ?? 0).toFixed(4)) : null }))
  } catch { /* storage full or blocked: fine */ }
}
function load(): { ds: Dataset; prices: Prices } | null {
  try {
    const raw = localStorage.getItem(STORE); if (!raw) return null
    const o = JSON.parse(raw)
    const readings = (o.t as number[]).map((t, k) => ({ t: t * 60000, cons: o.c[k], inj: o.i[k], consNet: o.cn ? o.cn[k] : null, injNet: o.in ? o.in[k] : null }))
    const { t: _t, c: _c, i: _i, cn: _cn, in: _in, prices, ...meta } = o
    return { ds: { ...meta, readings }, prices: { ...DEFAULT_PRICES, ...prices } }
  } catch { return null }
}

export default function App() {
  const [consent, setConsent] = useState<Consent>(initialConsent)
  const saved = useMemo(() => (consent === 'yes' ? load() : null), []) // eslint-disable-line
  const [ds, setDs] = useState<Dataset | null>(saved?.ds ?? null)
  const [prices, setPrices] = useState<Prices>(saved?.prices ?? DEFAULT_PRICES)
  const [errKey, setErrKey] = useState<'errNoData' | 'errRead' | null>(null)
  const [info, setInfo] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [drag, setDrag] = useState(false)
  const [lang, setLang] = useState<Lang>(initialLang)
  const [theme, setTheme] = useState<Theme>(initialTheme)
  const input = useRef<HTMLInputElement>(null)

  const ctx = useMemo<Ctx>(() => ({ t: DICTS[lang], f: makeFmt(DICTS[lang].locale) }), [lang])
  useEffect(() => { document.documentElement.lang = lang === 'pt' ? 'pt-PT' : 'en'; document.title = DICTS[lang].appName; storeLang(lang, consent === 'yes') }, [lang, consent])
  useEffect(() => { document.documentElement.dataset.theme = theme; try { if (consent === 'yes') localStorage.setItem('consumos-eredes:theme', theme) } catch { /* */ } }, [theme, consent])

  const onFile = useCallback(async (file?: File | null) => {
    if (!file) return
    setBusy(true); setErrKey(null); setInfo(null)
    try {
      const parsed = await parseFile(file)
      const { ds: d, added } = merge(ds, parsed)
      setDs(d); if (consent === 'yes') save(d, prices)
      if (d !== parsed) setInfo(DICTS[lang].merged(added))
      window.scrollTo({ top: 0 })
    }
    catch (e) { setErrKey(e instanceof Error && e.message === 'NO_DATA' ? 'errNoData' : 'errRead') }
    finally { setBusy(false) }
  }, [prices, ds, consent, lang])

  useEffect(() => { if (consent === 'yes' && ds && ds.fileName !== SAMPLE) save(ds, prices) }, [prices, consent]) // eslint-disable-line

  const decide = (c: 'yes' | 'no') => {
    setConsent(c)
    try {
      if (c === 'no') { for (const k of [STORE, 'consumos-eredes:lang', 'consumos-eredes:theme']) localStorage.removeItem(k) }
      localStorage.setItem(CONSENT, c)
    } catch { /* */ }
  }

  const err = errKey ? ctx.t[errKey] : null
  const pick = () => input.current?.click()
  return (
    <I18n.Provider value={ctx}>
      <div
        className="min-h-dvh"
        onDragOver={(e) => { e.preventDefault(); setDrag(true) }}
        onDragLeave={(e) => { if (e.currentTarget === e.target) setDrag(false) }}
        onDrop={(e) => { e.preventDefault(); setDrag(false); onFile(e.dataTransfer.files[0]) }}
      >
        <input ref={input} type="file" accept=".xlsx,.xls,.csv" className="sr-only" onChange={(e) => { onFile(e.target.files?.[0]); e.target.value = '' }} />
        {drag && (
          <div className="pointer-events-none fixed inset-3 z-50 grid place-items-center rounded-3xl border-2 border-dashed border-cons bg-cons-soft/80 backdrop-blur-sm">
            <p className="text-2xl font-semibold">{ctx.t.dropHere}</p>
          </div>
        )}
        <div className="mx-auto max-w-[1240px] px-[max(4vw,14px)] pt-5">
          <TopBar ds={ds} lang={lang} setLang={setLang} theme={theme} setTheme={setTheme} onPick={pick} busy={busy}
            onReset={() => { setDs(null); setInfo(null); setErrKey(null) }} />
        </div>
        {ds
          ? <Dashboard ds={ds} prices={prices} setPrices={setPrices} err={err} info={info} onSample={(solar) => setDs(sampleDataset(solar))} />
          : <Empty onPick={pick} onSample={() => setDs(sampleDataset())} busy={busy} err={err} stored={consent === 'yes' ? load() : null} onOpen={(d) => setDs(d)} />}
        <StorageNote consent={consent} decide={decide} />
        {consent === null && <ConsentBanner decide={decide} />}
      </div>
    </I18n.Provider>
  )
}

/* ---------------- Consent ---------------- */

function ConsentBanner({ decide }: { decide: (c: 'yes' | 'no') => void }) {
  const { t } = useI18n()
  return (
    <div role="dialog" aria-labelledby="ck-title" className="fixed inset-x-3 bottom-3 z-40 mx-auto max-w-[680px] rounded-2xl border border-line bg-card p-5 shadow-[0_20px_60px_-20px_rgba(0,0,0,.35)] sm:bottom-5">
      <div className="flex gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-cons-soft text-cons"><ShieldCheck className="size-4" /></span>
        <div>
          <p id="ck-title" className="font-semibold">{t.ckTitle}</p>
          <p className="mt-1 text-sm text-muted">{t.ckText}</p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button variant="accent" onClick={() => decide('yes')}>{t.ckAccept}</Button>
            <Button variant="outline" onClick={() => decide('no')}>{t.ckDecline}</Button>
          </div>
        </div>
      </div>
    </div>
  )
}

function StorageNote({ consent, decide }: { consent: Consent; decide: (c: 'yes' | 'no') => void }) {
  const { t } = useI18n()
  if (consent === null) return <div className="h-48 sm:h-40" />
  return (
    <footer className="mx-auto flex max-w-[1240px] flex-wrap items-center gap-x-3 gap-y-2 px-[max(4vw,14px)] pb-10 text-sm text-muted">
      <span className="font-medium text-ink">{t.ckManage}:</span>
      <span>{consent === 'yes' ? t.ckOn : t.ckOff}</span>
      <Button variant="ghost" size="sm" className="underline underline-offset-4" onClick={() => decide(consent === 'yes' ? 'no' : 'yes')}>{consent === 'yes' ? t.ckForget : t.ckEnable}</Button>
    </footer>
  )
}

/* ---------------- Top bar ---------------- */

function TopBar({ ds, lang, setLang, theme, setTheme, onPick, onReset, busy }: { ds: Dataset | null; lang: Lang; setLang: (l: Lang) => void; theme: Theme; setTheme: (t: Theme) => void; onPick: () => void; onReset: () => void; busy: boolean }) {
  const { t } = useI18n()
  const sample = ds?.fileName === SAMPLE
  return (
    <header className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex min-w-0 items-center gap-2.5 text-sm text-muted">
        <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-ink text-card"><Gauge className="size-4" /></span>
        <span className="font-medium text-ink">{t.appName}</span>
        {ds && <><span className="hidden sm:inline">·</span><span className="hidden truncate sm:inline">{sample ? t.sampleData : <>CPE {ds.cpe ?? '—'}</>}</span></>}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {ds && <>
          <Button variant="outline" size="sm" onClick={onPick} disabled={busy}><FileSpreadsheet />{busy ? t.readingShort : t.importOther}</Button>
          <Button variant="ghost" size="sm" onClick={onReset} aria-label={t.close} title={t.close}><House /></Button>
        </>}
        <Segmented label="Idioma / Language" value={lang} onChange={setLang} options={[{ value: 'pt', label: 'PT' }, { value: 'en', label: 'EN' }]} />
        <Segmented label={theme === 'dark' ? 'Dark' : 'Light'} value={theme} onChange={setTheme}
          options={[{ value: 'light', label: <Sun className="size-4" aria-label="Light" /> }, { value: 'dark', label: <Moon className="size-4" aria-label="Dark" /> }]} />
      </div>
    </header>
  )
}

/* ---------------- Empty state ---------------- */

function Dial() {
  const { t } = useI18n()
  const ticks = Array.from({ length: 41 }, (_, k) => {
    const a = Math.PI * (1 - k / 40); const long = k % 5 === 0
    const r1 = 128, r2 = long ? 108 : 118
    return <line key={k} x1={160 + r1 * Math.cos(a)} y1={170 - r1 * Math.sin(a)} x2={160 + r2 * Math.cos(a)} y2={170 - r2 * Math.sin(a)} stroke="currentColor" strokeWidth={long ? 2.5 : 1.2} strokeLinecap="round" opacity={long ? 0.9 : 0.45} />
  })
  return (
    <svg viewBox="0 0 320 220" className="h-auto w-full max-w-[460px]" role="img" aria-label={t.dialLabel}>
      <defs>
        <radialGradient id="face" cx="50%" cy="35%" r="70%"><stop offset="0" stopColor="var(--card)" /><stop offset="1" stopColor="var(--soft)" /></radialGradient>
        <linearGradient id="arc" x1="0" x2="1"><stop offset="0" stopColor="var(--inj)" /><stop offset=".55" stopColor="var(--ink)" stopOpacity=".2" /><stop offset="1" stopColor="var(--cons)" /></linearGradient>
      </defs>
      <ellipse cx="160" cy="206" rx="140" ry="10" fill="var(--ink)" opacity=".07" />
      <path d="M14 170 A146 146 0 0 1 306 170 L306 190 Q306 200 296 200 L24 200 Q14 200 14 190Z" fill="url(#face)" stroke="var(--line)" />
      <path d="M26 170 A134 134 0 0 1 294 170" fill="none" stroke="url(#arc)" strokeWidth="6" strokeLinecap="round" />
      <g className="text-ink">{ticks}</g>
      <text x="38" y="190" fontSize="11" fill="var(--muted)">0</text>
      <text x="270" y="190" fontSize="11" fill="var(--muted)">kW</text>
      <g className="needle"><path d="M160 170 L156 166 L160 62 L164 166Z" fill="var(--cons)" /></g>
      <circle cx="160" cy="170" r="11" fill="var(--ink)" />
      <circle cx="160" cy="170" r="4" fill="var(--cons)" />
    </svg>
  )
}

const EREDES_URL = 'https://balcaodigital.e-redes.pt/'
function EredesLink({ className }: { className?: string }) {
  const { t } = useI18n()
  return (
    <a href={EREDES_URL} target="_blank" rel="noopener noreferrer"
      className={cn('inline-flex min-h-11 items-center gap-1.5 text-[15px] font-medium text-ink underline decoration-cons decoration-2 underline-offset-4 hover:text-cons focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cons rounded', className)}>
      {t.eredesLink}<ExternalLink className="size-4 shrink-0" />
    </a>
  )
}

function Empty({ onPick, onSample, busy, err, stored, onOpen }: { onPick: () => void; onSample: () => void; busy: boolean; err: string | null; stored: { ds: Dataset } | null; onOpen: (d: Dataset) => void }) {
  const { t, f } = useI18n()
  const sr = stored?.ds.readings
  return (
    <main className="mx-auto grid max-w-[1180px] gap-10 px-[max(5vw,16px)] py-[clamp(28px,5vw,64px)] lg:grid-cols-[1.05fr_1fr] lg:items-center">
      <div className="order-2 lg:order-1">
        <p className="mb-4 inline-flex items-center gap-2 rounded-full bg-card px-3 py-1 text-sm text-muted ring-1 ring-line"><Zap className="size-4 text-cons" />{t.badge}</p>
        <h1 className="text-[clamp(34px,5vw,52px)] font-semibold leading-[1.05] tracking-tight [text-wrap:balance]">{t.heroTitle}</h1>
        {stored && sr && sr.length > 0 && (
          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-ink bg-card p-4">
            <div>
              <p className="font-semibold">{t.savedTitle}</p>
              <p className="text-sm text-muted num">{stored.ds.cpe ? `CPE ${stored.ds.cpe} · ` : ''}{t.savedInfo(f.dShort(sr[0].t), f.dShort(sr[sr.length - 1].t), Math.floor((sr[sr.length - 1].t - sr[0].t) / DAY) + 1)}</p>
            </div>
            <Button variant="accent" onClick={() => onOpen(stored.ds)}><FolderOpen />{t.savedOpen}</Button>
          </div>
        )}
        <p className="mt-4 max-w-[52ch] text-[17px] text-muted">{t.heroText}</p>
        <button onClick={onPick} disabled={busy}
          className="group mt-8 flex w-full cursor-pointer flex-col items-center gap-3 rounded-2xl border-2 border-dashed border-line bg-card px-6 py-9 text-center transition hover:border-cons hover:bg-cons-soft/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cons">
          <span className="grid size-12 place-items-center rounded-xl bg-ink text-card transition group-hover:bg-cons"><Upload className="size-5" /></span>
          <span className="text-lg font-semibold">{busy ? t.reading : t.pickFile}</span>
          <span className="text-sm text-muted">{t.whereFrom}</span>
        </button>
        <EredesLink className="mt-3" />
        {err && <p role="alert" className="mt-3 rounded-xl bg-cons-soft px-4 py-3 text-sm">{err}</p>}
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <Button variant="outline" onClick={onSample}><Sparkles />{t.trySample}</Button>
          <span className="inline-flex items-center gap-1.5 text-sm text-muted"><ShieldCheck className="size-4" />{t.localOnly}</span>
        </div>
      </div>
      <div className="order-1 grid place-items-center lg:order-2"><Dial /></div>
    </main>
  )
}

/* ---------------- Dashboard ---------------- */

function Dashboard({ ds, prices, setPrices, err, info, onSample }: { ds: Dataset; prices: Prices; setPrices: (p: Prices) => void; err: string | null; info: string | null; onSample: (solar: boolean) => void }) {
  const { t, f } = useI18n()
  const [range, setRange] = useState<Range>('tudo')
  const [src, setSrc] = useState<Source>('reg')
  const cut = (all: ReturnType<typeof series>) => {
    if (range === 'tudo' || !all.length) return all
    const end = all[all.length - 1].t; const from = end - +range * DAY
    return all.filter((p) => p.t > from)
  }
  const pts = useMemo(() => cut(series(ds.readings, src)), [ds, src, range]) // eslint-disable-line
  // Money always comes from the meter registers (what the bill uses), whatever the chosen source.
  const ptsReg = useMemo(() => src === 'reg' ? pts : cut(series(ds.readings, 'reg')), [ds, src, range, pts]) // eslint-disable-line
  const aView = useMemo(() => analyse(pts, ds.intervalMin, prices), [pts, ds.intervalMin, prices])
  const aReg = useMemo(() => ptsReg === pts ? aView : analyse(ptsReg, ds.intervalMin, prices), [ptsReg, pts, aView, ds.intervalMin, prices])
  const a: Analysis = useMemo(() => ({ ...aView, costs: aReg.costs, cost: aReg.cost, costPerDay: aReg.costPerDay, revenue: aReg.revenue, phantomYearKWh: aReg.phantomYearKWh, phantomYearCost: aReg.phantomYearCost, baseKW: aReg.baseKW }), [aView, aReg])
  const v = f.nf(1).format(a.perDay)

  return (
    <main className="mx-auto max-w-[1240px] px-[max(4vw,14px)] pb-4">
      {err && <p role="alert" className="mt-3 rounded-xl bg-cons-soft px-4 py-3 text-sm">{err}</p>}
      {info && <p role="status" className="mt-3 rounded-xl bg-card px-4 py-3 text-sm ring-1 ring-line">{info}</p>}
      <section className="mt-8">
        <p className="text-sm text-muted num">{f.dLong(a.from)} {t.rangeSep} {t.locale === 'pt-PT' ? f.dLong(a.to).toLowerCase() : f.dLong(a.to)} · {a.nDays} {t.days}</p>
        <h1 className="mt-1 max-w-[24ch] text-[clamp(30px,4.4vw,48px)] font-semibold leading-[1.05] tracking-tight [text-wrap:balance]">
          {ds.hasInjection ? t.titleGrid(v) : t.titlePlain(v)}{ds.hasInjection && a.inj > a.cons ? t.titleSun : ''}.
        </h1>
        <p className="mt-3 max-w-[70ch] text-[17px] text-muted">{(() => { const b = bill(a, prices).total; const n = b - a.revenue + saleTax(a.revenue, a.nDays, prices.irs).tax; return <>{t.projection(tariffName(t, prices.tariff), f.eur(b / a.nDays * 30.44), f.eur(b / a.nDays * 365))}{ds.hasInjection && prices.venda > 0 && t.projNet(f.eur(n / a.nDays * 30.44), f.eur(n / a.nDays * 365))}</> })()}</p>
        {ds.fileName === SAMPLE && <p className="mt-2 text-sm text-muted">{t.sampleNote}</p>}
      </section>

      <div className="mt-6 flex flex-wrap items-center gap-3">
        <Segmented label={t.period} value={range} onChange={setRange} options={[{ value: 'tudo', label: t.all }, { value: '90', label: t.d90 }, { value: '30', label: t.d30 }, { value: '7', label: t.d7 }]} />
        <span className="flex items-center gap-2 text-sm text-muted">{t.tariffLabel}
          <Segmented label={t.tariffLabel} value={prices.tariff} onChange={(x) => setPrices({ ...prices, tariff: x })} options={[{ value: 'simples', label: t.tSimples }, { value: 'bi', label: t.tBi }, { value: 'tri', label: t.tTri }]} />
        </span>
        {ds.fileName === SAMPLE && <span className="flex items-center gap-2 text-sm text-muted">{t.panelsLabel}
          <Segmented label={t.panelsLabel} value={ds.hasInjection ? 'sim' : 'nao'} onChange={(x) => onSample(x === 'sim')} options={[{ value: 'sim', label: t.withPanels }, { value: 'nao', label: t.noPanels }]} />
        </span>}
        {ds.hasNet && <Segmented label={t.source} value={src} onChange={setSrc} options={[{ value: 'reg', label: t.registered }, { value: 'ic', label: t.measured }]} />}
      </div>
      {ds.hasNet && <p className="mt-2 max-w-[80ch] text-sm text-muted">{src === 'reg' ? t.srcHintReg : t.srcHintIc}</p>}

      <Kpis a={a} ds={ds} />
      <Evolution pts={pts} hasInj={ds.hasInjection} tariff={prices.tariff} />
      <div className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        <Profile a={a} hasInj={ds.hasInjection} tariff={prices.tariff} />
        <Heatmap a={a} />
      </div>
      <div className="mt-5"><Tariffs a={aReg} prices={prices} setPrices={setPrices} hasInj={ds.hasInjection} /></div>
      <div className="mt-5"><Insights a={a} hasInj={ds.hasInjection} /></div>
      <TopDays a={a} />
      <EredesLink className="mt-8 text-sm" />
      <p className="mt-2 mb-3 flex items-center gap-2 text-sm text-muted"><ShieldCheck className="size-4 shrink-0" />{t.footer} {ds.estimated > 0 && t.estimated(ds.estimated)}</p>
    </main>
  )
}

function Kpi({ icon, label, value, sub, tone }: { icon: React.ReactNode; label: string; value: string; sub: string; tone?: 'cons' | 'inj' }) {
  return (
    <Card className="p-5">
      <div className="flex items-center gap-2 text-sm text-muted">
        <span className={cn('grid size-7 place-items-center rounded-lg bg-soft [&_svg]:size-4', tone === 'cons' && 'bg-cons-soft text-cons', tone === 'inj' && 'text-inj')}>{icon}</span>{label}
      </div>
      <p className="mt-3 text-[clamp(24px,2.6vw,32px)] font-semibold leading-none tracking-tight num whitespace-nowrap">{value}</p>
      <p className="mt-2 text-sm text-muted">{sub}</p>
    </Card>
  )
}

function Kpis({ a, ds }: { a: Analysis; ds: Dataset }) {
  const { t, f } = useI18n()
  return (
    <div className="mt-6 grid grid-cols-1 gap-4 min-[480px]:grid-cols-2 lg:grid-cols-4">
      <Kpi tone="cons" icon={<Plug />} label={t.kGrid} value={f.kwh(a.cons, 0)} sub={`${f.nf(1).format(a.perDay)} ${t.perDayAvg}`} />
      {ds.hasInjection
        ? <Kpi tone="inj" icon={<Sun />} label={t.kInj} value={f.kwh(a.inj, 0)} sub={`${f.nf(1).format(a.injPerDay)} ${t.perDayAvg}`} />
        : <Kpi icon={<CalendarDays />} label={t.kWeek} value={`${f.nf(1).format(a.avgWeekday)} / ${f.nf(1).format(a.avgWeekend)}`} sub={t.kWeekSub} />}
      <Kpi icon={<TrendingUp />} label={t.kPeak} value={`${f.nf(2).format(a.peakKW)} kW`} sub={t.kPeakSub(f.dShort(a.peakT), f.time(a.peakT), ds.intervalMin)} />
      <Kpi icon={<Moon />} label={t.kBase} value={`${f.nf(0).format(a.baseKW * 1000)} W`} sub={t.kBaseSub} />
    </div>
  )
}

/* ---------- charts ---------- */

function Tip({ active, payload, label, fmt }: { active?: boolean; payload?: { name: string; value: number; color: string; dataKey: string }[]; label?: number | string; fmt: (l: number | string) => string }) {
  const { f } = useI18n()
  if (!active || !payload?.length || label == null) return null
  return (
    <div className="min-w-44 rounded-xl border border-line bg-card px-3 py-2.5 text-sm shadow-lg">
      <p className="mb-1.5 font-medium">{fmt(label)}</p>
      {payload.map((p) => (
        <div key={p.dataKey} className="flex items-center justify-between gap-4">
          <span className="flex items-center gap-2 text-muted"><i className="size-2.5 rounded-sm" style={{ background: p.color }} />{p.name}</span>
          <span className="num font-medium">{f.nf(2).format(Math.abs(p.value))}</span>
        </div>
      ))}
    </div>
  )
}

function Legend({ items }: { items: { c: string; l: string }[] }) {
  return <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted">{items.map((i) => <span key={i.l} className="flex items-center gap-1.5"><i className="size-2.5 rounded-sm" style={{ background: i.c }} />{i.l}</span>)}</div>
}

const axis = { stroke: 'var(--muted)', fontSize: 12, tickLine: false, axisLine: false } as const

const PC = { vazio: 'color-mix(in oklab, var(--ink) 55%, var(--soft))', cheias: 'color-mix(in oklab, var(--cons) 50%, var(--soft))', ponta: 'var(--cons)', fora: 'var(--cons)' }
const tariffName = (t: Dict, x: Tariff) => (x === 'simples' ? t.tSimples : x === 'bi' ? t.tBi : t.tTri)
/** The period keys a tariff splits consumption into, in stacking order (bottom first). */
const periodsOf = (x: Tariff) => (x === 'bi' ? (['vazio', 'fora'] as const) : x === 'tri' ? (['vazio', 'cheias', 'ponta'] as const) : ([] as const))

function Evolution({ pts, hasInj, tariff }: { pts: ReturnType<typeof series>; hasInj: boolean; tariff: Tariff }) {
  const { t, f } = useI18n()
  const [g, setG] = useState<Gran>('dia')
  const data = useMemo(() => bucket(pts, g), [pts, g])
  const fmtX = (x: number) => (g === 'mes' ? f.mShort(x) : f.dShort(x))
  const fmtL = (x: number | string) => (g === 'mes' ? f.mName(+x) : g === 'semana' ? t.weekOf(f.dShort(+x)) : f.dLong(+x))
  return (
    <Card className="mt-5">
      <CardHeader>
        <div>
          <CardTitle>{t.evo[g]}</CardTitle>
          <CardDescription>{hasInj ? t.evoDescInj : t.evoDesc}</CardDescription>
        </div>
        <Segmented label={t.groupBy} value={g} onChange={setG} options={[{ value: 'dia', label: t.day }, { value: 'semana', label: t.week }, { value: 'mes', label: t.month }]} />
      </CardHeader>
      <CardContent>
        <Legend items={[
          ...(tariff === 'simples' ? [{ c: 'var(--cons)', l: t.lGrid }] : periodsOf(tariff).map((k) => ({ c: PC[k], l: k === 'fora' ? t.fora : t[k] }))),
          ...(hasInj ? [{ c: 'var(--inj)', l: t.lInj }] : []),
        ]} />
        <div className="mt-3 h-[300px] sm:h-[340px]">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} stackOffset="sign" barCategoryGap={data.length > 60 ? 1 : '18%'} margin={{ left: -12, right: 4, top: 6 }}>
              <CartesianGrid vertical={false} stroke="var(--line)" />
              <XAxis dataKey="t" tickFormatter={fmtX} {...axis} minTickGap={24} />
              <YAxis {...axis} tickFormatter={(x) => f.nf(0).format(Math.abs(x))} width={48} />
              <ReferenceLine y={0} stroke="var(--muted)" />
              <Tooltip cursor={{ fill: 'var(--soft)' }} content={<Tip fmt={fmtL} />} />
              {tariff === 'simples'
                ? <Bar dataKey="cons" name={t.sConsKwh} stackId="a" fill="var(--cons)" radius={[4, 4, 0, 0]} />
                : periodsOf(tariff).map((k, i, arr) => <Bar key={k} dataKey={k} name={`${k === 'fora' ? t.fora : t[k]} (kWh)`} stackId="a" fill={PC[k]} radius={i === arr.length - 1 ? [4, 4, 0, 0] : 0} />)}
              {hasInj && <Bar dataKey="inj" name={t.sInjKwh} stackId="a" fill="var(--inj)" radius={[4, 4, 0, 0]} />}
            </BarChart>
          </ResponsiveContainer>
        </div>
      </CardContent>
    </Card>
  )
}

function Profile({ a, hasInj, tariff }: { a: Analysis; hasInj: boolean; tariff: Tariff }) {
  const { t, f } = useI18n()
  const [k, setK] = useState<'all' | 'uteis' | 'fds'>('all')
  const data = a.profile.map((p) => ({ hr: p.hr, c: p[`${k}C` as const], i: p[`${k}I` as const] }))
  // hours whose middle falls in ponta, on the last day of the data (season-aware)
  const ref = new Date(a.to); ref.setHours(0, 0, 0, 0)
  const peakHrs = Array.from({ length: 24 }, (_, h) => h).filter((h) => period(ref.getTime() + h * 3600000 + 1800000) === 'ponta')
  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle>{t.typical}</CardTitle>
          <CardDescription>{t.typicalDesc}</CardDescription>
        </div>
        <Tabs value={k} onValueChange={(x) => setK(x as typeof k)}>
          <TabsList><TabsTrigger value="all">{t.tAll}</TabsTrigger><TabsTrigger value="uteis">{t.tWeekdays}</TabsTrigger><TabsTrigger value="fds">{t.tWeekend}</TabsTrigger></TabsList>
        </Tabs>
      </CardHeader>
      <CardContent>
        <Legend items={[
          { c: 'var(--cons)', l: t.lGrid }, ...(hasInj ? [{ c: 'var(--inj)', l: t.lInj }] : []),
          ...(tariff !== 'simples' ? [{ c: 'color-mix(in oklab, var(--ink) 14%, var(--card))', l: t.bandOff }] : []),
          ...(tariff === 'tri' ? [{ c: 'color-mix(in oklab, var(--cons) 22%, var(--card))', l: t.bandPeak }] : []),
        ]} />
        <div className="mt-3 h-[260px]">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={data} margin={{ left: -12, right: 4, top: 6 }}>
              <defs>
                <linearGradient id="gc" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="var(--cons)" stopOpacity={0.35} /><stop offset="1" stopColor="var(--cons)" stopOpacity={0} /></linearGradient>
                <linearGradient id="gi" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="var(--inj)" stopOpacity={0.3} /><stop offset="1" stopColor="var(--inj)" stopOpacity={0} /></linearGradient>
              </defs>
              {tariff !== 'simples' && <ReferenceArea x1={0} x2={7} fill="var(--ink)" fillOpacity={0.06} ifOverflow="extendDomain" />}
              {tariff !== 'simples' && <ReferenceArea x1={22} x2={23} fill="var(--ink)" fillOpacity={0.06} />}
              {tariff === 'tri' && peakHrs.map((h) => <ReferenceArea key={h} x1={h} x2={h} fill="var(--cons)" fillOpacity={0.1} />)}
              <CartesianGrid vertical={false} stroke="var(--line)" />
              <XAxis dataKey="hr" {...axis} tickFormatter={(h) => `${h}h`} interval={2} />
              <YAxis {...axis} width={48} tickFormatter={(x) => f.nf(1).format(x)} />
              <Tooltip content={<Tip fmt={(h) => t.hourRange(+h)} />} cursor={{ stroke: 'var(--muted)', strokeDasharray: '3 3' }} />
              {hasInj && <Area type="monotone" dataKey="i" name={t.sInjKw} stroke="var(--inj)" strokeWidth={2} fill="url(#gi)" activeDot={{ r: 4, strokeWidth: 2, stroke: 'var(--card)' }} />}
              <Area type="monotone" dataKey="c" name={t.sConsKw} stroke="var(--cons)" strokeWidth={2} fill="url(#gc)" activeDot={{ r: 4, strokeWidth: 2, stroke: 'var(--card)' }} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </CardContent>
    </Card>
  )
}

function Heatmap({ a }: { a: Analysis }) {
  const { t, f } = useI18n()
  const max = Math.max(...a.heatmap.flat(), 0.001)
  const [hov, setHov] = useState<{ d: number; h: number } | null>(null)
  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle>{t.heat}</CardTitle>
          <CardDescription>{t.heatDesc}</CardDescription>
        </div>
      </CardHeader>
      <CardContent>
        <p className="mb-2 h-5 text-sm num" aria-live="polite">
          {hov ? <><b className="font-medium">{t.dow[hov.d]}, {hov.h}h</b> <span className="text-muted">· {f.nf(2).format(a.heatmap[hov.d][hov.h])} {t.heatAvg}</span></> : <span className="text-muted">{t.heatHint}</span>}
        </p>
        <div className="grid grid-cols-[30px_repeat(24,minmax(0,1fr))] gap-[2px]" onMouseLeave={() => setHov(null)}>
          {a.heatmap.map((row, d) => (
            <div key={d} className="contents">
              <span className="self-center text-xs text-muted">{t.dow[d]}</span>
              {row.map((val, h) => (
                <span key={h} onMouseEnter={() => setHov({ d, h })} onClick={() => setHov({ d, h })}
                  className={cn('aspect-square rounded-[3px] transition-transform hover:scale-125 hover:ring-2 hover:ring-ink', hov?.d === d && hov?.h === h && 'ring-2 ring-ink')}
                  style={{ background: `color-mix(in oklab, var(--cons) ${Math.round(8 + (val / max) * 92)}%, var(--soft))` }} />
              ))}
            </div>
          ))}
          <span />
          {Array.from({ length: 24 }, (_, h) => <span key={h} className="text-center text-[10px] text-muted">{h % 6 === 0 ? `${h}h` : ''}</span>)}
        </div>
        <div className="mt-4 flex items-center gap-2 text-xs text-muted">
          <span>0</span><span className="h-2 flex-1 rounded-full" style={{ background: 'linear-gradient(90deg, color-mix(in oklab, var(--cons) 8%, var(--soft)), var(--cons))' }} /><span className="num">{f.nf(1).format(max)} kW</span>
        </div>
      </CardContent>
    </Card>
  )
}

/* ---------- tariffs ---------- */

function PriceInput({ id, label, value, onChange, unit = '€/kWh', step = '0.001' }: { id: string; label: string; value: number; onChange: (v: number) => void; unit?: string; step?: string }) {
  return (
    <label htmlFor={id} className="flex min-w-0 flex-col gap-1 text-sm text-muted">
      <span className="truncate">
      {label}</span>
      <span className="flex h-10 items-center gap-2 rounded-lg border border-line bg-card pl-3 pr-3.5 focus-within:ring-2 focus-within:ring-cons">
        <input id={id} type="number" inputMode="decimal" step={step} min="0" value={value} onChange={(e) => onChange(Math.max(0, +e.target.value || 0))} className="w-0 min-w-0 flex-1 bg-transparent text-base text-ink outline-none num [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none" />
        <span className="shrink-0 whitespace-nowrap text-xs">{unit}</span>
      </span>
    </label>
  )
}

function Tariffs({ a, prices, setPrices, hasInj }: { a: Analysis; prices: Prices; setPrices: (p: Prices) => void; hasInj: boolean }) {
  const { t, f } = useI18n()
  const tar = prices.tariff
  const tot = a.cons || 1
  const segs = tar === 'simples'
    ? [{ k: 'total', l: t.tSimples, d: '24h', v: a.cons, c: 'var(--cons)' }]
    : tar === 'bi'
      ? [{ k: 'vazio', l: t.vazio, d: t.vazioD, v: a.per.vazio, c: PC.vazio }, { k: 'fora', l: t.fora, d: t.foraD, v: a.per.cheias + a.per.ponta, c: PC.fora }]
      : [{ k: 'vazio', l: t.vazio, d: t.vazioD, v: a.per.vazio, c: PC.vazio }, { k: 'cheias', l: t.cheias, d: t.cheiasD, v: a.per.cheias, c: PC.cheias }, { k: 'ponta', l: t.ponta, d: t.pontaD, v: a.per.ponta, c: PC.ponta }]
  const yr = (v: number) => (v / a.nDays) * 365
  const all = (['simples', 'bi', 'tri'] as const).map((k) => ({ k, v: bill(a, prices, k).total }))
  const b = bill(a, prices)
  const best = all.reduce((x, y) => (y.v < x.v ? y : x))
  const set = (patch: Partial<Prices>) => setPrices({ ...prices, ...patch })
  const tx = saleTax(a.revenue, a.nDays, prices.irs ?? 0)
  const saleNet = a.revenue - tx.tax
  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle>{t.myTariff(tariffName(t, tar))}</CardTitle>
          <CardDescription>{t.myTariffDesc}</CardDescription>
        </div>
      </CardHeader>
      <CardContent>
        <div className="grid gap-x-10 gap-y-6 lg:grid-cols-2">
          <div>
        <div className="flex h-9 gap-[2px] overflow-hidden rounded-lg">
          {segs.map((s) => <div key={s.k} style={{ width: `${(s.v / tot) * 100}%`, background: s.c }} title={`${s.l}: ${f.kwh(s.v)}`} />)}
        </div>
        <div className={cn('mt-3 grid gap-3 text-sm', segs.length === 3 ? 'grid-cols-3' : segs.length === 2 ? 'grid-cols-2' : 'grid-cols-1')}>
          {segs.map((s) => (
            <div key={s.k}>
              <p className="flex items-center gap-1.5 font-medium"><i className="size-2.5 shrink-0 rounded-sm" style={{ background: s.c }} />{s.l}</p>
              <p className="num">{f.nf(0).format((s.v / tot) * 100)}% <span className="text-muted">· {f.kwh(s.v, 0)}</span></p>
              <p className="text-xs text-muted">{s.d}</p>
            </div>
          ))}
        </div>

        <p className="mt-5 text-sm font-medium">{t.compareTitle}</p>
        <div className="mt-2 grid gap-2">
          {all.map((o) => (
            <div key={o.k} className={cn('flex items-center justify-between gap-3 rounded-xl border px-3 py-2 text-sm', o.k === tar ? 'border-ink' : 'border-line')}>
              <span className="flex items-center gap-2">{tariffName(t, o.k)}
                {o.k === tar && <span className="rounded-full bg-ink px-2 py-0.5 text-xs font-medium text-card">{t.current}</span>}
                {o.k === best.k && <span className="whitespace-nowrap rounded-full bg-cons-soft px-2 py-0.5 text-xs font-medium text-cons">{t.cheapest}</span>}
              </span>
              <span className="num whitespace-nowrap text-right"><b className="font-semibold">{f.eur(yr(o.v))}</b> <span className="text-muted">/ {t.perYear.replace(/^por |^per /, '')}</span>{hasInj && prices.venda > 0 && <span className="block text-xs text-muted">{t.netShort} {f.eur(yr(o.v - a.revenue + tx.tax))}</span>}</span>
            </div>
          ))}
        </div>
        <p className="mt-3 text-[15px]">
          {best.k === tar ? t.bestAlready : t.cheaperBy(tariffName(t, best.k), f.eur(yr(b.total - best.v)))}
        </p>
        <details className="group mt-4 rounded-xl bg-soft">
          <summary className="flex cursor-pointer list-none items-center gap-2 rounded-xl p-4 text-sm font-medium select-none outline-none focus-visible:ring-2 focus-visible:ring-cons [&::-webkit-details-marker]:hidden">
            <ChevronRight className="size-4 text-muted transition-transform group-open:rotate-90" aria-hidden />{t.adjust}
          </summary>
          <div className="grid gap-4 px-4 pb-4">
            {(() => {
              const groups = ([
                ['simples', [['p-simples', t.price, 'simples']]],
                ['bi', [['p-fora', t.fora, 'fora'], ['p-vazio', t.vazio, 'vazio']]],
                ['tri', [['p-trip', t.ponta, 'triP'], ['p-tric', t.cheias, 'triC'], ['p-triv', t.vazio, 'triV']]],
              ] as [Tariff, [string, string, keyof Prices][]][])
              const box = ([k, fields]: [Tariff, [string, string, keyof Prices][]]) => (
                <fieldset key={k} className={cn('rounded-xl border p-3', k === tar ? 'border-ink' : 'border-line')}>
                  <legend className="flex items-center gap-2 px-1 text-sm font-medium">{tariffName(t, k)}
                    {k === tar && <span className="rounded-full bg-ink px-2 py-0.5 text-xs font-medium text-card">{t.current}</span>}
                  </legend>
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                    {fields.map(([id, label, key]) => <PriceInput key={id} id={id} label={label} value={prices[key] as number} onChange={(v) => set({ [key]: v })} />)}
                  </div>
                </fieldset>
              )
              return <>
                {box(groups.find((g) => g[0] === tar)!)}
                <details className="group/o">
                  <summary className="flex cursor-pointer list-none items-center gap-1.5 text-sm text-muted select-none outline-none hover:text-ink focus-visible:ring-2 focus-visible:ring-cons rounded [&::-webkit-details-marker]:hidden">
                    <ChevronRight className="size-3.5 transition-transform group-open/o:rotate-90" aria-hidden />{t.otherPrices}
                  </summary>
                  <div className="mt-3 grid gap-4">{groups.filter((g) => g[0] !== tar).map(box)}</div>
                </details>
              </>
            })()}
            <p className="text-xs text-muted">{t.priceNote}</p>
          </div>
        </details>
          </div>
          <div className="grid gap-5">
          <div className="rounded-xl bg-soft p-4">
            <p className="text-sm font-medium">{t.billTitle}</p>
            <p className="mt-1 text-xs text-muted">{t.billDesc}</p>
            <div className="mt-3 grid grid-cols-2 gap-3 sm:max-w-[460px]">
              <label htmlFor="p-kva" className="flex min-w-0 flex-col gap-1 text-sm text-muted">
                <span className="truncate">{t.kva}</span>
                <select id="p-kva" value={prices.kva ?? 6.9} onChange={(e) => set({ kva: +e.target.value })} className="h-10 rounded-lg border border-line bg-card px-3 text-base text-ink outline-none focus:ring-2 focus:ring-cons num">
                  {KVA.map((k) => <option key={k} value={k}>{k.toLocaleString(t.locale)} kVA</option>)}
                </select>
              </label>
              <PriceInput id="p-pot" label={t.potDia} value={prices.potDia ?? 0.33} unit={t.locale === 'pt-PT' ? '€/dia' : '€/day'} step="0.001" onChange={(v) => set({ potDia: v })} />
            </div>
            <label className="mt-3 flex items-center gap-2 text-sm text-muted"><input type="checkbox" checked={!!prices.familia} onChange={(e) => set({ familia: e.target.checked })} className="size-4 accent-[var(--cons)]" />{t.familia}</label>
            <table className="mt-4 w-full text-[13px] sm:text-sm num">
              <thead><tr className="text-xs text-muted"><th className="text-left font-normal" /><th className="pl-2 text-right font-normal">{t.thisPeriod}</th><th className="pl-2 text-right font-normal">{t.perMonth}</th><th className="pl-2 text-right font-normal">{t.perYear}</th></tr></thead>
              <tbody>
                {[
                  { l: `${t.energy} (${tariffName(t, tar)})`, v: b.energy, c: '' },
                  { l: t.power, v: b.power, c: '' },
                  { l: t.vat, v: b.vat, c: 'text-muted' },
                  { l: t.total, v: b.total, c: 'border-t border-line font-semibold text-[15px]' },
                ].map((r, k) => (
                  <tr key={k} className={r.c}>
                    <td className="py-1.5 pr-2 text-left">{r.l}</td>
                    {[r.v, (r.v / a.nDays) * 30.44, (r.v / a.nDays) * 365].map((x, i) => <td key={i} className="py-1.5 pl-2 text-right whitespace-nowrap">{f.eur(x)}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-3 text-sm text-muted">{t.vatLine(f.kwh(b.reducedKWh, 0))}</p>
            <details className="group/v mt-2">
              <summary className="flex cursor-pointer list-none items-center gap-1.5 text-sm text-muted select-none outline-none hover:text-ink focus-visible:ring-2 focus-visible:ring-cons rounded [&::-webkit-details-marker]:hidden">
                <ChevronRight className="size-3.5 transition-transform group-open/v:rotate-90" aria-hidden />{t.vatHow}
              </summary>
              <p className="mt-2 text-xs leading-relaxed text-muted">{t.vatText}</p>
            </details>
          </div>
        {hasInj && (
          <div className="rounded-xl bg-soft p-4">
            <p className="text-sm font-medium">{t.sellTitle}</p>
            <p className="mt-1 text-xs text-muted">{t.sellDesc}</p>
            <div className="mt-3 grid grid-cols-2 gap-3 sm:max-w-[460px]">
              <PriceInput id="p-venda" label={t.pSell} value={prices.venda} onChange={(v) => set({ venda: v })} />
              <PriceInput id="p-irs" label={t.pIrs} value={+((prices.irs ?? 0) * 100).toFixed(2)} unit="%" step="0.5" onChange={(v) => set({ irs: Math.min(v, 100) / 100 })} />
            </div>
            <table className="mt-4 w-full text-[13px] sm:text-sm num">
              <thead><tr className="text-xs text-muted"><th className="text-left font-normal" /><th className="pl-2 text-right font-normal">{t.thisPeriod}</th><th className="pl-2 text-right font-normal">{t.perMonth}</th><th className="pl-2 text-right font-normal">{t.perYear}</th></tr></thead>
              <tbody>
                {[
                  { l: t.saleGross, v: a.revenue, c: '' },
                  { l: t.saleTax, v: -tx.tax, c: 'text-muted' },
                  { l: t.saleNet, v: saleNet, c: 'border-t border-line font-medium' },
                  { l: '', v: NaN, c: 'h-3' },
                  { l: t.billGrid, v: b.total, c: '' },
                  { l: t.saleNet, v: -saleNet, c: 'text-muted' },
                  { l: t.result, v: b.total - saleNet, c: 'border-t border-line font-semibold text-[15px]' },
                ].map((r, k) => (
                  <tr key={k} className={r.c}>
                    <td className="py-1.5 pr-2 text-left">{r.l}</td>
                    {Number.isNaN(r.v) ? <td colSpan={3} /> : [r.v, (r.v / a.nDays) * 30.44, (r.v / a.nDays) * 365].map((x, i) => <td key={i} className="py-1.5 pl-2 text-right whitespace-nowrap">{f.eur(Math.abs(x) < 0.005 ? 0 : x)}</td>)}
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="mt-3 text-[15px]">{tx.yearSale <= 1000 ? t.taxUnder(f.eur(tx.yearSale)) : t.taxOver(f.eur(tx.yearSale), f.eur(tx.yearSale - 1000), f.eur(tx.yearTax))}</p>
            {b.total - saleNet < 0 && <p className="mt-2 text-xs text-muted">{t.netGain}</p>}
            <details className="group/x mt-3">
              <summary className="flex cursor-pointer list-none items-center gap-1.5 text-sm text-muted select-none outline-none hover:text-ink focus-visible:ring-2 focus-visible:ring-cons rounded [&::-webkit-details-marker]:hidden">
                <ChevronRight className="size-3.5 transition-transform group-open/x:rotate-90" aria-hidden />{t.taxHow}
              </summary>
              <p className="mt-2 text-xs leading-relaxed text-muted">{t.taxText}</p>
            </details>
          </div>
        )}
          </div>
        </div>
      </CardContent>
    </Card>
  )
}

/* ---------- insights ---------- */

function Insights({ a, hasInj }: { a: Analysis; hasInj: boolean }) {
  const { t, f } = useI18n()
  const avgDay = a.perDay || 1
  const wk = a.avgWeekday ? (a.avgWeekend / a.avgWeekday - 1) * 100 : 0
  const items = [
    { icon: <Moon />, t: t.iPhantom, b: t.iPhantomB(f.nf(0).format(a.baseKW * 1000), f.kwh(a.phantomYearKWh, 0), f.eur(a.phantomYearCost)) },
    { icon: <Zap />, t: t.iHour, b: t.iHourB(a.busiestHour, (a.busiestHour + 1) % 24) },
    { icon: <CalendarDays />, t: t.iWeekend, b: t.iWeekendB(f.nf(0).format(Math.abs(wk)), wk >= 0, f.nf(1).format(a.avgWeekend), f.nf(1).format(a.avgWeekday)) },
    a.top[0] && { icon: <TrendingUp />, t: t.iRecord, b: t.iRecordB(f.dLong(a.top[0].t), f.kwh(a.top[0].cons), f.nf(1).format(a.top[0].cons / avgDay)) },
    hasInj && { icon: <Sun />, t: t.iSun, b: t.iSunB(f.nf(0).format(a.sunShare * 100)) },
    { icon: <Car />, t: t.iKm, b: t.iKmB(f.nf(0).format(a.cons / 0.17)) },
  ].filter(Boolean) as { icon: React.ReactNode; t: string; b: React.ReactNode }[]
  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle>{t.insTitle}</CardTitle>
          <CardDescription>{t.insDesc}</CardDescription>
        </div>
      </CardHeader>
      <CardContent className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((it) => (
          <div key={it.t} className="flex gap-3 rounded-xl p-2 transition-colors hover:bg-soft">
            <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-cons-soft text-cons [&_svg]:size-4">{it.icon}</span>
            <div className="text-[15px] leading-snug [&_b]:font-semibold [&_b]:num">
              <p className="font-medium">{it.t}</p>
              <p className="text-muted [&_b]:text-ink">{it.b}</p>
            </div>
          </div>
        ))}
      </CardContent>
    </Card>
  )
}

function TopDays({ a }: { a: Analysis }) {
  const { t, f } = useI18n()
  const max = a.top[0]?.cons || 1
  return (
    <Card className="mt-5">
      <CardHeader>
        <div>
          <CardTitle>{t.topTitle}</CardTitle>
          <CardDescription>{t.topDesc(a.low ? t.lowFmt(f.dShort(a.low.t), f.kwh(a.low.cons)) : null)}</CardDescription>
        </div>
      </CardHeader>
      <CardContent className="grid gap-2.5">
        {a.top.map((d, k) => (
          <div key={d.t} className="grid grid-cols-[minmax(0,7rem)_minmax(0,1fr)_4.5rem] items-center gap-3 text-sm sm:grid-cols-[minmax(0,9.5rem)_minmax(0,1fr)_5.5rem]">
            <span className="truncate">{f.dRow(d.t)}</span>
            <span className="h-6 rounded-md bg-soft"><span className="block h-full rounded-md" style={{ width: `${(d.cons / max) * 100}%`, background: k === 0 ? 'var(--cons)' : 'color-mix(in oklab, var(--cons) 55%, var(--soft))' }} /></span>
            <span className="text-right num whitespace-nowrap">{f.kwh(d.cons)}</span>
          </div>
        ))}
      </CardContent>
    </Card>
  )
}
