import { STEPS } from '../../lib/draft';

interface Props {
  current: number;
  onGo: (step: number) => void;
}

/** Progress through the wizard. Finished steps can be reopened; later steps wait for Next. */
export function Stepper({ current, onGo }: Props) {
  return (
    <nav aria-label="Wizard steps">
      <ol className="stepper">
        {STEPS.map((label, i) => (
          <li key={label}>
            <button
              type="button"
              className="step-btn"
              aria-current={i === current ? 'step' : undefined}
              disabled={i > current}
              onClick={() => onGo(i)}
            >
              <span className="step-n" aria-hidden="true">{i + 1}</span>
              <span>{label}</span>
              {i < current && <span className="sr-only"> (done)</span>}
            </button>
          </li>
        ))}
      </ol>
    </nav>
  );
}
