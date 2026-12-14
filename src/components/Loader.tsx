type Props = { pct: number; text: string; done: boolean };

export function Loader({ pct, text, done }: Props) {
  return (
    <div id="load" className={done ? 'done' : undefined}>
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
