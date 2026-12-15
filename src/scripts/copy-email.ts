export interface CopyEmailControllerOptions {
  root: Document | HTMLElement;
  statusElement?: HTMLElement | null;
  resetDelayMs?: number;
}

/**
 * Copies text using the async Clipboard API with a hidden-textarea fallback
 * for non-HTTPS contexts (such as local mobile testing over HTTP).
 */
export async function copyTextToClipboard(
  text: string,
  focusReturnTarget?: HTMLElement | null,
): Promise<void> {
  const clipboard = typeof navigator !== "undefined" ? navigator.clipboard : undefined;
  if (clipboard?.writeText) {
    await clipboard.writeText(text);
    return;
  }

  const field = document.createElement("textarea");
  field.value = text;
  field.style.cssText = "position:fixed;left:0;top:0;opacity:0;pointer-events:none";
  field.readOnly = true;
  document.body.append(field);

  try {
    field.select();
    field.setSelectionRange(0, field.value.length);
    if (!document.execCommand("copy")) {
      throw new Error("Copy failed");
    }
  } finally {
    field.remove();
    focusReturnTarget?.focus({ preventScroll: true });
  }
}

/**
 * Scoped controller for `[data-copy-email]` buttons inside a given root.
 */
export function createCopyEmailController(options: CopyEmailControllerOptions) {
  const { root, statusElement, resetDelayMs = 2000 } = options;
  const controller = new AbortController();
  const { signal } = controller;

  type ButtonState = {
    timer?: ReturnType<typeof setTimeout>;
    copying: boolean;
  };
  const buttonStates = new Map<HTMLButtonElement, ButtonState>();

  const resolveStatus = () =>
    statusElement ?? root.querySelector<HTMLElement>("[data-copy-email-status]");

  root.querySelectorAll<HTMLButtonElement>("[data-copy-email]").forEach((button) => {
    button.classList.remove("is-copied");
  });

  const initialStatus = resolveStatus();
  if (initialStatus) {
    initialStatus.textContent = "";
  }

  root.addEventListener(
    "click",
    async (event) => {
      const target = event.target as Element | null;
      const button = target?.closest<HTMLButtonElement>("[data-copy-email]") ?? null;
      if (!button) return;
      if (
        typeof (root as HTMLElement).contains === "function" &&
        (typeof document === "undefined" || root !== document) &&
        !root.contains(button)
      ) {
        return;
      }

      const email = button.dataset.copyEmail;
      if (!email) return;

      let state = buttonStates.get(button);
      if (!state) {
        state = { copying: false };
        buttonStates.set(button, state);
      }

      if (state.copying) return;
      state.copying = true;

      if (state.timer !== undefined) {
        clearTimeout(state.timer);
        state.timer = undefined;
      }

      const status = resolveStatus();

      try {
        await copyTextToClipboard(email, button);
        if (signal.aborted) return;

        button.classList.add("is-copied");
        if (status) {
          status.textContent = button.dataset.success ?? "";
        }

        state.timer = setTimeout(() => {
          state.timer = undefined;
          if (signal.aborted) return;
          button.classList.remove("is-copied");
          if (status) {
            status.textContent = "";
          }
        }, resetDelayMs);
      } catch {
        if (signal.aborted) return;
        button.classList.remove("is-copied");
        if (status) {
          status.textContent = button.dataset.error ?? "";
        }
      } finally {
        state.copying = false;
      }
    },
    { signal },
  );

  return {
    disconnect() {
      controller.abort();
      for (const [button, state] of buttonStates.entries()) {
        if (state.timer !== undefined) {
          clearTimeout(state.timer);
        }
        button.classList.remove("is-copied");
      }
      buttonStates.clear();
    },
  };
}
