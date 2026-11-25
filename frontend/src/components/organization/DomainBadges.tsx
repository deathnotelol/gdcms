import { Badge, type BadgeVariant } from '../ui';
import { COPY, localizeMap } from '../../lib/i18n';

const SOURCE_LABELS: Record<string, string> = localizeMap({
  initial_setup: 'ကနဦး သတ်မှတ်မှု',
  approved_request: 'အတည်ပြုထားသော တောင်းဆိုမှု',
  administrative_correction: 'စီမံအုပ်ချုပ်ရေး ပြင်ဆင်ချက်',
});

export function ActiveBadge({
  active,
  activeLabel = COPY.active,
  inactiveLabel = COPY.inactive,
}: {
  active: boolean | null | undefined;
  activeLabel?: string;
  inactiveLabel?: string;
}) {
  return (
    <Badge variant={active ? 'success' : 'neutral'}>
      {active ? activeLabel : inactiveLabel}
    </Badge>
  );
}

export function AssignmentSourceBadge({ source }: { source: string }) {
  const variants: Record<string, BadgeVariant> = {
    initial_setup: 'info',
    approved_request: 'success',
    administrative_correction: 'warning',
  };

  return (
    <Badge variant={variants[source] ?? 'neutral'}>
      {SOURCE_LABELS[source] ?? source.replace(/_/g, ' ')}
    </Badge>
  );
}

export function BooleanBadge({
  value,
  trueLabel,
  falseLabel,
  variant = 'brand',
}: {
  value: boolean | null | undefined;
  trueLabel: string;
  falseLabel: string;
  variant?: BadgeVariant;
}) {
  return (
    <Badge variant={value ? variant : 'neutral'}>
      {value ? trueLabel : falseLabel}
    </Badge>
  );
}
