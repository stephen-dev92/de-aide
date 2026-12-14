import { Link } from 'react-router-dom';
import { usePose } from '../scene/usePose';
import { idlePose } from '../scene/poses';
import { useIsPhone } from '../hooks/useMedia';

export function NotFound() {
  const phone = useIsPhone();
  usePose(idlePose(phone));

  return (
    <div className="page">
      <p className="kick">Error 404</p>
      <h1 className="page-title">This page is still in escrow.</h1>
      <p className="page-lede">We could not find what you were looking for.</p>
      <div className="cta">
        <Link className="btn or" to="/">Back to home</Link>
        <Link className="btn" to="/explore">Explore campaigns</Link>
      </div>
    </div>
  );
}
