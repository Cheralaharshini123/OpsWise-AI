
import axios from "axios";

const API = axios.create({
  baseURL: "http://localhost:5000/api",
  headers: {
    "Content-Type": "application/json"
  }
});

export interface Incident {
  machineId: string;
  revision: string;
  description: string;
}

export interface AnalysisResult {
  success: boolean;
  machineId: string;
  currentRevision: string;
  description: string;
  similarIncidents: string[];
  revisionMismatch: boolean;
  warning: string;
  aiAnalysis: string;
}

export async function analyzeIncident(data: Incident) {
  const response = await API.post<AnalysisResult>(
    "/incidents/analyze",
    data
  );

  return response.data;
}

export async function submitFeedback(data: {
  machineId: string;
  revision: string;
  description: string;
  rootCause: string;
  resolution: string;
  verified: boolean;
}) {
  const response = await API.post(
    "/incidents/feedback",
    data
  );

  return response.data;
}


export interface MemoryRecord {
  id: string;
  text: string;
  type?: string;
  date?: string;
}

export async function getMemoryRecords() {
  const response = await API.get<{
    success: boolean;
    total: number;
    memories: MemoryRecord[];
  }>("/memories");

  return response.data;
}
