import PropTypes from 'prop-types';
import { LogoMark } from '../components/Logo';

// Shared frame for the log-in and sign-up pages: a centred card under the site header.
const AuthCard = ({ title, intro, children, footer }) => (
  <div className="page flex justify-center">
    <div className="w-full max-w-md">
      <div className="card p-6 sm:p-8 reveal-in">
        <div className="mb-6 flex items-center gap-3">
          <LogoMark size={40} />
          <h1 className="text-h1">{title}</h1>
        </div>
        {intro && <p className="text-muted mb-6">{intro}</p>}
        {children}
      </div>
      {footer && <p className="mt-5 text-center">{footer}</p>}
    </div>
  </div>
);

AuthCard.propTypes = {
  title: PropTypes.string.isRequired,
  intro: PropTypes.string,
  children: PropTypes.node,
  footer: PropTypes.node,
};

export default AuthCard;
