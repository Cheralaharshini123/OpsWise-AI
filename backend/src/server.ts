
import "dotenv/config";
import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import rateLimit from "express-rate-limit";

import { hindsight, BANK_ID } from "./hindsight.js";
import { analyzeWithAI } from "./ai.js";
import { pool, initializeDatabase } from "./db.js";
import { requireAuth, requireRole } from "./authMiddleware.js";

const app = express();
const PORT = process.env.PORT || 5000;

// Validate required environment variables
if (
  !process.env.JWT_SECRET ||
  !process.env.ADMIN_EMAIL ||
  !process.env.ADMIN_PASSWORD_HASH ||
  !process.env.DATABASE_URL
) {
  throw new Error(
    "Missing authentication or database environment variables."
  );
}

// CORS configuration
const allowedOrigins = [
  "http://localhost:5173",
  "https://ops-wise-ai.vercel.app",
  process.env.FRONTEND_URL?.trim().replace(/\/+$/, "")
].filter(Boolean) as string[];

app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin || allowedOrigins.includes(origin)) {
        callback(null, true);
      } else {
        console.error("Blocked CORS origin:", origin);
        callback(new Error("Origin not allowed by CORS"));
      }
    },
    credentials: true,
    allowedHeaders: ["Content-Type", "Authorization"],
    methods: ["GET", "POST", "PATCH", "PUT", "DELETE", "OPTIONS"]
  })
);

app.use(express.json());
app.use(cookieParser());

// Login rate limiter
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many login attempts. Try again in 15 minutes."
  }
});

// --------------------------------------------------
// MEMORY CLASSIFICATION FUNCTIONS
// --------------------------------------------------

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

function getMachineId(memory: string): string | null {
  return memory.match(/\b[A-Z]-\d+\b/i)?.[0]?.toUpperCase() ?? null;
}

function getRevision(memory: string): string | null {
  return memory.match(/\bREV-[A-Z0-9]+\b/i)?.[0]?.toUpperCase() ?? null;
}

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

// --------------------------------------------------
// HEALTH CHECK
// --------------------------------------------------

app.get("/api/health", (req, res) => {
  return res.status(200).json({
    success: true,
    message: "OpsWise AI backend is running!",
    status: "online"
  });
});

// --------------------------------------------------
// AUTHENTICATION
// --------------------------------------------------

app.post("/api/auth/login", loginLimiter, async (req, res) => {
  try {
    const { email, password } = req.body;

    if (
      typeof email !== "string" ||
      typeof password !== "string" ||
      !email.trim() ||
      !password
    ) {
      return res.status(400).json({
        success: false,
        message: "Email and password are required."
      });
    }

    const normalizedEmail = email.trim().toLowerCase();

    let user: {
      id: string;
      email: string;
      role: "ADMIN" | "TECHNICIAN";
    } | null = null;

    // Administrator authentication
    if (
      normalizedEmail === process.env.ADMIN_EMAIL!.trim().toLowerCase()
    ) {
      const validPassword = await bcrypt.compare(
        password,
        process.env.ADMIN_PASSWORD_HASH!
      );

      if (validPassword) {
        user = {
          id: "admin",
          email: process.env.ADMIN_EMAIL!,
          role: "ADMIN"
        };
      }
    } else {
      // Technician authentication
      const result = await pool.query(
        `SELECT id, email, password_hash
         FROM technicians
         WHERE LOWER(email) = $1`,
        [normalizedEmail]
      );

      if (result.rows.length > 0) {
        const technician = result.rows[0];

        const validPassword = await bcrypt.compare(
          password,
          technician.password_hash
        );

        if (validPassword) {
          user = {
            id: String(technician.id),
            email: technician.email,
            role: "TECHNICIAN"
          };
        }
      }
    }

    if (!user) {
      return res.status(401).json({
        success: false,
        message: "Invalid email or password."
      });
    }

    const token = jwt.sign(
      {
        id: user.id,
        email: user.email,
        role: user.role
      },
      process.env.JWT_SECRET!,
      { expiresIn: "8h" }
    );

    // Keep cookie authentication as fallback
    res.cookie("opswise_session", token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite:
        process.env.NODE_ENV === "production" ? "none" : "lax",
      maxAge: 8 * 60 * 60 * 1000,
      path: "/"
    });

    // Return token for Bearer authentication
    return res.status(200).json({
      success: true,
      user,
      token
    });
  } catch (error) {
    console.error("Login error:", error);

    return res.status(500).json({
      success: false,
      message: "Unable to log in."
    });
  }
});

// Current logged-in user
app.get("/api/auth/me", requireAuth, (req, res) => {
  return res.status(200).json({
    success: true,
    user: res.locals.authUser
  });
});

// Logout
app.post("/api/auth/logout", (req, res) => {
  res.clearCookie("opswise_session", {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite:
      process.env.NODE_ENV === "production" ? "none" : "lax",
    path: "/"
  });

  return res.status(200).json({
    success: true,
    message: "Logged out successfully."
  });
});

// --------------------------------------------------
// ADMIN: TECHNICIAN ACCOUNT MANAGEMENT
// --------------------------------------------------

// List technicians
app.get(
  "/api/admin/technicians",
  requireAuth,
  requireRole("ADMIN"),
  async (req, res) => {
    try {
      const result = await pool.query(
        `SELECT id, email, created_at
         FROM technicians
         ORDER BY created_at DESC`
      );

      return res.status(200).json({
        success: true,
        technicians: result.rows
      });
    } catch (error) {
      console.error("Technician list error:", error);

      return res.status(500).json({
        success: false,
        message: "Unable to retrieve technician accounts."
      });
    }
  }
);

// Create technician
app.post(
  "/api/admin/technicians",
  requireAuth,
  requireRole("ADMIN"),
  async (req, res) => {
    try {
      const { email, password } = req.body;

      if (
        typeof email !== "string" ||
        typeof password !== "string" ||
        !email.trim() ||
        password.length < 12 ||
        password.length > 128
      ) {
        return res.status(400).json({
          success: false,
          message:
            "Provide a valid email and a password between 12 and 128 characters."
        });
      }

      const normalizedEmail = email.trim().toLowerCase();
      const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

      if (!emailPattern.test(normalizedEmail)) {
        return res.status(400).json({
          success: false,
          message: "Please provide a valid email address."
        });
      }

      if (
        normalizedEmail === process.env.ADMIN_EMAIL!.trim().toLowerCase()
      ) {
        return res.status(409).json({
          success: false,
          message: "This email is reserved for the administrator."
        });
      }

      const passwordHash = await bcrypt.hash(password, 12);

      const result = await pool.query(
        `INSERT INTO technicians (email, password_hash)
         VALUES ($1, $2)
         RETURNING id, email, created_at`,
        [normalizedEmail, passwordHash]
      );

      return res.status(201).json({
        success: true,
        message: "Technician account created successfully.",
        technician: result.rows[0]
      });
    } catch (error: any) {
      if (error.code === "23505") {
        return res.status(409).json({
          success: false,
          message: "An account with this email already exists."
        });
      }

      console.error("Technician creation error:", error);

      return res.status(500).json({
        success: false,
        message: "Unable to create technician account."
      });
    }
  }
);

// --------------------------------------------------
// HINDSIGHT: RETRIEVE STORED MEMORIES
// --------------------------------------------------

app.get("/api/memories", requireAuth, async (req, res) => {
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

// --------------------------------------------------
// INCIDENT ANALYSIS: HINDSIGHT + GROQ
// --------------------------------------------------

app.post(
  "/api/incidents/analyze",
  requireAuth,
  async (req, res) => {
    try {
      const { machineId, revision, description } = req.body;

      if (
        typeof machineId !== "string" ||
        typeof revision !== "string" ||
        typeof description !== "string" ||
        !machineId.trim() ||
        !revision.trim() ||
        !description.trim()
      ) {
        return res.status(400).json({
          success: false,
          message:
            "Machine ID, revision and description are required."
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
      let repeatFailureCount = 0;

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

        if (sameMachine && sameComponent && similarSymptoms) {
          repeatFailureCount++;
        }

        if (sameMachine && sameRevision && sameComponent) {
          directMatches.push(`[DIRECT MATCH] ${memory}`);
          continue;
        }

        if (sameMachine && oldRevision && !sameRevision) {
          revisionMismatch = true;
        }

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

      const rootCauseMatch = aiAnalysis.match(
        /SUGGESTED_ROOT_CAUSE\**\s*:\s*([\s\S]*?)(?=SUGGESTED_RESOLUTION\**\s*:|$)/i
      );

      const resolutionMatch = aiAnalysis.match(
        /SUGGESTED_RESOLUTION\**\s*:\s*([\s\S]*?)$/i
      );

      const suggestedRootCause =
        rootCauseMatch?.[1]?.replace(/\*\*/g, "").trim() ||
        "Requires technician investigation.";

      const suggestedResolution =
        resolutionMatch?.[1]?.replace(/\*\*/g, "").trim() ||
        "Pending technician verification.";

      // 4. Return analysis
      return res.status(200).json({
        success: true,
        machineId,
        currentRevision: revision,
        repeatFailureCount,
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
        aiAnalysis,
        suggestedRootCause,
        suggestedResolution
      });
    } catch (error) {
      console.error("Incident analysis error:", error);

      return res.status(500).json({
        success: false,
        message:
          "Unable to analyze incident using Hindsight and Groq."
      });
    }
  }
);

// --------------------------------------------------
// STORE TECHNICIAN-VERIFIED FEEDBACK
// --------------------------------------------------

app.post(
  "/api/incidents/feedback",
  requireAuth,
  async (req, res) => {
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
          message:
            "Please provide all incident and repair details."
        });
      }

      if (verified !== true) {
        return res.status(400).json({
          success: false,
          message:
            "Only technician-verified repairs can be stored."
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
        message:
          "Technician-verified incident stored in Hindsight."
      });
    } catch (error) {
      console.error("Feedback storage error:", error);

      return res.status(500).json({
        success: false,
        message:
          "Unable to store technician feedback."
      });
    }
  }
);

// --------------------------------------------------
// START SERVER
// --------------------------------------------------

async function startServer() {
  await initializeDatabase();

  app.listen(PORT, () => {
    console.log(
      `OpsWise AI backend running on port ${PORT}`
    );
  });
}

startServer().catch((error) => {
  console.error("Server startup failed:", error);
  process.exit(1);
});
