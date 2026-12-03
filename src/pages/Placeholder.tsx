// Empty section for pages built in later phases.
export default function Placeholder({ title, phase }: { title: string; phase: number }) {
  return (
    <section className="pane app-pane" aria-label={title}>
      <div className="list-head"><h1 className="h2">{title}</h1></div>
      <div className="state app-state">
        <p className="sub">This page arrives in Phase {phase}.</p>
      </div>
    </section>
  )
}
