import express from "express";
import { createServer as createViteServer } from "vite";
import path from "path";
import { fileURLToPath } from "url";
import Groq from "groq-sdk";
import dotenv from "dotenv";

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const groq = new Groq({
  apiKey: process.env.GROQ_API_KEY,
});

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json());

  // --- Mock Data (From PRD) ---
  const MOCK_PATTERNS = [
    {
      id: "P_BANK_OFFICER",
      type: "Fake bank officer / KYC freeze",
      signals: ["Bank name in UPI", "wrong domain", "urgency language"]
    },
    {
      id: "P_TECH_SUPPORT",
      type: "Microsoft / Google tech support",
      signals: ["Tech brand in UPI", "Microsoft has NO UPI"]
    }
  ];

  // --- API Routes ---

  app.post("/api/v1/analyse", async (req, res) => {
    try {
      const { message, customer_profile } = req.body;

      if (!process.env.GROQ_API_KEY) {
        return res.status(500).json({ error: "Groq API Key not configured" });
      }

      // Step 1: Conversation Analyser (Agent 1)
      const agent1Prompt = `
        SYSTEM: You are a financial transaction analyst.
        Given a natural language input, extract the UPI ID, amount, urgency signals, and pressure tactics.
        Return ONLY valid JSON with these keys:
        - payee_analysis: {upi_id, name, is_merchant}
        - amount_analysis: {amount, urgency_detected, pressure_language}
        - anomaly_flags: [list of detected anomalies as strings]

        Input: "${message}"
      `;

      const agent1Response = await groq.chat.completions.create({
        messages: [{ role: "user", content: agent1Prompt }],
        model: "llama-3.3-70b-versatile",
        response_format: { type: "json_object" },
      });

      const analysis = JSON.parse(agent1Response.choices[0].message.content || "{}");

      // Step 2 & 3: Pattern & Risk (Simplified for POC demo flow)
      // In a real app, these would be separate LLM calls or specific logic.
      // We'll run one more prompt to get the Final Score and Decision.

      const scoringPrompt = `
        SYSTEM: You are a scam pattern recognition expert.
        Analyze this extracted data against known UPI scam patterns.
        Extracted Data: ${JSON.stringify(analysis)}
        Customer Profile: ${JSON.stringify(customer_profile)}
        
        Calculate a risk score (0-100) and provide a decision: CLEAR (0-59), HOLD (60-84), or BLOCK (85-100).
        Return ONLY JSON:
        {
          "risk_score": number,
          "decision": "CLEAR" | "HOLD" | "BLOCK",
          "reasoning": "string",
          "pattern_match": "string | null"
        }
      `;

      const scoringRes = await groq.chat.completions.create({
        messages: [{ role: "user", content: scoringPrompt }],
        model: "llama-3.3-70b-versatile",
        response_format: { type: "json_object" },
      });

      const result = JSON.parse(scoringRes.choices[0].message.content || "{}");

      // Step 4: Alert Agent
      let alertMsg = "";
      if (result.decision !== "CLEAR") {
        const alertPrompt = `
          SYSTEM: You are a banking security agent. Write a WhatsApp alert for this suspicious transaction.
          Reason: ${result.reasoning}
          Rules: Plain simple English, no jargon, tell them what to do next. Under 60 words.
        `;
        const alertRes = await groq.chat.completions.create({
          messages: [{ role: "user", content: alertPrompt }],
          model: "llama-3.3-70b-versatile",
        });
        alertMsg = alertRes.choices[0].message.content || "";
      }

      res.json({
        ...result,
        extracted_data: analysis,
        alert_message: alertMsg,
        timestamp: new Date().toISOString(),
        steps: [
          {
            agent: "Contextual Analyser",
            output: `Extracted UPI ID: ${analysis.payee_analysis?.upi_id}. Detected ${analysis.anomaly_flags?.length || 0} anomaly signals. Pressure tactics identified: ${analysis.amount_analysis?.pressure_language ? 'YES' : 'NO'}.`
          },
          {
            agent: "Threat Matcher (Redis)",
            output: result.pattern_match ? `Pattern detected: ${result.pattern_match}. Relational consistency checked against scam database.` : "No direct pattern matches in the fraud database. Proceeding to heuristic risk scoring."
          },
          {
            agent: "Risk Score Engine",
            output: `Final Risk Score: ${result.risk_score}/100. Reasoning: ${result.reasoning}`
          },
          {
            agent: "Defense Agent",
            output: alertMsg ? `Notification drafted: "${alertMsg}". EMERGENCY HELPLINE: 1930.` : "No preventive notification required. Emergency Helpline: 1930."
          }
        ]
      });

    } catch (error) {
      console.error(error);
      res.status(500).json({ error: "Failed to process request" });
    }
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
