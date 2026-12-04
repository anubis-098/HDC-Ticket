import { useContext } from 'react';
import {
  ArrowUpRight,
  ArrowRight,
  Monitor,
  Headset,
  Check,
  ShieldCheck,
  Printer,
  Wifi,
  AppWindow,
  ClipboardList,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { landingCopy, PublicLanguageContext } from '@/app/public-language';

export default function LandingPage() {
  const copy = landingCopy[useContext(PublicLanguageContext)];
  return (
    <div className="landing-designed">
      <section className="landing-hero">
        <div className="landing-copy">
          <span className="landing-label">
            <span /> {copy.tagline}
          </span>
          <Button asChild size="lg" className="hero-cta">
            <Link to="/report">
              {copy.report} <ArrowUpRight size={25} aria-hidden="true" />
            </Link>
          </Button>
          <Button asChild size="lg" variant="outline" className="hero-track">
            <Link to="/track">
              {copy.track} <ClipboardList size={22} aria-hidden="true" />
            </Link>
          </Button>
          <div className="hero-benefits">
            <span>
              <Check size={16} /> {copy.noLogin}
            </span>
            <span>
              <ShieldCheck size={16} /> {copy.employees}
            </span>
          </div>
        </div>
        <div className="support-visual" aria-hidden="true">
          <div className="visual-orbit orbit-one" />
          <div className="visual-orbit orbit-two" />
          <div className="visual-dot dot-red" />
          <div className="visual-dot dot-yellow" />
          <div className="support-window">
            <div className="window-top">
              <span />
              <span />
              <span />
              <b>IT SUPPORT</b>
            </div>
            <div className="window-body">
              <div className="support-symbol">
                <Monitor size={66} strokeWidth={1.5} />
                <span>
                  <Check size={24} strokeWidth={3} />
                </span>
              </div>
              <strong>{copy.ready}</strong>
              <div className="visual-line" />
              <div className="visual-line short" />
            </div>
            <div className="window-bottom">
              <span className="avatar">
                <Headset size={21} />
              </span>
              <div>
                <b>{copy.team}</b>
                <small>{copy.teamDescription}</small>
              </div>
              <ArrowRight size={19} />
            </div>
          </div>
          <div className="floating-mini">
            <Headset size={23} />
            <span>{copy.ask}</span>
          </div>
        </div>
      </section>
      <section
        className="landing-bottom"
        aria-label={copy.guide}
      >
        <div className="quick-guide">
          <span className="guide-number">01</span>
          <span>{copy.department}</span>
          <ArrowRight size={17} />
          <span className="guide-number">02</span>
          <span>{copy.issue}</span>
          <ArrowRight size={17} />
          <span className="guide-number">03</span>
          <span>{copy.reference}</span>
        </div>
        <div className="supported-topics">
          <span>
            <Monitor size={18} /> {copy.computer}
          </span>
          <span>
            <Printer size={18} /> {copy.printer}
          </span>
          <span>
            <Wifi size={18} /> {copy.network}
          </span>
          <span>
            <AppWindow size={18} /> {copy.software}
          </span>
        </div>
      </section>
    </div>
  );
}
