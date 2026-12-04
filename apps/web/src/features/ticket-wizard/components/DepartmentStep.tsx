import { usePublicLanguage } from '@/app/public-language';
import { ChoiceStep } from './ChoiceStep';
import type { ComponentProps } from 'react';

export function DepartmentStep(
  props: Omit<ComponentProps<typeof ChoiceStep>, 'label'>,
) {
  const { t } = usePublicLanguage();
  return <ChoiceStep {...props} label={t("แผนกย่อย", "Department")} />;
}
