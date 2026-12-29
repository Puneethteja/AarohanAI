import React, { useState } from "react";
import { SignIn, SignUp } from "./components/Login.jsx";
import ChatDashboard from "./components/ChatDashboard.jsx";
import StudentDashboard from "./components/ProgressDashboard.jsx";
import TestHub from "./components/TestHub.jsx";
import { Bot, Sparkles } from "lucide-react";

function Dashboard({ user, onLogout }) {
  const [activeTab, setActiveTab] = useState('chat');

  return (
    <div className="flex h-screen w-full bg-slate-950 text-white overflow-hidden font-sans">
      <div className="w-64 bg-slate-950 flex flex-col justify-between border-r border-slate-800/80">
        <div>
          <div className="p-5">
            <h1 className="text-xl font-bold text-indigo-400 flex items-center gap-2 mb-2">
              <Sparkles size={20} /> AarohanAI
            </h1>
          </div>
          
          <nav className="px-3 mt-2 flex flex-col gap-2">
            <button onClick={() => setActiveTab('chat')} className={`flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium w-full text-left transition-colors border-none cursor-pointer ${activeTab === 'chat' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:bg-slate-900/50 bg-transparent'}`}>
              <Bot size={18} /> Socratic Mentor
            </button>
            <button onClick={() => setActiveTab('progress')} className={`flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium w-full text-left transition-colors border-none cursor-pointer ${activeTab === 'progress' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:bg-slate-900/50 bg-transparent'}`}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="18" y1="20" x2="18" y2="10"></line><line x1="12" y1="20" x2="12" y2="4"></line><line x1="6" y1="20" x2="6" y2="14"></line></svg> Progress Dashboard
            </button>
            <button onClick={() => setActiveTab('testhub')} className={`flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-medium w-full text-left transition-colors border-none cursor-pointer ${activeTab === 'testhub' ? 'bg-indigo-600 text-white' : 'text-slate-400 hover:bg-slate-900/50 bg-transparent'}`}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path></svg> Test Hub
            </button>
          </nav>
        </div>

        <div className="p-3 mb-2">
          <div className="flex items-center justify-between p-3 bg-slate-900 rounded-xl border border-slate-800">
            <div className="flex flex-col overflow-hidden">
              <span className="text-sm font-bold text-white truncate">{user.name}</span>
              <span className="text-xs text-indigo-400 truncate mt-0.5">{user.rollNumber}</span>
            </div>
            <button onClick={onLogout} className="p-2 text-slate-400 hover:text-white rounded-lg cursor-pointer border-none bg-transparent" title="Log Out">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"></path><polyline points="16 17 21 12 16 7"></polyline><line x1="21" y1="12" x2="9" y2="12"></line></svg>
            </button>
          </div>
        </div>
      </div>

      <div className="flex-1 flex flex-col h-full overflow-hidden">
        <div className={activeTab === 'chat' ? 'flex-1 flex flex-col h-full overflow-hidden' : 'hidden'}>
          <ChatDashboard user={user} />
        </div>
        {activeTab === 'progress' && <StudentDashboard rollNumber={user.rollNumber} />}
        <div className={activeTab === 'testhub' ? 'flex-1 flex flex-col h-full overflow-y-auto' : 'hidden'}>
          <TestHub rollNumber={user.rollNumber} />
        </div>
      </div>
    </div>
  );
}

export default function App() {
  const [currentView, setCurrentView] = useState('signIn');
  const [loggedInUser, setLoggedInUser] = useState(null);

  const handleLoginSuccess = (user) => {
    setLoggedInUser(user);
    setCurrentView('dashboard');
  };

  const handleLogout = () => {
    localStorage.removeItem("rollNumber");
    setLoggedInUser(null);
    setCurrentView('signIn');
  };

  return (
    <div className="min-h-screen w-full bg-slate-950 font-sans">
      {currentView === 'signIn' && <SignIn onNavigateToSignUp={() => setCurrentView('signUp')} onLoginSuccess={handleLoginSuccess} />}
      {currentView === 'signUp' && <SignUp onNavigateToSignIn={() => setCurrentView('signIn')} />}
      {currentView === 'dashboard' && loggedInUser && <Dashboard user={loggedInUser} onLogout={handleLogout} />}
    </div>
  );
}