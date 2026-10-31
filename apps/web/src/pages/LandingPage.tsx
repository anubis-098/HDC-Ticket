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

export default function LandingPage() {
  return (
    <div className="landing-designed">
      <section className="landing-hero">
        <div className="landing-copy">
          <span className="landing-label">
            <span /> YOUR EVERYDAY IT SUPPORT
          </span>
          <Button asChild size="lg" className="hero-cta">
            <Link to="/report">
              เริ่มแจ้งปัญหา <ArrowUpRight size={25} aria-hidden="true" />
            </Link>
          </Button>
          <Button asChild size="lg" variant="outline" className="hero-track">
            <Link to="/track">
              ติดตามงาน <ClipboardList size={22} aria-hidden="true" />
            </Link>
          </Button>
          <div className="hero-benefits">
            <span>
              <Check size={16} /> ไม่ต้องเข้าสู่ระบบ
            </span>
            <span>
              <ShieldCheck size={16} /> สำหรับพนักงาน CDC / HDC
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
              <strong>พร้อมช่วยคุณแก้ปัญหา</strong>
              <div className="visual-line" />
              <div className="visual-line short" />
            </div>
            <div className="window-bottom">
              <span className="avatar">
                <Headset size={21} />
              </span>
              <div>
                <b>ทีม IT Support</b>
                <small>ดูแลทุกเรื่องไอทีของคุณ</small>
              </div>
              <ArrowRight size={19} />
            </div>
          </div>
          <div className="floating-mini">
            <Headset size={23} />
            <span>มีปัญหา แจ้งเราได้เลย</span>
          </div>
        </div>
      </section>
      <section
        className="landing-bottom"
        aria-label="ขั้นตอนและเรื่องที่แจ้งได้"
      >
        <div className="quick-guide">
          <span className="guide-number">01</span>
          <span>เลือกแผนก</span>
          <ArrowRight size={17} />
          <span className="guide-number">02</span>
          <span>เล่าปัญหา</span>
          <ArrowRight size={17} />
          <span className="guide-number">03</span>
          <span>รับเลขอ้างอิง</span>
        </div>
        <div className="supported-topics">
          <span>
            <Monitor size={18} /> คอมพิวเตอร์
          </span>
          <span>
            <Printer size={18} /> เครื่องพิมพ์
          </span>
          <span>
            <Wifi size={18} /> อินเทอร์เน็ต
          </span>
          <span>
            <AppWindow size={18} /> ระบบงาน
          </span>
        </div>
      </section>
    </div>
  );
}
