import React from "react";
import { Activity, Moon, Sun, Eye, Type } from "lucide-react";

interface NavbarProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
  darkMode: boolean;
  setDarkMode: (val: boolean) => void;
  highContrast: boolean;
  setHighContrast: (val: boolean) => void;
  fontScale: "normal" | "large" | "xl";
  setFontScale: (scale: "normal" | "large" | "xl") => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  activeTab,
  setActiveTab,
  darkMode,
  setDarkMode,
  highContrast,
  setHighContrast,
  fontScale,
  setFontScale
}) => {
  const tabs = [
    { id: "patient", name: "Patient Dashboard" },
    { id: "caregiver", name: "Caregiver Console" },
    { id: "admin", name: "Admin Control" }
  ];

  const toggleFontScale = () => {
    if (fontScale === "normal") setFontScale("large");
    else if (fontScale === "large") setFontScale("xl");
    else setFontScale("normal");
  };

  return (
    <nav className="glass-card rounded-none border-t-0 border-x-0 border-b border-slate-200/60 dark:border-slate-800/80 px-6 py-4 sticky top-0 z-50">
      <div className="max-w-7xl mx-auto flex flex-col sm:flex-row justify-between items-center gap-4">
        
        {/* Brand Logo */}
        <div className="flex items-center gap-2">
          <div className="w-10 h-10 rounded-xl bg-brand-500 flex items-center justify-center text-white shadow-md shadow-brand-400/30">
            <Activity className="w-5 h-5" />
          </div>
          <div>
            <span className="font-extrabold text-xl tracking-tight text-slate-800 dark:text-slate-100 font-sans">
              Medi<span className="text-brand-500">AI</span>
            </span>
            <span className="text-[10px] text-slate-400 block font-semibold tracking-wider uppercase">Smart Healthcare</span>
          </div>
        </div>

        {/* Dashboard Tabs */}
        <div className="flex bg-slate-100 dark:bg-slate-900/60 p-1 rounded-xl border border-slate-200/50 dark:border-slate-800/60">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`px-4 py-2 rounded-lg text-xs font-bold transition-all ${
                activeTab === tab.id
                  ? "bg-white dark:bg-slate-800 text-brand-600 dark:text-brand-400 shadow-sm"
                  : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
              }`}
            >
              {tab.name}
            </button>
          ))}
        </div>

        {/* Accessibility & Theme Controls */}
        <div className="flex items-center gap-2">
          {/* Font Scale Button */}
          <button
            onClick={toggleFontScale}
            className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/80 text-slate-500 dark:text-slate-400 flex items-center gap-1 text-xs font-bold"
            title="Adjust text size (Elderly Friendly)"
          >
            <Type className="w-4 h-4" />
            <span className="capitalize">{fontScale} Text</span>
          </button>

          {/* High Contrast Mode Button */}
          <button
            onClick={() => setHighContrast(!highContrast)}
            className={`p-2.5 rounded-xl border transition-all ${
              highContrast
                ? "bg-black text-white border-white"
                : "border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/80"
            }`}
            title="Toggle high contrast (Large Texts)"
          >
            <Eye className="w-4 h-4" />
          </button>

          {/* Dark / Light Toggle */}
          <button
            onClick={() => setDarkMode(!darkMode)}
            className="p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800/80"
            title="Toggle theme mode"
          >
            {darkMode ? <Sun className="w-4 h-4 text-amber-500" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>

      </div>
    </nav>
  );
};
