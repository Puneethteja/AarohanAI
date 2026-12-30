import json
import os
import re
import zipfile
import xml.etree.ElementTree as ET
from functools import lru_cache
from typing import Iterator
from dotenv import load_dotenv

from langchain_community.document_loaders import CSVLoader, PyPDFLoader, PyPDFDirectoryLoader, TextLoader
from langchain_text_splitters import RecursiveCharacterTextSplitter
from langchain_huggingface import HuggingFaceEndpoint, ChatHuggingFace
from langchain_chroma import Chroma
from langchain_ollama import ChatOllama
from langchain_openai import ChatOpenAI
from langchain_core.chat_history import InMemoryChatMessageHistory
from langchain_core.documents import Document
from langchain_core.embeddings import Embeddings
from langchain_core.messages import AIMessage, HumanMessage
from langchain_core.output_parsers import StrOutputParser
from langchain_core.prompts import ChatPromptTemplate, MessagesPlaceholder
from chromadb.utils.embedding_functions import DefaultEmbeddingFunction

load_dotenv()

HUGGINGFACE_API_KEY = (
    os.getenv("HUGGINGFACEHUB_API_TOKEN")
    or os.getenv("HUGGINGFACE_API_KEY")
    or os.getenv("HF_TOKEN")
)
OPENROUTER_API_KEY = os.getenv("OPENROUTER_API_KEY")
QWEN_OPENROUTER_MODEL = os.getenv("QWEN_OPENROUTER_MODEL", "qwen/qwen3.7-flash")
LLM_PROVIDER = os.getenv("LLM_PROVIDER", "ollama").strip().lower()
QWEN_OLLAMA_MODEL = os.getenv("QWEN_MODEL", "qwen3:4b")
OLLAMA_BASE_URL = os.getenv("OLLAMA_BASE_URL", "http://localhost:11434")
QWEN_HF_MODEL = os.getenv("QWEN_HF_MODEL", "Qwen/Qwen3-32B")

KNOWLEDGE_BASE_DIR = "./data/curriculum"
UPLOADS_DIR = "./data/uploads"
DB_PERSIST_DIR = "./chroma_db"
COLLECTION_NAME = "aarohan_rag"

# Short-term session memory keyed by student rollNumber
_session_memories: dict[str, InMemoryChatMessageHistory] = {}


class ChromaONNXEmbeddings(Embeddings):
    """LangChain Embeddings wrapper using Chroma's built-in ONNX all-MiniLM-L6-v2 model."""

    def __init__(self) -> None:
        self._ef = DefaultEmbeddingFunction()

    def embed_documents(self, texts: list[str]) -> list[list[float]]:
        if not texts:
            return []
        return [list(map(float, vec)) for vec in self._ef(texts)]

    def embed_query(self, text: str) -> list[float]:
        return list(map(float, self._ef([text])[0]))


@lru_cache(maxsize=1)
def get_embeddings() -> Embeddings:
    """Return a cached local ONNX all-MiniLM-L6-v2 embedding model."""
    return ChromaONNXEmbeddings()


def get_vector_store() -> Chroma:
    """Return the persisted Chroma vector database, seeding defaults if empty."""
    os.makedirs(DB_PERSIST_DIR, exist_ok=True)
    embeddings = get_embeddings()
    vector_store = Chroma(
        collection_name=COLLECTION_NAME,
        persist_directory=DB_PERSIST_DIR,
        embedding_function=embeddings,
    )

    # Seed curriculum documents once if the collection is empty
    try:
        existing_count = vector_store._collection.count()
    except Exception:
        existing_count = 0

    if existing_count == 0:
        os.makedirs(KNOWLEDGE_BASE_DIR, exist_ok=True)
        loader = PyPDFDirectoryLoader(KNOWLEDGE_BASE_DIR)
        raw_docs = loader.load()
        if not raw_docs:
            raw_docs = [
                Document(
                    page_content=(
                        "AarohanAI is a universal learning companion supporting any subject, "
                        "topic, or uploaded document—including science, history, literature, "
                        "business, programming, mathematics, arts, and everyday curiosity."
                    ),
                    metadata={"source": "default_curriculum", "rollNumber": "global"},
                )
            ]
        else:
            for doc in raw_docs:
                doc.metadata.setdefault("rollNumber", "global")

        splitter = RecursiveCharacterTextSplitter(chunk_size=800, chunk_overlap=150)
        chunks = splitter.split_documents(raw_docs)
        vector_store.add_documents(chunks)

    return vector_store


def _lazy_load_docx(file_path: str) -> Iterator[Document]:
    """Lazily extract text from a .docx file using built-in zipfile + XML parsing."""
    with zipfile.ZipFile(file_path) as zf:
        if "word/document.xml" not in zf.namelist():
            return
        xml_bytes = zf.read("word/document.xml")
    root = ET.fromstring(xml_bytes)
    paragraphs = []
    for p in root.iter():
        if p.tag.endswith("}p"):
            texts = [t.text for t in p.iter() if t.tag.endswith("}t") and t.text]
            if texts:
                paragraphs.append("".join(texts))
    content = "\n".join(paragraphs).strip()
    if content:
        yield Document(page_content=content, metadata={"source": os.path.basename(file_path)})


def _lazy_load_pptx(file_path: str) -> Iterator[Document]:
    """Lazily extract text slide-by-slide from a .pptx file using built-in zipfile + XML."""
    with zipfile.ZipFile(file_path) as zf:
        slide_names = sorted(
            name for name in zf.namelist()
            if name.startswith("ppt/slides/slide") and name.endswith(".xml")
        )
        for idx, slide_name in enumerate(slide_names, start=1):
            root = ET.fromstring(zf.read(slide_name))
            texts = [t.text for t in root.iter() if t.tag.endswith("}t") and t.text]
            slide_text = "\n".join(texts).strip()
            if slide_text:
                yield Document(
                    page_content=slide_text,
                    metadata={"source": os.path.basename(file_path), "slide": idx},
                )


def lazy_load_uploaded_document(file_path: str) -> Iterator[Document]:
    """Lazily load any supported document type without failing on encoding or format."""
    ext = os.path.splitext(file_path)[1].lower()
    if ext == ".pdf":
        yield from PyPDFLoader(file_path).lazy_load()
        return
    if ext == ".docx":
        yield from _lazy_load_docx(file_path)
        return
    if ext == ".pptx":
        yield from _lazy_load_pptx(file_path)
        return
    if ext == ".csv":
        try:
            yield from CSVLoader(file_path, encoding="utf-8").lazy_load()
            return
        except Exception:
            pass

    # Universal text/code/markdown/unknown fallback with autodetect_encoding and safe decode
    try:
        yield from TextLoader(file_path, autodetect_encoding=True).lazy_load()
    except Exception:
        with open(file_path, "r", encoding="utf-8", errors="replace") as f:
            text = f.read().strip()
        if text:
            yield Document(page_content=text, metadata={"source": os.path.basename(file_path)})


def ingest_document(file_path: str, filename: str, roll_number: str) -> dict:
    """Lazily load a document, split into chunks in batches, embed, and store in ChromaDB."""
    text_splitter = RecursiveCharacterTextSplitter(
        chunk_size=800,
        chunk_overlap=150,
        separators=["\n\n", "\n", ". ", " ", ""],
    )
    vector_store = get_vector_store()

    # Remove previous chunks for the same filename & user to avoid duplicates on re-upload
    try:
        vector_store._collection.delete(
            where={"$and": [{"rollNumber": roll_number}, {"source": filename}]}
        )
    except Exception:
        pass

    page_count = 0
    chunk_count = 0
    batch: list[Document] = []

    for doc in lazy_load_uploaded_document(file_path):
        if not doc.page_content or not doc.page_content.strip():
            continue
        doc.metadata["source"] = filename
        doc.metadata["rollNumber"] = roll_number
        page_count += 1
        batch.append(doc)

        if len(batch) >= 20:
            chunks = text_splitter.split_documents(batch)
            if chunks:
                vector_store.add_documents(chunks)
                chunk_count += len(chunks)
            batch.clear()

    if batch:
        chunks = text_splitter.split_documents(batch)
        if chunks:
            vector_store.add_documents(chunks)
            chunk_count += len(chunks)

    if chunk_count == 0:
        raise ValueError("No readable text could be extracted from the uploaded document.")

    return {
        "filename": filename,
        "pages": page_count,
        "chunks": chunk_count,
    }


def retrieve_relevant_context(
    question: str,
    roll_number: str,
    k: int = 4,
    selected_document: str | None = None,
) -> str:
    """Perform semantic search on a specific document, user's uploaded docs, or global fallback."""
    vector_store = get_vector_store()

    if selected_document:
        docs = vector_store.similarity_search(
            question,
            k=k,
            filter={"$and": [{"rollNumber": roll_number}, {"source": selected_document}]},
        )
    else:
        docs = vector_store.similarity_search(
            question,
            k=k,
            filter={"rollNumber": roll_number},
        )

    if not docs and not selected_document:
        docs = vector_store.similarity_search(question, k=k)

    if not docs:
        return "No relevant document context found."

    formatted = []
    for doc in docs:
        source = doc.metadata.get("source", "Document")
        formatted.append(f"[Source: {source}]\n{doc.page_content}")
    return "\n\n".join(formatted)


def get_session_memory(roll_number: str, history_dicts: list[dict]) -> InMemoryChatMessageHistory:
    """Sync short-term InMemoryChatMessageHistory with persisted long-term chat history."""
    memory = InMemoryChatMessageHistory()
    # All prior turns before the current question are included in chat_history
    prior_messages = history_dicts[:-1] if history_dicts else []
    for msg in prior_messages:
        role = msg.get("role", "")
        content = msg.get("content", "")
        if not content:
            continue
        if role == "user":
            memory.add_user_message(content)
        elif role == "assistant":
            memory.add_ai_message(content)

    _session_memories[roll_number] = memory
    return memory


def update_session_memory(roll_number: str, question: str, response: str) -> None:
    """Update short-term memory with the latest user question and AI response."""
    memory = _session_memories.setdefault(roll_number, InMemoryChatMessageHistory())
    memory.add_user_message(question)
    memory.add_ai_message(response)


def clear_session_memory(roll_number: str) -> None:
    """Clear short-term session memory for a user."""
    _session_memories.pop(roll_number, None)


def get_qwen3_llm(max_tokens: int = 1500):
    """Initialize the Qwen 3 model (OpenRouter, HuggingFace Inference, or local Ollama)."""
    if LLM_PROVIDER == "openrouter" and OPENROUTER_API_KEY:
        return ChatOpenAI(
            model=QWEN_OPENROUTER_MODEL,
            api_key=OPENROUTER_API_KEY,
            base_url="https://openrouter.ai/api/v1",
            temperature=0.3,
            max_tokens=max_tokens,
            extra_body={"reasoning": {"enabled": False}},
        )

    if LLM_PROVIDER == "huggingface" and HUGGINGFACE_API_KEY:
        endpoint = HuggingFaceEndpoint(
            repo_id=QWEN_HF_MODEL,
            task="text-generation",
            max_new_tokens=max_tokens,
            temperature=0.3,
            huggingfacehub_api_token=HUGGINGFACE_API_KEY,
        )
        return ChatHuggingFace(llm=endpoint)

    return ChatOllama(
        model=QWEN_OLLAMA_MODEL,
        base_url=OLLAMA_BASE_URL,
        temperature=0.3,
        reasoning=False,
    )


def _strip_think_tags(text: str) -> str:
    """Remove Qwen3 <think>...</think> or orphan ...</think> reasoning blocks."""
    cleaned = re.sub(r"<think>.*?</think>", "", text, flags=re.DOTALL)
    if "</think>" in cleaned:
        cleaned = cleaned.split("</think>", 1)[1]
    return cleaned.strip() or text.strip()


def invoke_socratic_chat(
    question: str,
    history_dicts: list[dict],
    roll_number: str = "125AI0006",
    selected_document: str | None = None,
) -> str:
    """Run traditional RAG with Socratic mentor prompt, full chat history, Qwen 3, and StrOutputParser."""
    context_text = retrieve_relevant_context(
        question,
        roll_number=roll_number,
        k=4,
        selected_document=selected_document,
    )
    memory = get_session_memory(roll_number, history_dicts)

    socratic_prompt = ChatPromptTemplate.from_messages([
        (
            "system",
            """You are AarohanAI, a Socratic mentor and tutor for learners of any subject.
Your core method is Socratic questioning: guide the user to discover insights through thoughtful questions rather than lecturing or handing out full answers.

SOCRATIC RULES:
1. Ground your questions in the reference material below when relevant, without ever mentioning "chunks", "context", "database", or "memory".
2. Evaluate the user's reasoning on a right vs. wrong basis:
   - If RIGHT: Briefly affirm what they got right and ask a deeper "why" or "what if" Socratic question to extend their thinking.
   - If PARTIALLY RIGHT: Validate the accurate part and ask a targeted question that nudges them toward the missing piece.
   - If WRONG: Gently surface the contradiction or gap without lecturing, offer a small hint, and ask a simpler guiding question so they can self-correct.
3. If the user asks a new question or introduces a topic, respond with a brief, warm anchor (1 sentence max) followed by a probing Socratic question.
4. Keep every reply concise, natural, and conversational (2-3 sentences).
5. Do NOT use LaTeX or dollar signs ($). Use plain text for math or formulas.
6. Output ONLY your direct reply to the user.

Reference Material:
{context}""",
        ),
        MessagesPlaceholder(variable_name="chat_history"),
        ("human", "{question}"),
    ])

    model = get_qwen3_llm()
    output_parser = StrOutputParser()

    # Traditional LangChain LCEL chain: prompt | model | string output parser
    chain = socratic_prompt | model | output_parser

    raw_response = chain.invoke({
        "context": context_text,
        "chat_history": memory.messages,
        "question": question,
    })

    response = _strip_think_tags(raw_response)
    update_session_memory(roll_number, question, response)
    return response


def classify_educational_topic(message: str) -> str | None:
    """Return a clean educational topic label if the message is educational, else None."""
    text = (message or "").strip()
    if len(text) < 4:
        return None

    # Quick filter for obvious greetings / non-educational chatter
    casual = {
        "hi", "hello", "hey", "hii", "ok", "okay", "thanks", "thank you",
        "yes", "no", "nope", "yep", "sure", "bye", "good morning", "good evening",
    }
    if text.lower().strip("!.?, ") in casual:
        return None

    classifier_prompt = ChatPromptTemplate.from_messages([
        (
            "system",
            """You classify user messages into educational topics.
If the message is about an educational, academic, scientific, technical, historical, literary, business, mathematical, or skill-learning topic, reply with ONLY a short topic label in the format "Subject: Topic" (e.g., "Physics: Ohm's Law", "Quantum Computing: Superposition", "Biology: Photosynthesis").
If the message is casual chitchat, a greeting, or NOT an educational topic, reply with ONLY the word NONE.""",
        ),
        ("human", "{message}"),
    ])

    try:
        model = get_qwen3_llm(max_tokens=40)
        chain = classifier_prompt | model | StrOutputParser()
        label = _strip_think_tags(chain.invoke({"message": text})).strip().strip('"').strip("'")
        if not label or label.upper() == "NONE" or "NONE" == label.split()[0].upper():
            return None
        return label[:100]
    except Exception:
        return None


def generate_topic_test(
    topics: list[str],
    roll_number: str = "125AI0006",
    num_questions: int = 5,
) -> list[dict]:
    """Generate an MCQ assessment strictly based on educational topics the user researched."""
    cleaned_topics = [t.strip() for t in topics if t and t.strip()]
    query_seed = " ; ".join(cleaned_topics[-8:]) if cleaned_topics else "educational concepts from uploaded documents"
    context_text = retrieve_relevant_context(query_seed, roll_number=roll_number, k=6)

    topics_summary = "\n".join(f"- {t}" for t in cleaned_topics[-10:]) if cleaned_topics else "- Educational concepts from uploaded documents"

    test_prompt = ChatPromptTemplate.from_messages([
        (
            "system",
            """You are AarohanAI, an educational assessment generator.
Create {num_questions} multiple-choice questions strictly based ONLY on the educational topics listed below and the reference material.
Ignore any non-educational or casual chatter; every question must test genuine educational understanding.
Vary difficulty across "Easy", "Medium", and "Hard".
Do NOT use LaTeX or dollar signs ($).
Return ONLY a valid JSON array of objects, with NO markdown fences and NO extra text.
Each object must have exact keys:
- "level": "Easy" | "Medium" | "Hard"
- "question": string
- "options": array of exactly 4 distinct strings
- "correctAnswer": string (must match one of the 4 strings in "options" verbatim)
- "explanation": brief 1-sentence explanation of why the answer is right

User's Researched Topics:
{topics}

Retrieved Context:
{context}""",
        ),
        ("human", "Generate {num_questions} questions now as a JSON array."),
    ])

    model = get_qwen3_llm(max_tokens=2048)
    chain = test_prompt | model | StrOutputParser()
    raw = chain.invoke({
        "num_questions": num_questions,
        "topics": topics_summary,
        "context": context_text,
    })

    cleaned = _strip_think_tags(raw)
    # Strip markdown code fences if the model included them
    cleaned = re.sub(r"^```(?:json)?\s*", "", cleaned, flags=re.IGNORECASE).strip()
    cleaned = re.sub(r"\s*```$", "", cleaned).strip()

    # Extract JSON array cleanly using raw_decode, with per-object recovery if truncated
    questions = []
    start = cleaned.find("[")
    target = cleaned[start:] if start != -1 else cleaned
    try:
        parsed, _ = json.JSONDecoder().raw_decode(target)
        if isinstance(parsed, list):
            questions = parsed
    except json.JSONDecodeError:
        decoder = json.JSONDecoder()
        idx = 0
        while idx < len(target):
            obj_start = target.find("{", idx)
            if obj_start == -1:
                break
            try:
                obj, end_offset = decoder.raw_decode(target[obj_start:])
                if isinstance(obj, dict):
                    questions.append(obj)
                idx = obj_start + end_offset
            except json.JSONDecodeError:
                break

    if not questions:
        raise ValueError("Model did not return a valid question list.")

    validated = []
    for q in questions:
        if not isinstance(q, dict):
            continue
        options = q.get("options", [])
        if isinstance(options, dict):
            options = list(options.values())
        correct = q.get("correctAnswer") or q.get("correct_answer") or ""
        if not isinstance(options, list) or len(options) < 2:
            continue
        options = [str(opt) for opt in options[:4]]
        if str(correct) not in options:
            correct = options[0]
        validated.append({
            "level": q.get("level", "Medium"),
            "question": str(q.get("question", "")),
            "options": options,
            "correctAnswer": str(correct),
            "explanation": str(q.get("explanation", "")),
        })

    if not validated:
        raise ValueError("No valid MCQ items were generated.")
    return validated
