import { Component, type ReactNode } from 'react'

interface BoundaryProps {
  fallback: (error: Error, retry: () => void) => ReactNode
  children: ReactNode
}

/** Draws `fallback` in place of `children` when they throw while rendering. React logs what it catches (`console.error`,
 *  or `createRoot`'s `onCaughtError`). Event handlers' and async errors don't reach it. */
export class ErrorBoundary extends Component<BoundaryProps, { error: Error | null }> {
  state = { error: null as Error | null }

  static getDerivedStateFromError(e: unknown) {
    return { error: e instanceof Error ? e : new Error(String(e)) }
  }

  retry = () => this.setState({ error: null })

  render() {
    const { error } = this.state
    return error ? this.props.fallback(error, this.retry) : this.props.children
  }
}
