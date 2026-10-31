import { ChoiceStep } from './ChoiceStep';
import type { ComponentProps } from 'react';

export function BusinessUnitStep(
  props: Omit<ComponentProps<typeof ChoiceStep>, 'label'>,
) {
  return <ChoiceStep {...props} label="หน่วยงาน" />;
}
