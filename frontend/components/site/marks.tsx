import type { ReactNode } from "react";

import type { Verdict } from "@/lib/assess";
import type { CareId } from "@/lib/care";
import { PLATES, SYMBOL } from "@/lib/marks";

/** The same sign as on the map: round tick, diamond question mark, eight-sided cross. */
export const Mark = ({ verdict }: { verdict: Verdict }) => (
  <svg className="mark" data-verdict={verdict} viewBox="-16 -16 32 32" aria-hidden="true">
    <path className="body" d={PLATES[verdict]} />
    <path className="sign" d={SYMBOL[verdict]} />
  </svg>
);

const ICON: Record<CareId, ReactNode> = {
  c_section: <><path d="M4 20 14.5 9.5" /><path d="M14.5 9.5c3-3 5-4.5 6.5-5.5-.5 3.5-1.5 7-4 9.500z" /><path d="M4 11h5M6.5 8.500v5" /></>,
  birth: <><circle cx="10" cy="4.5" r="2.2" /><path d="M8 21v-5.500H7V11a3 3 0 0 1 4-2.800c3.5.6 5.5 2.3 5.5 4.6 0 1.9-1.3 3-3.5 3.200V21" /></>,
  newborn: <><circle cx="12" cy="12.5" r="8" /><path d="M9 11.500v.1M15 11.500v.1M9.5 15.500c1.4 1.3 3.6 1.3 5 0M12 4.500c-1.5 0-2-2 0-2.5" /></>,
  trauma: <><path d="m13.5 3.9 6.6 6.600a3.5 3.5 0 0 1 0 5l-4.6 4.600a3.5 3.5 0 0 1-5 0l-6.6-6.600a3.5 3.5 0 0 1 0-5l4.6-4.600a3.5 3.5 0 0 1 5 0Z" transform="matrix(.93 0 0 .93 .84 .84)" /><path d="M12 9v6M9 12h6" /></>,
  icu: <><rect x="3" y="4" width="18" height="13" rx="2" /><path d="M6 11h3l1.5-3.5 3 6L15 11h3M9 21h6" /></>,
  dialysis: <><path d="M12 3.500c3.2 3.9 5 6.6 5 9a5 5 0 0 1-10 0c0-2.4 1.8-5.1 5-9Z" /><path d="M4 17.500c1.7 2.2 4.6 3.5 8 3.500s6.3-1.3 8-3.500M20 21v-3.500h-3.5" /></>,
  surgery: <><path d="M12 2.500V6M5 13a7 7 0 0 1 14 0Z" /><path d="M12 16.500V19M7.5 16l-1.2 2M16.5 16l1.2 2" /></>,
};
export const CareIcon = ({ id }: { id: CareId }) => (
  <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">{ICON[id]}</svg>
);
export const BackIcon = () => (
  <svg className="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M14.500 5.500 8 12l6.500 6.500" /></svg>
);
export const PinIcon = () => (
  <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
    <circle cx="12" cy="12" r="6.5" /><path d="M12 2v3.500M12 18.500V22M2 12h3.500M18.5 12H22" /><circle cx="12" cy="12" r="1.2" />
  </svg>
);
