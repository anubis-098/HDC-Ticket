import type { PublicLanguage } from '@/app/public-language';
import type { Receipt } from './types';

// Code 39 wide/narrow patterns (standard values verified against ZXing Code39Reader).
// Only the characters used in CJL references are accepted.
const patterns: Record<string, number> = {
  '0': 0x034,
  '1': 0x121,
  '2': 0x061,
  '3': 0x160,
  '4': 0x031,
  '5': 0x130,
  '6': 0x070,
  '7': 0x025,
  '8': 0x124,
  '9': 0x064,
  C: 0x148,
  J: 0x01c,
  L: 0x043,
  '-': 0x085,
  '*': 0x094,
};

export function referenceBars(reference: string) {
  if (!/^CJL-\d+$/.test(reference)) throw new Error('Invalid ticket reference');
  let x = 12; // Quiet zones on both sides.
  const bars: { x: number; width: number }[] = [];
  for (const character of `*${reference}*`) {
    for (let bit = 8; bit >= 0; bit--) {
      const width = patterns[character] & (1 << bit) ? 3 : 1;
      if (bit % 2 === 0) bars.push({ x, width });
      x += width;
    }
    x += 1;
  }
  return { bars, width: x + 11 };
}

function categoryLines(receipt: Receipt) {
  if (typeof receipt.categoryPath !== 'string') return [];
  const words = receipt.categoryPath.trim().split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = '';
  for (const word of words) {
    for (const chunk of word.match(/.{1,48}/gu) ?? []) {
      if (line && line.length + chunk.length + 1 > 48) {
        lines.push(line);
        line = '';
      }
      line += (line ? ' ' : '') + chunk;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function escapeXml(value: string) {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
}

export function receiptSvg(receipt: Receipt, language: PublicLanguage = 'th') {
  const { bars, width } = referenceBars(receipt.ticketNumber);
  const lines = categoryLines(language === 'en' && typeof receipt.categoryPathEn === 'string'
    ? { ...receipt, categoryPath: receipt.categoryPathEn }
    : receipt);
  const extraHeight = lines.length ? 60 + lines.length * 38 : 0;
  const height = 680 + extraHeight;
  const date = new Date(receipt.createdAt).toLocaleString('en-GB', {
    timeZone: 'Asia/Bangkok',
    dateStyle: 'medium',
    timeStyle: 'short',
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="${height}" viewBox="0 0 1200 ${height}">
    <defs><linearGradient id="orange" x2="1" y2="1"><stop stop-color="#ffb64d"/><stop offset="1" stop-color="#f58220"/></linearGradient></defs>
    <rect width="1200" height="${height}" rx="36" fill="url(#orange)"/>
    <g fill="#382514" font-family="Tahoma, Arial, sans-serif">
      <text x="64" y="88" font-size="36" font-weight="700">CJ Logistics</text>
      <text x="1136" y="84" text-anchor="end" font-size="22" letter-spacing="3">IT HELPDESK</text>
      <path d="M64 122H1136" stroke="#784015" stroke-opacity=".3"/>
      <text x="600" y="190" text-anchor="middle" font-size="22" letter-spacing="5">YOUR SERVICE TICKET</text>
      <text x="600" y="285" text-anchor="middle" font-size="${receipt.ticketNumber.length > 12 ? 66 : 86}" font-weight="700" letter-spacing="4">${receipt.ticketNumber}</text>
      <text x="600" y="338" text-anchor="middle" font-size="24">${date} (ICT)</text>
      <text x="600" y="392" text-anchor="middle" font-size="20" letter-spacing="3">RECEIVED · WAITING FOR IT</text>
      ${lines.length ? `<text x="600" y="449" text-anchor="middle" font-size="22" font-weight="700">${language === 'en' ? 'Issue category' : 'ประเภทปัญหา'}</text>${lines.map((line, index) => `<text x="600" y="${491 + index * 38}" text-anchor="middle" font-size="30">${escapeXml(line)}</text>`).join('')}` : ''}
      <path d="M28 ${445 + extraHeight}H1172" stroke="#784015" stroke-opacity=".45" stroke-width="2" stroke-dasharray="10 9"/>
      <rect x="135" y="${480 + extraHeight}" width="930" height="125" rx="10" fill="#fff"/>
      <g transform="translate(150 ${495 + extraHeight}) scale(${900 / width} 1)" fill="#171717">
        ${bars.map((bar) => `<rect x="${bar.x}" width="${bar.width}" height="95"/>`).join('')}
      </g>
      <text x="600" y="${643 + extraHeight}" text-anchor="middle" font-size="18" letter-spacing="3">KEEP THIS TICKET FOR YOUR FOLLOW-UP</text>
    </g>
    <circle cy="${445 + extraHeight}" r="24" fill="white"/><circle cx="1200" cy="${445 + extraHeight}" r="24" fill="white"/>
  </svg>`;
}

export function receiptImageUrl(receipt: Receipt, language: PublicLanguage = 'th') {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(receiptSvg(receipt, language))}`;
}

export async function receiptPng(receipt: Receipt, language: PublicLanguage = 'th'): Promise<Blob> {
  const image = new Image();
  image.src = receiptImageUrl(receipt, language);
  await image.decode();
  const canvas = document.createElement('canvas');
  canvas.width = 1200;
  canvas.height = image.naturalHeight;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Cannot create image');
  context.drawImage(image, 0, 0);
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) =>
        blob ? resolve(blob) : reject(new Error('Cannot export image')),
      'image/png',
    ),
  );
}
