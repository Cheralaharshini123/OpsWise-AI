
import { useState, useEffect } from "react";import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  Activity,
  AlertTriangle,
  Brain,
  ClipboardList,
  Cpu,
  Search,
  ShieldCheck,
  Wrench,
  CheckCircle,
  Loader2,
  LogOut,
} from "lucide-react";
import {
  analyzeIncident as analyzeIncidentAPI,
  submitFeedback,
  getMemoryRecords,
  login as loginAPI,
  getCurrentUser,
  logout as logoutAPI,
  type AuthUser,
  type AnalysisResult,
  type MemoryRecord,
  getTechnicians,
  createTechnician,
  type Technician,
} from "./api";
import "./App.css";
import Login from "./Login";

function App() {
  const [machineId, setMachineId] = useState("P-101");
  const [revision, setRevision] = useState("REV-2");
  const [description, setDescription] = useState("");

  const [result, setResult] = useState<AnalysisResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const [rootCause, setRootCause] = useState("");
  const [resolution, setResolution] = useState("");
  const [verified, setVerified] = useState(false);
  const [feedbackSaved, setFeedbackSaved] = useState(false);
  const [savingFeedback, setSavingFeedback] = useState(false);
  const [activePage, setActivePage] = useState("Dashboard");

  const [user, setUser] = useState<AuthUser | null>(null);
  const [authLoading, setAuthLoading] = useState(true);

  useEffect(() => {
    getCurrentUser()
      .then((data) => setUser(data.user))
      .catch(() => setUser(null))
      .finally(() => setAuthLoading(false));
  }, []);

  const handleLogin = async (email: string, password: string) => {
    const data = await loginAPI(email, password);
    setUser(data.user);
  };

  const handleLogout = async () => {
    try {
      await logoutAPI();
    } finally {
      setUser(null);
    }
  };
  const loadTechnicians = async () => {
  setTechniciansLoading(true);
  setTechnicianMessage("");

  try {
    const data = await getTechnicians();
    setTechnicians(data.technicians);
  } catch {
    setTechnicianMessage("Unable to load technicians.");
  } finally {
    setTechniciansLoading(false);
  }
};

const handleCreateTechnician = async (e: React.FormEvent) => {
  e.preventDefault();
  setTechnicianMessage("");

  try {
    await createTechnician({
      email: technicianEmail,
      password: technicianPassword,
    });

    setTechnicianEmail("");
    setTechnicianPassword("");
    setTechnicianMessage("Technician account created successfully!");
    await loadTechnicians();
  } catch (err: any) {
    setTechnicianMessage(
      err.response?.data?.message || "Unable to create technician."
    );
  }
};
const [analyzedIncidents, setAnalyzedIncidents] = useState<AnalysisResult[]>([]);
const [memoryRecords, setMemoryRecords] = useState<MemoryRecord[]>([]);
const [memoriesLoading, setMemoriesLoading] = useState(false);
const [memoryError, setMemoryError] = useState("");
const [technicians, setTechnicians] = useState<Technician[]>([]);
const [techniciansLoading, setTechniciansLoading] = useState(false);
const [technicianEmail, setTechnicianEmail] = useState("");
const [technicianPassword, setTechnicianPassword] = useState("");
const [technicianMessage, setTechnicianMessage] = useState("");

useEffect(() => {
    if (!user) return;
  const loadMemories = async () => {
    setMemoriesLoading(true);
    setMemoryError("");

    try {
      const data = await getMemoryRecords();
      setMemoryRecords(data.memories);
    } catch (err) {
      console.error("Unable to load memories:", err);
      setMemoryError("Unable to load stored Hindsight memories.");
    } finally {
      setMemoriesLoading(false);
    }
  };

  loadMemories();
}, [user]);

useEffect(() => {
  if (user?.role !== "ADMIN") return;

  loadTechnicians();
}, [user]);

  const analyzeIncident = async () => {
    if (!machineId.trim() || !revision.trim() || !description.trim()) {
      setError("Please enter all incident details.");
      return;
    }

    setLoading(true);
    setError("");
    setResult(null);
    setFeedbackSaved(false);

    try {
      const data = await analyzeIncidentAPI({
        machineId,
        revision,
        description,
      });

      setResult(data);

setAnalyzedIncidents((previous) => [data, ...previous]);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to connect to the backend."
      );
    } finally {
      setLoading(false);
    }
  };

  const saveFeedback = async () => {
    if (!result) return;

    if (!rootCause.trim() || !resolution.trim()) {
      setError("Please enter the root cause and resolution.");
      return;
    }

    if (!verified) {
      setError("Please confirm technician verification.");
      return;
    }

    setSavingFeedback(true);
    setError("");

    try {
      await submitFeedback({
        machineId: result.machineId,
        revision: result.currentRevision,
        description: result.description,
        rootCause,
        resolution,
        verified: true,
      });

      setFeedbackSaved(true);
      const updatedMemories = await getMemoryRecords();
setMemoryRecords(updatedMemories.memories);
      setRootCause("");
      setResolution("");
      setVerified(false);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to save technician feedback."
      );
    } finally {
      setSavingFeedback(false);
    }
  };

    if (authLoading) {
    return <div className="login-page">Checking session...</div>;
  }

  if (!user) {
    return <Login onLogin={handleLogin} />;
  }

  return (
    <div className="app">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-icon"><Brain size={25} /></div>
          <div>
            <h2>OpsWise AI</h2>
            <span>INDUSTRIAL INTELLIGENCE</span>
          </div>
        </div>

        

<button
  className={`menu-item ${activePage === "Dashboard" ? "active" : ""}`}
  onClick={() => setActivePage("Dashboard")}
>
  <Activity size={19} /> Dashboard
</button>

<button
  className={`menu-item ${activePage === "Incidents" ? "active" : ""}`}
  onClick={() => setActivePage("Incidents")}
>
  <ClipboardList size={19} /> Incidents
</button>

<button
  className={`menu-item ${activePage === "Memory Records" ? "active" : ""}`}
  onClick={() => setActivePage("Memory Records")}
>
  <Brain size={19} /> Memory Records
</button>

<button
  className={`menu-item ${activePage === "Machines" ? "active" : ""}`}
  onClick={() => setActivePage("Machines")}
>
  <Cpu size={19} /> Machines
</button>
{user.role === "ADMIN" && (
  <button
    className={`menu-item ${activePage === "Manage Technicians" ? "active" : ""}`}
    onClick={() => {
      setActivePage("Manage Technicians");
      loadTechnicians();
    }}
  >
    <ShieldCheck size={19} /> Manage Technicians
  </button>
)}

        <div className="sidebar-bottom">
          <ShieldCheck size={19} />
          <div>
            <strong>AI Decision Support</strong>
            <span>Technician verification required</span>
          </div>
        </div>
      </aside>

      <main className="main">
        <header className="topbar">
          <div>
            <h3>{activePage}</h3>
            <p>Industrial incident intelligence and memory system</p>
          </div>
          <div className="topbar-actions">
  <div className="status">
    <span /> System Online
  </div>

  <div className="user-info">
    <span>{user.email}</span>
    <span className="user-role">{user.role}</span>
  </div>

  <button className="logout-btn" onClick={handleLogout}>
    <LogOut size={17} />
    Logout
  </button>
</div>
        </header>

{/* ADMIN: MANAGE TECHNICIANS */}
{activePage === "Manage Technicians" && user.role === "ADMIN" && (
  <section className="workspace">
    <h2>Manage Technicians</h2>
    <p>Create and manage technician login accounts.</p>

    <div className="result">
      <h3>Create Technician Account</h3>

      <form onSubmit={handleCreateTechnician}>
        <label>
          Technician Email
          <input
            type="email"
            value={technicianEmail}
            onChange={(e) => setTechnicianEmail(e.target.value)}
            placeholder="technician@example.com"
            required
          />
        </label>

        <label>
          Temporary Password
          <input
            type="password"
            value={technicianPassword}
            onChange={(e) => setTechnicianPassword(e.target.value)}
            placeholder="Minimum 12 characters"
            minLength={12}
            maxLength={128}
            required
          />
        </label>

        <button className="analyze-btn" type="submit">
          Create Technician
        </button>
      </form>

      {technicianMessage && <p>{technicianMessage}</p>}
    </div>

    <div className="result">
      <h3>Registered Technicians</h3>

      {techniciansLoading ? (
  <p>Loading technicians...</p>
) : technicians.length === 0 ? (
  <p>No technicians registered yet.</p>
) : (
  <div className="technician-table-wrapper">
    <table className="technician-table">
      <thead>
        <tr>
          <th>Technician ID</th>
          <th>Email Address</th>
          <th>Created On</th>
        </tr>
      </thead>

      <tbody>
        {technicians.map((technician) => (
          <tr key={technician.id}>
            <td>TECH-{technician.id}</td>
            <td>{technician.email}</td>
            <td>
              {new Date(technician.created_at).toLocaleDateString("en-IN", {
                day: "2-digit",
                month: "short",
                year: "numeric",
              })}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  </div>
)}
    </div>
  </section>
)}

        {/* INCIDENTS PAGE */}
{activePage === "Incidents" && (
  <section className="workspace">
    <h2>Incident History</h2>
    <p>Incidents analyzed during this session.</p>

    {analyzedIncidents.length === 0 ? (
      <p>No incidents analyzed yet. Go to Dashboard to analyze one.</p>
    ) : (
      analyzedIncidents.map((incident, index) => (
        <div className="result" key={index}>
          <h3>{incident.machineId}</h3>
          <p><strong>Revision:</strong> {incident.currentRevision}</p>
          <p><strong>Description:</strong> {incident.description}</p>
          <p>
            <strong>Configuration alert:</strong>{" "}
            {incident.revisionMismatch ? "Yes" : "No"}
          </p>
        </div>
      ))
    )}
  </section>
)}


{/* MEMORY RECORDS PAGE */}
{activePage === "Memory Records" && (
  <section className="workspace">
    <h2>Hindsight Memory Records</h2>
    <p>
      Persistent historical incidents and technician feedback
      retrieved directly from Hindsight.
    </p>

    {memoriesLoading ? (
      <p><Loader2 size={18} /> Loading stored memories...</p>
    ) : memoryError ? (
      <p>{memoryError}</p>
    ) : memoryRecords.length === 0 ? (
      <p>No stored memory records found.</p>
    ) : (
      <>
        <p>
          <strong>Total stored memories: {memoryRecords.length}</strong>
        </p>

        {memoryRecords.map((memory) => (
          <div className="result" key={memory.id}>
            <h3><Brain size={18} /> Historical Memory</h3>
            <p>{memory.text}</p>
            {memory.type && (
              <p><strong>Type:</strong> {memory.type}</p>
            )}
            {memory.date && (
              <p><strong>Date:</strong> {memory.date}</p>
            )}
          </div>
        ))}
      </>
    )}
  </section>
)}



{/* MACHINES PAGE */}
{activePage === "Machines" && (
  <section className="workspace">
    <h2>Machine Registry</h2>
    <p>Machine information identified from analyzed incidents.</p>

    {analyzedIncidents.length === 0 ? (
      <p>No machine records available yet. Analyze an incident first.</p>
    ) : (
      Array.from(
        new Set(analyzedIncidents.map((incident) => incident.machineId))
      ).map((id) => {
        const machineIncidents = analyzedIncidents.filter(
          (incident) => incident.machineId === id
        );

        const latest = machineIncidents[0];

        const revisions = Array.from(
          new Set(
            machineIncidents.map((incident) => incident.currentRevision)
          )
        );

        const alerts = machineIncidents.filter(
          (incident) => incident.revisionMismatch
        ).length;

        return (
          <div className="result" key={id}>
            <h3>
              <Cpu size={19} /> {id}
            </h3>

            <p>
              <strong>Latest revision:</strong>{" "}
              {latest.currentRevision}
            </p>

            <p>
              <strong>Revisions detected:</strong>{" "}
              {revisions.join(", ")}
            </p>

            <p>
              <strong>Total analyzed incidents:</strong>{" "}
              {machineIncidents.length}
            </p>

            <p>
              <strong>Configuration alerts:</strong>{" "}
              {alerts}
            </p>

            <p>
              <strong>Latest incident:</strong>{" "}
              {latest.description}
            </p>

            {alerts > 0 && (
              <div className="revision-warning">
                <AlertTriangle size={18} />
                Configuration revision mismatch detected.
                Technician verification is required.
              </div>
            )}
          </div>
        );
      })
    )}
  </section>
)}


        <section className="welcome" hidden={activePage !== "Dashboard"}>
          <div>
            <p className="eyebrow">OPERATIONS OVERVIEW</p>
            <h1>Welcome to OpsWise AI</h1>
            <p>Learn from past incidents. Make better maintenance decisions.</p>
          </div>
          <div className="welcome-icon"><Brain size={42} /></div>
        </section>

        <section className="stats" hidden={activePage !== "Dashboard"}>
          <div className="stat-card">
            <div className="stat-icon blue"><ClipboardList /></div>
            <p>Total Incidents</p>
            <h2>{analyzedIncidents.length}</h2>
<span>Analyzed in this session</span>
          </div>
          <div className="stat-card">
            <div className="stat-icon purple"><Brain /></div>
            <p>Memory Records</p>
            <h2>
  {analyzedIncidents.reduce(
    (total, incident) => total + incident.similarIncidents.length,
    0
  )}
</h2>
<span>Retrieved in this session</span>
          </div>
          <div className="stat-card">
            <div className="stat-icon orange"><AlertTriangle /></div>
            <p>Configuration Alerts</p>
            <h2>
  {analyzedIncidents.filter(
    (incident) => incident.revisionMismatch
  ).length}
</h2>
<span>Detected in this session</span>
          </div>
          <div className="stat-card">
            <div className="stat-icon green"><Wrench /></div>
            <p>Verified Resolutions</p>
            <h2>{feedbackSaved ? 1 : 0}</h2>
<span>Feedback saved in this session</span>
          </div>
          {user.role === "ADMIN" && (
  <div className="stat-card">
    <div className="stat-icon blue">
      <ShieldCheck />
    </div>
    <p>Registered Technicians</p>
    <h2>{technicians.length}</h2>
    <span>Technician accounts</span>
  </div>
)}
        </section>

        <section className="workspace" hidden={activePage !== "Dashboard"}>
          <div className="section-heading">
            <div>
              <h2>Analyze Machine Incident</h2>
              <p>Retrieve relevant past experiences from Hindsight memory.</p>
            </div>
            <span className="ai-tag"><Brain size={15} /> AI Powered</span>
          </div>

          <div className="form-grid">
            <label>
              Machine ID
              <input
                value={machineId}
                onChange={(e) => setMachineId(e.target.value)}
                placeholder="Example: P-101"
              />
            </label>

            <label>
              Machine Revision
              <select
                value={revision}
                onChange={(e) => setRevision(e.target.value)}
              >
                <option>REV-1</option>
                <option>REV-2</option>
                <option>REV-3</option>
              </select>
            </label>
          </div>

          <label className="description-label">
            Incident Description
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe the machine problem..."
              rows={4}
            />
          </label>

          <button
            className="analyze-btn"
            onClick={analyzeIncident}
            disabled={loading}
          >
            {loading ? (
              <><Loader2 size={18} /> Analyzing...</>
            ) : (
              <><Search size={18} /> Analyze Incident</>
            )}
          </button>

          {error && (
            <div className="result">
              <p><AlertTriangle size={18} /> {error}</p>
            </div>
          )}

          {result && (
            <div className="result">
              <h3><Brain size={19} /> Historical Incident Analysis</h3>

              <p><strong>Machine:</strong> {result.machineId}</p>
              <p><strong>Current revision:</strong> {result.currentRevision}</p>
              <p><strong>Description:</strong> {result.description}</p>

              <h4>Similar Historical Incidents</h4>

              {result.similarIncidents.length > 0 ? (
                <ul>
                  {result.similarIncidents.map((memory, index) => (
                    <li key={index}>{memory}</li>
                  ))}
                </ul>
              ) : (
                <p>No relevant historical incidents found.</p>
              )}

              {result.revisionMismatch ? (
                <div className="revision-warning">
                  <h3><AlertTriangle size={20} /> Configuration Revision Mismatch</h3>
                  <p>{result.warning}</p>
                </div>
              ) : (
                <div className="result-note">
                  <p>{result.warning}</p>
                </div>
              )}

                            <div className="ai-analysis-section">
                <h3>
                  <Brain size={19} /> AI-Powered Incident Analysis
                </h3>
                <div className="ai-analysis-content">
                  <ReactMarkdown remarkPlugins={[remarkGfm]}>
                    {result.aiAnalysis}
                  </ReactMarkdown>
                </div>
              </div>

              <div className="feedback-section">
                <h3><Wrench size={19} /> Technician Feedback</h3>
                <p>
                  Enter the actual root cause and repair after the
                  technician has completed and verified the work.
                </p>

                <label>
                  Root Cause
                  <textarea
                    value={rootCause}
                    onChange={(e) => setRootCause(e.target.value)}
                    placeholder="Enter the confirmed root cause..."
                    rows={2}
                  />
                </label>

                <label>
                  Verified Resolution
                  <textarea
                    value={resolution}
                    onChange={(e) => setResolution(e.target.value)}
                    placeholder="Describe the repair and verification..."
                    rows={3}
                  />
                </label>

                <label className="verification-label">
                  <input
                    type="checkbox"
                    checked={verified}
                    onChange={(e) => setVerified(e.target.checked)}
                  />
                  I confirm this repair was verified by a technician.
                </label>

                <button
                  className="analyze-btn"
                  onClick={saveFeedback}
                  disabled={savingFeedback || feedbackSaved}
                >
                  {savingFeedback ? (
                    <><Loader2 size={18} /> Saving...</>
                  ) : feedbackSaved ? (
                    <><CheckCircle size={18} /> Feedback Saved</>
                  ) : (
                    <><ShieldCheck size={18} /> Save Verified Feedback</>
                  )}
                </button>

                {feedbackSaved && (
                  <p className="success-message">
                    <CheckCircle size={18} />
                    Technician-verified incident successfully stored in Hindsight!
                  </p>
                )}
              </div>
            </div>
          )}
        </section>

        <footer hidden={activePage !== "Dashboard"}>
          OpsWise AI © 2026 · Intelligent Industrial Maintenance Support
        </footer>
      </main>
    </div>
  );
}

export default App;
