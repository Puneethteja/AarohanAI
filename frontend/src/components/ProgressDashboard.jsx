import React, { useState, useEffect } from 'react';

export default function StudentDashboard({ rollNumber }) {
  const [progress, setProgress] = useState(null);
  const [loading, setLoading] = useState(true);
  const activeRoll = rollNumber || localStorage.getItem("rollNumber");

  useEffect(() => {
    async function fetchProgress() {
      try {
        const response = await fetch(`http://localhost:8000/api/progress/${encodeURIComponent(activeRoll)}`);
        const data = await response.json();
        setProgress(data);
      } catch (error) {
        console.error(error);
      } finally {
        setLoading(false);
      }
    }
    if (activeRoll) fetchProgress();
  }, [activeRoll]);

  if (loading) return <div className="p-6 text-slate-400">Loading progress...</div>;
  if (!progress) return <div className="p-6 text-slate-400">No data found.</div>;

  return (
    <div className="flex-1 overflow-y-auto p-6 bg-slate-950">
      <div className="bg-slate-900 p-6 rounded-xl border border-slate-800 text-white max-w-3xl mx-auto space-y-6 shadow-xl">
        <div>
          <h3 className="text-xl font-bold text-indigo-400 mb-1">Student Progress Dashboard</h3>
          <p className="text-sm text-slate-300">Roll Number: <span className="font-semibold text-indigo-300">{progress.rollNumber}</span></p>
        </div>

        <div className="grid grid-cols-3 gap-4 text-sm text-slate-400 pt-2 border-t border-slate-800">
          <div className="bg-slate-950 p-4 rounded-lg border border-slate-800">
            <span className="block text-white font-bold text-xl">{progress.totalInteractions}</span>
            <span className="text-xs">Interactions</span>
          </div>
          <div className="bg-slate-950 p-4 rounded-lg border border-slate-800">
            <span className="block text-white font-bold text-xl">{progress.testsPassed} / {progress.testsAttempted}</span>
            <span className="text-xs">Tests Passed</span>
          </div>
          <div className="bg-slate-950 p-4 rounded-lg border border-slate-800">
            <span className="block text-indigo-400 font-bold text-xl">{progress.progressPercentage}%</span>
            <span className="text-xs">Mastery</span>
          </div>
        </div>

        <div className="border-t border-slate-800 pt-4">
          <h4 className="text-md font-semibold text-indigo-300 mb-3">Researched Topics / Prompts History</h4>
          {progress.topicsList && progress.topicsList.length > 0 ? (
            <ul className="space-y-2 max-h-60 overflow-y-auto pr-2">
              {progress.topicsList.map((topic, idx) => (
                <li key={idx} className="bg-slate-950 p-3 rounded-lg border border-slate-800 text-xs text-slate-300 flex items-center justify-between">
                  <span>{topic}</span>
                  <span className="text-indigo-400 font-mono">#{idx + 1}</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-slate-500">No researched topics recorded yet.</p>
          )}
        </div>
      </div>
    </div>
  );
}