import type { ComponentProps } from 'react';
import { Link } from 'react-router';

import { type ButtonSize, buttonClass, type ButtonVariant, TEXT_LINK_CLASS } from './styles.js';

interface ButtonStyleProps {
  variant?: ButtonVariant;
  size?: ButtonSize;
}

/** A native `<button>` in the app's button style. `type` defaults to `button`. */
export function Button({
  variant,
  size,
  className = '',
  type = 'button',
  ...props
}: ComponentProps<'button'> & ButtonStyleProps) {
  return <button type={type} className={`${buttonClass(variant, size)} ${className}`} {...props} />;
}

/** A router link that looks like a button: "Choose seats", "Browse events". */
export function ButtonLink({
  variant,
  size,
  className = '',
  ...props
}: ComponentProps<typeof Link> & ButtonStyleProps) {
  return <Link className={`${buttonClass(variant, size)} ${className}`} {...props} />;
}

/** A router link in running text or on its own line ("Back to events"). */
export function TextLink({ className = '', ...props }: ComponentProps<typeof Link>) {
  return <Link className={`${TEXT_LINK_CLASS} ${className}`} {...props} />;
}
