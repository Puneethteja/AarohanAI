const express = require('express');
const cors = require('cors');
const sqlite3 = require('sqlite3').verbose();
const { GoogleGenAI } = require('@google/genai');

const app = express();
app.use(cors());
app.use(express.json());

const db = new sqlite3.Database('./aarohan.db', (err) => {
  if (err) console.error('Error opening database', err.message);
  else console.log('Connected to the SQLite database.');
});

db.serialize(() => {
  db.run(`CREATE TABLE IF NOT EXISTS users (
    rollNumber TEXT PRIMARY KEY,
    name TEXT,
    password TEXT
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS chat_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    rollNumber TEXT,
    role TEXT,
    content TEXT,
    timestamp DATETIME DEFAULT CURRENT_TIMESTAMP
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS student_progress (
    rollNumber TEXT PRIMARY KEY,
    currentFocus TEXT,
    testsAttempted INTEGER DEFAULT 0,
    testsPassed INTEGER DEFAULT 0
  )`);
});

const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY || "YOUR_NEW_API_KEY_HERE" });

function deduceTopic(text) {
  const lower = text.toLowerCase();
  if (lower.includes("deep learning") || lower.includes("neural")) return "Deep Learning";
  if (lower.includes("thevenin") || lower.includes("circuit")) return "Circuit Analysis";
  if (lower.includes("frobenius") || lower.includes("differential")) return "Series Solution / Frobenius Method";
  if (lower.includes("power transfer")) return "Maximum Power Transfer Theorem";
  return text.length > 30 ? text.substring(0, 30) + "..." : text;
}

app.post('/api/chat', async (req, res) => {
  const { message, rollNumber } = req.body;
  if (!message || !rollNumber) {
    return res.status(400).json({ error: "Message and rollNumber are required." });
  }

  db.run(`INSERT INTO chat_history (rollNumber, role, content) VALUES (?, ?, ?)`, [rollNumber, 'user', message]);

  const focus = deduceTopic(message);
  db.run(`INSERT INTO student_progress (rollNumber, currentFocus, testsAttempted, testsPassed) 
          VALUES (?, ?, 0, 0) 
          ON CONFLICT(rollNumber) DO UPDATE SET currentFocus = ?`, [rollNumber, focus, focus]);

  try {
    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: `You are AarohanAI, a curriculum-locked Socratic mentor. Guide the student by asking probing questions rather than directly giving away full solutions. Student message: ${message}`
    });

    const reply = response.text || "Let's break this down further. What do you think is the first principles approach here?";

    db.run(`INSERT INTO chat_history (rollNumber, role, content) VALUES (?, ?, ?)`, [rollNumber, 'assistant', reply]);

    res.json({ response: reply });
  } catch (error) {
    console.error("Gemini API Error:", error);
    res.status(500).json({ response: "API Key quota exceeded or error communicating with Gemini. Please verify your API key." });
  }
});

app.get('/api/progress/:rollNumber', (req, res) => {
  const { rollNumber } = req.params;

  db.get(`SELECT * FROM student_progress WHERE rollNumber = ?`, [rollNumber], (err, progressRow) => {
    if (err) return res.status(500).json({ error: err.message });

    db.all(`SELECT content, role, timestamp FROM chat_history WHERE rollNumber = ? ORDER BY id ASC`, [rollNumber], (err, historyRows) => {
      if (err) return res.status(500).json({ error: err.message });

      const topicsList = historyRows.filter(h => h.role === 'user').map(h => h.content);
      const totalInteractions = historyRows.filter(h => h.role === 'user').length;
      
      const testsAttempted = progressRow ? progressRow.testsAttempted : 0;
      const testsPassed = progressRow ? progressRow.testsPassed : 0;
      const progressPercentage = testsAttempted > 0 ? Math.round((testsPassed / testsAttempted) * 100) : (totalInteractions > 0 ? 25 : 0);

      res.json({
        rollNumber,
        currentFocus: progressRow?.currentFocus || "None yet",
        totalInteractions,
        testsAttempted,
        testsPassed,
        progressPercentage,
        topicsList,
        chatHistory: historyRows
      });
    });
  });
});
app.post('/api/generate-custom-test', async (req, res) => {
  const { rollNumber, topic } = req.body;
  try {
    const prompt = `Create a multiple-choice question (MCQ) testing deep understanding of the engineering/technical topic: "${topic}". 
    Return ONLY a valid JSON object with exact keys: "question", "options" (an array of 4 strings), and "correctAnswer" (matching one option string exactly). No markdown blocks or extra text.`;

    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents: prompt
    });

    let textResponse = response.text.trim();
    if (textResponse.startsWith("```json")) {
      textResponse = textResponse.replace(/^```json/, "").replace(/```$/, "").trim();
    }

    res.json({ questionData: textResponse });
  } catch (error) {
    console.error("Test Generation Error:", error);
    res.status(500).json({ error: "Failed to generate dynamic test question." });
  }
});

app.post('/api/test-result', (req, res) => {
  const { rollNumber, isCorrect } = req.body;
  db.get(`SELECT * FROM student_progress WHERE rollNumber = ?`, [rollNumber], (err, row) => {
    if (!row) {
      db.run(`INSERT INTO student_progress (rollNumber, currentFocus, testsAttempted, testsPassed) VALUES (?, 'General', 1, ?)`, [rollNumber, isCorrect ? 1 : 0]);
    } else {
      const newAttempted = row.testsAttempted + 1;
      const newPassed = row.testsPassed + (isCorrect ? 1 : 0);
      db.run(`UPDATE student_progress SET testsAttempted = ?, testsPassed = ? WHERE rollNumber = ?`, [newAttempted, newPassed, rollNumber]);
    }
    res.json({ success: true });
  });
});

app.listen(8000, () => {
  console.log('AarohanAI backend server running on port 8000 with SQLite DB.');
});