import { ChoiceStep } from './ChoiceStep';
import type { ComponentProps } from 'react';

export function SiteStep(
  props: Omit<ComponentProps<typeof ChoiceStep>, 'label'>,
) {
  return <ChoiceStep {...props} label="พื้นที่ปฏิบัติงาน" />;
}
