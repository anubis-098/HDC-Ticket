import { createContext, useContext } from 'react';

export type PublicLanguage = 'th' | 'en';
export const publicLanguageKey = 'helpdesk-language';
export const PublicLanguageContext = createContext<PublicLanguage>('th');

export const landingCopy = {
  th: {
    title: 'IT Helpdesk | แจ้งปัญหาคอมพิวเตอร์',
    skip: 'ข้ามไปเนื้อหาหลัก',
    home: 'CJ Logistics Help desk หน้าหลัก',
    staff: 'สำหรับเจ้าหน้าที่',
    tagline: 'ทีมไอทีที่พร้อมช่วยคุณ',
    report: 'เริ่มแจ้งปัญหา',
    track: 'ติดตามงาน',
    noLogin: 'ไม่ต้องเข้าสู่ระบบ',
    employees: 'สำหรับพนักงาน CDC / HDC',
    ready: 'พร้อมช่วยคุณแก้ปัญหา',
    team: 'ทีม IT Support',
    teamDescription: 'ดูแลทุกเรื่องไอทีของคุณ',
    ask: 'มีปัญหา แจ้งเราได้เลย',
    guide: 'ขั้นตอนและเรื่องที่แจ้งได้',
    department: 'เลือกแผนก',
    issue: 'เล่าปัญหา',
    reference: 'รับเลขอ้างอิง',
    computer: 'คอมพิวเตอร์',
    printer: 'เครื่องพิมพ์',
    network: 'อินเทอร์เน็ต',
    software: 'ระบบงาน',
  },
  en: {
    title: 'IT Helpdesk | Report an IT issue',
    skip: 'Skip to main content',
    home: 'CJ Logistics Help desk home',
    staff: 'IT staff',
    tagline: 'YOUR EVERYDAY IT SUPPORT',
    report: 'Report an issue',
    track: 'Track a ticket',
    noLogin: 'No sign-in required',
    employees: 'For CDC and HDC employees',
    ready: 'Ready to help',
    team: 'IT Support team',
    teamDescription: 'Help with everyday IT issues',
    ask: 'Need help? Let us know',
    guide: 'How to report an issue and supported topics',
    department: 'Select your department',
    issue: 'Describe the issue',
    reference: 'Get a reference number',
    computer: 'Computers',
    printer: 'Printers',
    network: 'Internet',
    software: 'Business systems',
  },
} satisfies Record<PublicLanguage, Record<string, string>>;

export function readPublicLanguage(): PublicLanguage {
  try {
    return localStorage.getItem(publicLanguageKey) === 'en' ? 'en' : 'th';
  } catch {
    return 'th';
  }
}

const pickEnglish = (_th: string, en: string) => en;
const pickThai = (th: string) => th;

export function usePublicLanguage() {
  const language = useContext(PublicLanguageContext);
  return { language, locale: language === 'en' ? 'en-GB' : 'th-TH', t: language === 'en' ? pickEnglish : pickThai };
}

export function publicText(th: string, en: string) {
  return readPublicLanguage() === 'en' ? en : th;
}
