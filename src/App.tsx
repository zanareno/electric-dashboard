import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Bar, BarChart, CartesianGrid, ReferenceLine, Tooltip, XAxis, YAxis, ResponsiveContainer, Area, AreaChart } from 'recharts'
import { Upload, FileSpreadsheet, Sparkles, Sun, Zap, Moon, Gauge, Plug, RotateCcw, ShieldCheck, TrendingUp, Car, CalendarDays } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Segmented } from '@/components/ui/toggle-group'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { parseFile, type Dataset } from '@/lib/parse'
import { analyse, bucket, series, DEFAULT_PRICES, DAY, type Gran, type Prices, type Source, type Analysis } from '@/lib/analysis'
import { sampleDataset } from '@/lib/sample'
import { cn } from '@/lib/utils'

const nf = (d = 0) => new Intl.NumberFormat('pt-PT', { minimumFractionDigits: d, maximumFractionDigits: d })
const kwh = (v: number, d = v < 10 ? 1 : 0) => `${nf(d).format(v)} kWh`
const eur = (v: number) => new Intl.NumberFormat('pt-PT', { style: 'currency', currency: 'EUR' }).format(v)
const dShort = (t: number) => new Date(t).toLocaleDateString('pt-PT', { day: 'numeric', month: 'short' })
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
const dLong = (t: number) => cap(new Date(t).toLocaleDateString('pt-PT', { weekday: 'long', day: 'numeric', month: 'long' }))
const mName = (t: number) => new Date(t).toLocaleDateString('pt-PT', { month: 'long', year: 'numeric' })
const DOW = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom']
const STORE = 'consumos-eredes:v1'

type Range = 'tudo' | '90' | '30' | '7'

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
  const saved = useMemo(load, [])
  const [ds, setDs] = useState<Dataset | null>(saved?.ds ?? null)
  const [prices, setPrices] = useState<Prices>(saved?.prices ?? DEFAULT_PRICES)
  const [err, setErr] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [drag, setDrag] = useState(false)
  const input = useRef<HTMLInputElement>(null)

  const onFile = useCallback(async (f?: File | null) => {
    if (!f) return
    setBusy(true); setErr(null)
    try { const d = await parseFile(f); setDs(d); save(d, prices); window.scrollTo({ top: 0 }) }
    catch (e) { setErr(e instanceof Error ? e.message : 'Não consegui ler o ficheiro.') }
    finally { setBusy(false) }
  }, [prices])

  useEffect(() => { if (ds && ds.fileName !== 'dados-de-exemplo.xlsx') save(ds, prices) }, [prices]) // eslint-disable-line

  return (
    <div
      className="min-h-dvh"
      onDragOver={(e) => { e.preventDefault(); setDrag(true) }}
      onDragLeave={(e) => { if (e.currentTarget === e.target) setDrag(false) }}
      onDrop={(e) => { e.preventDefault(); setDrag(false); onFile(e.dataTransfer.files[0]) }}
    >
      <input ref={input} type="file" accept=".xlsx,.xls,.csv" className="sr-only" onChange={(e) => { onFile(e.target.files?.[0]); e.target.value = '' }} />
      {drag && (
        <div className="pointer-events-none fixed inset-3 z-50 grid place-items-center rounded-3xl border-2 border-dashed border-cons bg-cons-soft/80 backdrop-blur-sm">
          <p className="text-2xl font-semibold">Larga aqui o Excel da E-Redes</p>
        </div>
      )}
      {ds ? (
        <Dashboard ds={ds} prices={prices} setPrices={setPrices} onPick={() => input.current?.click()} onReset={() => { setDs(null); try { localStorage.removeItem(STORE) } catch { /* */ } }} busy={busy} err={err} />
      ) : (
        <Empty onPick={() => input.current?.click()} onSample={() => setDs(sampleDataset())} busy={busy} err={err} />
      )}
    </div>
  )
}

/* ---------------- Empty state ---------------- */

function Dial() {
  const ticks = Array.from({ length: 41 }, (_, k) => {
    const a = Math.PI * (1 - k / 40); const long = k % 5 === 0
    const r1 = 128, r2 = long ? 108 : 118
    return <line key={k} x1={160 + r1 * Math.cos(a)} y1={170 - r1 * Math.sin(a)} x2={160 + r2 * Math.cos(a)} y2={170 - r2 * Math.sin(a)} stroke="currentColor" strokeWidth={long ? 2.5 : 1.2} strokeLinecap="round" opacity={long ? 0.9 : 0.45} />
  })
  return (
    <svg viewBox="0 0 320 220" className="h-auto w-full max-w-[460px]" role="img" aria-label="Mostrador de um contador de eletricidade">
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
      <g className="needle">
        <path d="M160 170 L156 166 L160 62 L164 166Z" fill="var(--cons)" />
      </g>
      <circle cx="160" cy="170" r="11" fill="var(--ink)" />
      <circle cx="160" cy="170" r="4" fill="var(--cons)" />
    </svg>
  )
}

function Empty({ onPick, onSample, busy, err }: { onPick: () => void; onSample: () => void; busy: boolean; err: string | null }) {
  return (
    <main className="mx-auto grid max-w-[1180px] gap-10 px-[max(5vw,16px)] py-[clamp(28px,6vw,80px)] lg:grid-cols-[1.05fr_1fr] lg:items-center">
      <div className="order-2 lg:order-1">
        <p className="mb-4 inline-flex items-center gap-2 rounded-full bg-card px-3 py-1 text-sm text-muted ring-1 ring-line"><Zap className="size-4 text-cons" />Leituras de 15 em 15 minutos</p>
        <h1 className="text-[clamp(34px,5vw,52px)] font-semibold leading-[1.05] tracking-tight [text-wrap:balance]">Quanta luz gastas, afinal?</h1>
        <p className="mt-4 max-w-[52ch] text-[17px] text-muted">Importa o Excel que descarregas do Balcão Digital da E-Redes e vê, num minuto, quando consomes, quanto injetas na rede e qual a tarifa que te sai mais barata.</p>
        <button onClick={onPick} disabled={busy}
          className="group mt-8 flex w-full cursor-pointer flex-col items-center gap-3 rounded-2xl border-2 border-dashed border-line bg-card px-6 py-9 text-center transition hover:border-cons hover:bg-cons-soft/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cons">
          <span className="grid size-12 place-items-center rounded-xl bg-ink text-card transition group-hover:bg-cons"><Upload className="size-5" /></span>
          <span className="text-lg font-semibold">{busy ? 'A ler o ficheiro…' : 'Escolhe ou arrasta o ficheiro .xlsx'}</span>
          <span className="text-sm text-muted">Balcão Digital › Consumos › Exportar leituras (Excel)</span>
        </button>
        {err && <p role="alert" className="mt-3 rounded-xl bg-cons-soft px-4 py-3 text-sm">{err}</p>}
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <Button variant="outline" onClick={onSample}><Sparkles />Experimentar com dados de exemplo</Button>
          <span className="inline-flex items-center gap-1.5 text-sm text-muted"><ShieldCheck className="size-4" />O ficheiro é lido só no teu navegador.</span>
        </div>
      </div>
      <div className="order-1 grid place-items-center lg:order-2"><Dial /></div>
    </main>
  )
}

/* ---------------- Dashboard ---------------- */

function Dashboard({ ds, prices, setPrices, onPick, onReset, busy, err }: { ds: Dataset; prices: Prices; setPrices: (p: Prices) => void; onPick: () => void; onReset: () => void; busy: boolean; err: string | null }) {
  const [range, setRange] = useState<Range>('tudo')
  const [src, setSrc] = useState<Source>('reg')
  const all = useMemo(() => series(ds.readings, src), [ds, src])
  const pts = useMemo(() => {
    if (range === 'tudo' || !all.length) return all
    const end = all[all.length - 1].t; const from = end - +range * DAY
    return all.filter((p) => p.t > from)
  }, [all, range])
  const a = useMemo(() => analyse(pts, ds.intervalMin, prices), [pts, ds.intervalMin, prices])
  const sample = ds.fileName === 'dados-de-exemplo.xlsx'

  return (
    <main className="mx-auto max-w-[1240px] px-[max(4vw,14px)] pb-16 pt-6">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 text-sm text-muted">
          <span className="grid size-8 place-items-center rounded-lg bg-ink text-card"><Gauge className="size-4" /></span>
          <span className="font-medium text-ink">Os meus consumos</span>
          <span className="hidden sm:inline">·</span>
          <span className="hidden truncate sm:inline">{sample ? 'Dados de exemplo' : <>CPE {ds.cpe ?? '—'}</>}</span>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={onPick} disabled={busy}><FileSpreadsheet />{busy ? 'A ler…' : 'Importar outro'}</Button>
          <Button variant="ghost" size="sm" onClick={onReset} aria-label="Fechar dados"><RotateCcw /></Button>
        </div>
      </header>
      {err && <p role="alert" className="mt-3 rounded-xl bg-cons-soft px-4 py-3 text-sm">{err}</p>}

      <section className="mt-8">
        <p className="text-sm text-muted num">{dLong(a.from)} a {dLong(a.to).toLowerCase()} · {a.nDays} dias</p>
        <h1 className="mt-1 max-w-[24ch] text-[clamp(30px,4.4vw,48px)] font-semibold leading-[1.05] tracking-tight [text-wrap:balance]">
          {ds.hasInjection ? 'Tiras' : 'Gastas'} <span className="num">{nf(1).format(a.perDay)}</span> kWh por dia{ds.hasInjection ? ' da rede' : ''}{ds.hasInjection && a.inj > a.cons ? ' e o sol devolve mais do que isso' : ''}.
        </h1>
        {sample && <p className="mt-2 text-sm text-muted">Dados de exemplo gerados para mostrar a app. Importa o teu ficheiro para veres os teus.</p>}
      </section>

      <div className="mt-6 flex flex-wrap items-center gap-3">
        <Segmented label="Período" value={range} onChange={setRange} options={[{ value: 'tudo', label: 'Tudo' }, { value: '90', label: '90 dias' }, { value: '30', label: '30 dias' }, { value: '7', label: '7 dias' }]} />
        {ds.hasNet && (
          <Segmented label="Fonte" value={src} onChange={setSrc} options={[{ value: 'reg', label: 'Registado' }, { value: 'ic', label: 'Medido na instalação' }]} />
        )}
      </div>

      <Kpis a={a} ds={ds} />
      <Evolution pts={pts} hasInj={ds.hasInjection} />

      <div className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
        <Profile a={a} hasInj={ds.hasInjection} />
        <Heatmap a={a} />
      </div>
      <div className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <Tariffs a={a} prices={prices} setPrices={setPrices} hasInj={ds.hasInjection} />
        <Insights a={a} hasInj={ds.hasInjection} />
      </div>
      <TopDays a={a} />
      <p className="mt-10 flex items-center gap-2 text-sm text-muted"><ShieldCheck className="size-4 shrink-0" />Tudo é calculado no teu navegador; o ficheiro não sai do teu computador. {ds.estimated > 0 && `${ds.estimated} leituras estão marcadas como estimadas.`}</p>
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
  return (
    <div className="mt-6 grid grid-cols-1 gap-4 min-[480px]:grid-cols-2 lg:grid-cols-4">
      <Kpi tone="cons" icon={<Plug />} label="Consumo da rede" value={kwh(a.cons, 0)} sub={`${nf(1).format(a.perDay)} kWh por dia, em média`} />
      {ds.hasInjection
        ? <Kpi tone="inj" icon={<Sun />} label="Injetado na rede" value={kwh(a.inj, 0)} sub={`${nf(1).format(a.injPerDay)} kWh por dia, em média`} />
        : <Kpi icon={<CalendarDays />} label="Semana vs. fim de semana" value={`${nf(1).format(a.avgWeekday)} / ${nf(1).format(a.avgWeekend)}`} sub="kWh por dia útil / por dia de fim de semana" />}
      <Kpi icon={<TrendingUp />} label="Pico de potência" value={`${nf(2).format(a.peakKW)} kW`} sub={`${dShort(a.peakT)}, às ${new Date(a.peakT).toLocaleTimeString('pt-PT', { hour: '2-digit', minute: '2-digit' })} (média de ${ds.intervalMin} min)`} />
      <Kpi icon={<Moon />} label="Consumo de base" value={`${nf(0).format(a.baseKW * 1000)} W`} sub="o que fica sempre ligado, mesmo de madrugada" />
    </div>
  )
}

/* ---------- charts ---------- */

function Tip({ active, payload, label, fmt }: { active?: boolean; payload?: { name: string; value: number; color: string; dataKey: string }[]; label?: number | string; fmt: (l: number | string) => string }) {
  if (!active || !payload?.length || label == null) return null
  return (
    <div className="min-w-44 rounded-xl border border-line bg-card px-3 py-2.5 text-sm shadow-lg">
      <p className="mb-1.5 font-medium">{fmt(label)}</p>
      {payload.map((p) => (
        <div key={p.dataKey} className="flex items-center justify-between gap-4">
          <span className="flex items-center gap-2 text-muted"><i className="size-2.5 rounded-sm" style={{ background: p.color }} />{p.name}</span>
          <span className="num font-medium">{nf(2).format(Math.abs(p.value))}</span>
        </div>
      ))}
    </div>
  )
}

function Legend({ items }: { items: { c: string; l: string }[] }) {
  return <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-muted">{items.map((i) => <span key={i.l} className="flex items-center gap-1.5"><i className="size-2.5 rounded-sm" style={{ background: i.c }} />{i.l}</span>)}</div>
}

const axis = { stroke: 'var(--muted)', fontSize: 12, tickLine: false, axisLine: false } as const

function Evolution({ pts, hasInj }: { pts: ReturnType<typeof series>; hasInj: boolean }) {
  const [g, setG] = useState<Gran>('dia')
  const data = useMemo(() => bucket(pts, g), [pts, g])
  const fmtX = (t: number) => (g === 'mes' ? new Date(t).toLocaleDateString('pt-PT', { month: 'short' }) : dShort(t))
  const fmtL = (t: number | string) => (g === 'mes' ? mName(+t) : g === 'semana' ? `Semana de ${dShort(+t)}` : dLong(+t))
  return (
    <Card className="mt-5">
      <CardHeader>
        <div>
          <CardTitle>Evolução {g === 'dia' ? 'diária' : g === 'semana' ? 'semanal' : 'mensal'}</CardTitle>
          <CardDescription>{hasInj ? 'Para cima, o que vem da rede; para baixo, o que injetas. Em kWh.' : 'Energia consumida da rede, em kWh.'}</CardDescription>
        </div>
        <Segmented label="Agrupar por" value={g} onChange={setG} options={[{ value: 'dia', label: 'Dia' }, { value: 'semana', label: 'Semana' }, { value: 'mes', label: 'Mês' }]} />
      </CardHeader>
      <CardContent>
        {hasInj && <Legend items={[{ c: 'var(--cons)', l: 'Consumo da rede' }, { c: 'var(--inj)', l: 'Injeção na rede' }]} />}
        <div className="mt-3 h-[300px] sm:h-[340px]">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} stackOffset="sign" barCategoryGap={data.length > 60 ? 1 : '18%'} margin={{ left: -12, right: 4, top: 6 }}>
              <CartesianGrid vertical={false} stroke="var(--line)" />
              <XAxis dataKey="t" tickFormatter={fmtX} {...axis} minTickGap={24} />
              <YAxis {...axis} tickFormatter={(v) => nf(0).format(Math.abs(v))} width={48} />
              <ReferenceLine y={0} stroke="var(--muted)" />
              <Tooltip cursor={{ fill: 'var(--soft)' }} content={<Tip fmt={fmtL} />} />
              <Bar dataKey="cons" name="Consumo (kWh)" stackId="a" fill="var(--cons)" radius={[4, 4, 0, 0]} />
              {hasInj && <Bar dataKey="inj" name="Injeção (kWh)" stackId="a" fill="var(--inj)" radius={[4, 4, 0, 0]} />}
            </BarChart>
          </ResponsiveContainer>
        </div>
      </CardContent>
    </Card>
  )
}

function Profile({ a, hasInj }: { a: Analysis; hasInj: boolean }) {
  const [k, setK] = useState<'all' | 'uteis' | 'fds'>('all')
  const data = a.profile.map((p) => ({ hr: p.hr, c: p[`${k}C` as const], i: p[`${k}I` as const] }))
  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle>Um dia típico</CardTitle>
          <CardDescription>Potência média a cada hora, em kW.</CardDescription>
        </div>
        <Tabs value={k} onValueChange={(v) => setK(v as typeof k)}>
          <TabsList><TabsTrigger value="all">Todos</TabsTrigger><TabsTrigger value="uteis">Dias úteis</TabsTrigger><TabsTrigger value="fds">Fim de semana</TabsTrigger></TabsList>
        </Tabs>
      </CardHeader>
      <CardContent>
        {hasInj && <Legend items={[{ c: 'var(--cons)', l: 'Consumo da rede' }, { c: 'var(--inj)', l: 'Injeção na rede' }]} />}
        <div className="mt-3 h-[260px]">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={data} margin={{ left: -12, right: 4, top: 6 }}>
              <defs>
                <linearGradient id="gc" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="var(--cons)" stopOpacity={0.35} /><stop offset="1" stopColor="var(--cons)" stopOpacity={0} /></linearGradient>
                <linearGradient id="gi" x1="0" x2="0" y1="0" y2="1"><stop offset="0" stopColor="var(--inj)" stopOpacity={0.3} /><stop offset="1" stopColor="var(--inj)" stopOpacity={0} /></linearGradient>
              </defs>
              <CartesianGrid vertical={false} stroke="var(--line)" />
              <XAxis dataKey="hr" {...axis} tickFormatter={(h) => `${h}h`} interval={2} />
              <YAxis {...axis} width={48} tickFormatter={(v) => nf(1).format(v)} />
              <Tooltip content={<Tip fmt={(h) => `${h}h00 – ${h}h59`} />} cursor={{ stroke: 'var(--muted)', strokeDasharray: '3 3' }} />
              {hasInj && <Area type="monotone" dataKey="i" name="Injeção (kW)" stroke="var(--inj)" strokeWidth={2} fill="url(#gi)" activeDot={{ r: 4, strokeWidth: 2, stroke: 'var(--card)' }} />}
              <Area type="monotone" dataKey="c" name="Consumo (kW)" stroke="var(--cons)" strokeWidth={2} fill="url(#gc)" activeDot={{ r: 4, strokeWidth: 2, stroke: 'var(--card)' }} />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </CardContent>
    </Card>
  )
}

function Heatmap({ a }: { a: Analysis }) {
  const max = Math.max(...a.heatmap.flat(), 0.001)
  const [hov, setHov] = useState<{ d: number; h: number } | null>(null)
  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle>Quando a casa acorda</CardTitle>
          <CardDescription>Potência média por dia da semana e hora. Mais escuro, mais consumo.</CardDescription>
        </div>
      </CardHeader>
      <CardContent>
        <p className="mb-2 h-5 text-sm num" aria-live="polite">
          {hov ? <><b className="font-medium">{DOW[hov.d]}, {hov.h}h</b> <span className="text-muted">· {nf(2).format(a.heatmap[hov.d][hov.h])} kW em média</span></> : <span className="text-muted">Passa o rato por cima de uma célula.</span>}
        </p>
        <div className="grid grid-cols-[30px_repeat(24,minmax(0,1fr))] gap-[2px]" onMouseLeave={() => setHov(null)}>
          {a.heatmap.map((row, d) => (
            <div key={d} className="contents">
              <span className="self-center text-xs text-muted">{DOW[d]}</span>
              {row.map((v, h) => {
                const x = v / max
                return <span key={h} onMouseEnter={() => setHov({ d, h })} onClick={() => setHov({ d, h })}
                  className={cn('aspect-square rounded-[3px] transition-transform hover:scale-125 hover:ring-2 hover:ring-ink', hov?.d === d && hov?.h === h && 'ring-2 ring-ink')}
                  style={{ background: `color-mix(in oklab, var(--cons) ${Math.round(8 + x * 92)}%, var(--soft))` }} />
              })}
            </div>
          ))}
          <span />
          {Array.from({ length: 24 }, (_, h) => <span key={h} className="text-center text-[10px] text-muted">{h % 6 === 0 ? `${h}h` : ''}</span>)}
        </div>
        <div className="mt-4 flex items-center gap-2 text-xs text-muted">
          <span>0</span><span className="h-2 flex-1 rounded-full" style={{ background: 'linear-gradient(90deg, color-mix(in oklab, var(--cons) 8%, var(--soft)), var(--cons))' }} /><span className="num">{nf(1).format(max)} kW</span>
        </div>
      </CardContent>
    </Card>
  )
}

/* ---------- tariffs ---------- */

function PriceInput({ label, value, onChange }: { label: string; value: number; onChange: (v: number) => void }) {
  const id = `p-${label.replace(/\W/g, '')}`
  return (
    <label htmlFor={id} className="flex flex-col gap-1 text-sm text-muted">
      {label}
      <span className="flex h-11 items-center rounded-xl border border-line bg-card px-3 focus-within:ring-2 focus-within:ring-cons">
        <input id={id} type="number" inputMode="decimal" step="0.001" min="0" value={value} onChange={(e) => onChange(Math.max(0, +e.target.value || 0))} className="w-full bg-transparent text-base text-ink outline-none num" />
        <span className="whitespace-nowrap text-xs">€/kWh</span>
      </span>
    </label>
  )
}

function Tariffs({ a, prices, setPrices, hasInj }: { a: Analysis; prices: Prices; setPrices: (p: Prices) => void; hasInj: boolean }) {
  const tot = a.cons || 1
  const segs = [
    { k: 'vazio', l: 'Vazio', d: '22h–8h', v: a.per.vazio, c: 'var(--ink)' },
    { k: 'cheias', l: 'Cheias', d: 'resto do dia', v: a.per.cheias, c: 'color-mix(in oklab, var(--cons) 55%, var(--soft))' },
    { k: 'ponta', l: 'Ponta', d: 'manhã e fim de tarde', v: a.per.ponta, c: 'var(--cons)' },
  ]
  const best = a.costBi < a.costSimples ? 'bi' : 'simples'
  const diff = Math.abs(a.costSimples - a.costBi)
  const perYear = diff / a.nDays * 365
  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle>Simples ou bi-horário?</CardTitle>
          <CardDescription>Como o teu consumo se reparte pelos períodos do ciclo diário.</CardDescription>
        </div>
      </CardHeader>
      <CardContent>
        <div className="flex h-9 gap-[2px] overflow-hidden rounded-lg">
          {segs.map((s) => <div key={s.k} style={{ width: `${(s.v / tot) * 100}%`, background: s.c }} title={`${s.l}: ${kwh(s.v)}`} />)}
        </div>
        <div className="mt-3 grid grid-cols-3 gap-3 text-sm">
          {segs.map((s) => (
            <div key={s.k}>
              <p className="flex items-center gap-1.5 font-medium"><i className="size-2.5 rounded-sm" style={{ background: s.c }} />{s.l}</p>
              <p className="num">{nf(0).format((s.v / tot) * 100)}% <span className="text-muted">· {kwh(s.v, 0)}</span></p>
              <p className="text-xs text-muted">{s.d}</p>
            </div>
          ))}
        </div>

        <div className="mt-6 grid gap-3 sm:grid-cols-2">
          {[{ k: 'simples', l: 'Tarifa simples', v: a.costSimples }, { k: 'bi', l: 'Bi-horário', v: a.costBi }].map((o) => (
            <div key={o.k} className={cn('rounded-xl border p-4', best === o.k ? 'border-ink bg-soft' : 'border-line')}>
              <p className="flex items-center justify-between text-sm text-muted">{o.l}{best === o.k && <span className="rounded-full bg-ink px-2 py-0.5 text-xs font-medium text-card">Mais barato</span>}</p>
              <p className="mt-1 text-2xl font-semibold num">{eur(o.v)}</p>
              <p className="text-xs text-muted">só energia, neste período</p>
            </div>
          ))}
        </div>
        <p className="mt-3 text-[15px]">
          Com estes preços, o <b className="font-semibold">{best === 'bi' ? 'bi-horário' : 'simples'}</b> poupa-te <b className="font-semibold num">{eur(diff)}</b> em {a.nDays} dias, cerca de <span className="num">{eur(perYear)}</span> por ano.
          {hasInj && <> A energia injetada valeria <span className="num">{eur(a.revenue)}</span>.</>}
        </p>
        <details className="mt-4 rounded-xl bg-soft p-4">
          <summary className="cursor-pointer text-sm font-medium">Ajustar preços ao teu contrato</summary>
          <div className="mt-3 grid grid-cols-2 gap-3">
            <PriceInput label="Simples" value={prices.simples} onChange={(v) => setPrices({ ...prices, simples: v })} />
            <PriceInput label="Bi-horário fora do vazio" value={prices.fora} onChange={(v) => setPrices({ ...prices, fora: v })} />
            <PriceInput label="Bi-horário vazio" value={prices.vazio} onChange={(v) => setPrices({ ...prices, vazio: v })} />
            {hasInj && <PriceInput label="Venda à rede" value={prices.venda} onChange={(v) => setPrices({ ...prices, venda: v })} />}
          </div>
          <p className="mt-3 text-xs text-muted">Valores de exemplo, sem IVA, taxas nem termo de potência. Põe os da tua fatura para uma comparação justa. Ponta segue o ciclo diário (inverno 9h–10h30 e 18h–20h30; verão 10h30–13h e 19h30–21h).</p>
        </details>
      </CardContent>
    </Card>
  )
}

/* ---------- insights ---------- */

function Insights({ a, hasInj }: { a: Analysis; hasInj: boolean }) {
  const avgDay = a.perDay || 1
  const wk = a.avgWeekday ? (a.avgWeekend / a.avgWeekday - 1) * 100 : 0
  const items = [
    { icon: <Moon />, t: 'Consumo fantasma', b: <>Há sempre cerca de <b>{nf(0).format(a.baseKW * 1000)} W</b> ligados (frigorífico, router, standby). Num ano são <b>{kwh(a.phantomYearKWh, 0)}</b>, perto de <b>{eur(a.phantomYearKWh * 0.165)}</b>.</> },
    { icon: <Zap />, t: 'Hora mais gulosa', b: <>Em média, o consumo é mais alto entre as <b>{a.busiestHour}h e as {(a.busiestHour + 1) % 24}h</b>.</> },
    { icon: <CalendarDays />, t: 'Fim de semana', b: <>Aos sábados e domingos gastas <b>{nf(0).format(Math.abs(wk))}% {wk >= 0 ? 'mais' : 'menos'}</b> do que num dia útil ({nf(1).format(a.avgWeekend)} vs. {nf(1).format(a.avgWeekday)} kWh).</> },
    a.top[0] && { icon: <TrendingUp />, t: 'Dia recorde', b: <><b>{dLong(a.top[0].t)}</b>: {kwh(a.top[0].cons)}, {nf(1).format(a.top[0].cons / avgDay)}× a tua média.</> },
    hasInj && { icon: <Sun />, t: 'Sol a mais', b: <><b>{nf(0).format(a.sunShare * 100)}%</b> do que injetas sai entre as 11h e as 17h. Pôr máquinas a lavar a essa hora aproveita energia que hoje dás à rede.</> },
    { icon: <Car />, t: 'Em quilómetros', b: <>A energia que tiraste da rede dava para uns <b>{nf(0).format(a.cons / 0.17)} km</b> num carro elétrico.</> },
  ].filter(Boolean) as { icon: React.ReactNode; t: string; b: React.ReactNode }[]
  return (
    <Card>
      <CardHeader>
        <div>
          <CardTitle>O que os teus dados dizem</CardTitle>
          <CardDescription>Curiosidades calculadas a partir das leituras.</CardDescription>
        </div>
      </CardHeader>
      <CardContent className="grid gap-3">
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
  const max = a.top[0]?.cons || 1
  return (
    <Card className="mt-5">
      <CardHeader>
        <div>
          <CardTitle>Os dias que mais pesaram</CardTitle>
          <CardDescription>Os cinco dias com mais consumo da rede no período escolhido{a.low ? <>; o mais leve foi {dShort(a.low.t)}, com {kwh(a.low.cons)}</> : null}.</CardDescription>
        </div>
      </CardHeader>
      <CardContent className="grid gap-2.5">
        {a.top.map((d, k) => (
          <div key={d.t} className="grid grid-cols-[minmax(0,7rem)_minmax(0,1fr)_4.5rem] sm:grid-cols-[minmax(0,9.5rem)_minmax(0,1fr)_5.5rem] items-center gap-3 text-sm">
            <span className="truncate capitalize">{new Date(d.t).toLocaleDateString('pt-PT', { weekday: 'short', day: 'numeric', month: 'short' })}</span>
            <span className="h-6 rounded-md bg-soft"><span className="block h-full rounded-md" style={{ width: `${(d.cons / max) * 100}%`, background: k === 0 ? 'var(--cons)' : 'color-mix(in oklab, var(--cons) 55%, var(--soft))' }} /></span>
            <span className="text-right num whitespace-nowrap">{kwh(d.cons)}</span>
          </div>
        ))}
      </CardContent>
    </Card>
  )
}
