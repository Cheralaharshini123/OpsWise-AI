import "dotenv/config";
import Groq from "groq-sdk";

const apiKey = process.env.GROQ_API_KEY;

if (!apiKey) {
  throw new Error("GROQ_API_KEY is missing from .env");
}

const groq = new Groq({ apiKey });

interface IncidentInput {
  machineId: string;
  revision: string;
  description: string;
  memories: string[];
  revisionMismatch: boolean;
}

export async function analyzeWithAI(data: IncidentInput) {
  const memoryText = data.memories.length
    ? data.memories.map((memory, index) =>
        `${index + 1}. ${memory}`
      ).join("\n")
    : "No relevant historical incidents were found.";

  const completion = await groq.chat.completions.create({
    model: process.env.GROQ_MODEL || "openai/gpt-oss-120b",
    messages: [
      {
        role: "system",
        content: `
You are OpsWise AI, an industrial maintenance decision-support assistant.

Your responsibilities:
1. Explain the current machine incident.
2. Analyze relevant historical technician-verified incidents.
3. Identify differences between historical and current machine revisions.
4. Explain possible causes only when supported by the available evidence.
5. Suggest cautious troubleshooting checks for a qualified technician.

Safety rules:
- Never claim an unverified repair is confirmed.
- Never assume an old repair applies to a different revision.
- Never invent machine specifications or repair procedures.
- Ask technicians to follow current approved procedures.
- Do not control machinery or authorize automatic repairs.
- Clearly distinguish historical facts from possible explanations.
- Do not provide step-by-step physical repair instructions.
- Do not instruct users to operate, dismantle, or inspect machinery.
- Recommend only high-level diagnostic checks.
- Require qualified technicians to follow approved site procedures.
- Never suggest that a historical repair is safe or suitable without compatibility verification.
        `
      },
      {
        role: "user",
        content: `
CURRENT INCIDENT

Machine: ${data.machineId}
Current revision: ${data.revision}
Problem: ${data.description}

HISTORICAL HINDSIGHT MEMORIES

${memoryText}

REVISION MISMATCH DETECTED: ${data.revisionMismatch}

Analyze this incident and return:
1. Incident summary
2. Relevant historical evidence
3. Configuration compatibility warning
4. Possible troubleshooting checks
5. Technician verification requirement
        `
      }
    ],
    temperature: 0.2,
    max_completion_tokens: 1000
  });

  return completion.choices[0]?.message?.content ||
    "AI could not generate an analysis.";
}
