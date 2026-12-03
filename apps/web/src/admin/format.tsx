import type { EventStatus, SectionType } from '@testtix/shared';

import { Badge, type BadgeTone } from '../ui/Badge.js';
import { buttonClass, TEXT_LINK_CLASS } from '../ui/styles.js';

export const STATUS_LABELS: Record<EventStatus, string> = {
  DRAFT: 'Draft',
  PUBLISHED: 'Published',
  CANCELLED: 'Cancelled',
};

const STATUS_TONES: Record<EventStatus, BadgeTone> = {
  DRAFT: 'warning',
  PUBLISHED: 'success',
  CANCELLED: 'neutral',
};

export function StatusBadge({ status }: { status: EventStatus }) {
  return <Badge tone={STATUS_TONES[status]}>{STATUS_LABELS[status]}</Badge>;
}

/** "2 seated, 1 general admission". */
export function sectionSummary(sections: readonly { type: SectionType }[]): string {
  const seated = sections.filter((section) => section.type === 'SEATED').length;
  const ga = sections.length - seated;
  return [seated > 0 && `${String(seated)} seated`, ga > 0 && `${String(ga)} general admission`]
    .filter(Boolean)
    .join(', ');
}

/** Whole percent sold, rounded down so 100% means sold out; `null` without tickets. */
export function soldPercent({ sold, total }: { sold: number; total: number }): number | null {
  return total === 0 ? null : Math.floor((sold / total) * 100);
}

export const LINK_CLASS = TEXT_LINK_CLASS;

export const BUTTON_CLASS = buttonClass('secondary', 'sm');

export const PRIMARY_BUTTON_CLASS = buttonClass('primary', 'sm');

export const DANGER_BUTTON_CLASS = buttonClass('danger', 'sm');

export const TABLE_CELL = 'px-3 py-2 text-left align-top';
