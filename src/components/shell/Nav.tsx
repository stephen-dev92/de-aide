import { Link, NavLink } from 'react-router-dom';
import { useWallet } from '../../state/WalletContext';
import { WalletMenu } from './WalletMenu';

type Props = { solid: boolean };

export function Nav({ solid }: Props) {
  const { session, openWallet } = useWallet();

  return (
    <nav id="nav" aria-label="Main" className={solid ? 'solid' : undefined}>
      <Link className="logo" to="/">
        <img src="/logo-mark.png" width={32} height={32} alt="" aria-hidden="true" />
        De-Aide
      </Link>

      <div className="links">
        <NavLink to="/explore" className={({ isActive }) => (isActive ? 'active' : undefined)}>Explore</NavLink>
        <NavLink to="/create" className={({ isActive }) => (isActive ? 'active' : undefined)}>Start a campaign</NavLink>
      </div>

      {session ? (
        <WalletMenu address={session.address} />
      ) : (
        <button className="btn" type="button" onClick={() => openWallet()}>
          Connect wallet
        </button>
      )}
    </nav>
  );
}
