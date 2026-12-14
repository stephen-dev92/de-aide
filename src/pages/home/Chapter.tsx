import type { ReactNode } from 'react';

type Props = {
  dataI: number;
  right?: boolean;
  id?: string;
  children: ReactNode;
};

// A full-height scroll chapter with its text card. `right` aligns the card to the right.
// `dataI` is the chapter index; progress.ts uses it to position the scroll story.
export function Chapter({ dataI, right, id, children }: Props) {
  return (
    <section id={id} className={right ? 'ch r' : 'ch'} data-i={dataI}>
      <div className="card">{children}</div>
    </section>
  );
}
