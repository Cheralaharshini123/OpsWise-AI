
import "dotenv/config";
import { HindsightClient } from "@vectorize-io/hindsight-client";

const apiKey = process.env.HINDSIGHT_API_KEY;

if (!apiKey) {
  throw new Error("HINDSIGHT_API_KEY is missing from .env");
}

export const hindsight = new HindsightClient({
  baseUrl: process.env.HINDSIGHT_BASE_URL!,
  apiKey
});

export const BANK_ID = process.env.HINDSIGHT_BANK_ID || "opswise-ai";