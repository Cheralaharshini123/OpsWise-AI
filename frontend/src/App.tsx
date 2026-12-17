
import { useState } from "react";
import ReactMarkdown from "react-markdown";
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
} from "lucide-react";
import {
  analyzeIncident as analyzeIncidentAPI,
  submitFeedback,
  type AnalysisResult,
} from "./api";
import "./App.css";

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

        <p className="menu-label">WORKSPACE</p>
        <div className="menu-item active"><Activity size={19} /> Dashboard</div>
        <div className="menu-item"><ClipboardList size={19} /> Incidents</div>
        <div className="menu-item"><Brain size={19} /> Memory Records</div>
        <div className="menu-item"><Cpu size={19} /> Machines</div>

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
            <h3>Dashboard</h3>
            <p>Industrial incident intelligence and memory system</p>
          </div>
          <div className="status"><span /> System Online</div>
        </header>

        <section className="welcome">
          <div>
            <p className="eyebrow">OPERATIONS OVERVIEW</p>
            <h1>Welcome to OpsWise AI</h1>
            <p>Learn from past incidents. Make better maintenance decisions.</p>
          </div>
          <div className="welcome-icon"><Brain size={42} /></div>
        </section>

        <section className="stats">
          <div className="stat-card">
            <div className="stat-icon blue"><ClipboardList /></div>
            <p>Total Incidents</p>
            <h2>24</h2>
            <span>Sample dashboard data</span>
          </div>
          <div className="stat-card">
            <div className="stat-icon purple"><Brain /></div>
            <p>Memory Records</p>
            <h2>18</h2>
            <span>Sample dashboard data</span>
          </div>
          <div className="stat-card">
            <div className="stat-icon orange"><AlertTriangle /></div>
            <p>Configuration Alerts</p>
            <h2>03</h2>
            <span>Sample dashboard data</span>
          </div>
          <div className="stat-card">
            <div className="stat-icon green"><Wrench /></div>
            <p>Verified Resolutions</p>
            <h2>15</h2>
            <span>Sample dashboard data</span>
          </div>
        </section>

        <section className="workspace">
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

        <footer>
          OpsWise AI © 2026 · Intelligent Industrial Maintenance Support
        </footer>
      </main>
    </div>
  );
}

export default App;
