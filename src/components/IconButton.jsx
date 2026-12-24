import { cloneElement, createElement, isValidElement } from "react";
import Link from "next/link";

const variants = ["neutral", "view", "edit", "add", "approve", "danger"];

function renderIcon(icon) {
  if (isValidElement(icon)) {
    return cloneElement(icon, {
      ...icon.props,
      size: 18,
      width: 18,
      height: 18,
      "aria-hidden": true,
      focusable: false,
    });
  }

  if (typeof icon === "function" || (typeof icon === "object" && icon !== null)) {
    return createElement(icon, {
      size: 18,
      width: 18,
      height: 18,
      "aria-hidden": true,
      focusable: false,
    });
  }

  return icon;
}

export default function IconButton({
  icon,
  label,
  onClick,
  href,
  variant = "neutral",
  size = "md",
  type = "button",
  disabled = false,
  active = false,
  className = "",
  title: titleText,
  "aria-expanded": ariaExpanded,
}) {
  if (typeof label !== "string" || !label.trim()) {
    throw new Error("IconButton requires a non-empty label.");
  }

  const variantClass = variants.includes(variant) ? variant : "neutral";
  const sizeClass = size === "sm" ? "sm" : "md";
  const classes = [
    "ui-icon-button",
    `ui-icon-button--${variantClass}`,
    `ui-icon-button--${sizeClass}`,
    active && "is-active",
    disabled && "is-disabled",
    className,
  ].filter(Boolean).join(" ");
  const handleClick = (event) => {
    if (disabled) {
      event.preventDefault();
      event.stopPropagation();
      return;
    }
    onClick?.(event);
  };
  const content = <span className="ui-icon-button-icon" aria-hidden="true">{renderIcon(icon)}</span>;

  if (href) {
    return (
      <Link
        href={href}
        className={classes}
        aria-label={label}
        title={label}
        {...(titleText ? { title: titleText } : {})}
        aria-disabled={disabled || undefined}
        tabIndex={disabled ? -1 : undefined}
        onClick={handleClick}
      >
        {content}
      </Link>
    );
  }

  return (
    <button
      type={type}
      className={classes}
      aria-label={label}
      title={label}
      {...(titleText ? { title: titleText } : {})}
      aria-expanded={typeof ariaExpanded === "boolean" ? ariaExpanded : undefined}
      onClick={handleClick}
      disabled={disabled}
    >
      {content}
    </button>
  );
}
