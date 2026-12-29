import React, { useState, useEffect } from "react";
import axios from "axios";

export default function TestHub({ rollNumber, onTestStartStatusChange }) {
  const [quizList, setQuizList] = useState([]);
  const [topicsUsed, setTopicsUsed] = useState([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [selectedOption, setSelectedOption] = useState(null);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [score, setScore] = useState(0);
  const [testFinished, setTestFinished] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [warningMessage, setWarningMessage] = useState("");

  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.hidden && quizList.length > 0 && !testFinished) {
        setWarningMessage("Warning: Switching tabs during an assessment is not permitted!");
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, [quizList, testFinished]);

  const generateTest = async (e) => {
    if (e) e.preventDefault();

    setLoading(true);
    setErrorMessage("");
    setTestFinished(false);
    setCurrentIndex(0);
    setScore(0);
    setSelectedOption(null);
    setIsSubmitted(false);
    setWarningMessage("");

    if (onTestStartStatusChange) {
      onTestStartStatusChange(true);
    }

    try {
      const currentRoll = rollNumber || localStorage.getItem("rollNumber") || "125AI0006";
      const res = await axios.post("http://localhost:8000/api/generate-test", {
        rollNumber: currentRoll,
        numQuestions: 5,
      });
      setQuizList(res.data.questions || []);
      setTopicsUsed(res.data.topicsUsed || []);
    } catch (err) {
      const detail = err.response?.data?.detail || "Failed to generate test from your researched topics.";
      setErrorMessage(detail);
      setQuizList([]);
      if (onTestStartStatusChange) {
        onTestStartStatusChange(false);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleAnswerSubmit = async () => {
    if (!selectedOption || quizList.length === 0) return;
    setIsSubmitted(true);

    const currentQ = quizList[currentIndex];
    const isCorrect = selectedOption.trim() === currentQ.correctAnswer.trim();

    if (isCorrect) {
      setScore((prev) => prev + 1);
    }

    const isFinal = currentIndex + 1 >= quizList.length;

    try {
      await axios.post("http://localhost:8000/api/test-result", {
        rollNumber: rollNumber || localStorage.getItem("rollNumber") || "125AI0006",
        isCorrect: isCorrect,
        isFinalSubmission: isFinal,
      });
    } catch (err) {
      console.error("Failed to sync progress result:", err);
    }
  };

  const handleNextQuestion = () => {
    setSelectedOption(null);
    setIsSubmitted(false);
    if (currentIndex + 1 < quizList.length) {
      setCurrentIndex((prev) => prev + 1);
    } else {
      setTestFinished(true);
      if (onTestStartStatusChange) {
        onTestStartStatusChange(false);
      }
    }
  };

  return (
    <div className="w-full max-w-5xl mx-auto p-4 md:p-8 text-white font-sans">
      <div className="mb-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-indigo-400 tracking-wide">Personalized Topic Test Hub</h2>
          <p className="text-slate-400 text-sm mt-1">
            Dynamic assessments generated from the topics you researched and the documents you uploaded.
          </p>
        </div>
        {(quizList.length === 0 || testFinished) && (
          <button
            onClick={generateTest}
            disabled={loading}
            className="bg-indigo-600 px-6 py-3 rounded-xl font-medium cursor-pointer hover:bg-indigo-500 transition-all text-sm shadow-lg shadow-indigo-600/20 border-none disabled:opacity-50"
          >
            {loading ? "Generating Test..." : testFinished ? "Generate New Test" : "Generate Test from My Topics"}
          </button>
        )}
      </div>

      {errorMessage && (
        <div className="mb-4 p-4 rounded-xl bg-amber-950/50 border border-amber-800 text-amber-200 text-sm">
          {errorMessage}
        </div>
      )}

      {warningMessage && (
        <div className="mb-4 p-4 rounded-xl bg-rose-950/60 border border-rose-800 text-rose-300 text-sm font-medium">
          {warningMessage}
        </div>
      )}

      {topicsUsed.length > 0 && quizList.length > 0 && !testFinished && (
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <span className="text-xs text-slate-400">Based on your topics:</span>
          {topicsUsed.slice(-4).map((t, i) => (
            <span key={i} className="text-xs px-2.5 py-1 rounded-full bg-slate-900 border border-slate-700 text-indigo-300 truncate max-w-xs">
              {t}
            </span>
          ))}
        </div>
      )}

      {quizList.length > 0 && !testFinished && (
        <div className="bg-slate-900/90 border border-slate-800 p-6 md:p-8 rounded-2xl shadow-xl backdrop-blur-md">
          <div className="flex items-center justify-between mb-4">
            <span className="text-xs uppercase font-semibold px-3 py-1 bg-indigo-500/10 text-indigo-400 border border-indigo-500/20 rounded-full">
              Question {currentIndex + 1} of {quizList.length} ({quizList[currentIndex].level})
            </span>
            <span className="text-xs font-mono text-slate-400">Score: {score}</span>
          </div>

          <h3 className="text-base md:text-lg font-semibold mb-6 text-slate-100 leading-relaxed">
            {quizList[currentIndex].question}
          </h3>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 mb-6">
            {quizList[currentIndex].options.map((opt, idx) => (
              <button
                key={idx}
                disabled={isSubmitted}
                onClick={() => setSelectedOption(opt)}
                className={`p-4 rounded-xl text-left border transition-all text-sm flex items-start gap-3 cursor-pointer ${
                  selectedOption === opt
                    ? "bg-indigo-600/30 border-indigo-500 text-white shadow-lg shadow-indigo-500/10"
                    : "bg-slate-950/60 border-slate-800 text-slate-300 hover:border-slate-700 hover:bg-slate-950"
                }`}
              >
                <span className="font-mono text-indigo-400 font-bold">{String.fromCharCode(65 + idx)}.</span>
                <span className="flex-1 leading-normal">{opt}</span>
              </button>
            ))}
          </div>

          {!isSubmitted ? (
            <button
              onClick={handleAnswerSubmit}
              disabled={!selectedOption}
              className="bg-emerald-600 px-6 py-3 rounded-xl font-medium cursor-pointer hover:bg-emerald-500 transition-all disabled:opacity-40 text-sm shadow-lg shadow-emerald-600/20 border-none"
            >
              Submit Answer
            </button>
          ) : (
            <div
              className={`p-4 rounded-xl font-medium text-sm flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border ${
                selectedOption.trim() === quizList[currentIndex].correctAnswer.trim()
                  ? "bg-emerald-950/40 text-emerald-400 border-emerald-800/60"
                  : "bg-rose-950/40 text-rose-400 border-rose-800/60"
              }`}
            >
              <div className="space-y-1">
                <span className="font-bold block">
                  {selectedOption.trim() === quizList[currentIndex].correctAnswer.trim()
                    ? "Correct! (+1 Point)"
                    : "Incorrect. (0 Points)"}
                </span>
                {selectedOption.trim() !== quizList[currentIndex].correctAnswer.trim() && (
                  <span className="text-slate-300 text-xs block">
                    Correct Option: {quizList[currentIndex].correctAnswer}
                  </span>
                )}
                {quizList[currentIndex].explanation && (
                  <span className="text-slate-300 text-xs block font-normal">
                    {quizList[currentIndex].explanation}
                  </span>
                )}
              </div>
              <button
                onClick={handleNextQuestion}
                className="bg-indigo-600 hover:bg-indigo-500 text-white px-5 py-2.5 rounded-lg text-xs font-semibold cursor-pointer transition-all border-none shrink-0"
              >
                {currentIndex + 1 < quizList.length ? "Next Question" : "View Final Score"}
              </button>
            </div>
          )}
        </div>
      )}

      {testFinished && (
        <div className="bg-slate-900 border border-slate-800 p-8 rounded-2xl text-center space-y-4 shadow-xl">
          <h3 className="text-2xl font-bold text-indigo-400">Assessment Completed!</h3>
          <p className="text-slate-300 text-sm">
            You completed your personalized assessment based on your researched topics.
          </p>
          <div className="text-3xl font-mono font-bold text-emerald-400 my-2">
            Score: {score} / {quizList.length}
          </div>
        </div>
      )}
    </div>
  );
}
