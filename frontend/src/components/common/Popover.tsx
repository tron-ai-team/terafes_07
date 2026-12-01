import { useEffect, useId, useRef, useState, type ReactNode } from 'react';

interface PopoverProps {
  label: string;
  trigger: ReactNode;
  children: (close: () => void) => ReactNode;
  role?: 'listbox';
  id?: string;
  className?: string;
  triggerClassName?: string;
  panelClassName?: string;
  align?: 'left' | 'right';
  placement?: 'auto' | 'top' | 'bottom';
  buttonLabel?: string | null;
}

export function Popover({
  label, trigger, children, role, id, className = '', triggerClassName = '',
  panelClassName = '', align = 'right', placement = 'auto', buttonLabel = label,
}: PopoverProps) {
  const panelId = useId();
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  const dismiss = () => {
    panelRef.current?.hidePopover();
    triggerRef.current?.focus();
  };

  useEffect(() => {
    const button = triggerRef.current;
    const panel = panelRef.current;
    if (!button || !panel) return;
    const viewport = window.visualViewport;
    const position = () => {
      if (!panel.matches(':popover-open')) return;
      const gap = 8;
      const rect = button.getBoundingClientRect();
      const viewLeft = viewport?.offsetLeft ?? 0;
      const viewTop = viewport?.offsetTop ?? 0;
      const viewWidth = viewport?.width ?? document.documentElement.clientWidth;
      const viewHeight = viewport?.height ?? window.innerHeight;
      const above = Math.max(0, rect.top - viewTop - gap * 2);
      const below = Math.max(0, viewTop + viewHeight - rect.bottom - gap * 2);
      const preferredHeight = Math.min(panel.scrollHeight, 380);
      const up = placement === 'top' ? above >= Math.min(below, preferredHeight)
        : placement === 'bottom' ? below < Math.min(above, preferredHeight)
        : below < preferredHeight && above > below;
      panel.style.maxWidth = Math.max(0, viewWidth - gap * 2) + 'px';
      panel.style.maxHeight = Math.min(up ? above : below, 380) + 'px';
      const width = panel.offsetWidth;
      const left = align === 'left' ? rect.left : rect.right - width;
      panel.style.left = Math.min(Math.max(left, viewLeft + gap), viewLeft + viewWidth - width - gap) + 'px';
      panel.style.top = (up ? rect.top - gap - panel.offsetHeight : rect.bottom + gap) + 'px';
    };
    const onToggle = () => {
      const next = panel.matches(':popover-open');
      setOpen(next);
      if (next) {
        position();
        panel.querySelector<HTMLElement>('[aria-selected="true"], [autofocus]')?.focus({ preventScroll: true });
        if (!panel.contains(document.activeElement)) {
          panel.querySelector<HTMLElement>('button:not(:disabled), a[href]')?.focus({ preventScroll: true });
        }
      }
    };
    const onFocus = (event: FocusEvent) => {
      if (panel.matches(':popover-open') && event.target !== button && !panel.contains(event.target as Node)) {
        panel.hidePopover();
      }
    };
    panel.addEventListener('toggle', onToggle);
    document.addEventListener('focusin', onFocus);
    window.addEventListener('resize', position);
    window.addEventListener('scroll', position, true);
    viewport?.addEventListener('resize', position);
    viewport?.addEventListener('scroll', position);
    return () => {
      panel.removeEventListener('toggle', onToggle);
      document.removeEventListener('focusin', onFocus);
      window.removeEventListener('resize', position);
      window.removeEventListener('scroll', position, true);
      viewport?.removeEventListener('resize', position);
      viewport?.removeEventListener('scroll', position);
    };
  }, [align, placement]);

  return (
    <div className={className}>
      <button ref={triggerRef} id={id} type="button" popoverTarget={panelId}
        aria-label={buttonLabel ?? undefined} aria-haspopup={role} aria-expanded={open} aria-controls={panelId}
        className={triggerClassName}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault();
            panelRef.current?.showPopover();
          }
        }}>
        {trigger}
      </button>
      <div ref={panelRef} id={panelId} popover="auto" role={role ?? 'group'} aria-label={label}
        className={`tron-popover ${panelClassName}`}
        onKeyDown={(event) => {
          if (event.key === 'Escape') {
            event.preventDefault();
            event.stopPropagation();
            dismiss();
            return;
          }
          const items = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('button:not(:disabled), a[href]'));
          const index = items.indexOf(document.activeElement as HTMLElement);
          const targets: Record<string, number> = {
            Home: 0,
            End: items.length - 1,
            ArrowDown: (index + 1) % items.length,
            ArrowUp: (index + items.length - 1) % items.length,
          };
          if (event.key in targets && items.length > 0) {
            event.preventDefault();
            items[targets[event.key]]?.focus();
          }
        }}>
        {children(dismiss)}
      </div>
    </div>
  );
}
