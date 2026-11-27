import { Link } from "react-router-dom";
import RegForm from "../components/RegForm";
import { APP_LOGO_SRC, APP_NAME } from "../constants/app";
import "../styles/auth.css";

const Reg = ({ initialMode = "login" }) => (
  <main className="chatme-auth-page">
    <section className="chatme-auth-story" aria-labelledby="chatme-auth-headline">
      <Link className="chatme-auth-brand" to="/login" aria-label={`${APP_NAME} home`}>
        <img className="chatme-auth-brand__mark" src={APP_LOGO_SRC} alt="" />
        <span>{APP_NAME}</span>
      </Link>
      <div className="chatme-auth-story__copy">
        <p className="chatme-auth-eyebrow">A calmer way to stay close</p>
        <h1 id="chatme-auth-headline">Good conversations make every day better.</h1>
        <p className="chatme-auth-story__description">
          Keep up with your people, share a moment, and pick up right where you left off.
        </p>
        <div className="chatme-auth-preview" aria-label="ChatMe conversation preview">
          <div className="chatme-auth-preview__header">
            <span className="chatme-auth-preview__avatar" aria-hidden="true">M</span>
            <span><strong>Maya Chen</strong><small>Online now</small></span>
            <span className="chatme-auth-preview__status" aria-hidden="true" />
          </div>
          <p className="chatme-auth-preview__message">Made it home. Thanks for today!</p>
          <div className="chatme-auth-preview__reply">
            <span>That was lovely. Let’s do it again soon.</span>
            <small>9:42 PM</small>
          </div>
        </div>
        <ul className="chatme-auth-points">
          <li>Private one-to-one conversations</li>
          <li>Groups for the people who matter</li>
        </ul>
      </div>
      <p className="chatme-auth-story__footer">Simple, thoughtful messaging. Made for your everyday.</p>
    </section>
    <section className="chatme-auth-panel" aria-label="Account access">
      <RegForm initialMode={initialMode} />
    </section>
  </main>
);

export default Reg;
