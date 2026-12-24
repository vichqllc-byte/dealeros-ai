'use client';

import { useState } from 'react';
import { Input } from '@/components/ui/input';

export function PasswordInput(props: React.InputHTMLAttributes<HTMLInputElement>) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <Input {...props} type={show ? 'text' : 'password'} style={{ paddingRight: 72 }} />
      <button type="button" onClick={() => setShow(!show)} aria-label={show ? 'Hide password' : 'Show password'} className="absolute inset-y-0 right-0 min-w-16 px-3 text-sm font-semibold text-primary">{show ? 'Hide' : 'Show'}</button>
    </div>
  );
}
