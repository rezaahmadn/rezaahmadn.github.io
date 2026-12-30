/**
 * ui/closeButton.ts — the round button on the corner of the commander's messages.
 */

import { icon } from './icons';

export function closeButton(label: string, onClick: () => void): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'plate press blue close-btn';
  button.setAttribute('aria-label', label);
  button.append(icon('close', 18, 3.6));
  button.addEventListener('click', onClick);
  return button;
}
