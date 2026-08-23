import React, { useState } from 'react';
import { Sparkles } from "lucide-react";

export function SignUp({ onNavigateToSignIn }) {
  const [username, setUsername] = useState('');
  const [rollNumber, setRollNumber] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const handleSignUp = (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    
    const hasNumber = /\d/.test(password);
    const hasSpecialChar = /[!@#$%^&*(),.?":{}|<>]/.test(password);

    if (!hasNumber || !hasSpecialChar) {
      setError('Password must contain at least one number and one special character.');
      return;
    }

    if (password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    const cleanRoll = rollNumber.trim().toUpperCase();
    const users = JSON.parse(localStorage.getItem('usersDatabase') || '[]');
    
    if (users.find(u => u.rollNumber === cleanRoll)) {
      setError('This Roll Number is already registered.');
      return;
    }

    users.push({ name: username.trim(), rollNumber: cleanRoll, password });
    localStorage.setItem('usersDatabase', JSON.stringify(users));
    
    setSuccess('Registration successful!');
    setUsername('');
    setRollNumber('');
    setPassword('');
    setConfirmPassword('');
  };

  return (
    <div className="flex items-center justify-center min-h-screen w-full p-4 bg-slate-950">
      <div className="bg-slate-900 p-8 rounded-2xl border border-slate-800 w-full max-w-md shadow-2xl">
        <h2 className="text-2xl font-bold text-indigo-400 mb-1 mt-0 flex items-center gap-2">
          <Sparkles size={24} /> AarohanAI
        </h2>
        <p className="text-sm text-slate-400 mb-6">Create account</p>

        {error && <div className="mb-4 p-3 bg-rose-950/50 border border-rose-800 rounded-lg text-xs text-rose-300">{error}</div>}
        {success && <div className="mb-4 p-3 bg-emerald-950/50 border border-emerald-800 rounded-lg text-xs text-emerald-300">{success}</div>}

        <form onSubmit={handleSignUp}>
          <div className="mb-4">
            <label className="block text-xs font-medium text-slate-300 mb-1">Username</label>
            <input 
              type="text" 
              className="w-full bg-slate-950 border border-slate-800 rounded-lg p-3 text-sm text-white focus:outline-none focus:border-indigo-500"
              value={username} 
              onChange={(e) => setUsername(e.target.value)} 
              required 
            />
          </div>
          <div className="mb-4">
            <label className="block text-xs font-medium text-slate-300 mb-1">Roll Number</label>
            <input 
              type="text" 
              className="w-full bg-slate-950 border border-slate-800 rounded-lg p-3 text-sm text-white focus:outline-none focus:border-indigo-500 uppercase"
              value={rollNumber} 
              onChange={(e) => setRollNumber(e.target.value)} 
              required 
            />
          </div>
          <div className="mb-4">
            <label className="block text-xs font-medium text-slate-300 mb-1">Password</label>
            <input 
              type="password" 
              className="w-full bg-slate-950 border border-slate-800 rounded-lg p-3 text-sm text-white focus:outline-none focus:border-indigo-500"
              value={password} 
              onChange={(e) => setPassword(e.target.value)} 
              required 
            />
          </div>
          <div className="mb-4">
            <label className="block text-xs font-medium text-slate-300 mb-1">Confirm Password</label>
            <input 
              type="password" 
              className="w-full bg-slate-950 border border-slate-800 rounded-lg p-3 text-sm text-white focus:outline-none focus:border-indigo-500"
              value={confirmPassword} 
              onChange={(e) => setConfirmPassword(e.target.value)} 
              required 
            />
          </div>
          <button type="submit" className="w-full p-3 bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold rounded-lg transition-colors mt-2 cursor-pointer border-none">
            Sign Up
          </button>
        </form>
        
        <button onClick={onNavigateToSignIn} className="text-xs text-indigo-400 hover:underline bg-transparent border-none cursor-pointer mt-6 w-full text-center p-0">
          Sign In
        </button>
      </div>
    </div>
  );
}

export function SignIn({ onNavigateToSignUp, onLoginSuccess }) {
  const [rollNumber, setRollNumber] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');

  const handleSignIn = (e) => {
    e.preventDefault();
    setError('');
    
    const cleanRoll = rollNumber.trim().toUpperCase();
    const users = JSON.parse(localStorage.getItem('usersDatabase') || '[]');
    const user = users.find(u => u.rollNumber === cleanRoll && u.password === password);
    
    if (user) {
      localStorage.setItem("rollNumber", user.rollNumber);
      onLoginSuccess(user);
    } else {
      setError('Invalid credentials.');
    }
  };

  return (
    <div className="flex items-center justify-center min-h-screen w-full p-4 bg-slate-950">
      <div className="bg-slate-900 p-8 rounded-2xl border border-slate-800 w-full max-w-md shadow-2xl">
        <h2 className="text-2xl font-bold text-indigo-400 mb-1 mt-0 flex items-center gap-2">
          <Sparkles size={24} /> AarohanAI
        </h2>
        <p className="text-sm text-slate-400 mb-6">Sign in</p>

        {error && <div className="mb-4 p-3 bg-rose-950/50 border border-rose-800 rounded-lg text-xs text-rose-300">{error}</div>}

        <form onSubmit={handleSignIn}>
          <div className="mb-4">
            <label className="block text-xs font-medium text-slate-300 mb-1">Roll Number</label>
            <input 
              type="text" 
              className="w-full bg-slate-950 border border-slate-800 rounded-lg p-3 text-sm text-white focus:outline-none focus:border-indigo-500 uppercase"
              value={rollNumber} 
              onChange={(e) => setRollNumber(e.target.value)} 
              required 
            />
          </div>
          <div className="mb-4">
            <label className="block text-xs font-medium text-slate-300 mb-1">Password</label>
            <input 
              type="password" 
              className="w-full bg-slate-950 border border-slate-800 rounded-lg p-3 text-sm text-white focus:outline-none focus:border-indigo-500"
              value={password} 
              onChange={(e) => setPassword(e.target.value)} 
              required 
            />
          </div>
          <button type="submit" className="w-full p-3 bg-indigo-600 hover:bg-indigo-500 text-white text-sm font-semibold rounded-lg transition-colors mt-2 cursor-pointer border-none">
            Sign In
          </button>
        </form>
        
        <button onClick={onNavigateToSignUp} className="text-xs text-indigo-400 hover:underline bg-transparent border-none cursor-pointer mt-6 w-full text-center p-0">
          Sign Up
        </button>
      </div>
    </div>
  );
}