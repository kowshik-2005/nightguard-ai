import { motion } from "motion/react";
import { useState, type ReactNode, type ComponentProps } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import * as Tooltip from "@radix-ui/react-tooltip";
import { Slot } from "@radix-ui/react-slot";
import { cva } from "class-variance-authority";
import { X, AlertCircle } from "lucide-react";
export const human = (text?: string | null) =>
  text?.replaceAll("_", " ").replaceAll("-", " ") || "Unavailable";
export const short = (value?: string | null) =>
  value?.slice(0, 10) ?? "Unbound";
export function Status({ value }: { value?: string | null }) {
  const color = [
    "verified_live",
    "done",
    "clean",
    "captured",
    "Connected",
  ].includes(value ?? "")
    ? "green"
    : ["failed", "denied", "invalid", "rejected"].includes(value ?? "")
      ? "red"
      : [
            "stale",
            "blocked",
            "review_required",
            "pending_review",
            "pending_approval",
            "unconfirmed",
          ].includes(value ?? "")
        ? "amber"
        : "";
  return (
    <motion.span
      key={value}
      initial={{ opacity: 0.75 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.14 }}
      className={"status " + color}
    >
      {human(value)}
    </motion.span>
  );
}
const variant = cva("btn", { variants: { primary: { true: "primary" } } });
export function Button({
  asChild,
  primary,
  className,
  ...props
}: ComponentProps<"button"> & { asChild?: boolean; primary?: boolean }) {
  const Comp = asChild ? Slot : "button";
  return <Comp className={variant({ primary, className })} {...props} />;
}
export function IconButton({
  label,
  ...rest
}: ComponentProps<"button"> & { label: string }) {
  return (
    <Tooltip.Root>
      <Tooltip.Trigger asChild>
        <button type="button" className="icon" aria-label={label} {...rest} />
      </Tooltip.Trigger>
      <Tooltip.Portal>
        <Tooltip.Content className="tip" sideOffset={5}>
          {label}
        </Tooltip.Content>
      </Tooltip.Portal>
    </Tooltip.Root>
  );
}
export function Modal({
  title,
  description,
  open,
  close,
  children,
}: {
  title: string;
  description: string;
  open: boolean;
  close: () => void;
  children: ReactNode;
}) {
  return (
    <Dialog.Root open={open} onOpenChange={(v) => !v && close()}>
      <Dialog.Portal>
        <Dialog.Overlay className="veil" />
        <Dialog.Content className="modal">
          <Dialog.Title>{title}</Dialog.Title>
          <Dialog.Description>{description}</Dialog.Description>
          <Dialog.Close aria-label="Close" className="icon close">
            <X size={18} />
          </Dialog.Close>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
export function Notice({ children }: { children: ReactNode }) {
  return (
    <div className="notice" role="status">
      <AlertCircle size={17} />
      <span>{children}</span>
    </div>
  );
}
export function Fields({ entries }: { entries: Record<string, ReactNode> }) {
  return (
    <dl className="fields">
      {Object.entries(entries).map(([k, v]) => (
        <div key={k}>
          <dt>{k}</dt>
          <dd>{v ?? "Unknown"}</dd>
        </div>
      ))}
    </dl>
  );
}
export function Skeleton() {
  return (
    <div role="status" className="skeleton">
      Reading evidence…
    </div>
  );
}
export function Export({ name, content }: { name: string; content: string }) {
  return (
    <button
      className="btn"
      onClick={() => {
        const a = document.createElement("a");
        a.href = URL.createObjectURL(
          new Blob([content], { type: "text/plain" }),
        );
        a.download = name;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 1000);
      }}
    >
      Export {name.split(".").pop()?.toUpperCase()}
    </button>
  );
}
export function Json({
  value,
  title = "Inspect record",
}: {
  value: unknown;
  title?: string;
}) {
  const [open, set] = useState(false);
  return (
    <details onToggle={(e) => set(e.currentTarget.open)}>
      <summary>{title}</summary>
      {open && (
        <motion.pre
          initial={{ y: -4 }}
          animate={{ y: 0 }}
          transition={{ duration: 0.13 }}
        >
          {JSON.stringify(value, null, 2)}
        </motion.pre>
      )}
    </details>
  );
}
