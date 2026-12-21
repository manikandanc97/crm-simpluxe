"use client";

import { useTheme } from "next-themes";
import { Sun, Moon } from "lucide-react";
import { useSyncExternalStore } from "react";

const emptySubscribe = () => () => {};

export default function ThemeToggle() {
  const { theme, setTheme, resolvedTheme } = useTheme();
  const mounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false
  );

  if (!mounted) {
    return (
      <button
        className="flex items-center justify-center w-10 h-10 rounded-xl border border-transparent text-sidebar-foreground/70 hover:text-sidebar-foreground hover:bg-muted/60 hover:border-border/60 transition-colors"
        aria-label="Toggle theme"
      >
        <Sun className="h-[17px] w-[17px] opacity-50" />
      </button>
    );
  }

  const isDark = (resolvedTheme || theme) === "dark";

  return (
    <button
      onClick={() => setTheme(isDark ? "light" : "dark")}
      className="flex items-center justify-center w-10 h-10 rounded-xl border border-transparent text-sidebar-foreground/70 hover:text-sidebar-foreground hover:bg-muted/60 hover:border-border/60 transition-all duration-150 cursor-pointer group outline-none"
      title={`Switch to ${isDark ? "light" : "dark"} mode`}
      aria-label="Toggle theme"
    >
      {isDark ? (
        <Sun className="h-[17px] w-[17px] text-amber-400 transition-all duration-300 group-hover:rotate-90 group-hover:scale-110" />
      ) : (
        <Moon className="h-[17px] w-[17px] text-slate-700 dark:text-slate-200 transition-all duration-300 group-hover:-rotate-20 group-hover:scale-110" />
      )}
    </button>
  );
}
