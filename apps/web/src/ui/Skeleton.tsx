import { SKELETON_CLASS } from './styles.js';

/** A grey block in the shape of content that is loading. Size it with `className`. */
export function Skeleton({ className = '' }: { className?: string }) {
  return <div className={`${SKELETON_CLASS} ${className}`} />;
}
