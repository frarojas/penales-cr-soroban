import { useEffect, useState } from "react";
import { Check, Copy } from "lucide-react";

let lastAnnouncedCopyMsg = "";
const copyTimers = new WeakMap<HTMLButtonElement, number>();

function triggerCopyReport(button: HTMLButtonElement, ok: boolean) {
  const tip = button.nextElementSibling as HTMLElement | null;
  const prevTimer = copyTimers.get(button);
  if (prevTimer !== undefined) {
    window.clearTimeout(prevTimer);
  }

  button.removeAttribute("data-copied");
  button.removeAttribute("data-failed");

  let message = ok ? "Copiado" : "Error al copiar";
  if (message === lastAnnouncedCopyMsg) {
    message += "\u00A0";
  }
  lastAnnouncedCopyMsg = message;

  if (tip) {
    tip.textContent = "";
  }
  void button.offsetWidth;

  button.setAttribute(ok ? "data-copied" : "data-failed", "");
  button.dispatchEvent(
    new CustomEvent("copy-state-change", { detail: { ok } })
  );

  window.requestAnimationFrame(() => {
    if (tip) tip.textContent = message;
  });

  const timer = window.setTimeout(() => {
    button.removeAttribute("data-copied");
    button.removeAttribute("data-failed");
    button.dispatchEvent(
      new CustomEvent("copy-state-change", { detail: { ok: null } })
    );
    if (tip) tip.textContent = "";
  }, 2000);

  copyTimers.set(button, timer);
}

async function performCopy(button: HTMLButtonElement, target: HTMLElement) {
  const text = target.matches("input, textarea")
    ? (target as HTMLInputElement).value
    : target.innerText.trim();
  if (!text) return;

  try {
    await navigator.clipboard.writeText(text);
    triggerCopyReport(button, true);
  } catch {
    triggerCopyReport(button, false);
  }
}

let listenersInstalled = false;

function ensureGlobalCopyListeners() {
  if (listenersInstalled || typeof window === "undefined") return;
  listenersInstalled = true;

  if ("CommandEvent" in window) {
    document.addEventListener(
      "command",
      (event: Event) => {
        const cmdEvt = event as Event & {
          command?: string;
          source?: Element | null;
        };
        if (
          cmdEvt.command === "--copy" &&
          cmdEvt.source instanceof HTMLButtonElement &&
          event.target instanceof HTMLElement
        ) {
          void performCopy(cmdEvt.source, event.target);
        }
      },
      true
    );
  } else {
    document.addEventListener("click", (event: MouseEvent) => {
      if (event.defaultPrevented) return;
      const targetNode = event.target as Element | null;
      const button = targetNode?.closest(
        'button[command="--copy"]'
      ) as HTMLButtonElement | null;
      if (!button) return;
      const targetId = button.getAttribute("commandfor");
      if (!targetId) return;
      const targetEl = document.getElementById(targetId);
      if (targetEl) {
        void performCopy(button, targetEl);
      }
    });
  }
}

interface CopyIdButtonProps {
  targetId: string;
  ariaLabel: string;
}

export function CopyIdButton({ targetId, ariaLabel }: CopyIdButtonProps) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    ensureGlobalCopyListeners();
  }, []);

  return (
    <span className="copy-wrap">
      <button
        type="button"
        className="copy-button"
        aria-label={ariaLabel}
        ref={(el) => {
          if (!el) return;
          const handler = (e: Event) => {
            const detail = (e as CustomEvent<{ ok: boolean | null }>).detail;
            setCopied(detail.ok === true);
          };
          el.addEventListener("copy-state-change", handler);
        }}
        {...({ command: "--copy", commandfor: targetId } as Record<
          string,
          string
        >)}
      >
        {copied ? (
          <Check size={15} strokeWidth={2.3} aria-hidden="true" />
        ) : (
          <Copy size={15} strokeWidth={2} aria-hidden="true" />
        )}
      </button>
      <span className="copy-tip" role="status" />
    </span>
  );
}
