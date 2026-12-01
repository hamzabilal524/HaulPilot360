import React, { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';

interface PasswordInputProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type'> {
  label?: string;
  containerClassName?: string;
  inputClassName?: string;
  labelClassName?: string;
}

export const PasswordInput: React.FC<PasswordInputProps> = ({
  label,
  containerClassName = '',
  inputClassName = '',
  labelClassName = 'block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5',
  className = '',
  id,
  ...props
}) => {
  const [visible, setVisible] = useState(false);

  return (
    <div className={containerClassName}>
      {label && (
        <label htmlFor={id} className={labelClassName}>
          {label}
        </label>
      )}
      <div className="relative flex items-center">
        <input
          {...props}
          id={id}
          type={visible ? 'text' : 'password'}
          className={`w-full pr-10 ${inputClassName || className}`}
        />
        <button
          type="button"
          onClick={() => setVisible((prev) => !prev)}
          aria-label={visible ? 'Hide password' : 'Show password'}
          title={visible ? 'Hide password' : 'Show password'}
          className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors focus:outline-none focus:ring-2 focus:ring-amber-500/60"
        >
          {visible ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
        </button>
      </div>
    </div>
  );
};
