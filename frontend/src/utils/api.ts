// API base configurations
export const API_BASE = "http://localhost:8000/api";
export const WS_BASE = "ws://localhost:8000/ws/device";

export interface Medication {
  _id?: string;
  name: string;
  dosage: string;
  stock: number;
  compartment: number;
  active_ingredient: string;
  class: string;
  desc: string;
}

export interface Patient {
  patient_id: string;
  name: string;
  age: number;
  allergies: string[];
  diseases: string[];
  daily_routine_consistency: number;

  caregiver: {
    name: string;
    relation: string;
    phone: string;
    email: string;
  };
  risk_profile?: {
    adherence_score: number;
    risk_level: string;
    predicted_missed_doses: string;
  };
}

export interface Schedule {
  _id: string;
  patient_id: string;
  medication_name: string;
  dosage: string;
  compartment: number;
  scheduled_time: string;
  status: "PENDING" | "TAKEN" | "MISSED";
  dispensed_at?: string;
}

export interface DispenseLog {
  _id: string;
  patient_id: string;
  medication_name: string;
  dosage: string;
  compartment: number;
  status: "DISPENSED" | "MISSED";
  timestamp: string;
  verification_confidence: number;
  comments: string;
}

export interface AdherencePredictionResponse {
  adherence_score: number;
  risk_level: "Low" | "Medium" | "High";
  prediction: string;
  recommendations: string[];
}

export interface PillScannerResponse {
  shape: string;
  color: string;
  imprint: string;
  identified_medication: string;
  confidence: number;
  description: string;
  verified: boolean;
}

export interface ChatResponse {
  response: string;
  warnings: string[];
  graph_context: string[];
}

export interface VoiceResponse {
  response: string;
  action: string | null;
  data: any;
}

// REST helper functions using fetch
async function apiRequest<T>(path: string, method: string = "GET", body?: any): Promise<T> {
  const headers: HeadersInit = {};
  let payload: any = undefined;

  if (body) {
    if (body instanceof FormData) {
      // Fetch automatically sets the correct boundaries when FormData is passed without content-type
      payload = body;
    } else {
      headers["Content-Type"] = "application/json";
      payload = JSON.stringify(body);
    }
  }

  const response = await fetch(`${API_BASE}${path}`, {
    method,
    headers,
    body: payload
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(errorText || `API error ${response.status}`);
  }

  return response.json() as Promise<T>;
}

export interface ScheduleCreate {
  patient_id: string;
  medication_name: string;
  dosage: string;
  compartment: number;
  scheduled_time: string;
  status?: string;
}

export const api = {
  // Medications
  getMedications: () => apiRequest<Medication[]>("/medications"),
  addMedication: (data: Partial<Medication>) => apiRequest<Medication>("/medications", "POST", data),
  restockMedication: (name: string, quantity: number) => 
    apiRequest<{status: string, medication: string, new_stock: number}>(`/medications/${name}/restock`, "POST", { quantity }),

  // Patients
  getPatient: (patientId: string) => apiRequest<Patient>(`/patients/${patientId}`),

  // Schedules
  getSchedules: (patientId: string) => apiRequest<Schedule[]>(`/schedules/${patientId}`),
  createSchedule: (data: ScheduleCreate) => apiRequest<Schedule>("/schedules", "POST", data),
  dispenseSchedule: (scheduleId: string, status: "TAKEN" | "MISSED" = "TAKEN") => 
    apiRequest<{status: string, message: string, compartment: number}>(`/schedules/${scheduleId}/dispense`, "POST", { status }),

  // Logs
  getLogs: (patientId: string) => apiRequest<DispenseLog[]>(`/logs/${patientId}`),

  // Analytics
  getAnalytics: (patientId: string) => apiRequest<{
    compliance_rate: number;
    taken: number;
    missed: number;
    pending: number;
    total_scheduled: number;
    daily_trends: {day: string, taken: number, missed: number}[];
  }>(`/analytics/${patientId}`),

  // AI Services
  predictAdherence: (data: {
    age: number;
    num_medications: number;
    historical_adherence: number;
    missed_doses_last_month: number;
    intake_time_of_day: number;
    daily_routine_index: number;
  }) => apiRequest<AdherencePredictionResponse>("/ai/predict-adherence", "POST", data),

  scanPill: (file: File, expectedMedication?: string) => {
    const formData = new FormData();
    formData.append("image", file);
    if (expectedMedication) {
      formData.append("expected_medication", expectedMedication);
    }
    return apiRequest<PillScannerResponse>("/ai/pill-scanner", "POST", formData);
  },

  sendChatQuery: (query: string, history: {role: string, content: string}[], patientId: string = "P001") => 
    apiRequest<ChatResponse>("/ai/chat", "POST", { query, history, patient_id: patientId }),

  getGraphData: () => apiRequest<{nodes: any[], links: any[]}>("/ai/graph-data"),

  sendVoiceCommand: (command: string, patientId: string = "P001") => 
    apiRequest<VoiceResponse>("/ai/voice", "POST", { command, patient_id: patientId })
};
