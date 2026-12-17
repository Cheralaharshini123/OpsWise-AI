
import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import { hindsight, BANK_ID } from "./hindsight.js";
import { analyzeWithAI } from "./ai.js";

dotenv.config();

// Remove exact and highly similar duplicate memories
function removeDuplicateMemories(memories: string[]): string[] {
  const uniqueMemories: string[] = [];

  const getWords = (text: string) =>
    new Set(
      text
        .toLowerCase()
        .replace(/\|/g, " ")
        .replace(/[^\w\s-]/g, " ")
        .split(/\s+/)
        .filter((word) => word.length > 2)
    );

  for (const memory of memories) {
    const words = getWords(memory);

    const isDuplicate = uniqueMemories.some((existing) => {
      const existingWords = getWords(existing);

      const intersection = [...words].filter((word) =>
        existingWords.has(word)
      ).length;

      const union = new Set([...words, ...existingWords]).size;

      return union > 0 && intersection / union >= 0.75;
    });

    if (!isDuplicate) {
      uniqueMemories.push(memory);
    }
  }

  return uniqueMemories;
}

// Extract machine ID from a historical memory
function getMachineId(memory: string): string | null {
  return memory.match(/\b[A-Z]-\d+\b/i)?.[0]?.toUpperCase() ?? null;
}

// Extract machine revision
function getRevision(memory: string): string | null {
  return memory.match(/\bREV-[A-Z0-9]+\b/i)?.[0]?.toUpperCase() ?? null;
}

// Identify machine component
function getComponent(memory: string): string | null {
  const text = memory.toLowerCase();

  if (text.includes("hydraulic pump")) return "hydraulic pump";
  if (text.includes("cooling pump")) return "cooling pump";
  if (text.includes("cooling filter")) return "cooling filter";
  if (text.includes("hydraulic system")) return "hydraulic system";
  if (text.includes("electric motor")) return "electric motor";
  if (text.includes("bearing")) return "bearing";

  return null;
}

// Check whether the historical memory contains a similar symptom
function hasSimilarSymptoms(
  description: string,
  memory: string
): boolean {
  const symptoms = [
    "overheating",
    "overheated",
    "overheat",
    "vibration",
    "vibrating",
    "noise",
    "pressure loss",
    "losing pressure",
    "leak",
    "leaking"
  ];

  const current = description.toLowerCase();
  const historical = memory.toLowerCase();

  return symptoms.some(
    (symptom) =>
      current.includes(symptom) && historical.includes(symptom)
  );
}

const app = express();
const PORT = process.env.PORT || 5000;

// Middleware
app.use(
  cors({
    origin: "http://localhost:5173"
  })
);

app.use(express.json());

// Health check
app.get("/api/health", (req, res) => {
  res.status(200).json({
    success: true,
    message: "OpsWise AI backend is running!",
    status: "online"
  });
});

// Retrieve stored memories from Hindsight
app.get("/api/memories", async (req, res) => {
  try {
    const result = await hindsight.listMemories(BANK_ID, {
      limit: 100,
      offset: 0
    });

    return res.status(200).json({
      success: true,
      total: result.total,
      memories: result.items.map((item) => ({
        id: item.id,
        text: item.text,
        type: item.fact_type,
        date: item.date
      }))
    });
  } catch (error) {
    console.error("Memory history error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to retrieve stored Hindsight memories."
    });
  }
});

// Analyze machine incident using Hindsight and Groq
app.post("/api/incidents/analyze", async (req, res) => {
  try {
    const { machineId, revision, description } = req.body;

    if (!machineId || !revision || !description) {
      return res.status(400).json({
        success: false,
        message: "Machine ID, revision and description are required."
      });
    }

    // 1. Retrieve historical memories
    const memoryResult = await hindsight.recall(
      BANK_ID,
      `${machineId} ${revision} ${description}`
    );

    const rawMemories = memoryResult.results.map(
      (item) => item.text
    );

    const memories = removeDuplicateMemories(rawMemories);

    // 2. Classify historical evidence
    const directMatches: string[] = [];
    const relatedCases: string[] = [];

    let revisionMismatch = false;
    let machineMismatch = false;

    const currentComponent = getComponent(description);

    for (const memory of memories) {
      const oldMachine = getMachineId(memory);
      const oldRevision = getRevision(memory);
      const oldComponent = getComponent(memory);

      const sameMachine =
        oldMachine?.toUpperCase() === machineId.toUpperCase();

      const sameRevision =
        oldRevision?.toUpperCase() === revision.toUpperCase();

      const sameComponent =
        currentComponent !== null &&
        oldComponent !== null &&
        currentComponent === oldComponent;

      const similarSymptoms = hasSimilarSymptoms(
        description,
        memory
      );

      // Exact machine, revision and component match
      if (sameMachine && sameRevision && sameComponent) {
        directMatches.push(`[DIRECT MATCH] ${memory}`);
        continue;
      }

      // Same machine but different revision
      if (sameMachine && oldRevision && !sameRevision) {
        revisionMismatch = true;
      }

      // Related historical evidence
      if (sameComponent || similarSymptoms || sameMachine) {
        relatedCases.push(
          `[RELATED CASE - VERIFY COMPATIBILITY] ${memory}`
        );

        if (!sameMachine && oldMachine) {
          machineMismatch = true;
        }
      }
    }

    // 3. Send classified evidence to Groq
    const classifiedMemories = [
      ...directMatches,
      ...relatedCases
    ];

    const aiAnalysis = await analyzeWithAI({
      machineId,
      revision,
      description,
      memories: classifiedMemories,
      revisionMismatch
    });

    // 4. Return analysis
    return res.status(200).json({
      success: true,
      machineId,
      currentRevision: revision,
      description,
      similarIncidents: classifiedMemories,
      directMatches,
      relatedCases,
      revisionMismatch,
      machineMismatch,
      warning:
        machineMismatch || revisionMismatch
          ? "Some historical evidence comes from a different machine or revision. Verify compatibility before applying any previous resolution."
          : "Verify historical evidence against the current machine configuration.",
      aiAnalysis
    });

  } catch (error) {
    console.error("Incident analysis error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to analyze incident using Hindsight and Groq."
    });
  }
});

// Store technician-verified incident feedback
app.post("/api/incidents/feedback", async (req, res) => {
  try {
    const {
      machineId,
      revision,
      description,
      rootCause,
      resolution,
      verified
    } = req.body;

    if (
      !machineId ||
      !revision ||
      !description ||
      !rootCause ||
      !resolution
    ) {
      return res.status(400).json({
        success: false,
        message: "Please provide all incident and repair details."
      });
    }

    if (verified !== true) {
      return res.status(400).json({
        success: false,
        message: "Only technician-verified repairs can be stored."
      });
    }

    const memory = `
Technician-verified industrial incident:
Machine ID: ${machineId}
Machine Revision: ${revision}
Problem: ${description}
Root Cause: ${rootCause}
Verified Resolution: ${resolution}
Verification Status: Confirmed by technician.
`;

    await hindsight.retain(BANK_ID, memory);

    return res.status(200).json({
      success: true,
      message: "Technician-verified incident stored in Hindsight."
    });

  } catch (error) {
    console.error("Feedback storage error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to store technician feedback."
    });
  }
});

// Start server
app.listen(PORT, () => {
  console.log(
    `OpsWise AI backend running at http://localhost:${PORT}`
  );
});
