import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { EmptyState, ErrorState, Skeleton } from '../components/ui/States';
import { Button } from '../components/ui/Button';
import { usePose } from '../scene/usePose';
import { idlePose } from '../scene/poses';
import { useIsPhone } from '../hooks/useMedia';
import { useWallet } from '../state/WalletContext';
import { campaigns } from '../services';
import type { Campaign, ChainEvent, Pledge } from '../types';
import { shortAddress, usdc } from '../lib/format';
import { EVENT_LABEL, shortHash } from '../lib/campaignView';
import { Pledges } from '../components/dashboard/Pledges';
import { MyCampaigns, type Requested } from '../components/dashboard/MyCampaigns';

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

  return <Signed address={session.address} />;
}

interface Data {
  all: Campaign[];
  pledges: Pledge[];
  owned: Campaign[];
  events: ChainEvent[];
}

/** Loads everything for one wallet. Mounted only when a wallet is connected. */
function Signed({ address }: { address: string }) {
  const [data, setData] = useState<Data | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [requested, setRequested] = useState<Requested>({});

  useEffect(() => {
    let live = true;
    Promise.all([campaigns.list(), campaigns.pledges(address), campaigns.owned(address), campaigns.activity(address)]).then(
      ([all, pledges, owned, events]) => { if (live) setData({ all, pledges, owned, events }); },
      () => { if (live) setFailed(true); },
    );
    return () => { live = false; };
  }, [address, attempt]);

  const byId = useMemo(() => new Map((data?.all ?? []).map((c) => [c.id, c])), [data]);

  const retry = () => {
    setFailed(false);
    setData(null);
    setAttempt((a) => a + 1);
  };

  const onRequested = (campaignId: string, index: number) =>
    setRequested((r) => ({ ...r, [campaignId]: [...(r[campaignId] ?? []), index] }));

  return (
    <div className="page dash">
      <p className="kick">Dashboard</p>
      <h1 className="page-title">Your pledges and campaigns</h1>
      <p className="page-lede">
        Connected as <span className="mono">{shortAddress(address)}</span>. Sample data for this wallet, not on chain.
      </p>

      {failed && (
        <ErrorState title="Your dashboard did not load" body="Check your connection and try again." onRetry={retry} />
      )}

      {!failed && !data && (
        <div className="dskel" aria-busy="true">
          <p className="sr-only" role="status">Loading your dashboard</p>
          <Skeleton height={20} width="30%" />
          <Skeleton height={72} />
          <Skeleton height={72} />
        </div>
      )}

      {data && (
        <>
          <section className="dsec" aria-labelledby="pledges-h">
            <h2 id="pledges-h" className="dsec-title">My pledges</h2>
            <Pledges pledges={data.pledges} byId={byId} />
          </section>

          <section className="dsec" aria-labelledby="camps-h">
            <h2 id="camps-h" className="dsec-title">My campaigns</h2>
            <MyCampaigns owned={data.owned} requested={requested} onRequested={onRequested} />
          </section>

          <section className="dsec" aria-labelledby="activity-h">
            <h2 id="activity-h" className="dsec-title">Activity</h2>
            <DashActivity events={data.events} byId={byId} />
          </section>
        </>
      )}
    </div>
  );
}

/** The wallet's own events, newest first, with the campaign each one belongs to. */
function DashActivity({ events, byId }: { events: ChainEvent[]; byId: Map<string, Campaign> }) {
  if (events.length === 0) {
    return <EmptyState title="No activity yet" body="Your contributions, votes and release requests show up here." />;
  }
  const newest = [...events].reverse();
  return (
    <ol className="alog" aria-label="Your on-chain events, newest first">
      {newest.map((e) => {
        const c = byId.get(e.campaignId);
        return (
          <li key={e.id} className="aitem">
            <div>
              <strong>{EVENT_LABEL[e.type]}</strong>
              {c && <span> · <Link to={`/c/${c.id}`} className="dlink-inline">{c.title}</Link></span>}
              {e.milestoneIndex !== undefined && <span> · milestone {e.milestoneIndex + 1}</span>}
              {e.amountUsdc !== undefined && <span> · {usdc(e.amountUsdc)}</span>}
            </div>
            <div className="ameta">
              Block {e.blockNumber.toLocaleString('en-US')} · <span className="mono">{shortHash(e.txHash)}</span>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
