import React, { useState, useEffect, useRef } from 'react';
import { Send, Bot, User, Sparkles, Loader2, Upload, FileText, Trash2 } from "lucide-react";

export default function ChatDashboard({ user }) {
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [clearing, setClearing] = useState(false);
  const [uploadedDocs, setUploadedDocs] = useState([]);
  const [selectedDocument, setSelectedDocument] = useState("");
  const [uploadStatus, setUploadStatus] = useState(null);
  const messagesEndRef = useRef(null);
  const fileInputRef = useRef(null);

  useEffect(() => {
    async function loadHistory() {
      try {
        const [progressRes, docsRes] = await Promise.all([
          fetch(`http://localhost:8000/api/progress/${encodeURIComponent(user.rollNumber)}`),
          fetch(`http://localhost:8000/api/documents/${encodeURIComponent(user.rollNumber)}`)
        ]);
        const data = await progressRes.json();
        if (data.chatHistory && data.chatHistory.length > 0) {
          setMessages(data.chatHistory);
        } else {
          setMessages([
            {
              role: "assistant",
              content: `Hello ${user.name}. Upload a document or ask a doubt to begin.`
            }
          ]);
        }
        if (docsRes.ok) {
          const docsData = await docsRes.json();
          setUploadedDocs(docsData.uploadedDocs || []);
        }
      } catch (err) {
        console.error(err);
      }
    }
    loadHistory();
  }, [user]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  const handleSendMessage = async (e) => {
    e.preventDefault();
    if (!input.trim() || loading) return;

    const userMessage = input.trim();
    setInput("");
    setMessages((prev) => [...prev, { role: "user", content: userMessage }]);
    setLoading(true);

    try {
      const res = await fetch("http://localhost:8000/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: userMessage,
          rollNumber: user.rollNumber,
          selectedDocument: selectedDocument || null
        })
      });
      const data = await res.json();
      if (!res.ok) {
        setMessages((prev) => [...prev, { role: "assistant", content: data.detail || "Error generating response." }]);
      } else {
        setMessages((prev) => [...prev, { role: "assistant", content: data.response }]);
      }
    } catch (err) {
      console.error("Chat request failed:", err);
      setMessages((prev) => [
        ...prev,
        { role: "assistant", content: "Connection error." }
      ]);
    } finally {
      setLoading(false);
    }
  };

  const handleFileUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file || uploading) return;

    setUploading(true);
    setUploadStatus(null);
    const formData = new FormData();
    formData.append("file", file);
    formData.append("rollNumber", user.rollNumber);

    try {
      const res = await fetch("http://localhost:8000/api/upload", {
        method: "POST",
        body: formData
      });
      const data = await res.json();
      if (!res.ok) {
        setUploadStatus({ type: "error", text: data.detail || "Upload failed." });
      } else {
        setUploadedDocs(data.uploadedDocs || []);
        setSelectedDocument(data.document.filename);
        setUploadStatus({
          type: "success",
          text: `Indexed "${data.document.filename}" (${data.document.chunks} chunks).`
        });
      }
    } catch (err) {
      console.error("Document upload failed:", err);
      setUploadStatus({ type: "error", text: "Failed to upload document." });
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  };

  const handleClearChat = async () => {
    if (clearing || loading) return;
    setClearing(true);
    try {
      const res = await fetch("http://localhost:8000/api/chat/clear", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rollNumber: user.rollNumber })
      });
      if (res.ok) {
        setMessages([
          {
            role: "assistant",
            content: `Chat cleared. Ask a question or select a document to start fresh, ${user.name}.`
          }
        ]);
      }
    } catch (err) {
      console.error("Failed to clear chat:", err);
    } finally {
      setClearing(false);
    }
  };

  return (
    <div className="flex-1 flex flex-col h-full bg-slate-950 overflow-hidden">
      <div className="px-6 py-4 border-b border-slate-800 bg-slate-900/50 flex items-center justify-between gap-4 flex-wrap">
        <div className="flex items-center space-x-3">
          <div className="p-2 bg-indigo-600/20 text-indigo-400 rounded-xl border border-indigo-500/30">
            <Sparkles size={20} />
          </div>
          <div>
            <h2 className="text-base font-bold text-white">Socratic Mentor</h2>
            {uploadedDocs.length > 0 && (
              <div className="flex items-center gap-1.5 mt-1">
                <FileText size={12} className="text-indigo-400 shrink-0" />
                <select
                  value={selectedDocument}
                  onChange={(e) => setSelectedDocument(e.target.value)}
                  className="bg-slate-900 border border-slate-700 text-slate-300 text-xs rounded-lg px-2 py-1 focus:outline-none focus:border-indigo-500"
                >
                  <option value="">All Uploaded Documents ({uploadedDocs.length})</option>
                  {uploadedDocs.map((d, idx) => (
                    <option key={idx} value={d.filename}>
                      {d.filename} ({d.chunks} chunks)
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2.5 flex-wrap">
          {uploadStatus && (
            <span className={`text-xs px-2.5 py-1 rounded-lg ${uploadStatus.type === "error" ? "bg-red-500/20 text-red-300" : "bg-emerald-500/20 text-emerald-300"}`}>
              {uploadStatus.text}
            </span>
          )}
          <input
            ref={fileInputRef}
            type="file"
            onChange={handleFileUpload}
            className="hidden"
          />
          <button
            type="button"
            disabled={uploading}
            onClick={() => fileInputRef.current?.click()}
            className="px-3.5 py-2 bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-slate-200 rounded-xl text-xs font-medium flex items-center gap-2 cursor-pointer border border-slate-700 transition-colors"
          >
            {uploading ? <Loader2 size={14} className="animate-spin text-indigo-400" /> : <Upload size={14} className="text-indigo-400" />}
            <span>{uploading ? "Indexing..." : "Upload Document"}</span>
          </button>
          <button
            type="button"
            disabled={clearing || loading}
            onClick={handleClearChat}
            className="px-3.5 py-2 bg-slate-800 hover:bg-rose-950/60 hover:border-rose-800 hover:text-rose-300 disabled:opacity-50 text-slate-300 rounded-xl text-xs font-medium flex items-center gap-1.5 cursor-pointer border border-slate-700 transition-colors"
            title="Clear chat history"
          >
            <Trash2 size={14} />
            <span>{clearing ? "Clearing..." : "Clear Chat"}</span>
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-6 space-y-6">
        {messages.map((msg, index) => {
          const isUser = msg.role === "user" || msg.sender === "user";
          const messageText = msg.content || msg.text || "";

          return (
            <div key={index} className={`flex items-start space-x-3 ${isUser ? "flex-row-reverse space-x-reverse" : ""}`}>
              <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${isUser ? "bg-cyan-600 text-white" : "bg-indigo-600 text-white"}`}>
                {isUser ? <User size={18} /> : <Bot size={18} />}
              </div>
              <div className={`max-w-xl px-5 py-3.5 rounded-2xl text-sm leading-relaxed text-white font-normal ${isUser ? "bg-cyan-600 rounded-tr-none" : "bg-slate-900 border border-slate-800 text-slate-100 rounded-tl-none"}`}>
                {messageText.split('\n').map((line, lineIdx) => {
                  const parts = line.split(/(\*\*.*?\*\*|\*.*?\*)/g);
                  return (
                    <p key={lineIdx} className={lineIdx > 0 ? "mt-2" : ""}>
                      {parts.map((part, partIdx) => {
                        if (part.startsWith('**') && part.endsWith('**')) {
                          return <strong key={partIdx} className="font-semibold text-indigo-300">{part.slice(2, -2)}</strong>;
                        }
                        if (part.startsWith('*') && part.endsWith('*')) {
                          return <em key={partIdx} className="italic text-slate-200">{part.slice(1, -1)}</em>;
                        }
                        return part;
                      })}
                    </p>
                  );
                })}
              </div>
            </div>
          );
        })}
        {loading && (
          <div className="flex items-start space-x-3">
            <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0">
              <Bot size={18} />
            </div>
            <div className="bg-slate-900 border border-slate-800 px-5 py-3.5 rounded-2xl rounded-tl-none text-slate-100 flex items-center space-x-2 text-sm">
              <Loader2 className="animate-spin text-indigo-400" size={16} />
              <span>Thinking...</span>
            </div>
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      <div className="p-4 bg-slate-900/60 border-t border-slate-800">
        <form onSubmit={handleSendMessage} className="max-w-4xl mx-auto flex items-center space-x-3">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask a doubt..."
            className="flex-1 px-5 py-3.5 bg-slate-950 border border-slate-700 rounded-xl text-white placeholder-slate-500 focus:outline-none focus:border-indigo-500 text-sm"
          />
          <button type="submit" disabled={loading || !input.trim()} className="px-5 py-3.5 bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50 text-white font-semibold rounded-xl transition-all flex items-center space-x-2 text-sm shrink-0 cursor-pointer border-none">
            <span>Send</span>
            <Send size={16} />
          </button>
        </form>
      </div>
    </div>
  );
}