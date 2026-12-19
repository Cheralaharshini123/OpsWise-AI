
import axios from "axios";

const API = axios.create({
  baseURL: import.meta.env.VITE_API_URL || "http://localhost:5000/api",
  headers: {
    "Content-Type": "application/json",
  },
  withCredentials: true,
});

// Authentication

export interface AuthUser {
  id: string;
  email: string;
  role: "ADMIN" | "TECHNICIAN";
}

export async function login(email: string, password: string) {
  const response = await API.post<{
    success: boolean;
    user: AuthUser;
  }>("/auth/login", { email, password });

  return response.data;
}

export async function getCurrentUser() {
  const response = await API.get<{
    success: boolean;
    user: AuthUser;
  }>("/auth/me");

  return response.data;
}

export async function logout() {
  const response = await API.post("/auth/logout");
  return response.data;
}

// Incident APIs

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
  suggestedRootCause: string;
suggestedResolution: string;
repeatFailureCount: number;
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

// Hindsight Memory APIs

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

// Admin: Technician Management

export interface Technician {
  id: number;
  email: string;
  created_at: string;
}

export async function getTechnicians() {
  const response = await API.get<{
    success: boolean;
    technicians: Technician[];
  }>("/admin/technicians");

  return response.data;
}

export async function createTechnician(data: {
  email: string;
  password: string;
}) {
  const response = await API.post("/admin/technicians", data);
  return response.data;
}