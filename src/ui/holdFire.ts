/**
 * ui/holdFire.ts — the warning shown while the gun is laid on a real company's
 * building: a stop sign over a red plate. It never blocks the shot: firing is
 * how a site opens its report.
 */

export interface HoldFire {
  /** The company in the line of fire, or null to put the warning away. */
  warn(company: string | null): void;
}

/** Built like a plate: navy outline, white rim, red face, darker lip. */
const STOP_SIGN = `
  <svg class="stop-sign" viewBox="0 0 100 100" aria-hidden="true">
    <path d="M31 3H69L97 31V69L69 97H31L3 69V31Z" fill="var(--white)" stroke="var(--navy)" stroke-width="4" stroke-linejoin="round"/>
    <path d="M33.5 9H66.5L91 33.5V66.5L66.5 91H33.5L9 66.5V33.5Z" fill="var(--red-lip)"/>
    <path d="M33.5 9H66.5L91 33.5V58L66.5 82.5H33.5L9 58V33.5Z" fill="var(--red)"/>
    <text x="50" y="55.5" text-anchor="middle" fill="var(--white)">STOP</text>
  </svg>`;

export function createHoldFire(parent: HTMLElement): HoldFire {
  const box = document.createElement('div');
  box.className = 'hold-fire hidden';
  box.setAttribute('role', 'status');
  box.innerHTML = `${STOP_SIGN}
    <div class="hold-fire-plate plate red">
      <div class="hold-fire-head">Hold fire, friendly building</div>
      <div class="hold-fire-body"></div>
    </div>`;
  const body = box.querySelector('.hold-fire-body') as HTMLElement;
  parent.appendChild(box);

  let shown: string | null = null;

  return {
    warn(company) {
      if (company === shown) return;
      shown = company;
      box.classList.toggle('hidden', !company);
      // The words stay while the warning fades out.
      if (company) {
        body.textContent = `${company} is a real company I've built for. A shell only opens the report.`;
      }
    },
  };
}
