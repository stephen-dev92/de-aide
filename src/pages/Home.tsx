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
          Every contribution lands in the campaign's smart contract. The creator can see it. Money leaves the vault
          only when a milestone's rule is met.
        </p>
        <div className="stat rv d3">
          <div><b>0%</b><span>platform custody</span></div>
          <div><b>USDC</b><span>stable, no price swings</span></div>
        </div>
      </Chapter>

      <Chapter dataI={2}>
        <p className="kick rv">Milestones</p>
        <h2 className="rv d1">Split into milestones <em>before</em> a cent moves.</h2>
        <p className="rv d2">
          Creators break the goal into milestones up front. Each slab of the vault is one milestone. The first is paid
          when the goal is met. Each later one stays locked until backers approve proof of the one before.
        </p>
        <div className="milestone-sample rv d3">
          <div><b>Buy panels and batteries</b><span>7,500 USDC · paid at goal</span></div>
          <div className="on"><b>Install the first 20 kits</b><span>10,000 USDC</span></div>
          <div><b>Last 20 kits and report</b><span>7,500 USDC</span></div>
        </div>
      </Chapter>

      <Chapter dataI={3} right id="vote">
        <p className="kick rv">The vote</p>
        <h2 className="rv d1">Backers decide <em>when</em> the next milestone opens.</h2>
        <p className="rv d2">
          The creator posts proof of how the milestone before was spent. Backers vote on it, weighted by what they gave, and no one backer counts for more than 20% of the goal.
          Sample campaign shown.
        </p>
        <VoteBox />
      </Chapter>

      <Chapter dataI={4}>
        <p className="kick rv">Release or refund</p>
        <h2 className="rv d1">Yes unlocks the next milestone. <em>No sends the rest home.</em></h2>
        <p className="rv d2">
          A passed vote unlocks one milestone and pays the creator. A failed vote, or 30 days with no release request, opens refunds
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
