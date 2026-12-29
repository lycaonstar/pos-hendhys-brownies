import { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, ShieldCheck } from 'lucide-react';
import type { PublicUserProfile, UserRole } from '../../types/auth';

interface UserSelectDropdownProps {
  role: UserRole;
  users: PublicUserProfile[];
  selectedUser: PublicUserProfile | null;
  onSelect: (user: PublicUserProfile) => void;
  onOpenChange?: (isOpen: boolean) => void;
  disabled?: boolean;
}

function UserAvatar({
  user,
  sizeClass,
  isSupervisor,
}: {
  user: PublicUserProfile;
  sizeClass: string;
  isSupervisor: boolean;
}) {
  const ringClass = isSupervisor ? 'border-champagne-gold' : 'border-champagne-gold/50';

  if (user.avatarUrl) {
    return (
      <img
        src={user.avatarUrl}
        alt={`Foto ${user.displayLabel}`}
        className={`${sizeClass} rounded-full object-cover border ${ringClass} shrink-0`}
      />
    );
  }

  return (
    <span
      aria-hidden="true"
      className={`${sizeClass} rounded-full bg-primary-soft text-royal-amethyst border ${ringClass} flex items-center justify-center text-xs font-semibold shrink-0`}
    >
      {user.initials}
    </span>
  );
}

export function UserSelectDropdown({
  role,
  users,
  selectedUser,
  onSelect,
  onOpenChange,
  disabled = false,
}: UserSelectDropdownProps) {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const isSupervisor = role === 'supervisor';

  const setOpenState = (nextOpen: boolean) => {
    setIsOpen(nextOpen);
    onOpenChange?.(nextOpen);
  };

  // Tutup dropdown saat role berubah atau komponen di-disable
  useEffect(() => {
    if (disabled && isOpen) {
      setOpenState(false);
    }
  }, [disabled]);

  useEffect(() => {
    if (!isOpen) return;

    const handleOutsideClick = (event: MouseEvent | TouchEvent) => {
      const target = event.target as Node | null;
      if (containerRef.current && target && !containerRef.current.contains(target)) {
        setIsOpen(false);
        onOpenChange?.(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        setIsOpen(false);
        onOpenChange?.(false);
      }
    };

    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('touchstart', handleOutsideClick);
    window.addEventListener('keydown', handleKeyDown, true);

    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('touchstart', handleOutsideClick);
      window.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [isOpen, onOpenChange]);

  const labelText = isSupervisor ? 'Pilih Supervisor' : 'Pilih Kasir';

  return (
    <div ref={containerRef} className="relative flex flex-col gap-1">
      <span className="text-xs font-medium text-charcoal-purple">{labelText}</span>

      <button
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        onClick={() => setOpenState(!isOpen)}
        className={`w-full flex items-center justify-between gap-2 px-3 py-2 tall:py-2.5 rounded-xl bg-crisp-white border transition-colors duration-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-royal-amethyst disabled:opacity-60 disabled:cursor-not-allowed ${
          isOpen
            ? isSupervisor
              ? 'border-champagne-gold'
              : 'border-royal-amethyst'
            : isSupervisor
              ? 'border-subtle-divider hover:border-champagne-gold'
              : 'border-subtle-divider hover:border-primary-tonal-border'
        }`}
      >
        <span className="flex items-center gap-2.5 min-w-0">
          {selectedUser ? (
            <>
              <UserAvatar
                user={selectedUser}
                sizeClass="w-8 h-8 tall:w-9 tall:h-9"
                isSupervisor={isSupervisor}
              />
              <span className="text-[14px] tall:text-[15px] font-semibold text-charcoal-purple truncate">
                {selectedUser.displayLabel}
              </span>
            </>
          ) : (
            <span className="text-sm text-slate-purple">Memuat pengguna...</span>
          )}
        </span>

        <span className="flex items-center gap-1.5 shrink-0">
          {isSupervisor && (
            <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-champagne-gold/20 border border-champagne-gold text-charcoal-purple text-[11px] font-semibold leading-none">
              <ShieldCheck className="w-3 h-3 text-charcoal-purple shrink-0" />
              <span>Supervisor</span>
            </span>
          )}
          <ChevronDown
            className={`w-4 h-4 text-slate-purple transition-transform duration-150 ${
              isOpen ? 'rotate-180' : ''
            }`}
          />
        </span>
      </button>

      {isOpen && (
        <ul
          role="listbox"
          aria-label={isSupervisor ? 'Daftar Supervisor' : 'Daftar Kasir'}
          className="absolute top-full left-0 right-0 mt-1.5 z-30 bg-crisp-white rounded-xl border border-subtle-divider shadow-velvet-dropdown p-1.5 flex flex-col gap-1"
        >
          {users.map((user) => {
            const isSelected = selectedUser?.id === user.id;
            return (
              <li
                key={user.id}
                role="option"
                aria-selected={isSelected}
                onClick={() => {
                  onSelect(user);
                  setOpenState(false);
                }}
                className={`flex items-center justify-between gap-2.5 px-2.5 py-2 rounded-lg cursor-pointer transition-colors duration-100 ${
                  isSelected
                    ? 'bg-primary-soft text-charcoal-purple'
                    : 'hover:bg-lavender-mist text-charcoal-purple'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <UserAvatar user={user} sizeClass="w-8 h-8" isSupervisor={isSupervisor} />
                  <span className="text-sm font-semibold truncate">{user.displayLabel}</span>
                </span>

                <span className="flex items-center gap-1.5 shrink-0">
                  {isSupervisor && (
                    <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-champagne-gold/25 border border-champagne-gold text-charcoal-purple text-[11px] font-semibold leading-none">
                      Supervisor
                    </span>
                  )}
                  {isSelected && <Check className="w-4 h-4 text-royal-amethyst" />}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
