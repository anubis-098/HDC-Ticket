import { ChoiceStep } from './ChoiceStep';
import type { ComponentProps } from 'react';

export function DepartmentStep(
  props: Omit<ComponentProps<typeof ChoiceStep>, 'label'>,
) {
  return <ChoiceStep {...props} label="แผนกย่อย" />;
}
