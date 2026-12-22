import { Search, X } from 'lucide-react';
import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';
import { Input } from './input';

interface SearchInputProps extends Omit<ComponentProps<'input'>, 'type' | 'onChange' | 'value'> {
  value: string;
  onChange: (value: string) => void;
  label: string;
  className?: string;
}

/** The one search field: magnifier, placeholder, and a clear button once typed. */
export function SearchInput({ value, onChange, label, className, placeholder = 'Search…', ...props }: SearchInputProps) {
  return (
    <Input
      type="search"
      value={value}
      onChange={(event) => onChange(event.target.value)}
      placeholder={placeholder}
      aria-label={label}
      icon={<Search />}
      className={cn('pr-9 [&::-webkit-search-cancel-button]:hidden', className)}
      trailing={
        value ? (
          <button
            type="button"
            onClick={() => onChange('')}
            aria-label={`Clear ${label.toLowerCase()}`}
            className="grid size-8 place-items-center rounded-md text-faint transition-colors hover:bg-surface-100 hover:text-ink"
          >
            <X aria-hidden="true" className="size-4" />
          </button>
        ) : null
      }
      {...props}
    />
  );
}
