import { cn } from '@/lib/utils';

export function Badge({ className = '', ...props }: React.HTMLAttributes<HTMLSpanElement>) {
  return <span className={cn('inline-flex rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-900', className)} {...props} />;
}
