import { validationCopy } from '@/features/ticket-wizard/validation-copy';
import { usePublicLanguage } from '@/app/public-language';
import { useEffect, useRef, useState } from 'react';
import { FormProvider } from 'react-hook-form';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  LockKeyhole,
  LoaderCircle,
  RotateCcw,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { useTicketWizard } from '@/features/ticket-wizard/hooks/useTicketWizard';
import { SiteStep } from '@/features/ticket-wizard/components/SiteStep';
import { BusinessUnitStep } from '@/features/ticket-wizard/components/BusinessUnitStep';
import { DepartmentStep } from '@/features/ticket-wizard/components/DepartmentStep';
import { ContactStep } from '@/features/ticket-wizard/components/ContactStep';
import { CategoryStep } from '@/features/ticket-wizard/components/CategoryStep';
import { ProblemStep } from '@/features/ticket-wizard/components/ProblemStep';
import { ReviewStep } from '@/features/ticket-wizard/components/ReviewStep';



export default function TicketWizardPage() {
  const { t, language } = usePublicLanguage();
  const displayValidation = (message?: string) => language === 'en' && message ? validationCopy[message] ?? message : message;
  const steps = [
    {
      label: t('พื้นที่', "Site"),
      title: t('คุณทำงานอยู่ที่ไหน?', "Where do you work?"),
      description: t('เลือกพื้นที่ปฏิบัติงานของคุณ', "Select your work site."),
    },
    {
      label: t('หน่วยงาน', "Business unit"),
      title: t('คุณอยู่หน่วยงานไหน?', "Which business unit are you in?"),
      description: t('เลือกหน่วยงานที่คุณสังกัด', "Select your business unit."),
    },
    {
      label: t('แผนก', "Department"),
      title: t('เลือกแผนกของคุณ', "Select your department"),
      description: t('เพื่อให้ทีม IT เข้าช่วยเหลือได้ตรงจุด', "This helps IT reach the right team."),
    },
    {
      label: t('ผู้ติดต่อ', "Contact"),
      title: t('ให้เจ้าหน้าที่ติดต่อใคร?', "Who should IT contact?"),
      description: t('กรอกข้อมูลที่ติดต่อได้สะดวก ไม่จำเป็นต้องมีอีเมล', "Provide your preferred contact details. Email is optional."),
    },
    {
      label: t('หัวข้อปัญหา', "Issue category"),
      title: t('เลือกหัวข้อปัญหาที่พบ', "Select the issue category"),
      description: t('เลือกหัวข้อและหัวข้อย่อยต่อไปจนถึงรายการที่ตรงกับปัญหาของคุณ', "Follow the categories and subcategories until you find your issue."),
    },
    {
      label: t('รายละเอียด', "Details"),
      title: t('แจ้งรายละเอียดปัญหาให้เราทราบ', "Tell us what happened"),
      description: t('ตรวจสอบหัวข้อที่เลือก แล้วอธิบายอาการที่พบได้เลยครับ', "Check your selected category and describe the problem."),
    },
    {
      label: t('ตรวจสอบ', "Review"),
      title: t('ตรวจสอบก่อนส่งเรื่อง', "Review your ticket"),
      description: t('ตรวจข้อมูลให้เรียบร้อย แล้วส่งให้ทีม IT ดูแลต่อ', "Check your details before sending the ticket to IT."),
    },
  ];
  const wizard = useTicketWizard();
  const { form, draft, step, busy, uncertain, names } = wizard;
  const heading = useRef<HTMLHeadingElement>(null);
  const nextButton = useRef<HTMLButtonElement>(null);
  const [categoryResetKey, setCategoryResetKey] = useState(0);
  useEffect(() => {
    heading.current?.focus();
  }, [step]);
  useEffect(() => {
    function advanceWithSpace(event: KeyboardEvent) {
      if ((event.code !== 'Space' && event.key !== ' ') || event.repeat || event.ctrlKey || event.altKey || event.metaKey || step >= 6 || busy || uncertain) return;
      const target = event.target;
      if (target instanceof Element) {
        const activeChoice = target.closest('.choice-card.is-selected');
        const interactive = target.closest('input, textarea, select, button, a, [contenteditable="true"], [role="button"], [role="option"], [role="radio"], [role="checkbox"], [role="textbox"]');
        if (interactive && !activeChoice) return;
      }
      const button = nextButton.current;
      if (!button || button.disabled) return;
      event.preventDefault();
      button.click();
    }
    window.addEventListener('keydown', advanceWithSpace);
    return () => window.removeEventListener('keydown', advanceWithSpace);
  }, [step, busy, uncertain]);
  const choices = [
    { query: wizard.sites, field: 'siteId' as const, Component: SiteStep },
    {
      query: wizard.units,
      field: 'businessUnitId' as const,
      Component: BusinessUnitStep,
    },
    {
      query: wizard.departments,
      field: 'departmentId' as const,
      Component: DepartmentStep,
    },
    null,
    null,
  ];
  const choice = choices[step];
  const selected =
    step === 4
      ? Boolean(draft.categoryId) &&
        wizard.categories.data?.some(
          (item) =>
            item.id === draft.categoryId &&
            !wizard.categories.data?.some(
              (child) => child.parentId === item.id,
            ),
        )
      : choice
        ? Boolean(draft[choice.field]) &&
          choice.query.data?.some((v) => v.id === draft[choice.field])
        : true;
  return (
    <div className="wizard-layout">
      {busy && (
        <div
          className={`ticket-dispatch ${wizard.submissionPhase}`}
          role="status"
          aria-live="polite"
        >
          <div className="dispatch-scene" aria-hidden="true">
            <div className="dispatch-paper">
              <strong>CJ Logistics</strong>
              <span>IT SERVICE REQUEST</span>
              <i />
              <i />
              <i />
              <i />
            </div>
            <div className="dispatch-box">
              <span>IT HELPDESK</span>
            </div>
            <div className="dispatch-ticket">
              <span>REQUEST RECEIVED</span>
              <strong>{wizard.issuedNumber}</strong>
            </div>
          </div>
          <p>
            {wizard.submissionPhase === 'issued'
              ? t('รับเรื่องแล้ว กำลังออกตั๋วของคุณ', "Ticket received. Preparing your reference number…")
              : t('กำลังส่งเรื่องให้ทีม IT…', "Sending your ticket to IT…")}
          </p>
        </div>
      )}
      <aside className="wizard-sidebar">
        <Link to="/" className="wizard-home">
          <ArrowLeft size={17} /> {t("กลับหน้าหลัก", "Back to home")}
        </Link>
        <span className="eyebrow">IT HELPDESK</span>
        <h2>
          {t("แจ้งปัญหา", "Report an issue")}
          <br />
          <span>{t("ทีละขั้น ง่าย ๆ", "Step by step")}</span>
        </h2>
        <ol>
          {steps.map((item, index) => (
            <li
              key={item.label}
              className={
                index === step
                  ? 'current'
                  : index <= wizard.furthestStep
                    ? 'completed'
                    : ''
              }
              aria-current={index === step ? 'step' : undefined}
            >
              <button
                type="button"
                disabled={
                  index > wizard.furthestStep ||
                  index === step ||
                  busy ||
                  uncertain
                }
                onClick={() => wizard.goTo(index)}
                aria-label={t(`กลับไปขั้นตอนที่ ${index + 1}: ${item.label}`, `Go back to step ${index + 1}: ${item.label}`)}
              >
                <span>
                  {index !== step && index <= wizard.furthestStep ? (
                    <Check size={15} />
                  ) : (
                    index + 1
                  )}
                </span>
                {item.label}
              </button>
            </li>
          ))}
        </ol>
        <p>
          <LockKeyhole size={15} /> {t("ข้อมูลของคุณใช้เพื่อการติดต่อช่วยเหลือโดยทีม IT", "IT uses your information to contact you and provide support.")}
        </p>
      </aside>
      <section className="wizard-card">
        <div className="wizard-topline">
          <span>{t("แจ้งปัญหาใหม่", "Report a new issue")}</span>
          <span aria-live="polite">
            {t("ขั้นตอน", "Step")} {step + 1} {t("จาก", "of")} {steps.length}
          </span>
        </div>
        <div
          className="step-progress"
          role="progressbar"
          aria-label={t("ความคืบหน้าการแจ้งปัญหา", "Ticket submission progress")}
          aria-valuenow={wizard.furthestStep + 1}
          aria-valuemin={1}
          aria-valuemax={steps.length}
        >
          {steps.map((item, index) => (
            <span
              key={item.label}
              className={index <= wizard.furthestStep ? 'filled' : ''}
            />
          ))}
        </div>
        <FormProvider {...form}>
          <form
            noValidate
            onSubmit={(event) => {
              event.preventDefault();
              void wizard.next();
            }}
          >
            <div key={step} className={`wizard-step step-${wizard.direction}`}>
              <div className="step-heading">
                <span className="step-kicker">
                  0{step + 1} / {steps[step].label}
                </span>
                <div className={step === 6 ? 'review-heading-row' : 'wizard-heading-row'}>
                  <h1 ref={heading} tabIndex={-1}>
                    {steps[step].title}
                  </h1>
                  {step < 6 && <span className="wizard-shortcut-hint" aria-label={t("กดปุ่ม Space Bar ไปด้านหน้า", "Press the space bar to continue")}><span>{t("กดปุ่ม", "Press")}</span><kbd>Space Bar</kbd><span>{t("ไปด้านหน้า", "to continue")}</span></span>}
                  {step === 6 && (
                    <Button type="submit" disabled={busy}>
                      {busy ? (
                        <>
                          <LoaderCircle className="spin" size={19} />{' '}
                          {t("กำลังส่งเรื่อง…", "Submitting…")}
                        </>
                      ) : (
                        <>
                          {t("ส่งเรื่องแจ้งปัญหา", "Submit ticket")} <ArrowRight size={18} />
                        </>
                      )}
                    </Button>
                  )}
                </div>
                <p>{steps[step].description}</p>
                {step > 0 && step < 3 && (
                  <div className="selection-trail">
                    {[names.site, step > 1 && names.businessUnit]
                      .filter(Boolean)
                      .join(' / ')}
                  </div>
                )}
              </div>
              <fieldset disabled={busy || uncertain} className="wizard-fields">
                {choice && (
                  <choice.Component
                    options={choice.query.data ?? []}
                    value={draft[choice.field]}
                    onSelect={(id) => wizard.choose(choice.field, id)}
                    loading={choice.query.isPending}
                    error={choice.query.isError}
                    onRetry={() => {
                      void choice.query.refetch();
                    }}
                  />
                )}
                {choice && form.formState.errors[choice.field] && (
                  <p role="alert" className="field-error">
                    {displayValidation(form.formState.errors[choice.field]?.message)}
                  </p>
                )}
                {step === 4 && (
                  <CategoryStep
                    key={categoryResetKey}
                    options={wizard.categories.data ?? []}
                    value={draft.categoryId}
                    onSelect={(id) => wizard.choose('categoryId', id)}
                    loading={wizard.categories.isPending}
                    error={wizard.categories.isError}
                    onRetry={() => {
                      void wizard.categories.refetch();
                    }}
                  />
                )}
                {step === 4 && form.formState.errors.categoryId && (
                  <p role="alert" className="field-error">
                    {displayValidation(form.formState.errors.categoryId.message)}
                  </p>
                )}
                {step === 3 && <ContactStep />}
                {step === 5 && (
                  <ProblemStep
                    categoryPath={names.category}
                    files={wizard.files}
                    onFilesChange={wizard.setFiles}
                  />
                )}
                {step === 6 && (
                  <ReviewStep
                    draft={draft}
                    names={names}
                    files={wizard.files}
                    onEdit={wizard.goTo}
                  />
                )}
              </fieldset>
            </div>
            <div className="honeypot" aria-hidden="true">
              <label htmlFor="website">Website</label>
              <input
                id="website"
                {...form.register('website')}
                autoComplete="off"
                tabIndex={-1}
              />
            </div>
            {wizard.error && (
              <p className="submission-error" role="alert">
                {wizard.error}
              </p>
            )}
            <div className="wizard-actions">
              <Button
                type="button"
                variant="ghost"
                disabled={step === 0 || busy || uncertain}
                onClick={() => wizard.goTo(step - 1)}
              >
                <ArrowLeft size={18} /> {t("ย้อนกลับ", "Back")}
              </Button>
              <div className="wizard-action-next">
                {step === 4 && (
                  <Button
                    type="button"
                    variant="outline"
                    disabled={busy || uncertain || wizard.categories.isPending}
                    onClick={() => {
                      wizard.choose('categoryId', '');
                      setCategoryResetKey((key) => key + 1);
                    }}
                  >
                    <RotateCcw size={17} /> Reset
                  </Button>
                )}
              {step < 6 && (
                <Button
                  ref={nextButton}
                  type="submit"
                  disabled={
                    busy ||
                    !selected ||
                    Boolean(choice?.query.isError) ||
                    Boolean(choice?.query.isPending) ||
                    (step === 4 &&
                      (wizard.categories.isPending ||
                        wizard.categories.isError))
                  }
                >
                  {busy ? (
                    <>
                      <LoaderCircle className="spin" size={19} />{' '}
                      {t("กำลังส่งเรื่อง…", "Submitting…")}
                    </>
                  ) : (
                    <>
                      {t("ถัดไป", "Next")} <ArrowRight size={18} />
                    </>
                  )}
                </Button>
              )}
              </div>
            </div>
          </form>
        </FormProvider>
      </section>
    </div>
  );
}
