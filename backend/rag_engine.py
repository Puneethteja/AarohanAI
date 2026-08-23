import os
from dotenv import load_dotenv
from langchain_community.document_loaders import PyPDFDirectoryLoader
from langchain_text_splitters import RecursiveCharacterTextSplitter
from langchain_huggingface import HuggingFaceEmbeddings
from langchain_chroma import Chroma
from langchain_core.prompts import ChatPromptTemplate, MessagesPlaceholder
from langchain_core.output_parsers import StrOutputParser
from langchain_google_genai import ChatGoogleGenerativeAI
from langchain_core.messages import HumanMessage, AIMessage

load_dotenv()

GOOGLE_API_KEY = os.getenv("GOOGLE_API_KEY") or os.getenv("google_api_key")
HUGGINGFACE_API_KEY = os.getenv("HUGGINGFACE_API_KEY")

KNOWLEDGE_BASE_DIR = "./data/curriculum"
DB_PERSIST_DIR = "./chroma_db"

def initialize_vector_store():
    embeddings = HuggingFaceEmbeddings(
        model_name="all-MiniLM-L6-v2",
        model_kwargs={"token": HUGGINGFACE_API_KEY} if HUGGINGFACE_API_KEY else {}
    )
    if os.path.exists(DB_PERSIST_DIR) and os.listdir(DB_PERSIST_DIR):
        vector_store = Chroma(
            persist_directory=DB_PERSIST_DIR,
            embedding_function=embeddings
        )
    else:
        os.makedirs(KNOWLEDGE_BASE_DIR, exist_ok=True)
        os.makedirs(DB_PERSIST_DIR, exist_ok=True)
        loader = PyPDFDirectoryLoader(KNOWLEDGE_BASE_DIR)
        raw_docs = loader.load()
        if not raw_docs:
            from langchain_core.documents import Document
            raw_docs = [Document(page_content="Core curriculum principles, electrical engineering, transmission lines, and AI foundational concepts.")]
        text_splitter = RecursiveCharacterTextSplitter(chunk_size=500, chunk_overlap=50)
        docs = text_splitter.split_documents(raw_docs)
        vector_store = Chroma.from_documents(
            documents=docs,
            embedding=embeddings,
            persist_directory=DB_PERSIST_DIR
        )
    return vector_store

def format_docs(docs):
    return "\n\n".join(doc.page_content for doc in docs)

def invoke_socratic_chat(question: str, history_dicts: list):
    vector_store = initialize_vector_store()
    retriever = vector_store.as_retriever(search_kwargs={"k": 3})
    
    socratic_template = ChatPromptTemplate.from_messages([
        ("system", """You are AarohanAI, a strict and uncompromising Socratic mentor. 
Your core rule is: NEVER EXPLAIN CONCEPTS DIRECTLY OR GIVE AWAY ANSWERS. 

MENTORSHIP RULES:
1. When a student asks a question or makes a statement, you must respond *exclusively* with a guiding question, a hint, or a prompt that forces the student to think and deduce the answer themselves.
2. If the student answers correctly, briefly acknowledge it and immediately ask the next logical Socratic question to deepen their understanding.
3. If the student answers incorrectly or asks for the direct answer, do not provide it. Instead, break the problem down into a smaller micro-question.
4. Keep your responses short, focused, and conversational. Avoid walls of text.
5. Do NOT use LaTeX or dollar signs ($). Use plain text for any math or equations.

Context from Course Material:
{context}"""),
        MessagesPlaceholder(variable_name="chat_history"),
        ("human", "{question}")
    ])
    
    llm = ChatGoogleGenerativeAI(
        model="gemini-3.7-flash",
        temperature=0.3,
        google_api_key=GOOGLE_API_KEY,
        vertexai=False
    )
    
    chat_history = []
    for msg in history_dicts[:-1]:
        if msg["role"] == "user":
            chat_history.append(HumanMessage(content=msg["content"]))
        elif msg["role"] == "assistant":
            chat_history.append(AIMessage(content=msg["content"]))
            
    docs = retriever.invoke(question)
    context_text = format_docs(docs)
    
    chain = socratic_template | llm | StrOutputParser()
    
    response = chain.invoke({
        "context": context_text,
        "chat_history": chat_history,
        "question": question
    })
    
    return response