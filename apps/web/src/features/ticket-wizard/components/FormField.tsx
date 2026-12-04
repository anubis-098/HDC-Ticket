import { validationCopy } from '@/features/ticket-wizard/validation-copy';
import { usePublicLanguage } from '@/app/public-language';
import { useFormContext } from 'react-hook-form';
import { useEffect, useRef } from 'react';
import type { TicketDraft } from '../types';

interface Props {
  name: keyof TicketDraft;
  label: string;
  hint?: string;
  optional?: boolean;
  multiline?: boolean;
  maxLength: number;
  autoComplete?: string;
  type?: string;
  placeholder?: string;
}
export function FormField({
  name,
  label,
  hint,
  optional,
  multiline,
  maxLength,
  autoComplete,
  type = 'text',
  placeholder,
}: Props) {
  const { t, language } = usePublicLanguage();
  const {
    register,
    clearErrors,
    formState: { errors },
  } = useFormContext<TicketDraft>();
  const message = errors[name]?.message;
  const error = language === 'en' && message ? validationCopy[message] ?? message : message;
  const fieldRef = useRef<HTMLDivElement>(null);
  const fieldError = errors[name];
  useEffect(() => {
    if (
      !fieldError ||
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    )
      return;
    const animation = fieldRef.current?.animate?.(
      [
        { transform: 'translateX(0)' },
        { transform: 'translateX(-4px)' },
        { transform: 'translateX(4px)' },
        { transform: 'translateX(-3px)' },
        { transform: 'translateX(3px)' },
        { transform: 'translateX(0)' },
      ],
      { duration: 280, easing: 'ease-in-out' },
    );
    return () => animation?.cancel();
  }, [fieldError]);
  const props = {
    ...register(name, { onChange: () => clearErrors(name) }),
    id: name,
    maxLength,
    placeholder,
    'aria-invalid': Boolean(error),
    'aria-required': !optional,
    'aria-describedby': `${name}-hint ${error ? `${name}-error` : ''}`,
  };
  return (
    <div className="form-field" ref={fieldRef}>
      <label htmlFor={name}>
        {label} {optional && <span>{t("(ไม่จำเป็น)", "(optional)")}</span>}
      </label>
      {multiline ? (
        <textarea {...props} rows={5} />
      ) : (
        <input {...props} type={type} autoComplete={autoComplete} />
      )}
      <small id={`${name}-hint`}>{hint}</small>
      {error && (
        <p id={`${name}-error`} className="field-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
