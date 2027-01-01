import { memo } from 'react';

function Logo({ className = '' }) {
  return (
    <div className={['login-logo', className].filter(Boolean).join(' ')}>
      <div className="login-logo__wordmark" aria-label="SokoMw" role="img">
        <img src="/brand/logo.png" alt="SokoMW" style={{ height: 36, width: "auto", display: "block" }} />
      </div>
      <p className="login-logo__tagline">Buy. Sell. Connect.</p>
    </div>
  );
}

export default memo(Logo);
