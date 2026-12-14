import { useParams } from 'react-router-dom';
import { usePose } from '../scene/usePose';
import { campaignPose } from '../scene/poses';
import { useIsPhone } from '../hooks/useMedia';

// Placeholder for stage 3. The pose shows how a campaign drives the vault:
// one slab per milestone, coloured by status.
export function Campaign() {
  const { id } = useParams();
  const phone = useIsPhone();
  usePose(campaignPose(['released', 'in_vote', 'locked'], phone, true));

  return (
    <div className="page">
      <h1 className="page-title">Campaign {id}</h1>
      <p className="page-lede">The campaign page arrives in stage 3.</p>
    </div>
  );
}
