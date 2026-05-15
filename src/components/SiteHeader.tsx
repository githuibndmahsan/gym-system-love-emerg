import { Link, useRouterState } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Dumbbell, Menu, X } from "lucide-react";

const NAV = [
  { to: "/", label: "Home" },
  { to: "/classes", label: "Classes" },
  { to: "/trainers", label: "Trainers" },
  { to: "/schedule", label: "Schedule" },
  { to: "/pricing", label: "Pricing" },
  { to: "/contact", label: "Contact" },
] as const;

const themeOptions = [
  { id: "midnight", label: "Midnight", color: "#111827" },
  { id: "crimson", label: "Crimson", color: "#E53E3E" },
  { id: "sunrise", label: "Sunrise", color: "#F6E05E" },
  { id: "apex", label: "Apex", color: "#38B6FF" },
  { id: "ember", label: "Ember", color: "#FF7A1F" },
  { id: "verdant", label: "Verdant", color: "#4FD88F" },
  { id: "graphite", label: "Graphite", color: "#B16CFF" },
  { id: "aurora", label: "Aurora", color: "#4DD7FF" },
  { id: "alpine", label: "Alpine", color: "#F8FAFC" },
] as const;

export function SiteHeader() {
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  const [theme, setTheme] = useState("midnight");
  const path = useRouterState({ select: (s) => s.location.pathname });

  const applyTheme = (id: string) => {
    const root = document.documentElement;
    const body = document.body;
    themeOptions.forEach((option) => {
      root.classList.remove(`theme-${option.id}`);
      body.classList.remove(`theme-${option.id}`);
    });
    root.classList.add(`theme-${id}`);
    body.classList.add(`theme-${id}`);
    window.localStorage.setItem("ip-theme", id);
    setTheme(id);
  };

  useEffect(() => {
    const stored = window.localStorage.getItem("ip-theme") ?? "midnight";
    applyTheme(stored);
  }, []);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <header className={`fixed top-0 inset-x-0 z-50 transition-all duration-300 ${scrolled ? "py-2" : "py-4"}`}>
      <div className="mx-auto max-w-7xl px-4">
        <div className={`glass flex items-center justify-between gap-6 px-5 py-3 transition-all ${scrolled ? "rounded-full" : "rounded-2xl"}`}>
          <Link to="/" className="flex items-center gap-2.5 group">
            <div className="relative">
              <div className="absolute inset-0 ember-bg rounded-lg blur-md opacity-60 group-hover:opacity-100 transition" />
              <div className="relative ember-bg rounded-lg p-1.5">
                <Dumbbell className="size-4 text-background" strokeWidth={2.6} />
              </div>
            </div>
            <div className="font-display font-black text-lg tracking-tight leading-none">
              IRON<span className="ember-text">PULSE</span>
            </div>
          </Link>

          <nav className="hidden lg:flex items-center gap-1">
            {NAV.map((n) => {
              const active = path === n.to;
              return (
                <Link
                  key={n.to}
                  to={n.to}
                  className={`relative px-4 py-2 text-xs font-semibold uppercase tracking-widest transition-all duration-300 transform rounded-full ${
                    active
                      ? "text-primary shadow-[0_16px_40px_-24px_rgba(0,0,0,0.65)]"
                      : "text-muted-foreground hover:text-foreground hover:-translate-y-1 hover:scale-[1.08] hover:shadow-[0_20px_48px_-30px_rgba(0,0,0,0.6)] hover:bg-[var(--glass-bg)]"
                  }`}
                >
                  {n.label}
                  {active && (
                    <span className="absolute inset-x-3 -bottom-px h-px ember-bg" />
                  )}
                </Link>
              );
            })}
          </nav>

          <div className="hidden lg:flex items-center gap-3">
            <div className="flex items-center gap-2 rounded-full border px-3 py-2 shadow-glass border-[var(--border)] bg-[var(--glass-bg)]">
              {themeOptions.map((option) => (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => applyTheme(option.id)}
                  className={`w-4 h-4 rounded-full transition-all ${theme === option.id ? "ring-2 ring-[var(--accent)]" : "ring-1 ring-[var(--border)]"}`}
                  style={{ background: option.color }}
                  aria-label={`Switch to ${option.label} theme`}
                />
              ))}
            </div>
            <Link to="/admin" className="text-xs font-semibold uppercase tracking-widest text-muted-foreground hover:text-foreground transition-colors px-3">
              Admin
            </Link>
            <Link to="/admin" className="btn-ember text-xs">Profile Studio</Link>
          </div>

          <button onClick={() => setOpen((o) => !o)} className="lg:hidden text-foreground p-2" aria-label="Menu">
            {open ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>

        {open && (
          <div className="lg:hidden mt-2 glass-strong rounded-2xl p-4 reveal">
            <div className="flex flex-col gap-1">
              {NAV.map((n) => (
                <Link key={n.to} to={n.to} onClick={() => setOpen(false)}
                  className={`px-4 py-3 rounded-lg text-sm font-semibold uppercase tracking-wider ${
                    path === n.to ? "text-primary bg-[var(--glass-bg)]" : "text-muted-foreground"
                  }`}>
                  {n.label}
                </Link>
              ))}
              <Link to="/admin" onClick={() => setOpen(false)} className="px-4 py-3 rounded-lg text-sm font-semibold uppercase tracking-wider text-muted-foreground">Admin</Link>
              <Link to="/admin" onClick={() => setOpen(false)} className="btn-ember justify-center mt-2 text-xs">Profile Studio</Link>
            </div>
          </div>
        )}
      </div>
    </header>
  );
}