import { usePublicLanguage } from '@/app/public-language';
import { ChoiceStep } from './ChoiceStep';
import type { ComponentProps } from 'react';

export function BusinessUnitStep(
  props: Omit<ComponentProps<typeof ChoiceStep>, 'label'>,
) {
  const { t } = usePublicLanguage();
  return <ChoiceStep {...props} label={t("หน่วยงาน", "Business unit")} />;
}
