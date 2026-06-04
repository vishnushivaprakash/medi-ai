import { useState, useEffect, useRef } from "react";
import { Navbar } from "./components/Navbar";
import { PatientDashboard } from "./components/PatientDashboard";
import { CaregiverDashboard } from "./components/CaregiverDashboard";
import { AdminDashboard } from "./components/AdminDashboard";
import { IoTSimulator } from "./components/IoTSimulator";
import { WS_BASE } from "./utils/api";


function App() {
  const [activeTab, setActiveTab] = useState<string>("patient");
  const [darkMode, setDarkMode] = useState<boolean>(true);
  const [highContrast, setHighContrast] = useState<boolean>(false);
  const [fontScale, setFontScale] = useState<"normal" | "large" | "xl">("normal");
  
  // Real-time synchronization message channel
  const [latestWsMessage, setLatestWsMessage] = useState<any>(null);
  const wsClient = useRef<WebSocket | null>(null);

  // Initialize global WS client to capture events across widgets
  useEffect(() => {
    const connectGlobalWS = () => {
      const socket = new WebSocket(WS_BASE);
      wsClient.current = socket;

      socket.onopen = () => {
        console.log("Global Dashboard WebSocket connected.");
      };

      socket.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          setLatestWsMessage(data);
        } catch (e) {
          console.error("Global WebSocket parse error", e);
        }
      };

      socket.onclose = () => {
        setTimeout(connectGlobalWS, 4000);
      };
    };

    connectGlobalWS();

    return () => {
      if (wsClient.current) wsClient.current.close();
    };
  }, []);

  // Update body dark class
  useEffect(() => {
    const body = document.body;
    if (darkMode) {
      body.classList.add("dark");
    } else {
      body.classList.remove("dark");
    }
  }, [darkMode]);

  // Determine font scaling typography classes
  const getTypographyClass = () => {
    switch (fontScale) {
      case "large":
        return "text-lg md:text-xl font-medium";
      case "xl":
        return "text-xl md:text-2xl font-bold";
      default:
        return "";
    }
  };

  const handleRefreshTrigger = () => {
    // Force a dummy trigger to reload schedules in child
    setLatestWsMessage({ event: "pill_taken_confirmed_log", timestamp: new Date().toISOString() });
  };

  return (
    <div className={`min-h-screen flex flex-col font-sans transition-colors duration-300 ${
      darkMode ? "bg-slate-950 text-slate-100" : "bg-slate-50 text-slate-950"
    } ${highContrast ? "high-contrast-mode" : ""} ${getTypographyClass()}`}>
      
      {/* Sleek top Navigation bar with theme toggles */}
      <Navbar
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        darkMode={darkMode}
        setDarkMode={setDarkMode}
        highContrast={highContrast}
        setHighContrast={setHighContrast}
        fontScale={fontScale}
        setFontScale={setFontScale}
      />

      {/* Main Grid structure: Left 2/3 is active console, Right 1/3 is hardware simulator */}
      <main className="flex-1 w-full max-w-7xl mx-auto px-4 py-6 grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        
        {/* Dynamic Dashboard Console switcher (Left Columns) */}
        <div className="lg:col-span-2 flex flex-col gap-6">
          {activeTab === "patient" && (
            <PatientDashboard 
              patientId="P001" 
              wsMessage={latestWsMessage}
              onRefreshData={handleRefreshTrigger}
            />
          )}
          {activeTab === "caregiver" && (
            <CaregiverDashboard 
              patientId="P001" 
              wsMessage={latestWsMessage}
              onRefreshData={handleRefreshTrigger}
            />
          )}
          {activeTab === "admin" && (
            <AdminDashboard />
          )}
        </div>

        {/* Static ESP32 hardware simulator (Right Column) */}
        <div className="lg:sticky lg:top-24">
          <div className="mb-4">
            <span className="text-[10px] text-brand-500 font-bold uppercase tracking-widest block">IoT Device Node</span>
            <h3 className="font-extrabold text-sm text-slate-500 dark:text-slate-400">Virtual ESP32 Pill Dispenser</h3>
          </div>
          <IoTSimulator onEventTriggered={handleRefreshTrigger} />
          
          <div className="mt-4 p-4 rounded-2xl bg-white/40 dark:bg-slate-900/40 border border-slate-200/30 dark:border-slate-800/50 text-[11px] text-slate-400 leading-relaxed shadow-sm">
            <span className="font-bold text-slate-700 dark:text-slate-300 block mb-2">⚡ Quick Start Guide</span>
            <ol className="flex flex-col gap-1.5 list-none pl-0">
              <li className="flex gap-2"><span className="font-bold text-brand-500 w-4 flex-shrink-0">1.</span>Use <strong className="text-slate-600 dark:text-slate-300">Schedule a Pill Dose</strong> on the right to pick a time &amp; pill, then click <em>Add to Schedule</em>.</li>
              <li className="flex gap-2"><span className="font-bold text-brand-500 w-4 flex-shrink-0">2.</span>Or click <strong className="text-slate-600 dark:text-slate-300">Dispense</strong> on any pending item in the Patient Dashboard.</li>
              <li className="flex gap-2"><span className="font-bold text-brand-500 w-4 flex-shrink-0">3.</span>The servo disc will spin, the LED flashes, and the buzzer activates.</li>
              <li className="flex gap-2"><span className="font-bold text-brand-500 w-4 flex-shrink-0">4.</span>Press <strong className="text-slate-600 dark:text-slate-300">Confirm Taken</strong> on the alarm card to log the dose.</li>
            </ol>
          </div>
        </div>

      </main>

      {/* Footer disclaimers */}
      <footer className="py-6 border-t border-slate-200/50 dark:border-slate-800/60 bg-white/40 dark:bg-slate-950/20 text-center text-xs text-slate-400">
        <p>© 2026 MediAI – Intelligent Medication Assistant & Smart Pill Dispenser.</p>
        <p className="mt-1 text-[10px] text-slate-500">For demonstration purposes only. Consult medical experts for clinical guidance.</p>
      </footer>

    </div>
  );
}

export default App;
