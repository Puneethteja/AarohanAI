import os
from langchain_community.document_loaders import PyPDFDirectoryLoader
from langchain_text_splitters import RecursiveCharacterTextSplitter
from langchain_huggingface import HuggingFaceEmbeddings
from langchain_chroma import Chroma
from langchain_core.prompts import ChatPromptTemplate
from langchain_core.runnables import RunnablePassthrough
from langchain_core.output_parsers import StrOutputParser
from langchain_google_genai import ChatGoogleGenerativeAI

KNOWLEDGE_BASE_DIR = "./data/curriculum"
DB_PERSIST_DIR = "./chroma_db"

def initialize_vector_store():
    embeddings = HuggingFaceEmbeddings(model_name="all-MiniLM-L6-v2")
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

def get_socratic_chain():
    vector_store = initialize_vector_store()
    retriever = vector_store.as_retriever(search_kwargs={"k": 3})
    
    socratic_template = """You are AarohanAI, an intelligent, curriculum-locked Socratic mentor. 
    Your goal is to guide the student step-by-step. 

    DYNAMIC EVALUATION GUIDELINES:
    1. Analyze the conversation context and the math problem or conceptual question currently being discussed.
    2. Evaluate whether the student's latest response contains the mathematically or conceptually correct answer to that active problem (e.g., if the previous topic/question involves adding numbers or solving an equation, check if their value matches the true result).
    3. If the student's answer is **correct**, you MUST explicitly validate them first (e.g., "That's correct!", "Spot on! Right answer."), and then naturally transition to the next step or concept.
    4. If the student is incorrect or still exploring, maintain the Socratic method: do not give away the answer directly, but ask a targeted guiding question to help them figure it out.

    Context from Course Material / Conversation:
    {context}

    Student Query: {question}

    Socratic Response:"""
    
    prompt = ChatPromptTemplate.from_template(socratic_template)
    
    llm = ChatGoogleGenerativeAI(
        model="gemini-3.6-flash",
        temperature=0.3,
        google_api_key="AQ.Ab8RN6IwmmsHJgSKG-sFuoFG2oK-oKIhCjsFVi8jTW_wbXPJEA"
    )
    
    rag_chain = (
        {"context": retriever | format_docs, "question": RunnablePassthrough()}
        | prompt
        | llm
        | StrOutputParser()
    )
    return rag_chain