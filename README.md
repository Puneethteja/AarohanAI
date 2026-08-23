# AarohanAI

AarohanAI is an AI-powered educational platform tailored for advanced learning in artificial intelligence, machine learning, deep learning, and mathematics. It features an interactive Socratic mentor engine, secure assessments with anti-cheat measures, and real-time progress tracking.

---

## Features

* **Socratic AI Mentor:** Engages users with guided questioning rather than direct answers to reinforce deep learning concepts.
* **Core Assessment Test Hub:** 
  * Rigorous multi-level assessment bank covering Machine Learning, Deep Learning, AI, and Mathematics.
  * **Anti-Cheat Controls:** Detects and warns users when switching tabs during an active assessment.
  * **Single-Attempt Policy:** Restricts tests to a single submission per account/persona to eliminate retakes.
  * **Navigation Lockdown:** Prevents switching to other views (such as the mentor or dashboard) while an assessment is underway.
* **Progress Analytics:** Tracks queries, unique topics explored, tests attempted, test completion status, and dynamic progress percentages.
* **Authentication System:** Secure sign-in and sign-up using unique student identifiers (Roll Numbers) with password validation rules enforcing numbers and special characters.

---

## Tech Stack

* **Frontend:** React, Tailwind CSS, Lucide React, Vite
* **Backend:** FastAPI, Python, Pydantic, Uvicorn, Node.js
* **Embeddings & RAG:** LangChain, Hugging Face Embeddings (`sentence-transformers/all-MiniLM-L6-v2`), ChromaDB
* **Database:** Local JSON-based progress store (`progress_store.json`)

---

## Project Structure

```text
AarohanAI/
├── .venv/
├── .vscode/
│   └── settings.json
├── backend/
│   ├── __pycache__/
│   ├── chroma_db/
│   ├── data/
│   ├── main.py
│   ├── package-lock.json
│   ├── progress_store.json
│   ├── rag_engine.py
│   └── server.js
├── frontend/
│   ├── node_modules/
│   ├── public/
│   ├── src/
│   ├── .gitignore
│   ├── .oxlintrc.json
│   ├── index.html
│   ├── package-lock.json
│   ├── package.json
│   └── vite.config.js
├── .gitignore
├── README.md
└── vite.config.js
```
## Getting Started

### Prerequisites

* Python 3.8+
* Node.js & npm

### Backend Setup

Navigate to the backend directory and install dependencies:

```bash
cd backend
pip install fastapi uvicorn pydantic langchain langchain-huggingface
```
Set your Hugging Face API token in your environment:

```bash
export HUGGINGFACEHUB_API_TOKEN="your_hf_token_here"
```
Run the FastAPI server:
```
Bash
python main.py
```
The API will run at `http://127.0.0.1:8000`.

## Frontend Setup

Navigate to the frontend directory and install packages:

```bash
cd frontend
npm install
```
Start the development server:

```bash
npm run dev
```
