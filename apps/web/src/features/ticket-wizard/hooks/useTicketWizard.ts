import { localizedCategory } from '@/lib/category-label';
import { usePublicLanguage } from '@/app/public-language';
import { useRef, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { createRequestId } from '@/lib/request-id';
import { emptyDraft, type TicketDraft } from '../types';
import { categoryPath } from '../category-tree';
import { ticketWizardSchema } from '../schemas/ticketWizard.schema';
import {
  getSites,
  getBusinessUnits,
  getDepartments,
  getCategories,
  submitTicket,
  SubmissionError,
} from '../api/ticketWizard.api';

const fieldsByStep: (keyof TicketDraft)[][] = [
  ['siteId'],
  ['businessUnitId'],
  ['departmentId'],
  ['employeeId', 'requesterName', 'requesterPhone', 'requesterEmail'],
  ['categoryId'],
  ['description'],
  [],
];

export function useTicketWizard() {
  const { t, language } = usePublicLanguage();
  const form = useForm<TicketDraft>({
    defaultValues: emptyDraft,
    shouldUnregister: false,
  });
  const draft = useWatch({ control: form.control }) as TicketDraft;
  const [step, setStep] = useState(0);
  const [furthestStep, setFurthestStep] = useState(0);
  const [direction, setDirection] = useState<'forward' | 'backward'>('forward');
  const [busy, setBusy] = useState(false);
  const [submissionPhase, setSubmissionPhase] = useState<'sending' | 'issued'>(
    'sending',
  );
  const [issuedNumber, setIssuedNumber] = useState('');
  const [uncertain, setUncertain] = useState(false);
  const [error, setError] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const submitting = useRef(false);
  const attempt = useRef<{
    key: string;
    payload: string;
    draft: TicketDraft;
    files: File[];
    categoryPath: string;
    categoryPathEn: string;
  } | null>(null);
  const navigate = useNavigate();
  const sites = useQuery({ queryKey: ['sites'], queryFn: getSites });
  const units = useQuery({
    queryKey: ['business-units', draft.siteId],
    queryFn: () => getBusinessUnits(draft.siteId),
    enabled: Boolean(draft.siteId),
  });
  const departments = useQuery({
    queryKey: ['departments', draft.businessUnitId],
    queryFn: () => getDepartments(draft.businessUnitId),
    enabled: Boolean(draft.businessUnitId),
  });
  const categories = useQuery({
    queryKey: ['categories'],
    queryFn: getCategories,
  });

  function goTo(next: number) {
    if (submitting.current || uncertain) return;
    setDirection(next < step ? 'backward' : 'forward');
    form.clearErrors();
    setError('');
    setStep(next);
    setFurthestStep((previous) => Math.max(previous, next));
  }
  function choose(
    field: 'siteId' | 'businessUnitId' | 'departmentId' | 'categoryId',
    id: string,
  ) {
    if (field === 'siteId' && id !== form.getValues('siteId')) {
      form.setValue('businessUnitId', '');
      form.setValue('departmentId', '');
    }
    if (field === 'businessUnitId' && id !== form.getValues('businessUnitId'))
      form.setValue('departmentId', '');
    if (field === 'categoryId' && id !== form.getValues('categoryId')) {
      form.setValue('approverEmail', '');
      form.setValue('approvalMethod', '');
    }
    form.setValue(field, id, { shouldDirty: true });
    form.clearErrors(field);
  }
  function validate(all = false) {
    form.clearErrors();
    const parsed = ticketWizardSchema.safeParse(form.getValues());
    if (parsed.success) return true;
    const issues = parsed.error.issues.filter(
      (issue) =>
        all || fieldsByStep[step].includes(issue.path[0] as keyof TicketDraft),
    );
    for (const issue of issues)
      form.setError(issue.path[0] as keyof TicketDraft, {
        message: issue.message,
      });
    if (issues.length) {
      const field = issues[0].path[0] as keyof TicketDraft;
      if (all) {
        const invalidStep = fieldsByStep.findIndex((fields) =>
          fields.includes(field),
        );
        if (invalidStep >= 0) {
          setDirection('backward');
          setStep(invalidStep);
        }
      } else form.setFocus(field);
    }
    return issues.length === 0;
  }
  async function next() {
    if (submitting.current) return;
    if (step < 6) {
      if (validate()) goTo(step + 1);
      return;
    }
    if (!validate(true)) return;
    submitting.current = true;
    setBusy(true);
    setSubmissionPhase('sending');
    setIssuedNumber('');
    setError('');
    let timeout: ReturnType<typeof setTimeout> | undefined;
    try {
      const data = ticketWizardSchema.parse(form.getValues());
      const payload = JSON.stringify({
        data,
        files: files.map((file) => [file.name, file.size, file.lastModified]),
      });
      if (
        !attempt.current ||
        (attempt.current.payload !== payload && !uncertain)
      )
        attempt.current = {
          key: createRequestId(),
          payload,
          draft: data,
          files: [...files],
          categoryPath: categoryPath(categories.data ?? [], data.categoryId)
            .map((item) => item.name)
            .join(' / '),
          categoryPathEn: categoryPath(categories.data ?? [], data.categoryId)
            .map((item) => localizedCategory(item, 'en'))
            .join(' / '),
        };
      const reducedMotion = window.matchMedia?.(
        '(prefers-reduced-motion: reduce)',
      ).matches;
      const [response] = await Promise.all([
        Promise.race([
          submitTicket(
            attempt.current.draft,
            attempt.current.key,
            attempt.current.files,
          ),
          new Promise<never>((_, reject) => {
            timeout = setTimeout(
              () =>
                reject(
                  new SubmissionError(
                    t('ระบบใช้เวลานานเกินไป กรุณาตรวจสอบการเชื่อมต่อแล้วลองส่งอีกครั้ง', "The request timed out. Check your connection and try again."),
                    {},
                    true,
                  ),
                ),
              attempt.current?.files.length ? 125_000 : 25_000,
            );
          }),
        ]),
        new Promise((resolve) => setTimeout(resolve, reducedMotion ? 0 : 850)),
      ]);
      const receipt = { ...response, categoryPath: attempt.current.categoryPath, categoryPathEn: attempt.current.categoryPathEn };
      try {
        sessionStorage.setItem('helpdesk-receipt', JSON.stringify(receipt));
      } catch {
        attempt.current = null;
      }
      setIssuedNumber(receipt.ticketNumber);
      setSubmissionPhase('issued');
      await new Promise((resolve) =>
        setTimeout(resolve, reducedMotion ? 0 : 750),
      );
      form.reset(emptyDraft);
      setFiles([]);
      navigate('/report/success', { replace: true, state: receipt });
    } catch (cause) {
      const failure =
        cause instanceof SubmissionError
          ? cause
          : new SubmissionError(
              t('ยังไม่ได้รับการยืนยัน กรุณาลองส่งอีกครั้ง', "Submission was not confirmed. Please try again."),
              {},
              true,
            );
      setUncertain(failure.uncertain);
      setError(failure.message);
      for (const [field, message] of Object.entries(failure.fields))
        form.setError(field as keyof TicketDraft, { message });
    } finally {
      clearTimeout(timeout);
      submitting.current = false;
      setBusy(false);
    }
  }
  const names = {
    site: sites.data?.find((v) => v.id === draft.siteId)?.name ?? '',
    businessUnit:
      units.data?.find((v) => v.id === draft.businessUnitId)?.name ?? '',
    department:
      departments.data?.find((v) => v.id === draft.departmentId)?.name ?? '',
    category: categoryPath(categories.data ?? [], draft.categoryId)
      .map((item) => localizedCategory(item, language))
      .join(' / '),
  };
  return {
    form,
    draft,
    step,
    furthestStep,
    direction,
    busy,
    submissionPhase,
    issuedNumber,
    uncertain,
    error,
    files,
    setFiles,
    sites,
    units,
    departments,
    categories,
    names,
    choose,
    goTo,
    next,
  };
}
