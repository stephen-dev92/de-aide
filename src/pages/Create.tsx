import { usePose } from '../scene/usePose';
import { createPose } from '../scene/poses';
import { useIsPhone } from '../hooks/useMedia';

// Placeholder for stage 4 (the four-step wizard). The pose shows slabs added live,
// with the milestone being edited glowing.
export function Create() {
  const phone = useIsPhone();
  usePose(createPose(['draft', 'draft'], 1, phone));

  return (
    <div className="page">
      <h1 className="page-title">Start a campaign</h1>
      <p className="page-lede">The campaign wizard arrives in stage 4.</p>
    </div>
  );
}
