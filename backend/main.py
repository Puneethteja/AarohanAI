import json
import os
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from rag_engine import invoke_socratic_chat

app = FastAPI(title="AarohanAI Backend")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

DB_FILE = "progress_store.json"

def load_store():
    if os.path.exists(DB_FILE):
        try:
            with open(DB_FILE, "r") as f:
                return json.load(f)
        except:
            return {}
    return {}

def save_store(data):
    with open(DB_FILE, "w") as f:
        json.dump(data, f, indent=4)

class ChatRequest(BaseModel):
    message: str
    rollNumber: str

@app.post("/api/chat")
async def chat_endpoint(request: ChatRequest):
    store = load_store()
    roll = request.rollNumber.strip() if request.rollNumber else "125AI0006"

    if roll not in store:
        store[roll] = {
            "rollNumber": roll,
            "queriesCount": 0,
            "lastQuery": "General Inquiry",
            "topicsExplored": [],
            "testsPassed": 0,
            "testsAttempted": 0,
            "testCompleted": False,
            "chatHistory": []
        }

    if "chatHistory" not in store[roll]:
        store[roll]["chatHistory"] = []

    store[roll]["queriesCount"] += 1
    store[roll]["lastQuery"] = request.message
    if request.message not in store[roll]["topicsExplored"]:
        store[roll]["topicsExplored"].append(request.message)

    store[roll]["chatHistory"].append({"role": "user", "content": request.message})

    response_text = invoke_socratic_chat(request.message, store[roll]["chatHistory"])

    if not response_text:
        response_text = f"Let's explore {request.message} step by step. What are your initial thoughts?"

    store[roll]["chatHistory"].append({"role": "assistant", "content": response_text})
    save_store(store)

    return {"response": response_text, "chatHistory": store[roll]["chatHistory"]}

class TestResultRequest(BaseModel):
    rollNumber: str
    isCorrect: bool
    isFinalSubmission: bool = True  # Enforce final submission by default

@app.post("/api/test-result")
async def test_result_endpoint(request: TestResultRequest):
    store = load_store()
    roll = request.rollNumber.strip() if request.rollNumber else "125AI0006"

    if roll not in store:
        store[roll] = {
            "rollNumber": roll,
            "queriesCount": 0,
            "lastQuery": "Diagnostic Test",
            "topicsExplored": [],
            "testsPassed": 0,
            "testsAttempted": 0,
            "testCompleted": False,
            "chatHistory": []
        }

    # STRICT CHECK: Prevent any further test actions if already completed
    if store[roll].get("testCompleted", False):
        raise HTTPException(
            status_code=400, 
            detail="Assessment already completed. You can only attempt this test once."
        )

    store[roll]["testsAttempted"] += 1
    if request.isCorrect:
        store[roll]["testsPassed"] += 1

    # Mark test as permanently completed on submission
    if request.isFinalSubmission:
        store[roll]["testCompleted"] = True

    save_store(store)
    return {
        "status": "success", 
        "testsPassed": store[roll]["testsPassed"], 
        "testsAttempted": store[roll]["testsAttempted"],
        "testCompleted": store[roll]["testCompleted"]
    }

@app.get("/api/progress/{roll_number}")
async def get_student_progress(roll_number: str):
    store = load_store()
    clean_roll = roll_number.strip() if roll_number else "125AI0006"
    data = store.get(clean_roll, {
        "rollNumber": clean_roll,
        "queriesCount": 0,
        "lastQuery": "None yet",
        "topicsExplored": [],
        "testsPassed": 0,
        "testsAttempted": 0,
        "testCompleted": False,
        "chatHistory": []
    })

    count = data["queriesCount"]
    tests_passed = data.get("testsPassed", 0)
    tests_attempted = data.get("testsAttempted", 0)

    calculated_percentage = int((tests_passed / max(tests_attempted, 1)) * 100) if tests_attempted > 0 else 0

    return {
        "rollNumber": clean_roll,
        "totalInteractions": count,
        "currentFocus": data["lastQuery"],
        "progressPercentage": calculated_percentage,
        "topicsExploredCount": len(data["topicsExplored"]),
        "topicsList": data["topicsExplored"],
        "testsPassed": tests_passed,
        "testsAttempted": tests_attempted,
        "testCompleted": data.get("testCompleted", False),
        "chatHistory": data.get("chatHistory", [])
    }

if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="127.0.0.1", port=8000, reload=True)