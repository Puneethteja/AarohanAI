import React, { useState, useEffect } from "react";
import axios from "axios";

export default function TestHub({ rollNumber, onTestStartStatusChange }) {
  const [topic, setTopic] = useState("");
  const [quizList, setQuizList] = useState([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [selectedOption, setSelectedOption] = useState(null);
  const [isSubmitted, setIsSubmitted] = useState(false);
  const [score, setScore] = useState(0);
  const [testFinished, setTestFinished] = useState(false);
  const [loading, setLoading] = useState(false);
  const [warningMessage, setWarningMessage] = useState("");
  const [alreadyCompleted, setAlreadyCompleted] = useState(false);

  const customAssessmentBank = [
    {
      level: "Easy",
      question: "In a Linear Regression model, Mean Squared Error (MSE) is commonly used as the cost function. What is the primary reason for squaring the errors?",
      options: [
        "To prevent negative values from canceling out positive values and heavily penalize larger errors",
        "To speed up matrix multiplication computations linearly",
        "To ensure the derivative is always equal to 1",
        "To convert continuous outputs into discrete classification classes"
      ],
      correctAnswer: "To prevent negative values from canceling out positive values and heavily penalize larger errors"
    },
    {
      level: "Easy",
      question: "What is the primary purpose of an activation function in artificial neural networks?",
      options: [
        "To initialize weights to zero",
        "To introduce non-linearity into the network, allowing it to learn complex patterns",
        "To reduce the number of input features in a dataset",
        "To normalize input data between 0 and 1"
      ],
      correctAnswer: "To introduce non-linearity into the network, allowing it to learn complex patterns"
    },
    {
      level: "Easy",
      question: "If the dot product of two vectors is zero, what is their geometric relationship?",
      options: [
        "They are parallel to each other",
        "They are orthogonal (perpendicular) to each other",
        "They are identical in magnitude and direction",
        "They point in exact opposite directions"
      ],
      correctAnswer: "They are orthogonal (perpendicular) to each other"
    },
    {
      level: "Medium",
      question: "When dealing with an imbalanced classification dataset, why are Precision, Recall, and F1-Score preferred over raw Accuracy?",
      options: [
        "Accuracy can be misleadingly high if the model simply predicts the majority class",
        "Precision and recall do not require a threshold value",
        "F1-score eliminates the need for a training dataset",
        "Accuracy metrics cannot be computed for neural networks"
      ],
      correctAnswer: "Accuracy can be misleadingly high if the model simply predicts the majority class"
    },
    {
      level: "Medium",
      question: "How does Dropout regularization prevent overfitting in deep neural networks during training?",
      options: [
        "By permanently deleting neurons with low weights",
        "By randomly zeroing out a fraction of neuron activations during training updates to prevent co-adaptation",
        "By adding random noise directly to the target labels",
        "By shrinking the learning rate exponentially after every epoch"
      ],
      correctAnswer: "By randomly zeroing out a fraction of neuron activations during training updates to prevent co-adaptation"
    },
    {
      level: "Medium",
      question: "How do momentum-based optimizers (like Adam or SGD with Momentum) help when navigating loss landscapes?",
      options: [
        "They accumulate past gradients to smooth out updates and escape local minima or saddle points",
        "They completely eliminate the need for a loss function",
        "They force the gradient to zero instantly at every step",
        "They prevent the model from ever reaching convergence"
      ],
      correctAnswer: "They accumulate past gradients to smooth out updates and escape local minima or saddle points"
    },
    {
      level: "Hard",
      question: "What is the computational time and space complexity of the self-attention mechanism in standard Transformer architectures with respect to sequence length N?",
      options: [
        "O(N) linear time and space complexity",
        "O(N log N) quasilinear complexity",
        "O(N^2) quadratic complexity due to the pairwise token interaction matrix",
        "O(1) constant time complexity"
      ],
      correctAnswer: "O(N^2) quadratic complexity due to the pairwise token interaction matrix"
    },
    {
      level: "Hard",
      question: "What is the key mathematical difference between convex and non-convex optimization, and which category do Deep Neural Network loss landscapes fall into?",
      options: [
        "Convex optimization has multiple global minima, while deep learning loss landscapes are strictly convex",
        "Convex optimization guarantees a single global minimum, whereas deep neural network loss landscapes are non-convex with many local minima and saddle points",
        "Non-convex optimization cannot be solved using gradient descent",
        "There is no mathematical difference between them"
      ],
      correctAnswer: "Convex optimization guarantees a single global minimum, whereas deep neural network loss landscapes are non-convex with many local minima and saddle points"
    },
    {
      level: "Hard",
      question: "What is the mathematical significance of the Evidence term (marginal probability P(X)) in the denominator of Bayes' Theorem for machine learning classifiers?",
      options: [
        "It acts as a normalizing constant to ensure the resulting posterior probabilities sum up to 1",
        "It measures the total training time of the model",
        "It represents the exact error rate of the test set",
        "It determines the learning rate decay schedule"
      ],
      correctAnswer: "It acts as a normalizing constant to ensure the resulting posterior probabilities sum up to 1"
    }
  ];

  useEffect(() => {
    const checkCompletionStatus = async () => {
      try {
        const currentRoll = rollNumber || localStorage.getItem("rollNumber") || "125AI0006";
        const res = await axios.get(`http://localhost:8000/api/progress/${currentRoll}`);
        if (res.data && res.data.testCompleted) {
          setAlreadyCompleted(true);
        }
      } catch (err) {
        console.error("Failed to check test completion status:", err);
      }
    };
    checkCompletionStatus();
  }, [rollNumber]);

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

  const generateTest = (e) => {
    e.preventDefault();
    if (alreadyCompleted) return;
    
    setLoading(true);
    setTestFinished(false);
    setCurrentIndex(0);
    setScore(0);
    setSelectedOption(null);
    setIsSubmitted(false);
    setWarningMessage("");

    if (onTestStartStatusChange) {
      onTestStartStatusChange(true);
    }

    setTimeout(() => {
      setQuizList(customAssessmentBank);
      setLoading(false);
    }, 300);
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
        isFinalSubmission: isFinal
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
      setAlreadyCompleted(true);
      if (onTestStartStatusChange) {
        onTestStartStatusChange(false);
      }
    }
  };

  return (
    <div className="w-full max-w-5xl mx-auto p-4 md:p-8 text-white font-sans">
      <div className="mb-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-indigo-400 tracking-wide">Core Assessment Test Hub</h2>
          <p className="text-slate-400 text-sm mt-1">Deep Learning, Machine Learning, AI, & Mathematics Assessment Paper.</p>
        </div>
        {quizList.length === 0 && !alreadyCompleted && (
          <button 
            onClick={generateTest}
            disabled={loading}
            className="bg-indigo-600 px-6 py-3 rounded-xl font-medium cursor-pointer hover:bg-indigo-500 transition-all text-sm shadow-lg shadow-indigo-600/20 border-none"
          >
            {loading ? "Loading Paper..." : "Load Assessment Paper"}
          </button>
        )}
      </div>

      {alreadyCompleted && quizList.length === 0 && (
        <div className="bg-slate-900 border border-slate-800 p-8 rounded-2xl text-center space-y-3 shadow-xl">
          <h3 className="text-xl font-bold text-indigo-400">Assessment Already Submitted</h3>
          <p className="text-slate-300 text-sm">You have already completed this test for your account. Retakes are not permitted.</p>
        </div>
      )}

      {warningMessage && (
        <div className="mb-4 p-4 rounded-xl bg-rose-950/60 border border-rose-800 text-rose-300 text-sm font-medium">
          {warningMessage}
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
                    ? 'bg-indigo-600/30 border-indigo-500 text-white shadow-lg shadow-indigo-500/10' 
                    : 'bg-slate-950/60 border-slate-800 text-slate-300 hover:border-slate-700 hover:bg-slate-950'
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
            <div className={`p-4 rounded-xl font-medium text-sm flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 border ${
              selectedOption.trim() === quizList[currentIndex].correctAnswer.trim()
                ? 'bg-emerald-950/40 text-emerald-400 border-emerald-800/60' 
                : 'bg-rose-950/40 text-rose-400 border-rose-800/60'
            }`}>
              <div>
                <span className="font-bold block mb-1">
                  {selectedOption.trim() === quizList[currentIndex].correctAnswer.trim() ? "Correct! (+1 Point)" : "Incorrect. (0 Points)"}
                </span>
                <span className="text-slate-300 text-xs">
                  {selectedOption.trim() !== quizList[currentIndex].correctAnswer.trim() && `Correct Option: ${quizList[currentIndex].correctAnswer}`}
                </span>
              </div>
              <button 
                onClick={handleNextQuestion}
                className="bg-indigo-600 hover:bg-indigo-500 text-white px-5 py-2.5 rounded-lg text-xs font-semibold cursor-pointer transition-all border-none"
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
          <p className="text-slate-300 text-sm">You have finished the core ML, DL, AI, and Mathematics assessment paper. Retakes are locked.</p>
          <div className="text-3xl font-mono font-bold text-emerald-400 my-2">
            Score: {score} / {quizList.length}
          </div>
        </div>
      )}
    </div>
  );
}