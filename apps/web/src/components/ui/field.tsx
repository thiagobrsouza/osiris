import { Eye, EyeOff } from 'lucide-react';
import {
  useId,
  useState,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react';
import { cn } from '@/lib/cn';
import { messages } from '@/messages/pt-BR';

const CONTROL =
  'w-full rounded-control border bg-surface-lowest px-3 text-body-md text-on-surface ' +
  'placeholder:text-on-surface-variant/70 transition-colors duration-150 ' +
  'disabled:cursor-not-allowed disabled:bg-surface-low disabled:opacity-70 ' +
  'focus-visible:border-focus';

interface FieldShellProps {
  id: string;
  label: string;
  hint?: string;
  error?: string;
  required?: boolean;
  children: ReactNode;
}

function FieldShell({ id, label, hint, error, required, children }: FieldShellProps) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-label-lg text-on-surface">
        {label}
        {required && (
          <span className="text-danger" aria-hidden>
            {' '}
            *
          </span>
        )}
        {required && <span className="sr-only"> ({messages.common.required})</span>}
      </label>
      {children}
      {hint && !error && (
        <p id={`${id}-hint`} className="text-body-sm text-on-surface-variant">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} className="text-body-sm text-danger" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}

function describedBy(id: string, hint?: string, error?: string): string | undefined {
  if (error) return `${id}-error`;
  if (hint) return `${id}-hint`;
  return undefined;
}

interface CommonProps {
  label: string;
  hint?: string;
  error?: string;
}

export type TextFieldProps = CommonProps & InputHTMLAttributes<HTMLInputElement>;

export function TextField({
  label,
  hint,
  error,
  id,
  required,
  className,
  ...props
}: TextFieldProps) {
  const generated = useId();
  const fieldId = id ?? generated;
  return (
    <FieldShell id={fieldId} label={label} hint={hint} error={error} required={required}>
      <input
        id={fieldId}
        required={required}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(fieldId, hint, error)}
        className={cn(
          CONTROL,
          'h-10',
          error ? 'border-danger' : 'border-outline-variant',
          className,
        )}
        {...props}
      />
    </FieldShell>
  );
}

export type PasswordFieldProps = CommonProps & Omit<InputHTMLAttributes<HTMLInputElement>, 'type'>;

/** Campo de senha com botão para mostrar/ocultar. */
export function PasswordField({
  label,
  hint,
  error,
  id,
  required,
  className,
  ...props
}: PasswordFieldProps) {
  const generated = useId();
  const fieldId = id ?? generated;
  const [visible, setVisible] = useState(false);
  return (
    <FieldShell id={fieldId} label={label} hint={hint} error={error} required={required}>
      <div className="relative">
        <input
          id={fieldId}
          type={visible ? 'text' : 'password'}
          required={required}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy(fieldId, hint, error)}
          className={cn(
            CONTROL,
            'h-10 pr-11',
            error ? 'border-danger' : 'border-outline-variant',
            className,
          )}
          {...props}
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          aria-label={visible ? messages.common.hidePassword : messages.common.showPassword}
          aria-pressed={visible}
          className="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-on-surface-variant hover:text-on-surface"
        >
          {visible ? <EyeOff size={18} aria-hidden /> : <Eye size={18} aria-hidden />}
        </button>
      </div>
    </FieldShell>
  );
}

export type TextAreaFieldProps = CommonProps & TextareaHTMLAttributes<HTMLTextAreaElement>;

export function TextAreaField({
  label,
  hint,
  error,
  id,
  required,
  className,
  rows = 4,
  ...props
}: TextAreaFieldProps) {
  const generated = useId();
  const fieldId = id ?? generated;
  return (
    <FieldShell id={fieldId} label={label} hint={hint} error={error} required={required}>
      <textarea
        id={fieldId}
        rows={rows}
        required={required}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(fieldId, hint, error)}
        className={cn(
          CONTROL,
          'py-2',
          error ? 'border-danger' : 'border-outline-variant',
          className,
        )}
        {...props}
      />
    </FieldShell>
  );
}

export interface SelectOption {
  value: string;
  label: string;
}

export type SelectFieldProps = CommonProps &
  SelectHTMLAttributes<HTMLSelectElement> & {
    options: readonly SelectOption[];
    placeholder?: string;
  };

export function SelectField({
  label,
  hint,
  error,
  id,
  required,
  options,
  placeholder,
  className,
  ...props
}: SelectFieldProps) {
  const generated = useId();
  const fieldId = id ?? generated;
  return (
    <FieldShell id={fieldId} label={label} hint={hint} error={error} required={required}>
      <select
        id={fieldId}
        required={required}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy(fieldId, hint, error)}
        className={cn(
          CONTROL,
          'h-10',
          error ? 'border-danger' : 'border-outline-variant',
          className,
        )}
        {...props}
      >
        {placeholder !== undefined && <option value="">{placeholder}</option>}
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </FieldShell>
  );
}

export interface CheckboxProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
  label: string;
  description?: string;
}

export function Checkbox({ label, description, id, className, ...props }: CheckboxProps) {
  const generated = useId();
  const fieldId = id ?? generated;
  return (
    <div className="flex items-start gap-3">
      <input
        id={fieldId}
        type="checkbox"
        aria-describedby={description ? `${fieldId}-description` : undefined}
        className={cn('mt-0.5 size-4 shrink-0 accent-primary', className)}
        {...props}
      />
      <div className="flex flex-col">
        <label htmlFor={fieldId} className="text-label-lg text-on-surface">
          {label}
        </label>
        {description && (
          <p id={`${fieldId}-description`} className="text-body-sm text-on-surface-variant">
            {description}
          </p>
        )}
      </div>
    </div>
  );
}
