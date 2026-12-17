
import { hindsight, BANK_ID } from "./hindsight.js";

async function testConnection() {
  try {
    console.log("Testing Hindsight memory connection...");

    // Store a test memory
    await hindsight.retain(
      BANK_ID,
      "OpsWise AI test: Machine P-101 had a blocked cooling filter. A technician cleaned the filter and verified normal temperature."
    );

    console.log("SUCCESS: Test memory stored!");

    // Retrieve the test memory
    const result = await hindsight.recall(
      BANK_ID,
      "What happened to machine P-101?"
    );

    console.log("Retrieved memories:");

    result.results.forEach((memory) => {
      console.log("-", memory.text);
    });

    console.log("HINDSIGHT CONNECTION SUCCESSFUL!");

  } catch (error) {
    console.error("Hindsight test failed:", error);
  }
}

testConnection();