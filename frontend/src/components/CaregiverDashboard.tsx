import React, { useState, useEffect } from "react";
import { api } from "../utils/api";
import type { DispenseLog, Medication, Patient } from "../utils/api";
import { Bar } from "react-chartjs-2";
import { 
  Chart as ChartJS, 
  CategoryScale, 
  LinearScale, 
  BarElement, 
  Title, 
  Tooltip, 
  Legend 
} from "chart.js";
import { ShieldAlert, AlertTriangle, CheckCircle, RefreshCw, Mail, Phone, Plus, Archive } from "lucide-react";

// Register Chart.js components
ChartJS.register(
  CategoryScale,
  LinearScale,
  BarElement,
  Title,
  Tooltip,
  Legend
);

interface CaregiverDashboardProps {
  patientId: string;
  wsMessage: any;
  onRefreshData?: () => void;
}

export const CaregiverDashboard: React.FC<CaregiverDashboardProps> = ({ 
  patientId, 
  wsMessage,
  onRefreshData 
}) => {
  const [patient, setPatient] = useState<Patient | null>(null);
  const [medications, setMedications] = useState<Medication[]>([]);
  const [logs, setLogs] = useState<DispenseLog[]>([]);
  const [analytics, setAnalytics] = useState<any>(null);
  const [restockQty, setRestockQty] = useState<Record<string, number>>({});
  const [isRestockingName, setIsRestockingName] = useState<string | null>(null);

  // Add Medication State
  const [showAddMedForm, setShowAddMedForm] = useState(false);
  const [isAddingMed, setIsAddingMed] = useState(false);
  const [newMedData, setNewMedData] = useState({
    name: "", dosage: "", compartment: 1, stock: 30, active_ingredient: "", class: "", desc: ""
  });


  const fetchData = async () => {
    // 1. Patient Profile
    try {
      const pData = await api.getPatient(patientId);
      setPatient(pData);
    } catch (e) {
      console.warn("Patient profile not found — using defaults for Caregiver Dashboard.", e);
      setPatient({
        patient_id: patientId,
        name: "Evelyn Grayson",
        age: 78,
        allergies: ["Penicillin Allergy"],
        diseases: ["Diabetes Type 2", "Hypertension"],
        daily_routine_consistency: 0.85,
        caregiver: {
          name: "Thomas Grayson",
          relation: "Son",
          phone: "+1 (555) 123-4567",
          email: "thomas.grayson@example.com"
        },
        risk_profile: {
          adherence_score: 82.5,
          risk_level: "Medium",
          predicted_missed_doses: "Likely to miss evening medications"
        }
      });
    }

    // 2. Medications
    try {
      const mData = await api.getMedications();
      setMedications(mData);
    } catch (e) {
      console.error("Error loading medications", e);
    }

    // 3. Logs
    try {
      const lData = await api.getLogs(patientId);
      setLogs(lData);
    } catch (e) {
      console.error("Error loading logs", e);
    }

    // 4. Analytics
    try {
      const aData = await api.getAnalytics(patientId);
      setAnalytics(aData);
    } catch (e) {
      console.warn("Error loading analytics", e);
    }
  };


  useEffect(() => {
    fetchData();
  }, [patientId]);

  // Sync data on websocket triggers
  useEffect(() => {
    if (wsMessage) {
      if (wsMessage.event === "pill_taken_confirmed" || wsMessage.event === "pill_missed_ack") {
        fetchData();
      }
    }
  }, [wsMessage]);

  const handleRestock = async (medicationName: string) => {
    const qty = restockQty[medicationName] || 30;
    setIsRestockingName(medicationName);
    try {
      await api.restockMedication(medicationName, qty);
      // Reset input
      setRestockQty(prev => ({ ...prev, [medicationName]: 30 }));
      fetchData();
      if (onRefreshData) onRefreshData();
    } catch (e) {
      console.error("Restock failed", e);
    } finally {
      setIsRestockingName(null);
    }
  };

  const handleAddMedication = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsAddingMed(true);
    try {
      await api.addMedication(newMedData);
      setNewMedData({ name: "", dosage: "", compartment: 1, stock: 30, active_ingredient: "", class: "", desc: "" });
      setShowAddMedForm(false);
      fetchData();
      if (onRefreshData) onRefreshData();
    } catch (error) {
      console.error("Failed to add medication", error);
      alert("Failed to add medication. It might already exist or the backend is unavailable.");
    } finally {
      setIsAddingMed(false);
    }
  };


  // Configure Chart Data (Weekly Trends)
  const chartData = {
    labels: analytics?.daily_trends.map((t: any) => t.day) || ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"],
    datasets: [
      {
        label: "Doses Taken",
        data: analytics?.daily_trends.map((t: any) => t.taken) || [3, 2, 3, 3, 2, 3, 2],
        backgroundColor: "rgba(34, 197, 94, 0.7)", // green
        borderRadius: 6,
      },
      {
        label: "Doses Missed",
        data: analytics?.daily_trends.map((t: any) => t.missed) || [0, 1, 0, 0, 1, 0, 0],
        backgroundColor: "rgba(239, 68, 68, 0.7)", // red
        borderRadius: 6,
      }
    ]
  };

  const chartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: {
        position: "top" as const,
        labels: {
          boxWidth: 12,
          usePointStyle: true,
          font: { size: 11, weight: "bold" as any }
        }
      }
    },
    scales: {
      x: { grid: { display: false } },
      y: { ticks: { stepSize: 1 } }
    }
  };

  if (!patient) {
    return (
      <div className="flex justify-center items-center h-96 text-slate-400">
        <RefreshCw className="w-6 h-6 animate-spin mr-2" /> Loading Caregiver Console...
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6 max-w-7xl mx-auto p-4 sm:p-6">
      
      {/* Caregiver Stats Row */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        
        {/* Compliance Meter */}
        <div className="glass-card p-6 border-brand-500/10 flex flex-col justify-between">
          <div>
            <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">Compliance Summary</span>
            <h3 className="text-xl font-black text-slate-800 dark:text-slate-100 font-sans mt-0.5">{patient.name}</h3>
          </div>
          
          <div className="my-4 flex items-baseline gap-2">
            <span className={`text-4xl font-extrabold ${analytics?.compliance_rate > 80 ? "text-health-500" : "text-amber-500"}`}>
              {analytics?.compliance_rate}%
            </span>
            <span className="text-xs text-slate-400 font-semibold">Weekly Taken Rate</span>
          </div>

          <div className="flex gap-4 border-t border-slate-100 dark:border-slate-800 pt-3 text-xs">
            <div>
              <span className="text-[10px] text-slate-400 uppercase tracking-wider block">Taken</span>
              <span className="font-bold text-health-600">{analytics?.taken} doses</span>
            </div>
            <div>
              <span className="text-[10px] text-slate-400 uppercase tracking-wider block">Missed</span>
              <span className="font-bold text-red-500">{analytics?.missed} doses</span>
            </div>
          </div>
        </div>

        {/* Demographics & AI Predictions */}
        <div className="glass-card p-6 border-brand-500/10 flex flex-col justify-between">
          <div>
            <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">ML Adherence Prediction</span>
            <h3 className="text-base font-bold text-slate-700 dark:text-slate-300 mt-1">Patient Risk Profile</h3>
          </div>
          
          <div className="my-3 text-xs flex flex-col gap-2">
            <div className="flex justify-between items-center bg-slate-50 dark:bg-slate-900/60 p-2 rounded-xl border border-slate-200/40">
              <span className="text-slate-400">Adherence Score</span>
              <span className="font-bold text-slate-800 dark:text-slate-200">{patient.risk_profile?.adherence_score}%</span>
            </div>
            <div className="flex justify-between items-center bg-slate-50 dark:bg-slate-900/60 p-2 rounded-xl border border-slate-200/40">
              <span className="text-slate-400">Predicted Risk</span>
              <span className={`px-2 py-0.5 rounded-full font-bold uppercase text-[9px] ${
                patient.risk_profile?.risk_level === "High" ? "bg-red-100 text-red-700 dark:bg-red-950/40 dark:text-red-400" : "bg-health-100 text-health-700"
              }`}>{patient.risk_profile?.risk_level} Risk</span>
            </div>
          </div>

          <div className="text-[11px] bg-indigo-50/50 dark:bg-indigo-950/20 text-brand-700 dark:text-brand-400 p-2.5 rounded-xl border border-brand-100/50 dark:border-brand-900/30">
            <strong>Caregiver Action:</strong> Send reminder 30 minutes earlier. Notify phone if missed.
          </div>
        </div>

        {/* Contacts */}
        <div className="glass-card p-6 border-brand-500/10 flex flex-col justify-between">
          <div>
            <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">Assigned Guardian</span>
            <h3 className="text-base font-bold text-slate-700 dark:text-slate-300 mt-1">Caregiver Information</h3>
          </div>
          
          <div className="my-3 flex flex-col gap-2 text-xs">
            <div className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
              <Phone className="w-4 h-4 text-brand-500" />
              <span>{patient.caregiver.phone}</span>
            </div>
            <div className="flex items-center gap-2 text-slate-600 dark:text-slate-300">
              <Mail className="w-4 h-4 text-brand-500" />
              <span>{patient.caregiver.email}</span>
            </div>
          </div>

          <div className="text-[11px] text-slate-400 leading-normal">
            Automated SMS & Email alarms are routed to this endpoint for High-Risk escalations.
          </div>
        </div>

      </div>

      {/* Main Grid: Inventory & Logs */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* Medicine stock inventory */}
        <div className="lg:col-span-2 glass-card p-6 border-brand-500/10">
          <div className="flex items-center justify-between mb-4 border-b border-slate-200/50 dark:border-slate-800/50 pb-3">
            <div className="flex items-center gap-2">
              <Archive className="w-5 h-5 text-brand-500" />
              <h3 className="font-bold text-slate-800 dark:text-slate-100 font-sans">Dispenser Compartment Inventory</h3>
            </div>
            <button 
              onClick={() => setShowAddMedForm(!showAddMedForm)}
              className="px-3 py-1.5 bg-brand-500 hover:bg-brand-600 text-white rounded-xl text-xs font-bold transition-all flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" /> Add Tablet
            </button>
          </div>

          {showAddMedForm && (
            <form onSubmit={handleAddMedication} className="mb-4 p-4 bg-brand-50/50 dark:bg-brand-950/20 rounded-2xl border border-brand-200/50 dark:border-brand-900/50 flex flex-col gap-3">
              <h4 className="text-sm font-bold text-slate-800 dark:text-slate-200 mb-1">Add New Tablet / Medication</h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="flex flex-col gap-1">
                  <label className="text-slate-500 font-semibold">Medication Name</label>
                  <input required value={newMedData.name} onChange={e => setNewMedData({...newMedData, name: e.target.value})} className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 outline-none focus:ring-2 focus:ring-brand-500/50" placeholder="e.g. Ibuprofen" />
                </div>
                <div className="flex flex-col gap-1">
                  <label className="text-slate-500 font-semibold">Dosage</label>
                  <input required value={newMedData.dosage} onChange={e => setNewMedData({...newMedData, dosage: e.target.value})} className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 outline-none focus:ring-2 focus:ring-brand-500/50" placeholder="e.g. 200mg" />
                </div>
                <div className="flex flex-col gap-1">
                  <label className="text-slate-500 font-semibold">Compartment (1-6)</label>
                  <input type="number" min="1" max="6" required value={newMedData.compartment} onChange={e => setNewMedData({...newMedData, compartment: parseInt(e.target.value) || 1})} className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 outline-none focus:ring-2 focus:ring-brand-500/50" />
                </div>
                <div className="flex flex-col gap-1">
                  <label className="text-slate-500 font-semibold">Initial Stock</label>
                  <input type="number" min="1" required value={newMedData.stock} onChange={e => setNewMedData({...newMedData, stock: parseInt(e.target.value) || 0})} className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 outline-none focus:ring-2 focus:ring-brand-500/50" />
                </div>
                <div className="flex flex-col gap-1">
                  <label className="text-slate-500 font-semibold">Active Ingredient</label>
                  <input value={newMedData.active_ingredient} onChange={e => setNewMedData({...newMedData, active_ingredient: e.target.value})} className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 outline-none focus:ring-2 focus:ring-brand-500/50" placeholder="Optional" />
                </div>
                <div className="flex flex-col gap-1">
                  <label className="text-slate-500 font-semibold">Drug Class</label>
                  <input value={newMedData.class} onChange={e => setNewMedData({...newMedData, class: e.target.value})} className="px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 outline-none focus:ring-2 focus:ring-brand-500/50" placeholder="Optional" />
                </div>
              </div>
              <div className="flex justify-end gap-2 mt-2">
                <button type="button" onClick={() => setShowAddMedForm(false)} className="px-4 py-2 text-slate-500 hover:text-slate-700 dark:hover:text-slate-300 font-bold transition-all text-xs">Cancel</button>
                <button type="submit" disabled={isAddingMed} className="px-4 py-2 bg-brand-500 hover:bg-brand-600 text-white rounded-xl font-bold transition-all disabled:opacity-50 flex items-center gap-1.5 text-xs">
                  {isAddingMed ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
                  Save Tablet
                </button>
              </div>
            </form>
          )}

          <div className="flex flex-col gap-3">
            {medications.map((med) => {
              const isLow = med.stock < 15;
              const isRestocking = isRestockingName === med.name;
              
              return (
                <div 
                  key={med._id || med.name}
                  className={`p-4 rounded-2xl border flex flex-col sm:flex-row justify-between sm:items-center gap-4 ${
                    isLow 
                      ? "bg-red-50/40 border-red-200 dark:bg-red-950/10 dark:border-red-900/40" 
                      : "bg-slate-50/50 dark:bg-slate-900/30 border-slate-200/50 dark:border-slate-800/50"
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-slate-200 dark:bg-slate-800 flex items-center justify-center font-bold text-xs text-slate-500">
                      C{med.compartment}
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h4 className="font-extrabold text-sm text-slate-800 dark:text-slate-200">{med.name}</h4>
                        {isLow && (
                          <span className="text-[9px] px-2 py-0.5 bg-red-100 text-red-700 dark:bg-red-950/40 dark:text-red-400 rounded-full font-bold uppercase tracking-wider flex items-center gap-0.5">
                            <AlertTriangle className="w-2.5 h-2.5" /> Low Stock
                          </span>
                        )}
                      </div>
                      <span className="text-xs text-slate-400 dark:text-slate-500 font-medium">Dosage: {med.dosage} | Active: {med.active_ingredient}</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-4 self-end sm:self-center">
                    <div className="text-right">
                      <span className="text-xs text-slate-400 block font-semibold">Current Stock</span>
                      <span className={`text-base font-extrabold ${isLow ? "text-red-500" : "text-health-600"}`}>{med.stock} pills</span>
                    </div>

                    {/* Restock Form */}
                    <div className="flex items-center gap-1.5 border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 px-2 py-1 rounded-xl">
                      <input
                        type="number"
                        min="1"
                        value={restockQty[med.name] !== undefined ? restockQty[med.name] : 30}
                        onChange={(e) => setRestockQty({ ...restockQty, [med.name]: parseInt(e.target.value) || 0 })}
                        className="w-10 border-none outline-none bg-transparent text-xs text-center text-slate-700 dark:text-slate-200 font-bold"
                      />
                      <button
                        onClick={() => handleRestock(med.name)}
                        disabled={isRestocking}
                        className="p-1 rounded-lg bg-brand-500 hover:bg-brand-600 text-white transition-all disabled:opacity-40"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>

                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Adherence Chart */}
        <div className="glass-card p-6 border-brand-500/10 flex flex-col justify-between min-h-[300px]">
          <div>
            <h3 className="font-bold text-sm text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-2">Compliance Chart</h3>
          </div>
          <div className="flex-1 min-h-[200px] relative">
            <Bar data={chartData} options={chartOptions} />
          </div>
        </div>

      </div>

      {/* Alarm Alerts History logs */}
      <div className="glass-card p-6 border-brand-500/10">
        <div className="flex items-center justify-between mb-4 border-b border-slate-200/50 dark:border-slate-800/50 pb-3">
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-5 h-5 text-brand-500" />
            <h3 className="font-bold text-slate-800 dark:text-slate-100 font-sans">Dispense Logs & Alerts History</h3>
          </div>
        </div>

        <div className="flex flex-col gap-2 max-h-[320px] overflow-y-auto">
          {logs.map((log) => {
            const isMissed = log.status === "MISSED";
            const dateStr = new Date(log.timestamp).toLocaleDateString();
            const timeStr = new Date(log.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

            return (
              <div 
                key={log._id} 
                className="flex items-center justify-between p-3 bg-slate-50/50 dark:bg-slate-900/30 border border-slate-200/40 dark:border-slate-850 rounded-xl text-xs"
              >
                <div className="flex items-center gap-3">
                  <div className={`p-1.5 rounded-lg border ${
                    isMissed ? "bg-red-50 text-red-500 border-red-100" : "bg-health-50 text-health-500 border-health-100"
                  }`}>
                    {isMissed ? <AlertTriangle className="w-4 h-4" /> : <CheckCircle className="w-4 h-4" />}
                  </div>
                  <div>
                    <h4 className="font-bold text-slate-700 dark:text-slate-300">
                      Compartment {log.compartment}: {log.medication_name} {log.dosage}
                    </h4>
                    <span className="text-[10px] text-slate-400 dark:text-slate-500">{log.comments}</span>
                  </div>
                </div>

                <div className="text-right">
                  <span className={`px-2 py-0.5 rounded-full font-bold uppercase text-[9px] block mb-1 ${
                    isMissed ? "bg-red-100 text-red-700" : "bg-health-100 text-health-700"
                  }`}>
                    {log.status === "DISPENSED" ? "DISPENSED" : "MISSED"}
                  </span>
                  <span className="text-[10px] text-slate-400 block font-medium">
                    {dateStr} at {timeStr}
                  </span>
                </div>
              </div>
            );
          })}
          {logs.length === 0 && (
            <div className="text-center py-8 text-slate-400 dark:text-slate-500 text-xs">
              No historical logs available.
            </div>
          )}
        </div>
      </div>

    </div>
  );
};
