/** Small grouped bar chart (SVG) for the 7-day activity on the dashboard. */
export default function BarChart({ data, series }) {
  const max = Math.max(1, ...data.flatMap((d) => series.map((s) => d[s.key] || 0)))
  const ticks = max <= 4 ? Array.from({ length: max + 1 }, (_, i) => i) : [0, Math.round(max / 2), max]
  return (
    <div className="bar-chart">
      <div className="bar-legend">
        {series.map((s) => (
          <span key={s.key}><i style={{ background: s.color }} />{s.label}</span>
        ))}
      </div>
      <div className="bar-area">
        <div className="bar-grid">
          {ticks.slice().reverse().map((t) => (
            <div key={t} className="bar-gridline" style={{ bottom: `${(t / max) * 100}%` }}><span>{t}</span></div>
          ))}
        </div>
        <div className="bar-groups">
          {data.map((d) => {
            const label = new Date(d.day + 'T00:00:00').toLocaleDateString(undefined, { weekday: 'short' })
            return (
              <div key={d.day} className="bar-group">
                <div className="bars">
                  {series.map((s) => (
                    <div
                      key={s.key}
                      className="bar"
                      title={`${s.label}: ${d[s.key]} (${d.day})`}
                      style={{ height: `${((d[s.key] || 0) / max) * 100}%`, background: s.color }}
                    />
                  ))}
                </div>
                <div className="bar-label">{label}</div>
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}
