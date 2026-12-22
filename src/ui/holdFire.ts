/**
 * ui/holdFire.ts — the warning shown while the gun is laid on a real company's
 * building. It never blocks the shot: firing is how a site opens its report.
 */

export interface HoldFire {
  /** The company in the line of fire, or null to put the warning away. */
  warn(company: string | null): void;
}

export function createHoldFire(parent: HTMLElement): HoldFire {
  const box = document.createElement('div');
  box.className = 'hold-fire hidden';
  box.setAttribute('role', 'status');
  const head = document.createElement('div');
  head.className = 'hold-fire-head';
  head.textContent = '⚠ Hold fire · friendly building';
  const body = document.createElement('div');
  body.className = 'hold-fire-body';
  box.append(head, body);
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
