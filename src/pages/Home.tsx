import { Link } from 'react-router-dom';
import { usePose } from '../scene/usePose';
import { HOME } from '../scene/poses';
import { Hero } from './home/Hero';
import { Chapter } from './home/Chapter';
import { VoteBox } from './home/VoteBox';

// The landing page. The vault follows the scroll story (see scene/progress.ts), unchanged from the original.
export function Home() {
  usePose(HOME);

  return (
    <main id="top">
      <Hero />

      <Chapter dataI={1} right id="vault">
        <p className="kick rv">The vault</p>
        <h2 className="rv d1">Your pledge goes into a vault, <em>not a wallet.</em></h2>
        <p className="rv d2">
          Every contribution lands in the campaign's smart contract. The creator can see it. Nobody can spend it yet.
        </p>
        <div className="stat rv d3">
          <div><b>0%</b><span>platform custody</span></div>
          <div><b>USDC</b><span>stable, no price swings</span></div>
        </div>
      </Chapter>

      <Chapter dataI={2}>
        <p className="kick rv">Milestones</p>
        <h2 className="rv d1">Split into tranches <em>before</em> a cent moves.</h2>
        <p className="rv d2">
          Creators break the goal into milestones up front. Each slab of the vault is one tranche, locked on its own.
        </p>
        <div className="tranche rv d3">
          <div><b>Buy panels and batteries</b><span>7,500 USDC</span></div>
          <div className="on"><b>Install the first 20 kits</b><span>10,000 USDC</span></div>
          <div><b>Last 20 kits and report</b><span>7,500 USDC</span></div>
        </div>
      </Chapter>

      <Chapter dataI={3} right id="vote">
        <p className="kick rv">The vote</p>
        <h2 className="rv d1">Backers decide <em>when</em> it opens.</h2>
        <p className="rv d2">The creator posts proof. Backers vote, weighted by what they gave. Sample campaign shown.</p>
        <VoteBox />
      </Chapter>

      <Chapter dataI={4}>
        <p className="kick rv">Release or refund</p>
        <h2 className="rv d1">Yes releases a tranche. <em>No sends it home.</em></h2>
        <p className="rv d2">
          A passed vote unlocks one slab and pays the creator. A failed vote, or 30 days of silence, opens refunds
          for everything still locked.
        </p>
      </Chapter>

      <section id="start" data-i={5}>
        <h2 className="rv">Raise money people <em>actually</em> trust.</h2>
        <p className="rv d1">
          Set your milestones, connect a wallet, and launch. Backers can see every rule before they give.
        </p>
        <div className="cta rv d2">
          <Link className="btn or" to="/create">Start a campaign</Link>
          <Link className="btn" to="/explore">Explore campaigns</Link>
        </div>
        <footer>
          <span>De-Aide · built on Ethereum (Sepolia testnet)</span>
          <span>Contracts open source · verified on Etherscan</span>
        </footer>
      </section>
    </main>
  );
}
