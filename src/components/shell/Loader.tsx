type Props = { pct: number; text: string; done: boolean };

// First-load overlay. It never traps the user: Layout also hides it after a 9-second timeout.
export function Loader({ pct, text, done }: Props) {
  return (
    <div id="load" className={done ? 'done' : undefined} aria-hidden={done}>
      <div className="in">
        <b>De-Aide</b>
        <div className="bar">
          <i style={{ width: `${pct}%` }} />
        </div>
        <small>{text}</small>
      </div>
    </div>
  );
}
