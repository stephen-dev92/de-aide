import { usePose } from '../scene/usePose';
import { idlePose } from '../scene/poses';
import { useIsPhone } from '../hooks/useMedia';

// Placeholder for stage 2 (search, filters, campaign grid). The vault pose is final.
export function Explore() {
  const phone = useIsPhone();
  usePose(idlePose(phone));

  return (
    <div className="page">
      <h1 className="page-title">Explore campaigns</h1>
      <p className="page-lede">Campaign grid arrives in the next stage.</p>
    </div>
  );
}
