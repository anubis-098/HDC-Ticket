import { usePublicLanguage } from '@/app/public-language';
import { ChoiceStep } from './ChoiceStep';
import type { ComponentProps } from 'react';

export function SiteStep(
  props: Omit<ComponentProps<typeof ChoiceStep>, 'label'>,
) {
  const { t } = usePublicLanguage();
  return <ChoiceStep {...props} label={t("พื้นที่ปฏิบัติงาน", "Work site")} />;
}
