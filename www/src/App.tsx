import { HotkeysProvider, LookupModal, Omnibar, SequenceModal, ShortcutsModal, SpeedDial, type SpeedDialAction } from 'use-kbd'
import { type ControlStyle, toggleControlStyle, useControlStyle } from './lib/control-style'
import { SectorIcon } from './components/control-icons'
import { PlotlyProvider } from 'pltly/react'
import 'use-kbd/styles.css'
import crossingsData from './data/crossings.json'
import vehiclesData from './data/vehicles.json'
import busPassengersData from './data/bus_passengers.json'
import hourlyData from './data/hourly.json'
import peakData from './data/peak_accumulation.json'
import appendixIiiData from './data/appendix_iii.json'
import appendixIiiDetailData from './data/appendix_iii_detail.json'
import historyData from './data/history.json'
import employmentData from './data/employment.json'
import crowdingData from './data/crowding.json'
import reverseData from './data/reverse.json'
import type { CrossingRecord } from './lib/types'
import type { HourlyRecord, PeakRecord } from './lib/hourly-types'
import type { AppendixIIIRecord } from './lib/nyc-types'
import type { AppendixIIIDetailRecord } from './lib/nyc-data'
import type { CrowdingRecord, EmploymentRecord, HistoryRecord, ReverseRecord } from './lib/history-types'
import UnifiedChart from './components/UnifiedChart'
import SectorChart from './components/SectorChart'
import HourlyChart from './components/HourlyChart'
import PeakChart from './components/PeakChart'
import ModeShareChart from './components/ModeShareChart'
import GeoSankey from './components/GeoSankey'
import NycBubbleChart from './components/NycBubbleChart'
import NycFlowMap from './components/NycFlowMap'
import HistoryChart from './components/HistoryChart'
import JobsChart from './components/JobsChart'
import CrowdingChart from './components/CrowdingChart'
import ReverseChart from './components/ReverseChart'
import { SectionSpy } from './components/SectionSpy'
import { SiteActions, SiteHeader } from './components/SiteNav'
import { PAGES, pageOf } from './lib/pages'
import { SDTooltipRenderer } from './components/Tooltip'
import './App.scss'

const crossings = crossingsData as CrossingRecord[]
const vehicles = vehiclesData as CrossingRecord[]
const buses = busPassengersData as CrossingRecord[]
const hourly = hourlyData as HourlyRecord[]
const peak = peakData as PeakRecord[]
const appendixIii = appendixIiiData as AppendixIIIRecord[]
const appendixIiiDetail = appendixIiiDetailData as AppendixIIIDetailRecord[]
const history = historyData as HistoryRecord[]
const employment = employmentData as EmploymentRecord[]
const crowding = crowdingData as CrowdingRecord[]
const reverse = reverseData as ReverseRecord[]

function GitHubIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" style={{ width: '1em', height: '1em' }}>
      <path d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.531 1.032 1.531 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z" />
    </svg>
  )
}

function ThemeIcon() {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" style={{ width: '1em', height: '1em' }}>
      <path d="M12 3a9 9 0 109 9c0-.46-.04-.92-.1-1.36a5.389 5.389 0 01-4.4 2.26 5.403 5.403 0 01-3.14-9.8c-.44-.06-.9-.1-1.36-.1z" />
    </svg>
  )
}

/** What the buttons switch to: text ("Aa"), or icons */
function ControlStyleIcon({ to }: { to: ControlStyle }) {
  return to === 'text'
    ? <span style={{ fontSize: '0.8em', fontWeight: 600, lineHeight: 1 }}>Aa</span>
    : <SectorIcon />
}

const baseActions: SpeedDialAction[] = [
  {
    key: 'github',
    label: 'GitHub',
    icon: <GitHubIcon />,
    href: 'https://github.com/hudcostreets/hudson-transit',
  },
  {
    key: 'theme',
    label: 'Cycle theme (Shift+T)',
    icon: <ThemeIcon />,
    onClick: () => {
      // Dispatch the registered keyboard action
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'T', shiftKey: true, bubbles: true }))
    },
  },
]

const page = pageOf(location.pathname)
const clean = new URLSearchParams(location.search).has('clean')

function App() {
  const style = useControlStyle()
  const to: ControlStyle = style === 'icons' ? 'text' : 'icons'
  const sdActions: SpeedDialAction[] = [
    ...baseActions,
    { key: 'controls', label: `Show button ${to} (Shift+I)`, icon: <ControlStyleIcon to={to} />, onClick: toggleControlStyle },
  ]
  return (
    <PlotlyProvider loader={() => import('plotly.js/lib/index-basic.js').then(m => m.default ?? m)} deferAutoMargin>
    <HotkeysProvider config={{ storageKey: 'hub-bound-travel' }}>
      <SiteActions page={page} />
      <SectionSpy page={page} />
      <div className="app">
        {!clean && <SiteHeader page={page} />}
        <main>
          {/* `/` shows the NJ-only headline charts; `/nyc` shows the
              all-sector views; `/history` the long-run series (Appendix I).
              The bubble + flow map are NJ-only by data construction
              (`crossings.json` is NJ sector); the NYC views draw from
              `hourly`/`vehicles`/`peak` which span all sectors. */}
          {page === 'index' && <>
            <section id="map">
              <GeoSankey data={crossings} clean={clean} />
            </section>
            <section id="chart">
              <UnifiedChart data={crossings} clean={clean} />
            </section>
          </>}
          {page === 'nyc' && <>
            <section id="nyc-bubble">
              <NycBubbleChart appendixIii={appendixIii} vehicles={vehicles} />
            </section>
            <section id="nyc-flow-map">
              <NycFlowMap
                vehicles={vehicles}
                buses={buses}
                detail={appendixIiiDetail}
                appendixIii={appendixIii}
              />
            </section>
            <section id="hourly">
              <HourlyChart data={hourly} />
            </section>
            <section id="mode-share">
              <ModeShareChart data={hourly} />
            </section>
            <section id="sectors">
              <SectorChart data={vehicles} />
            </section>
            <section id="peak">
              <PeakChart data={peak} />
            </section>
          </>}
          {page === 'history' && <>
            <section id="history">
              <HistoryChart data={history} />
            </section>
            <section id="jobs">
              <JobsChart data={employment} hourly={hourly} />
            </section>
            <section id="reverse">
              <ReverseChart data={reverse} employment={employment} />
            </section>
            <section id="crowding">
              <CrowdingChart data={crowding} />
            </section>
          </>}
        </main>
        <footer>
          <nav className="pages">
            {PAGES.map(p => p.page === page
              ? <span key={p.page} aria-current="page">{p.label}</span>
              : <a key={p.page} href={p.href}>{p.label}</a>)}
          </nav>
          <p className="subtitle">
            Travel into Manhattan&rsquo;s Central Business District (below 60th St), {page === 'history' ? '1932' : '2014'}&ndash;2024.
            From <a href="https://www.nymtc.org/hub-bound-travel">NYMTC Hub Bound Travel</a> reports
            (browse the source reports and extracted data under <a href="/files">/files</a>).
          </p>
          <p>
            <a href="https://hudcostreets.org">Hudson County Complete Streets</a>
          </p>
        </footer>
      </div>
      <Omnibar />
      <SequenceModal />
      <ShortcutsModal editable />
      <LookupModal />
      {!clean && <SpeedDial actions={sdActions} chevronMode="badge" TooltipRenderer={SDTooltipRenderer} />}
    </HotkeysProvider>
    </PlotlyProvider>
  )
}

export default App
