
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
const app = express();
const PORT = process.env.PORT || 5000;

// Middleware
app.use(cors({
  origin: "http://localhost:5173"
}));

app.use(express.json());

// Health check
app.get("/api/health", (req, res) => {
  res.status(200).json({
    success: true,
    message: "OpsWise AI backend is running!",
    status: "online"
  });
});

// Test incident endpoint


app.post("/api/incidents/analyze", async (req, res) => {
  try {
    const { machineId, revision, description } = req.body;

    if (!machineId || !revision || !description) {
      return res.status(400).json({
        success: false,
        message: "Machine ID, revision and description are required."
      });
    }

    // 1. Retrieve historical incidents from Hindsight
    const memoryResult = await hindsight.recall(
      BANK_ID,
      `${machineId} ${description}`
    );

    const rawMemories = memoryResult.results.map(
  (item) => item.text
);

const memories = removeDuplicateMemories(rawMemories);

    // 2. Detect historical revision differences
    const revisionMismatch = memories.some((memory) => {
      const revisions = memory.match(/REV-[A-Z0-9]+/gi) || [];

      return revisions.some(
        (oldRevision) =>
          oldRevision.toUpperCase() !== revision.toUpperCase()
      );
    });

    // 3. Ask Groq to analyze the incident and memories
    const aiAnalysis = await analyzeWithAI({
      machineId,
      revision,
      description,
      memories,
      revisionMismatch
    });

    // 4. Return the complete result to the frontend
    return res.status(200).json({
      success: true,
      machineId,
      currentRevision: revision,
      description,
      similarIncidents: memories,
      revisionMismatch,
      warning: revisionMismatch
        ? "Historical incidents involve a different machine revision. Verify the current configuration and approved procedure."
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
  console.log(`OpsWise AI backend running at http://localhost:${PORT}`);
});
