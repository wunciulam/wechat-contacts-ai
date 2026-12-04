import React from "react";
import { Eye, EyeOff } from "lucide-react";
import Input from "./Input";
import { IconButton } from "./Button";

export type PasswordInputProps = Omit<
  React.InputHTMLAttributes<HTMLInputElement>,
  "type"
> & {
  /** Controlled visibility. When omitted the component keeps its own state. */
  visible?: boolean;
  onVisibleChange?: (visible: boolean) => void;
};

/**
 * Password field with a show/hide toggle. The toggle sits inside the input
 * frame so it never covers the typed value and never widens the layout.
 */
const PasswordInput = React.forwardRef<HTMLInputElement, PasswordInputProps>(
  function PasswordInput(
    { visible, onVisibleChange, className = "", disabled, ...props },
    ref,
  ) {
    const [internalVisible, setInternalVisible] = React.useState(false);
    const isControlled = visible !== undefined;
    const shown = isControlled ? visible : internalVisible;
    const label = shown ? "隐藏密码" : "显示密码";
    return (
      <span className={"ui-password-field" + (disabled ? " is-disabled" : "") + " " + className}>
        <input
          {...props}
          ref={ref}
          type={shown ? "text" : "password"}
          disabled={disabled}
          className="ui-password-field-input"
        />
        <IconButton
          className="ui-password-field-toggle"
          aria-label={label}
          aria-pressed={shown}
          title={label}
          disabled={disabled}
          onClick={() => {
            const next = !shown;
            if (!isControlled) setInternalVisible(next);
            onVisibleChange?.(next);
          }}
        >
          {shown ? <EyeOff size={16} aria-hidden="true" /> : <Eye size={16} aria-hidden="true" />}
        </IconButton>
      </span>
    );
  },
);

export default PasswordInput;
