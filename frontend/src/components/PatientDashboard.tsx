import React, { useState, useEffect } from "react";
import { api } from "../utils/api";
import type { Schedule } from "../utils/api";
import { PillScanner } from "./PillScanner";
import { VoiceAssistant } from "./VoiceAssistant";
import { HealthcareChatbot } from "./HealthcareChatbot";
import { Clock, Calendar, RefreshCw } from "lucide-react";


interface PatientDashboardProps {
  patientId: string;
  wsMessage: any;
  onRefreshData?: () => void;
}

export const PatientDashboard: React.FC<PatientDashboardProps> = ({ 
  patientId, 
  wsMessage,
  onRefreshData 
}) => {
  const [schedules, setSchedules] = useState<Schedule[]>([]);
  const [patientName, setPatientName] = useState("Evelyn Grayson");
  const [patientDetails, setPatientDetails] = useState<any>(null);
  const [adherenceScore, setAdherenceScore] = useState(82.5);
  const [riskLevel, setRiskLevel] = useState("Medium");
  const [insights, setInsights] = useState("Dose reminder shifted earlier for evening medications.");
  const [isLoading, setIsLoading] = useState(false);
  const [highlightedId, setHighlightedId] = useState<string | null>(null);

  // Fetch Patient & Schedule Data — each call is isolated so one failure never blocks others
  const fetchData = async () => {
    setIsLoading(true);

    // 1. Patient profile (non-blocking — fall back to defaults if missing)
    try {
      const pData = await api.getPatient(patientId);
      setPatientName(pData.name);
      setPatientDetails(pData);
      if (pData.risk_profile) {
        setRiskLevel(pData.risk_profile.risk_level);
        setInsights(pData.risk_profile.predicted_missed_doses);
      }
    } catch (e) {
      console.warn("Patient profile not found — using defaults.", e);
    }

    // 2. Schedules (always load, regardless of patient fetch result)
    try {
      const sData = await api.getSchedules(patientId);
      setSchedules(sData);
    } catch (e) {
      console.error("Error loading schedules", e);
    }

    // 3. Analytics (non-blocking)
    try {
      const aData = await api.getAnalytics(patientId);
      setAdherenceScore(aData.compliance_rate);
    } catch (e) {
      console.warn("Analytics unavailable", e);
    }

    setIsLoading(false);
  };

  useEffect(() => {
    fetchData();
  }, [patientId]);

  // Handle WebSocket state sync (if dispenser confirms taken, reload data)
  useEffect(() => {
    if (wsMessage) {
      if (wsMessage.event === "pill_taken_confirmed" || wsMessage.event === "pill_taken_confirmed_log") {
        fetchData();
      }
    }
  }, [wsMessage]);

  // Handle manual dispense click from dashboard
  const handleDispense = async (scheduleId: string) => {
    try {
      // Trigger API dispense (logs taken and subtracts stock)
      await api.dispenseSchedule(scheduleId, "TAKEN");
      
      // Force reload dashboard lists
      fetchData();
      if (onRefreshData) onRefreshData();
    } catch (e) {
      console.error("Dispensing failed", e);
    }
  };


  // Handle highlighted action from Voice Assistant
  const handleVoiceAction = (action: string, data: any) => {
    if (action === "highlight_schedule" && data.schedule_id) {
      setHighlightedId(data.schedule_id);
      setTimeout(() => setHighlightedId(null), 8000); // clear highlight after 8s
    }
  };

  // Helper to get status pill styling
  const getStatusStyle = (status: string) => {
    switch (status) {
      case "TAKEN":
        return "bg-health-100 text-health-700 border border-health-200 dark:bg-health-950/40 dark:text-health-400 dark:border-health-900/40";
      case "MISSED":
        return "bg-red-100 text-red-700 border border-red-200 dark:bg-red-950/40 dark:text-red-400 dark:border-red-900/40";
      default:
        return "bg-slate-100 text-slate-500 border border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700/50";
    }
  };

  return (
    <div className="flex flex-col gap-6 max-w-7xl mx-auto p-4 sm:p-6">
      
      {/* Top Welcome banner */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4 bg-gradient-to-r from-brand-600 to-indigo-700 text-white p-6 rounded-3xl shadow-xl shadow-brand-500/10">
        <div>
          <span className="text-xs font-bold tracking-widest uppercase text-brand-200">Patient Dashboard</span>
          <h2 className="text-2xl font-extrabold font-sans mt-0.5">Welcome Back, {patientName}</h2>
          <p className="text-xs text-brand-100/90 mt-1 font-medium">Your medical profile is connected. Today is fully scheduled.</p>
        </div>
        <button 
          onClick={fetchData}
          disabled={isLoading}
          className="px-4 py-2 bg-white/20 hover:bg-white/30 text-white rounded-xl text-xs font-bold flex items-center gap-1.5 backdrop-blur-md transition-all active:scale-95 disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? "animate-spin" : ""}`} /> Refresh Schedule
        </button>
      </div>

      {/* Patient Profile Details */}
      {patientDetails && (
        <div className="glass-card p-6 border-brand-500/10 flex flex-col md:flex-row gap-6 justify-between items-start md:items-center">
          <div>
            <h3 className="text-sm font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-3">Medical Profile</h3>
            <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-slate-700 dark:text-slate-300">
              <p><strong className="text-slate-900 dark:text-white font-semibold">Age:</strong> {patientDetails.age} yrs</p>
              <p><strong className="text-slate-900 dark:text-white font-semibold">Conditions:</strong> {patientDetails.diseases?.join(", ") || "None"}</p>
              <p><strong className="text-slate-900 dark:text-white font-semibold">Allergies:</strong> <span className={patientDetails.allergies?.length ? "text-red-500 dark:text-red-400 font-medium" : ""}>{patientDetails.allergies?.join(", ") || "None"}</span></p>
            </div>
          </div>
          {patientDetails.caregiver && (
            <div className="bg-slate-50 dark:bg-slate-900/40 p-4 rounded-xl border border-slate-200/50 dark:border-slate-800/50 w-full md:w-auto">
              <h4 className="text-xs font-bold text-brand-500 dark:text-brand-400 uppercase tracking-wider mb-1">Primary Caregiver</h4>
              <p className="text-sm font-bold text-slate-800 dark:text-slate-200">{patientDetails.caregiver.name} <span className="text-xs text-slate-400 font-normal">({patientDetails.caregiver.relation})</span></p>
              <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">{patientDetails.caregiver.phone}</p>
            </div>
          )}
        </div>
      )}

      {/* Grid containing Schedule & Adherence Widgets */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* Adherence Score Card */}
        <div className="glass-card p-6 border-brand-500/10 flex flex-col items-center justify-center text-center">
          <h3 className="font-bold text-sm text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-4">Weekly Adherence Score</h3>
          
          {/* Radial progress meter */}
          <div className="relative w-36 h-36 flex items-center justify-center mb-4">
            <svg className="w-full h-full transform -rotate-90">
              <circle
                cx="72"
                cy="72"
                r="60"
                className="stroke-slate-200 dark:stroke-slate-800 fill-transparent"
                strokeWidth="12"
              />
              <circle
                cx="72"
                cy="72"
                r="60"
                className={`fill-transparent transition-all duration-1000 ${
                  adherenceScore > 80 ? "stroke-health-500" : adherenceScore > 60 ? "stroke-amber-500" : "stroke-red-500"
                }`}
                strokeWidth="12"
                strokeDasharray={2 * Math.PI * 60}
                strokeDashoffset={2 * Math.PI * 60 * (1 - adherenceScore / 100)}
                strokeLinecap="round"
              />
            </svg>
            <div className="absolute flex flex-col items-center justify-center">
              <span className="text-3xl font-extrabold text-slate-800 dark:text-slate-100 font-sans">{adherenceScore}%</span>
              <span className="text-[10px] text-slate-400 dark:text-slate-500 font-bold uppercase mt-0.5">Compliance</span>
            </div>
          </div>

          <span className={`text-xs px-3 py-1 rounded-full font-bold uppercase ${
            riskLevel === "Low" ? "bg-health-100 text-health-700 dark:bg-health-950/40 dark:text-health-400" :
            riskLevel === "Medium" ? "bg-amber-100 text-amber-700 dark:bg-amber-950/40 dark:text-amber-400" :
            "bg-red-100 text-red-700 dark:bg-red-950/40 dark:text-red-400"
          }`}>
            Risk Level: {riskLevel}
          </span>
          
          <div className="mt-4 p-3 bg-slate-50 dark:bg-slate-900/40 border border-slate-200/50 dark:border-slate-800/50 rounded-xl text-left w-full">
            <span className="text-[10px] text-slate-400 dark:text-slate-500 font-bold uppercase block">AI Health Insight</span>
            <p className="text-xs font-semibold text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
              {insights}
            </p>
          </div>
        </div>

        {/* Schedule Timeline List */}
        <div className="lg:col-span-2 glass-card p-6 border-brand-500/10 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-4 border-b border-slate-200/50 dark:border-slate-800/50 pb-3">
              <div className="flex items-center gap-2">
                <Clock className="w-5 h-5 text-brand-500" />
                <h3 className="font-bold text-slate-800 dark:text-slate-100 font-sans">Today's Medication Schedule</h3>
              </div>
              <span className="text-xs text-slate-400 font-semibold flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5" /> Timeline View
              </span>
            </div>

            <div className="flex flex-col gap-3 max-h-[300px] overflow-y-auto pr-1">
              {schedules.map((sch) => {
                const isHighlighted = highlightedId === sch._id;
                const timeString = new Date(sch.scheduled_time).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
                
                return (
                  <div 
                    key={sch._id} 
                    className={`p-4 rounded-2xl border transition-all flex flex-col sm:flex-row justify-between sm:items-center gap-4 ${
                      isHighlighted 
                        ? "bg-brand-50 border-brand-500 ring-2 ring-brand-400 dark:bg-brand-950/20" 
                        : "bg-slate-50/50 dark:bg-slate-900/30 border-slate-200/50 dark:border-slate-850"
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      {/* Compartment tag */}
                      <div className="w-9 h-9 rounded-xl bg-slate-200 dark:bg-slate-800 flex flex-col items-center justify-center text-[10px] font-bold text-slate-500">
                        <span>Comp</span>
                        <span className="text-slate-800 dark:text-slate-100 leading-none">{sch.compartment}</span>
                      </div>
                      <div>
                        <h4 className="font-extrabold text-sm text-slate-800 dark:text-slate-200">{sch.medication_name}</h4>
                        <span className="text-xs text-slate-400 dark:text-slate-500 font-medium">Dosage: {sch.dosage}</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 self-end sm:self-center">
                      <div className="text-right">
                        <span className="text-xs text-slate-700 dark:text-slate-300 font-bold block">{timeString}</span>
                        {sch.dispensed_at && (
                          <span className="text-[10px] text-slate-400 block font-medium">
                            Dispensed {new Date(sch.dispensed_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                          </span>
                        )}
                      </div>
                      
                      <span className={`text-[10px] px-2.5 py-1 rounded-full font-extrabold uppercase tracking-wide ${getStatusStyle(sch.status)}`}>
                        {sch.status}
                      </span>

                      {/* Action buttons */}
                      {sch.status === "PENDING" && (
                        <button
                          onClick={() => handleDispense(sch._id)}
                          className="px-3.5 py-1.5 bg-brand-500 hover:bg-brand-600 active:bg-brand-700 text-white rounded-xl text-xs font-bold transition-all shadow-sm shadow-brand-200"
                        >
                          Dispense
                        </button>
                      )}

                    </div>
                  </div>
                );
              })}
              {schedules.length === 0 && (
                <div className="text-center py-8 text-slate-400 dark:text-slate-500 text-xs">
                  No schedules defined for today. Contact your caregiver.
                </div>
              )}
            </div>
          </div>
          
          <div className="mt-4 border-t border-slate-100 dark:border-slate-800 pt-3 text-[11px] text-slate-400 dark:text-slate-500 text-center">
            Pills are locked in the dispenser and released sequentially at schedule times.
          </div>
        </div>

      </div>

      {/* Bottom widgets grid: Scanner, Voice, Chat */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 mt-2">
        
        {/* Pill Scanner */}
        <PillScanner onVerificationSuccess={(med) => console.log(`Verified ${med}`)} />

        {/* Voice Assistant */}
        <VoiceAssistant 
          patientId={patientId} 
          onActionTriggered={handleVoiceAction} 
        />

        {/* Generative AI Chatbot */}
        <HealthcareChatbot />

      </div>

    </div>
  );
};
