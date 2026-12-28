import os
import re
from functools import lru_cache
from dotenv import load_dotenv

from langchain_community.document_loaders import PyPDFLoader, PyPDFDirectoryLoader, TextLoader
from langchain_text_splitters import RecursiveCharacterTextSplitter
from langchain_huggingface import HuggingFaceEndpoint, ChatHuggingFace
from langchain_chroma import Chroma
from langchain_ollama import ChatOllama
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
LLM_PROVIDER = os.getenv("LLM_PROVIDER", "ollama").strip().lower()
QWEN_OLLAMA_MODEL = os.getenv("QWEN_MODEL", "qwen3:4b")
OLLAMA_BASE_URL = os.getenv("OLLAMA_BASE_URL", "http://localhost:11434")
QWEN_HF_MODEL = os.getenv("QWEN_HF_MODEL", "Qwen/Qwen3-8B")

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
                        "Core curriculum principles: electrical engineering, circuit analysis, "
                        "transmission lines, differential equations, and AI/ML foundational concepts."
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


def load_uploaded_document(file_path: str) -> list[Document]:
    """Load an uploaded PDF, TXT, MD, or CSV file using LangChain document loaders."""
    ext = os.path.splitext(file_path)[1].lower()
    if ext == ".pdf":
        loader = PyPDFLoader(file_path)
        return loader.load()
    if ext in {".txt", ".md", ".csv"}:
        loader = TextLoader(file_path, encoding="utf-8")
        return loader.load()
    raise ValueError(f"Unsupported file type '{ext}'. Supported types: .pdf, .txt, .md, .csv")


def ingest_document(file_path: str, filename: str, roll_number: str) -> dict:
    """Load a user document, split into chunks, embed, and store in ChromaDB."""
    raw_docs = load_uploaded_document(file_path)
    if not raw_docs:
        raise ValueError("The uploaded document appears to be empty.")

    for doc in raw_docs:
        doc.metadata["source"] = filename
        doc.metadata["rollNumber"] = roll_number

    text_splitter = RecursiveCharacterTextSplitter(
        chunk_size=800,
        chunk_overlap=150,
        separators=["\n\n", "\n", ". ", " ", ""],
    )
    chunks = text_splitter.split_documents(raw_docs)

    vector_store = get_vector_store()
    vector_store.add_documents(chunks)

    return {
        "filename": filename,
        "pages": len(raw_docs),
        "chunks": len(chunks),
    }


def retrieve_relevant_context(question: str, roll_number: str, k: int = 4) -> str:
    """Perform semantic search prioritizing the user's uploaded documents."""
    vector_store = get_vector_store()

    # Search user's uploaded documents first
    user_docs = vector_store.similarity_search(
        question,
        k=k,
        filter={"rollNumber": roll_number},
    )

    docs = user_docs
    if not docs:
        # Fall back to global curriculum docs if user hasn't uploaded anything yet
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


def get_qwen3_llm():
    """Initialize the free open-source Qwen 3 model (Ollama local or HuggingFace Inference)."""
    if LLM_PROVIDER == "huggingface" and HUGGINGFACE_API_KEY:
        endpoint = HuggingFaceEndpoint(
            repo_id=QWEN_HF_MODEL,
            task="text-generation",
            max_new_tokens=512,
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
) -> str:
    """Run traditional RAG with Socratic mentor prompt, full chat history, Qwen 3, and StrOutputParser."""
    context_text = retrieve_relevant_context(question, roll_number=roll_number, k=4)
    memory = get_session_memory(roll_number, history_dicts)

    socratic_prompt = ChatPromptTemplate.from_messages([
        (
            "system",
            """You are AarohanAI, a strict and inspiring Socratic mentored tutor.
Your core rule is: NEVER EXPLAIN CONCEPTS DIRECTLY OR GIVE AWAY ANSWERS.

MENTORSHIP RULES:
1. Ground your guidance strictly in the retrieved document context below whenever relevant.
2. When a student asks a question or makes a statement, respond exclusively with a guiding question, a small hint, or a thought-provoking prompt that helps them deduce the answer themselves.
3. If the student answers correctly, briefly acknowledge their insight and immediately ask the next deeper Socratic question.
4. If the student answers incorrectly or asks for the direct answer, do not provide it. Break the concept down into a smaller, simpler micro-question.
5. Keep your responses concise, focused, and conversational. Avoid walls of text.
6. Do NOT use LaTeX or dollar signs ($). Use plain text for any math or equations.
7. Output ONLY your direct reply to the student (1-3 sentences). Never narrate your rules or internal thinking.

Retrieved Context from Uploaded Document(s):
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
