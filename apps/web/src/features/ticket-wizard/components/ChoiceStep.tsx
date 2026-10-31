import {
  Check,
  Building2,
  Monitor,
  Printer,
  Wifi,
  AppWindow,
  Mail,
  CircleHelp,
} from 'lucide-react';
import type { Option } from '../types';

interface Props {
  options: Option[];
  value: string;
  onSelect: (id: string) => void;
  loading: boolean;
  error: boolean;
  onRetry: () => void;
  label: string;
}
const icons = {
  computer: Monitor,
  printer: Printer,
  network: Wifi,
  software: AppWindow,
  email: Mail,
  other: CircleHelp,
};

export function ChoiceStep({
  options,
  value,
  onSelect,
  loading,
  error,
  onRetry,
  label,
}: Props) {
  if (loading)
    return (
      <div className="choices-loading" role="status">
        <span className="loading-dot" /> กำลังโหลดข้อมูล…
      </div>
    );
  if (error)
    return (
      <div className="choice-error" role="alert">
        <p>โหลดข้อมูลไม่สำเร็จ กรุณาตรวจสอบการเชื่อมต่อ</p>
        <button type="button" onClick={onRetry}>
          ลองอีกครั้ง
        </button>
      </div>
    );
  if (!options.length)
    return (
      <div className="info-panel" role="status">
        ยังไม่มีรายการที่เปิดใช้งาน กรุณาติดต่อเจ้าหน้าที่ IT
      </div>
    );
  return (
    <div className="choice-grid" role="group" aria-label={label}>
      {options.map((option) => {
        const Icon = icons[option.key as keyof typeof icons] ?? Building2;
        return (
          <button
            type="button"
            key={option.id}
            className={`choice-card ${value === option.id ? 'is-selected' : ''}`}
            aria-pressed={value === option.id}
            onClick={() => onSelect(option.id)}
          >
            <span className="choice-icon">
              <Icon size={24} aria-hidden="true" />
            </span>
            <span>{option.name}</span>
            <span className="choice-check">
              {value === option.id && <Check size={17} aria-hidden="true" />}
            </span>
          </button>
        );
      })}
    </div>
  );
}
