import { useState } from 'react';
import {
  AppWindow,
  Check,
  ChevronRight,
  CircleHelp,
  Laptop,
  Mail,
  Wifi,
} from 'lucide-react';
import { categoryPath } from '../category-tree';
import type { CategoryOption } from '../types';

type Props = {
  options: CategoryOption[];
  value: string;
  onSelect: (id: string) => void;
  loading: boolean;
  error: boolean;
  onRetry: () => void;
};

const rootIcons = {
  hardware: Laptop,
  internet: Wifi,
  programs: AppWindow,
  mail: Mail,
  misc: CircleHelp,
};

export function CategoryStep({
  options,
  value,
  onSelect,
  loading,
  error,
  onRetry,
}: Props) {
  const [navigationParentId, setNavigationParentId] = useState<
    string | null | undefined
  >(undefined);
  const parentId =
    navigationParentId === undefined
      ? (categoryPath(options, value).at(-2)?.id ?? null)
      : navigationParentId;

  if (loading)
    return (
      <div className="choices-loading" role="status">
        <span className="loading-dot" /> กำลังโหลดหัวข้อ…
      </div>
    );
  if (error)
    return (
      <div className="choice-error" role="alert">
        <p>โหลดหัวข้อไม่สำเร็จ</p>
        <button type="button" onClick={onRetry}>
          ลองอีกครั้ง
        </button>
      </div>
    );
  if (!options.length)
    return (
      <div className="info-panel" role="status">
        ยังไม่มีหัวข้อที่เปิดใช้งาน กรุณาติดต่อทีม IT
      </div>
    );

  const visible = options.filter((option) => option.parentId === parentId);
  const trail = categoryPath(options, parentId);
  function navigate(id: string | null) {
    setNavigationParentId(id);
  }

  return (
    <div className="category-picker">
      {trail.length > 0 && (
        <nav className="category-breadcrumb" aria-label="ลำดับหัวข้อปัญหา">
          <button type="button" onClick={() => navigate(null)}>
            ทุกหัวข้อ
          </button>
          {trail.map((item) => (
            <span key={item.id}>
              <ChevronRight size={14} />
              <button type="button" onClick={() => navigate(item.id)}>
                {item.name}
              </button>
            </span>
          ))}
        </nav>
      )}
      <div className="choice-grid" role="group" aria-label="หัวข้อปัญหา">
        {visible.map((option) => {
          const hasChildren = options.some(
            (child) => child.parentId === option.id,
          );
          const Icon =
            parentId === null
              ? (rootIcons[option.key as keyof typeof rootIcons] ?? CircleHelp)
              : null;
          return (
            <button
              type="button"
              key={option.id}
              className={`choice-card category-choice ${value === option.id ? 'is-selected' : ''}`}
              aria-pressed={hasChildren ? undefined : value === option.id}
              onClick={() =>
                hasChildren ? navigate(option.id) : onSelect(option.id)
              }
            >
              {Icon && (
                <span className="choice-icon">
                  <Icon size={24} aria-hidden="true" />
                </span>
              )}
              <span>{option.name}</span>
              <span className="choice-check">
                {hasChildren ? (
                  <ChevronRight size={18} aria-hidden="true" />
                ) : value === option.id ? (
                  <Check size={17} aria-hidden="true" />
                ) : null}
              </span>
            </button>
          );
        })}
      </div>
      {!visible.length && (
        <div className="info-panel">ไม่มีหัวข้อย่อยในระดับนี้</div>
      )}
    </div>
  );
}
