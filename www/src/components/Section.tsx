import type { ReactNode } from 'react'
import { ErrorBoundary } from './ErrorBoundary'
import type { Section as SectionInfo } from '../lib/sections'

declare global {
  interface Window {
    /** e2e: the id of a section whose content throws as it renders (`e2e/section-errors.spec.ts`) */
    sectionFault?: string
  }
}

function Fault({ id }: { id: string }) {
  if (window.sectionFault === id) throw new Error(`sectionFault: ${id}`)
  return null
}

/** A page section (`<section id>`), whose content failing to draw leaves the rest of the page drawn, and says so in
 *  its place. */
export function Section({ section: { id, title }, children }: { section: SectionInfo, children: ReactNode }) {
  return (
    <section id={id}>
      <ErrorBoundary fallback={(error, retry) => (
        <div className="section-error" role="alert">
          <p>
            <strong>{title}</strong> couldn&rsquo;t be drawn.{' '}
            <button type="button" onClick={retry}>Try again</button>
          </p>
          <code>{error.message}</code>
        </div>
      )}>
        <Fault id={id} />
        {children}
      </ErrorBoundary>
    </section>
  )
}
