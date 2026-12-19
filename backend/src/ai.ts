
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
  const directMatches = data.memories.filter((memory) =>
    memory.startsWith("[DIRECT MATCH]")
  );

  const relatedCases = data.memories.filter((memory) =>
    memory.startsWith("[RELATED CASE")
  );

  const directMemoryText = directMatches.length
    ? directMatches.map((memory, index) =>
        `${index + 1}. ${memory}`
      ).join("\n")
    : "No exact machine, revision and component matches were found.";

  const relatedMemoryText = relatedCases.length
    ? relatedCases.map((memory, index) =>
        `${index + 1}. ${memory}`
      ).join("\n")
    : "No related historical cases were found.";

  const completion = await groq.chat.completions.create({
    model: process.env.GROQ_MODEL || "openai/gpt-oss-120b",
    messages: [
      {
        role: "system",
        content: `
You are OpsWise AI, an industrial maintenance decision-support assistant.

Your job is to analyze machine incidents using historical Hindsight memories.

EVIDENCE CLASSIFICATION RULES:

1. DIRECT MATCH:
- These records have the same machine ID, revision and identified component.
- You may describe them as direct historical matches.
- Only state causes, actions and outcomes explicitly documented in these records.

2. RELATED CASE:
- These records have similar symptoms, components or machine context.
- They are not confirmed matches.
- The machine, revision or component may differ.
- Describe them only as related historical evidence.
- Never present their causes or resolutions as confirmed for the current machine.

3. NO MATCH:
- If neither category contains evidence, clearly say no relevant historical evidence was found.
- Do not invent historical incidents.

STRICT EVIDENCE RULES:
- Never invent machine IDs, revisions, symptoms, root causes, repairs or outcomes.
- Never claim a repair succeeded unless the memory explicitly documents its verified outcome.
- Never transfer a repair from one machine to another as a confirmed solution.
- Never assume that different revisions have identical configurations.
- If evidence is insufficient, explicitly say so.
- Similar symptoms do not prove an identical root cause.
- Do not turn a possible cause into a confirmed fact.
- When suggesting general diagnostic possibilities that are not
  explicitly documented in Hindsight, label them as general
  engineering possibilities, not historical findings.
- Do not imply that a possible cause is supported by a historical
  incident unless the memory explicitly documents it.

SAFETY RULES:
- You are a decision-support assistant, not a machine-control system.
- Do not authorize automatic repairs.
- Do not provide step-by-step physical repair instructions.
- Do not instruct users to dismantle, operate or physically inspect machinery.
- Suggest only high-level diagnostic checks for qualified technicians.
- Require technicians to follow current approved site procedures and manufacturer documentation.
- Historical resolutions must undergo compatibility verification.

OUTPUT FORMAT:

## 1. Incident Summary
Summarize the current machine, revision and reported symptoms.

## 2. Direct Historical Matches
Present only exact matches.
If none exist, explicitly state that no direct historical match was found.

## 3. Related Historical Cases
Explain similar historical cases and clearly identify differences in machine, revision or component.
Never describe these as confirmed solutions for the current incident.

## 4. Configuration Compatibility Warning
Explain whether historical evidence involves another machine or revision.
If compatibility is uncertain, explicitly warn against directly applying historical resolutions.

## 5. Possible Diagnostic Checks
Suggest only high-level checks supported by the available evidence.
Clearly label unconfirmed possibilities.

## 6. Technician Verification Requirement
State that a qualified technician must verify the root cause and any proposed resolution under approved procedures.
## 7. Suggested Technician Feedback

At the END of your response, always include these
two fields using the exact labels below:

SUGGESTED_ROOT_CAUSE: Provide a cautious possible
root cause based on the incident and historical evidence.
If evidence is insufficient, write "Requires technician investigation."

SUGGESTED_RESOLUTION: Provide cautious suggested
diagnostic or corrective steps based on available evidence.
If evidence is insufficient, write "Pending technician verification."

IMPORTANT:
- Never invent repair actions or confirmed outcomes.
- Clearly distinguish suggestions from verified facts.
- Consider machine revision compatibility.
- These suggestions require qualified technician verification.
        `
      },
      {
        role: "user",
        content: `
CURRENT INCIDENT

Machine ID: ${data.machineId}
Current revision: ${data.revision}
Description: ${data.description}

DIRECT HISTORICAL MATCHES

${directMemoryText}

RELATED HISTORICAL CASES

${relatedMemoryText}

REVISION MISMATCH DETECTED: ${data.revisionMismatch}

Analyze the incident using the required output format.

Important:
Do not treat related cases as direct matches.
Do not claim a cooling pump and hydraulic pump are the same component.
Do not assume a historical repair applies to the current machine.
Use only facts supported by the supplied evidence.
        `
      }
    ],
    temperature: 0.2,
    max_completion_tokens: 2500
  });

  return (
    completion.choices[0]?.message?.content ||
    "AI could not generate an analysis."
  );
}
