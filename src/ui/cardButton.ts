/**
 * ui/cardButton.ts — the buttons at the foot of a card (field report, finale).
 * Yellow is the card's one main action, blue the others.
 */

import { icon, type IconName } from './icons';

export type ButtonFace = 'yellow' | 'blue';

export interface CardLink {
  label: string;
  href: string;
  newTab: boolean;
  icon?: IconName;
}

export function cardLink(face: ButtonFace, link: CardLink): HTMLAnchorElement {
  const a = document.createElement('a');
  a.className = `plate press ${face}`;
  a.href = link.href;
  if (link.newTab) {
    a.target = '_blank';
    a.rel = 'noopener';
  }
  a.append(link.label);
  // An arrow points on from the words; a picture of the thing goes before them.
  if (link.icon === 'right') a.append(icon('right'));
  else if (link.icon) a.prepend(icon(link.icon));
  return a;
}

export function cardButton(face: ButtonFace, label: string, onClick: () => void): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = `plate press ${face}`;
  button.textContent = label;
  button.addEventListener('click', onClick);
  return button;
}
