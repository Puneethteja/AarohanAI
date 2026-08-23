import React, { useState, useEffect, useRef } from 'react';
import { Send, Bot, User, Sparkles, Loader2 } from "lucide-react";

export default function ChatDashboard({ user }) {
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const messagesEndRef = useRef(null);

  useEffect(() => {
    async function loadHistory() {
      try {
        const res = await fetch(`http://localhost:8000/api/progress/${encodeURIComponent(user.rollNumber)}`);
        const data = await res.json();
        if (data.chatHistory && data.chatHistory.length > 0) {
          setMessages(data.chatHistory);
        } else {
          setMessages([
            {
              role: "assistant",
              content: `Hello ${user.name}. Ask a doubt or concept to begin.`
            }
          ]);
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
        body: JSON.stringify({ message: userMessage, rollNumber: user.rollNumber })
      });
      const data = await res.json();
      setMessages((prev) => [...prev, { role: "assistant", content: data.response }]);
    } catch (err) {
      setMessages((prev) => [
        ...prev,
        { role: "assistant", content: "Connection error." }
      ]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex-1 flex flex-col h-full bg-slate-950 overflow-hidden">
      <div className="px-6 py-4 border-b border-slate-800 bg-slate-900/50 flex items-center justify-between">
        <div className="flex items-center space-x-3">
          <div className="p-2 bg-indigo-600/20 text-indigo-400 rounded-xl border border-indigo-500/30">
            <Sparkles size={20} />
          </div>
          <div>
            <h2 className="text-base font-bold text-white">Socratic Mentor</h2>
          </div>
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