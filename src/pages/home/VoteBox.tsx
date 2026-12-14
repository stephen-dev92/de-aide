import { useState } from 'react';

type Choice = 'yes' | 'no';

// Sample vote card on the landing page. The bars animate when the card scrolls into view (the `on` class).
export function VoteBox() {
  const [picked, setPicked] = useState<Choice | null>(null);

  const label = (v: Choice) => (picked === v ? `Voted ${v} ✓` : `Vote ${v}`);

  return (
    <div className="vote rv d3" id="votebox">
      <div className="row">
        <span>Release 10,000 USDC?</span>
        <span>closes in 2 days</span>
      </div>
      <div className="row"><span>Yes</span><span>64%</span></div>
      <div className="track"><i className="y" style={{ background: 'var(--or)' }} /></div>
      <div className="row"><span>No</span><span>12%</span></div>
      <div className="track"><i className="n" style={{ background: '#F3EFE9' }} /></div>
      <div className="btns">
        {(['yes', 'no'] as const).map((v) => (
          <button
            key={v}
            type="button"
            className={picked === v ? 'btn picked' : 'btn'}
            onClick={() => setPicked(v)}
          >
            {label(v)}
          </button>
        ))}
      </div>
    </div>
  );
}
