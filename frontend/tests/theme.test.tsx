import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, beforeEach } from "vitest";
import ThemeToggle from "../src/components/ThemeToggle";
import { ThemeProvider } from "../src/theme/ThemeProvider";

describe("theme preference", () => {
  beforeEach(() => {
    window.localStorage.clear();
    document.documentElement.dataset.theme = "dark";
  });

  it("switches themes and restores the saved choice after remount", () => {
    const first = render(
      <ThemeProvider><ThemeToggle /></ThemeProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Switch to light theme" }));
    expect(document.documentElement.dataset.theme).toBe("light");
    expect(window.localStorage.getItem("scholar-theme")).toBe("light");
    first.unmount();

    render(<ThemeProvider><ThemeToggle /></ThemeProvider>);
    expect(document.documentElement.dataset.theme).toBe("light");
    expect(screen.getByRole("button", { name: "Switch to dark theme" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });
});
