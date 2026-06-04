import React, { useState, useEffect, useRef } from "react";
import { WS_BASE, api } from "../utils/api";
import {
  Cpu,
  RotateCw,
  Volume2,
  VolumeX,
  ShieldAlert,
  CheckCircle2,
  XCircle,
  Clock,
  Pill,
  AlarmClock,
  ChevronDown,
  Zap,
  CircleDot,
  Calendar,
} from "lucide-react";

interface IoTSimulatorProps {
  onEventTriggered?: () => void;
}

// Pill compartment configuration
const COMPARTMENTS: Record<number, { name: string; color: string; icon: string }> = {
  1: { name: "Metformin", color: "#4d7cff", icon: "💊" },
  2: { name: "Aspirin", color: "#f59e0b", icon: "🔴" },
  3: { name: "Lisinopril", color: "#10b981", icon: "🟢" },
  4: { name: "Amoxicillin", color: "#ec4899", icon: "🟣" },
};

export const IoTSimulator: React.FC<IoTSimulatorProps> = ({ onEventTriggered }) => {
  const [status, setStatus] = useState("Disconnected");
  const [led, setLed] = useState<"OFF" | "BLUE_FLASH" | "GREEN" | "RED">("OFF");
  const [buzzer, setBuzzer] = useState(false);
  const [servoAngle, setServoAngle] = useState(0);
  const [activeCompartment, setActiveCompartment] = useState<number | null>(null);
  const [activeMedication, setActiveMedication] = useState<string>("");
  const [activeScheduleId, setActiveScheduleId] = useState<string>("");
  const [soundEnabled, setSoundEnabled] = useState(true);

  // Schedule creator state
  const [scheduleDate, setScheduleDate] = useState<string>(() => {
    const now = new Date();
    return now.toISOString().split("T")[0];
  });
  const [scheduleTime, setScheduleTime] = useState<string>(() => {
    const now = new Date();
    now.setMinutes(now.getMinutes() + 5);
    return now.toTimeString().slice(0, 5);
  });
  const [selectedCompartment, setSelectedCompartment] = useState<number>(1);
  const [scheduleSaving, setScheduleSaving] = useState(false);
  const [scheduleSuccess, setScheduleSuccess] = useState<string | null>(null);
  const [showScheduler, setShowScheduler] = useState(true);

  // Pill stock
  const [compartmentStocks, setCompartmentStocks] = useState<Record<number, number>>({
    1: 45,
    2: 60,
    3: 30,
    4: 20,
  });

  const ws = useRef<WebSocket | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const buzzerIntervalRef = useRef<number | null>(null);
  const scheduleTimerRef = useRef<number | null>(null);

  // Audio helpers
  const initAudio = () => {
    if (!audioCtxRef.current) {
      audioCtxRef.current = new (window.AudioContext || (window as any).webkitAudioContext)();
    }
  };

  const playBuzzerBeep = () => {
    if (!soundEnabled || !audioCtxRef.current) return;
    try {
      const ctx = audioCtxRef.current;
      const osc = ctx.createOscillator();
      const gainNode = ctx.createGain();
      osc.type = "square";
      osc.frequency.setValueAtTime(880, ctx.currentTime);
      gainNode.gain.setValueAtTime(0.08, ctx.currentTime);
      gainNode.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.3);
      osc.connect(gainNode);
      gainNode.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.35);
    } catch (e) {
      console.error("Audio error", e);
    }
  };

  const playSuccessChime = () => {
    if (!soundEnabled || !audioCtxRef.current) return;
    try {
      const ctx = audioCtxRef.current;
      [523, 659, 784].forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, ctx.currentTime + i * 0.12);
        gain.gain.setValueAtTime(0.1, ctx.currentTime + i * 0.12);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + i * 0.12 + 0.25);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(ctx.currentTime + i * 0.12);
        osc.stop(ctx.currentTime + i * 0.12 + 0.3);
      });
    } catch (e) { /* ignore */ }
  };

  // WebSocket
  useEffect(() => {
    const connectWS = () => {
      const socket = new WebSocket(WS_BASE);
      ws.current = socket;

      socket.onopen = () => {
        setStatus("Connected");
        syncDeviceState("OFF", false, 0);
      };

      socket.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          if (data.event === "command_dispense") {
            const comp = data.compartment;
            setActiveCompartment(comp);
            setActiveMedication(data.medication);
            setActiveScheduleId(data.schedule_id);
            setLed("BLUE_FLASH");
            setBuzzer(true);
            const angle = comp === 1 ? 45 : comp === 2 ? 135 : comp === 3 ? 225 : 315;
            setServoAngle(angle);
            setCompartmentStocks((prev) => ({
              ...prev,
              [comp]: Math.max(0, prev[comp] - 1),
            }));
            initAudio();
          }
        } catch (e) {
          console.error("WebSocket message parse error", e);
        }
      };

      socket.onerror = () => setStatus("Error");
      socket.onclose = () => {
        setStatus("Disconnected");
        setTimeout(connectWS, 3000);
      };
    };

    // connectWS(); // Disabled to simulate disconnected state
    return () => {
      if (ws.current) ws.current.close();
      if (scheduleTimerRef.current) clearTimeout(scheduleTimerRef.current);
    };
  }, []);

  const syncDeviceState = (currLed: string, currBuzz: boolean, currAngle: number) => {
    if (ws.current && ws.current.readyState === WebSocket.OPEN) {
      ws.current.send(
        JSON.stringify({
          event: "device_status",
          led: currLed,
          buzzer: currBuzz,
          servo_angle: currAngle,
          last_dispensed: activeMedication || "None",
        })
      );
    }
  };

  useEffect(() => {
    syncDeviceState(led, buzzer, servoAngle);
  }, [led, buzzer, servoAngle]);

  // Buzzer beep loop
  useEffect(() => {
    if (buzzer && soundEnabled) {
      initAudio();
      buzzerIntervalRef.current = window.setInterval(playBuzzerBeep, 800);
    } else {
      if (buzzerIntervalRef.current) {
        clearInterval(buzzerIntervalRef.current);
        buzzerIntervalRef.current = null;
      }
    }
    return () => {
      if (buzzerIntervalRef.current) clearInterval(buzzerIntervalRef.current);
    };
  }, [buzzer, soundEnabled]);

  // Confirm pill taken
  const handlePillTaken = () => {
    if (!buzzer && led !== "BLUE_FLASH") return;
    initAudio();
    playSuccessChime();
    setBuzzer(false);
    setLed("GREEN");

    if (ws.current && ws.current.readyState === WebSocket.OPEN) {
      ws.current.send(
        JSON.stringify({
          event: "pill_taken_ack",
          compartment: activeCompartment,
          medication: activeMedication,
          schedule_id: activeScheduleId,
        })
      );
    }

    if (onEventTriggered) onEventTriggered();

    setTimeout(() => {
      setLed("OFF");
      setServoAngle(0);
      setActiveCompartment(null);
    }, 3000);
  };

  const handleMissedDose = () => {
    if (!buzzer) return;
    setBuzzer(false);
    setLed("RED");

    if (ws.current && ws.current.readyState === WebSocket.OPEN) {
      ws.current.send(
        JSON.stringify({
          event: "pill_missed_ack",
          compartment: activeCompartment,
          medication: activeMedication,
        })
      );
    }

    setTimeout(() => {
      setLed("OFF");
      setServoAngle(0);
      setActiveCompartment(null);
    }, 4000);
  };

  // ── Schedule builder ──────────────────────────────────────────────
  const handleAddSchedule = async () => {
    setScheduleSaving(true);
    setScheduleSuccess(null);
    try {
      // Build datetime from selected date and time
      const [year, month, day] = scheduleDate.split("-").map(Number);
      const [hours, minutes] = scheduleTime.split(":").map(Number);
      const scheduledDate = new Date(year, month - 1, day, hours, minutes, 0, 0);

      const pillName = COMPARTMENTS[selectedCompartment].name;

      await api.createSchedule({
        patient_id: "P001",
        medication_name: pillName,
        dosage: "1 tablet",
        compartment: selectedCompartment,
        scheduled_time: scheduledDate.toISOString(),
        status: "PENDING",
      });

      setScheduleSuccess(`✓ "${pillName}" scheduled for ${scheduleTime}`);
      if (onEventTriggered) onEventTriggered();

      // Auto-clear success message
      setTimeout(() => setScheduleSuccess(null), 4000);
    } catch (e) {
      setScheduleSuccess("❌ Failed to save schedule. Is the backend running?");
      setTimeout(() => setScheduleSuccess(null), 4000);
    } finally {
      setScheduleSaving(false);
    }
  };

  // Quick test dispense
  const handleQuickDispense = (comp: number) => {
    if (ws.current && ws.current.readyState === WebSocket.OPEN) {
      initAudio();
      ws.current.send(
        JSON.stringify({
          event: "dispense_request",
          compartment: comp,
          medication: COMPARTMENTS[comp].name,
          schedule_id: `quick-${comp}`,
        })
      );
    }
  };

  // LED styling
  const ledStyle =
    led === "GREEN"
      ? "bg-emerald-500 shadow-[0_0_18px_4px_rgba(16,185,129,0.7)] border-emerald-300"
      : led === "RED"
      ? "bg-red-500 shadow-[0_0_18px_4px_rgba(239,68,68,0.7)] border-red-300"
      : led === "BLUE_FLASH"
      ? "bg-brand-500 shadow-[0_0_18px_4px_rgba(77,124,255,0.7)] border-brand-300 animate-ping"
      : "bg-slate-400 dark:bg-slate-600 border-slate-300 dark:border-slate-700";

  const statusColor =
    status === "Connected"
      ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400"
      : "bg-red-100 text-red-700 dark:bg-red-950/40 dark:text-red-400";

  return (
    <div className="glass-card border-brand-500/30 overflow-hidden relative glow-card flex flex-col">
      {/* ── Header ─────────────────────────────────────────────────── */}
      <div className="flex items-center justify-between px-5 pt-4 pb-3 border-b border-slate-200/50 dark:border-slate-800/60">
        <div className="flex items-center gap-2">
          <Cpu
            className={`w-5 h-5 ${
              status === "Connected" ? "text-emerald-500 animate-pulse" : "text-red-500"
            }`}
          />
          <div>
            <h3 className="font-bold text-slate-800 dark:text-slate-100 text-sm leading-tight">
              Virtual ESP32 Dispenser
            </h3>
            <p className="text-[10px] text-slate-400">Hardware Simulation Node</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => { initAudio(); setSoundEnabled(!soundEnabled); }}
            className="p-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors"
            title={soundEnabled ? "Mute buzzer" : "Unmute buzzer"}
          >
            {soundEnabled ? (
              <Volume2 className="w-3.5 h-3.5 text-slate-500" />
            ) : (
              <VolumeX className="w-3.5 h-3.5 text-red-500" />
            )}
          </button>
          <span className={`text-[11px] px-2.5 py-1 rounded-full font-semibold ${statusColor}`}>
            {status}
          </span>
        </div>
      </div>

      {/* ── Body ───────────────────────────────────────────────────── */}
      <div className="flex flex-col gap-4 p-5">

        {/* ── Servo Visualizer ───────────────────────────────────── */}
        <div className="flex items-center gap-4 bg-slate-50/70 dark:bg-slate-900/40 rounded-2xl p-4 border border-slate-200/40 dark:border-slate-800/40">
          {/* Spinning disc */}
          <div className="relative flex-shrink-0">
            <div
              className="w-24 h-24 rounded-full border-4 border-slate-300 dark:border-slate-700 flex items-center justify-center relative transition-transform duration-700"
              style={{ transform: `rotate(${servoAngle}deg)` }}
            >
              <div className="absolute inset-0 border-t-2 border-slate-300/30 dark:border-slate-700/30 transform rotate-45 rounded-full" />
              <div className="absolute inset-0 border-t-2 border-slate-300/30 dark:border-slate-700/30 transform rotate-135 rounded-full" />
              <div className="w-1.5 h-10 bg-brand-500 dark:bg-brand-400 rounded-t-full absolute bottom-1/2 origin-bottom" />
              <div className="w-7 h-7 rounded-full bg-white dark:bg-slate-800 border-2 border-slate-300 dark:border-slate-700 flex items-center justify-center z-10 shadow-sm">
                <RotateCw className="w-3 h-3 text-slate-400 animate-spin-slow" />
              </div>
              <span className="absolute top-0.5 text-[9px] font-bold text-slate-400">C1</span>
              <span className="absolute right-0.5 text-[9px] font-bold text-slate-400">C2</span>
              <span className="absolute bottom-0.5 text-[9px] font-bold text-slate-400">C3</span>
              <span className="absolute left-0.5 text-[9px] font-bold text-slate-400">C4</span>
            </div>
          </div>

          {/* Status info */}
          <div className="flex flex-col gap-2 flex-1 min-w-0">
            {/* LED status */}
            <div className="flex items-center gap-2">
              <div className={`w-3 h-3 rounded-full border flex-shrink-0 transition-all duration-300 ${ledStyle}`} />
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-400 truncate">
                {led === "BLUE_FLASH"
                  ? `Dispensing C${activeCompartment}…`
                  : led === "GREEN"
                  ? "Pill confirmed ✓"
                  : led === "RED"
                  ? "Dose missed ✗"
                  : "Idle — ready"}
              </span>
            </div>

            {/* Rotation info */}
            <div className="text-[11px] text-slate-400 dark:text-slate-500">
              Servo: <span className="font-bold text-slate-600 dark:text-slate-300">{servoAngle}°</span>
              {activeCompartment && (
                <span className="ml-1.5 font-semibold text-brand-500">
                  → Comp {activeCompartment} ({COMPARTMENTS[activeCompartment]?.name})
                </span>
              )}
            </div>

            {/* Stock mini-grid */}
            <div className="grid grid-cols-2 gap-1 mt-0.5">
              {Object.entries(compartmentStocks).map(([comp, qty]) => (
                <div
                  key={comp}
                  className="flex items-center gap-1 px-2 py-0.5 rounded-lg bg-white/60 dark:bg-slate-800/60 border border-slate-200/40 dark:border-slate-700/40"
                >
                  <span className="text-[10px]">{COMPARTMENTS[Number(comp)].icon}</span>
                  <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 truncate flex-1">
                    C{comp}
                  </span>
                  <span
                    className={`text-[10px] font-bold ${
                      qty < 5 ? "text-red-500" : "text-emerald-600 dark:text-emerald-400"
                    }`}
                  >
                    {qty}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* ── Alert / Status card ────────────────────────────────── */}
        {buzzer ? (
          <div className="bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/50 rounded-xl p-4 flex items-start gap-3 buzzer-alert">
            <ShieldAlert className="w-5 h-5 text-red-500 flex-shrink-0 mt-0.5" />
            <div className="flex-1 min-w-0">
              <p className="text-xs font-bold text-red-800 dark:text-red-400 uppercase tracking-wide">
                Alarm — Dispensing Now!
              </p>
              <p className="text-xs text-red-700 dark:text-red-300 mt-0.5">
                Compartment&nbsp;<strong>{activeCompartment}</strong> open for&nbsp;
                <strong>{activeMedication}</strong>
              </p>
              <div className="flex gap-2 mt-3">
                <button
                  onClick={handlePillTaken}
                  className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold transition-all active:scale-95"
                >
                  <CheckCircle2 className="w-3.5 h-3.5" /> Confirm Taken
                </button>
                <button
                  onClick={handleMissedDose}
                  className="px-3 py-2 bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 rounded-lg text-xs font-medium transition-all"
                >
                  <XCircle className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div
            className={`rounded-xl px-4 py-3 text-center text-xs font-semibold border transition-all ${
              led === "GREEN"
                ? "bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900/50 text-emerald-700 dark:text-emerald-400"
                : led === "RED"
                ? "bg-red-50 dark:bg-red-950/20 border-red-200 dark:border-red-900/40 text-red-600 dark:text-red-400"
                : "bg-slate-50 dark:bg-slate-800/40 border-slate-200/50 dark:border-slate-700/30 text-slate-400"
            }`}
          >
            {led === "GREEN"
              ? "🎉 Pill successfully dispensed & confirmed!"
              : led === "RED"
              ? "❌ Dose missed — alert sent to caregiver."
              : "Idle — waiting for next scheduled dose."}
          </div>
        )}

        {/* ── Schedule Builder ───────────────────────────────────── */}
        <div className="rounded-xl border border-brand-200/60 dark:border-brand-900/40 bg-brand-50/50 dark:bg-brand-950/10 overflow-hidden">
          <button
            onClick={() => setShowScheduler((v) => !v)}
            className="w-full flex items-center justify-between px-4 py-3 text-left group"
          >
            <div className="flex items-center gap-2">
              <AlarmClock className="w-4 h-4 text-brand-500" />
              <span className="text-xs font-bold text-brand-700 dark:text-brand-400 uppercase tracking-wide">
                Schedule a Pill Dose
              </span>
            </div>
            <ChevronDown
              className={`w-4 h-4 text-brand-400 transition-transform duration-200 ${
                showScheduler ? "rotate-180" : ""
              }`}
            />
          </button>

          {showScheduler && (
            <div className="px-4 pb-4 flex flex-col gap-3">
              {/* Date and Time pickers */}
              <div className="flex gap-3">
                <div className="flex flex-col gap-1 flex-1">
                  <label className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider flex items-center gap-1">
                    <Calendar className="w-3 h-3" /> Dispense Date
                  </label>
                  <input
                    type="date"
                    value={scheduleDate}
                    onChange={(e) => setScheduleDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-brand-500/50 transition-all"
                  />
                </div>
                <div className="flex flex-col gap-1 flex-1">
                  <label className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider flex items-center gap-1">
                    <Clock className="w-3 h-3" /> Dispense Time
                  </label>
                  <input
                    type="time"
                    value={scheduleTime}
                    onChange={(e) => setScheduleTime(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-brand-500/50 transition-all"
                  />
                </div>
              </div>

              {/* Compartment / pill selector */}
              <div className="flex flex-col gap-1">
                <label className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider flex items-center gap-1">
                  <Pill className="w-3 h-3" /> Select Pill
                </label>
                <div className="grid grid-cols-2 gap-2">
                  {Object.entries(COMPARTMENTS).map(([comp, info]) => (
                    <button
                      key={comp}
                      onClick={() => setSelectedCompartment(Number(comp))}
                      className={`flex items-center gap-2 px-3 py-2.5 rounded-xl border text-xs font-bold transition-all active:scale-95 ${
                        selectedCompartment === Number(comp)
                          ? "border-brand-500 bg-brand-500 text-white shadow-sm shadow-brand-300/50"
                          : "border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:border-brand-400 hover:bg-brand-50 dark:hover:bg-brand-950/20"
                      }`}
                    >
                      <span className="text-base leading-none">{info.icon}</span>
                      <div className="text-left leading-tight">
                        <div className="font-bold">{info.name}</div>
                        <div className={`text-[10px] ${selectedCompartment === Number(comp) ? "text-white/70" : "text-slate-400"}`}>
                          C{comp} · {compartmentStocks[Number(comp)]} left
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              </div>

              {/* Save button */}
              <button
                onClick={handleAddSchedule}
                disabled={scheduleSaving}
                className="w-full flex items-center justify-center gap-2 px-4 py-2.5 bg-brand-500 hover:bg-brand-600 active:bg-brand-700 text-white rounded-xl text-sm font-bold transition-all disabled:opacity-60 disabled:cursor-not-allowed shadow-sm shadow-brand-200 dark:shadow-brand-900/30"
              >
                {scheduleSaving ? (
                  <RotateCw className="w-4 h-4 animate-spin" />
                ) : (
                  <AlarmClock className="w-4 h-4" />
                )}
                {scheduleSaving ? "Saving…" : "Add to Schedule"}
              </button>

              {/* Feedback */}
              {scheduleSuccess && (
                <p
                  className={`text-xs font-semibold text-center rounded-lg px-3 py-2 ${
                    scheduleSuccess.startsWith("✓")
                      ? "bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-900/50"
                      : "bg-red-50 dark:bg-red-950/30 text-red-700 dark:text-red-400 border border-red-200 dark:border-red-900/50"
                  }`}
                >
                  {scheduleSuccess}
                </p>
              )}
            </div>
          )}
        </div>

        {/* ── Quick Test Buttons ─────────────────────────────────── */}
        <div className="flex flex-col gap-1.5">
          <p className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider flex items-center gap-1">
            <Zap className="w-3 h-3" /> Quick Test Dispense
          </p>
          <div className="grid grid-cols-2 gap-2">
            {Object.entries(COMPARTMENTS).map(([comp, info]) => (
              <button
                key={comp}
                onClick={() => handleQuickDispense(Number(comp))}
                disabled={buzzer}
                className="flex items-center gap-1.5 px-2.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white/60 dark:bg-slate-800/50 hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-40 disabled:cursor-not-allowed text-xs font-semibold text-slate-600 dark:text-slate-300 transition-all active:scale-95"
              >
                <CircleDot className="w-3 h-3 text-brand-400 flex-shrink-0" />
                <span className="truncate">C{comp}: {info.name}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
