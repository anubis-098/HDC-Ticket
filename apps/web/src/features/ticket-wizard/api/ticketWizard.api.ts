import { publicText } from '@/app/public-language';
import { apiGet } from '@/lib/api';
import type { CategoryOption, Option, Receipt, TicketDraft } from '../types';

export const getSites = () => apiGet<Option[]>('/public/sites');
export const getBusinessUnits = (siteId: string) =>
  apiGet<Option[]>(
    `/public/business-units?siteId=${encodeURIComponent(siteId)}`,
  );
export const getDepartments = (businessUnitId: string) =>
  apiGet<Option[]>(
    `/public/departments?businessUnitId=${encodeURIComponent(businessUnitId)}`,
  );
export const getCategories = () =>
  apiGet<CategoryOption[]>('/public/categories');

export class SubmissionError extends Error {
  constructor(
    message: string,
    readonly fields: Record<string, string> = {},
    readonly uncertain = false,
  ) {
    super(message);
  }
}

export async function submitTicket(
  draft: TicketDraft,
  key: string,
  files: File[] = [],
): Promise<Receipt> {
  let response: Response;
  try {
    const body = files.length ? new FormData() : JSON.stringify(draft);
    if (body instanceof FormData) {
      body.append('draft', JSON.stringify(draft));
      files.forEach((file) => body.append('files', file));
    }
    response = await fetch(
      files.length
        ? '/api/v1/public/tickets-with-files'
        : '/api/v1/public/tickets',
      {
        method: 'POST',
        headers: {
          ...(files.length ? {} : { 'Content-Type': 'application/json' }),
          'Idempotency-Key': key,
        },
        body,
        signal: AbortSignal.timeout(files.length ? 120_000 : 20_000),
      },
    );
  } catch {
    throw new SubmissionError(
      publicText('ยังไม่ได้รับการยืนยันจากระบบ กรุณาลองส่งอีกครั้ง ระบบจะไม่สร้างเรื่องซ้ำ', "Submission was not confirmed. You can retry without creating a duplicate ticket."),
      {},
      true,
    );
  }
  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    throw new SubmissionError(
      typeof error.message === 'string'
        ? error.message
        : publicText('ส่งเรื่องไม่สำเร็จ กรุณาลองอีกครั้ง', "Could not submit the ticket. Please try again."),
      error.fields ?? {},
      response.status >= 500,
    );
  }
  return response.json() as Promise<Receipt>;
}
