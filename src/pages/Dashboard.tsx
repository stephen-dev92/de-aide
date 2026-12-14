import { EmptyState } from '../components/ui/States';
import { Button } from '../components/ui/Button';
import { usePose } from '../scene/usePose';
import { idlePose } from '../scene/poses';
import { useIsPhone } from '../hooks/useMedia';
import { useWallet } from '../state/WalletContext';

// The dashboard needs a wallet. Without one, it shows the connect prompt, which opens the wallet modal.
export function Dashboard() {
  const phone = useIsPhone();
  usePose(idlePose(phone));
  const { session, openWallet, restoring } = useWallet();

  if (restoring) {
    return <div className="page" />;
  }

  if (!session) {
    return (
      <div className="page">
        <EmptyState
          title="Connect a wallet"
          body="Your pledges, votes and campaigns are tied to your wallet address."
          action={<Button variant="primary" onClick={() => openWallet()}>Connect wallet</Button>}
        />
      </div>
    );
  }

  return (
    <div className="page">
      <h1 className="page-title">Dashboard</h1>
      <p className="page-lede">Pledges, campaigns and activity arrive in stage 5.</p>
    </div>
  );
}
