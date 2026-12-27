import type { ReactNode } from 'react'

export function DataList({ headers, rows }: { headers: string[]; rows: ReactNode[][] }) {
  const style = { gridTemplateColumns: `repeat(${headers.length}, minmax(0,1fr))` }
  return (
    <div className="grid gap-3 lg:gap-0 lg:overflow-hidden lg:rounded-3xl lg:border lg:border-line lg:bg-surface">
      <div className="hidden gap-4 border-b border-line bg-soft p-4 text-sm font-semibold text-muted lg:grid" style={style}>
        {headers.map((h) => (
          <div key={h}>{h}</div>
        ))}
      </div>
      {rows.length ? (
        rows.map((row, i) => (
          <div key={i} className="rounded-2xl border border-line bg-surface p-4 lg:rounded-none lg:border-0 lg:border-b lg:last:border-b-0">
            <div
              className="grid gap-3 lg:items-center lg:gap-4 lg:[grid-template-columns:var(--cols)]"
              style={{ ['--cols' as string]: style.gridTemplateColumns }}
            >
              {row.map((cell, j) => (
                <div key={j} className="flex min-w-0 items-center justify-between gap-3 break-words text-sm lg:block">
                  <span className="text-muted lg:hidden">{headers[j]}</span>
                  <div className="min-w-0">{cell}</div>
                </div>
              ))}
            </div>
          </div>
        ))
      ) : (
        <p className="p-5 text-muted">Пока нет записей.</p>
      )}
    </div>
  )
}
