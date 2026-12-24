import React from 'react';
import { useFormContext, useFormState } from 'react-hook-form';
import { Button, ButtonProps } from '@/shared/ui/button';
import { Loader2, type LucideIcon } from 'lucide-react';
import { AppIcon } from '@/shared/components/icons/icon-registry';
import { cn } from '@/shared/lib/utils';

export interface FormSubmitButtonProps extends ButtonProps {
  isDirty: boolean;
  isPending?: boolean;
  loadingText?: string;
  iconName?: string;
  icon?: LucideIcon | React.ComponentType<{ className?: string; size?: number }>;
  hideIcon?: boolean;
}

function resolveSubmitIcon(iconName?: string, children?: React.ReactNode): string {
  if (iconName) return iconName;
  if (typeof children === 'string') {
    const text = children.toLowerCase();
    if (text.includes("create") || text.includes("add") || text.includes("new") || text.includes("onboard")) return "plus";
    if (text.includes("update") || text.includes("save") || text.includes("done") || text.includes("confirm") || text.includes("submit") || text.includes("apply")) return "check";
    if (text.includes("delete") || text.includes("remove") || text.includes("destroy")) return "trash";
  }
  return "check";
}

function FormSubmitButtonInner({
  isDirty,
  isPending,
  isValid,
  loadingText = "Saving…",
  iconName,
  icon,
  hideIcon = false,
  children,
  className,
  ref,
  ...props
}: FormSubmitButtonProps & {
  isValid: boolean;
  ref?: React.ForwardedRef<HTMLButtonElement>;
}) {
  const resolvedIcon = resolveSubmitIcon(iconName, children);
  const disabled = isPending || !isDirty || !isValid;

  return (
    <Button
      ref={ref}
      type="submit"
      disabled={disabled}
      className={cn(
        "min-w-32",
        disabled ? "opacity-50 cursor-not-allowed" : "",
        className
      )}
      {...props}
    >
      {isPending ? (
          <span className="inline-flex items-center justify-center gap-1.5" role="status" aria-live="polite">
            <Loader2 className="h-4 w-4 animate-spin shrink-0" aria-hidden="true" />
            <span>{loadingText}</span>
            </span>
          ) : (
            <span className="inline-flex items-center justify-center gap-1.5">
              {!hideIcon && (
                <AppIcon
                  name={resolvedIcon}
                  icon={icon}
                  size={16}
                  disableHover={true}
                  className="mr-0.5"
                />
              )}
              <span>{children}</span>
            </span>
          )}
      </Button>
    );
}

function ConnectedFormSubmitButton({
  control,
  ...props
}: FormSubmitButtonProps & {
  control: NonNullable<ReturnType<typeof useFormContext>>["control"];
  ref?: React.ForwardedRef<HTMLButtonElement>;
}) {
  const { isValid } = useFormState({ control });
  return <FormSubmitButtonInner {...props} isValid={isValid} />;
}

export function FormSubmitButton({ ref, ...props }: FormSubmitButtonProps & { ref?: React.ForwardedRef<HTMLButtonElement> }) {
  const context = useFormContext();
  if (context) {
    return <ConnectedFormSubmitButton control={context.control} ref={ref} {...props} />;
  }
  return <FormSubmitButtonInner ref={ref} {...props} isValid={true} />;
}

FormSubmitButton.displayName = "FormSubmitButton";
