import json
import os
import shutil
from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from rag_engine import (
    UPLOADS_DIR,
    classify_educational_topic,
    clear_session_memory,
    generate_topic_test,
    ingest_document,
    invoke_socratic_chat,
)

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

def _default_student_record(roll: str) -> dict:
    return {
        "rollNumber": roll,
        "queriesCount": 0,
        "lastQuery": "General Inquiry",
        "topicsExplored": [],
        "educationTopics": [],
        "testsPassed": 0,
        "testsAttempted": 0,
        "testCompleted": False,
        "chatHistory": [],
        "uploadedDocs": [],
    }


@app.post("/api/upload")
async def upload_document(
    file: UploadFile = File(...),
    rollNumber: str = Form("125AI0006"),
):
    roll = rollNumber.strip() if rollNumber else "125AI0006"
    filename = os.path.basename(file.filename or "document.txt")

    user_upload_dir = os.path.join(UPLOADS_DIR, roll)
    os.makedirs(user_upload_dir, exist_ok=True)
    file_path = os.path.join(user_upload_dir, filename)

    try:
        with open(file_path, "wb") as buffer:
            shutil.copyfileobj(file.file, buffer)
        result = ingest_document(file_path=file_path, filename=filename, roll_number=roll)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to process document: {e}")

    store = load_store()
    if roll not in store:
        store[roll] = _default_student_record(roll)
    store[roll].setdefault("uploadedDocs", [])

    # Update or append document entry
    existing = [d for d in store[roll]["uploadedDocs"] if d.get("filename") != filename]
    existing.append(result)
    store[roll]["uploadedDocs"] = existing
    save_store(store)

    return {"status": "success", "document": result, "uploadedDocs": store[roll]["uploadedDocs"]}


@app.get("/api/documents/{roll_number}")
async def list_uploaded_documents(roll_number: str):
    store = load_store()
    clean_roll = roll_number.strip() if roll_number else "125AI0006"
    data = store.get(clean_roll, {})
    return {"rollNumber": clean_roll, "uploadedDocs": data.get("uploadedDocs", [])}


class ChatRequest(BaseModel):
    message: str
    rollNumber: str
    selectedDocument: str | None = None


class ClearChatRequest(BaseModel):
    rollNumber: str


@app.post("/api/chat/clear")
async def clear_chat_endpoint(request: ClearChatRequest):
    store = load_store()
    roll = request.rollNumber.strip() if request.rollNumber else "125AI0006"
    if roll in store:
        store[roll]["chatHistory"] = []
        save_store(store)
    clear_session_memory(roll)
    return {"status": "success", "chatHistory": []}

@app.post("/api/chat")
async def chat_endpoint(request: ChatRequest):
    store = load_store()
    roll = request.rollNumber.strip() if request.rollNumber else "125AI0006"

    if roll not in store:
        store[roll] = _default_student_record(roll)

    if "chatHistory" not in store[roll]:
        store[roll]["chatHistory"] = []
    store[roll].setdefault("educationTopics", [])

    store[roll]["queriesCount"] += 1
    store[roll]["lastQuery"] = request.message
    if request.message not in store[roll]["topicsExplored"]:
        store[roll]["topicsExplored"].append(request.message)

    edu_topic = classify_educational_topic(request.message)
    if edu_topic and edu_topic not in store[roll]["educationTopics"]:
        store[roll]["educationTopics"].append(edu_topic)

    store[roll]["chatHistory"].append({"role": "user", "content": request.message})

    try:
        response_text = invoke_socratic_chat(
            question=request.message,
            history_dicts=store[roll]["chatHistory"],
            roll_number=roll,
            selected_document=request.selectedDocument,
        )
    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"Qwen 3 RAG error: {e}. Ensure Ollama is running with a qwen3 model or HuggingFace token is configured.",
        )

    if not response_text:
        response_text = f"Let's explore {request.message} step by step. What are your initial thoughts?"

    store[roll]["chatHistory"].append({"role": "assistant", "content": response_text})
    save_store(store)

    return {"response": response_text, "chatHistory": store[roll]["chatHistory"]}

class GenerateTestRequest(BaseModel):
    rollNumber: str
    numQuestions: int = 5


@app.post("/api/generate-test")
async def generate_test_endpoint(request: GenerateTestRequest):
    store = load_store()
    roll = request.rollNumber.strip() if request.rollNumber else "125AI0006"
    record = store.get(roll, _default_student_record(roll))

    edu_topics = list(record.get("educationTopics", []))
    # Backfill educational topics from legacy raw prompts if needed
    if not edu_topics and record.get("topicsExplored"):
        for raw_msg in record["topicsExplored"][-10:]:
            topic = classify_educational_topic(raw_msg)
            if topic and topic not in edu_topics:
                edu_topics.append(topic)
        if edu_topics and roll in store:
            store[roll]["educationTopics"] = edu_topics
            save_store(store)

    uploaded_docs = record.get("uploadedDocs", [])
    if not edu_topics and not uploaded_docs:
        raise HTTPException(
            status_code=400,
            detail="Please discuss an educational topic or upload a study document first to generate a test.",
        )

    try:
        questions = generate_topic_test(
            topics=edu_topics,
            roll_number=roll,
            num_questions=max(1, min(request.numQuestions, 10)),
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to generate topic-based test: {e}")

    return {
        "questions": questions,
    }


class TestResultRequest(BaseModel):
    rollNumber: str
    isCorrect: bool
    isFinalSubmission: bool = True

@app.post("/api/test-result")
async def test_result_endpoint(request: TestResultRequest):
    store = load_store()
    roll = request.rollNumber.strip() if request.rollNumber else "125AI0006"

    if roll not in store:
        store[roll] = _default_student_record(roll)

    store[roll]["testsAttempted"] += 1
    if request.isCorrect:
        store[roll]["testsPassed"] += 1

    save_store(store)
    return {
        "status": "success", 
        "testsPassed": store[roll]["testsPassed"], 
        "testsAttempted": store[roll]["testsAttempted"],
        "testCompleted": False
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