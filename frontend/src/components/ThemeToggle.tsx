import { useTheme } from "../theme/ThemeProvider";

interface Props {
  className?: string;
}

export default function ThemeToggle({ className = "" }: Props) {
  const { theme, toggleTheme } = useTheme();
  const nextTheme = theme === "dark" ? "light" : "dark";

  return (
    <button
      className={`theme-toggle ${className}`.trim()}
      type="button"
      aria-label={`Switch to ${nextTheme} theme`}
      aria-pressed={theme === "light"}
      onClick={toggleTheme}
    >
      <svg aria-hidden="true" viewBox="0 0 20 20" fill="none">
        {theme === "dark" ? (
          <path d="M10 2.5v2m0 11v2m7.5-7.5h-2m-11 0h-2m12.303-5.303-1.414 1.414M6.611 13.389l-1.414 1.414m10.606 0-1.414-1.414M6.611 6.611 5.197 5.197M14.25 10a4.25 4.25 0 1 1-8.5 0 4.25 4.25 0 0 1 8.5 0Z" />
        ) : (
          <path d="M16.4 12.1A6.7 6.7 0 0 1 7.9 3.6a6.8 6.8 0 1 0 8.5 8.5Z" />
        )}
      </svg>
      <span>{theme === "dark" ? "Light" : "Dark"}</span>
    </button>
  );
}
