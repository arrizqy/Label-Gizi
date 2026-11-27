import React, { useState } from 'react';
import {
  CheckCircle2,
  XCircle,
  ArrowRight,
  RotateCcw,
  Award,
  Scale,
  ClipboardCheck,
} from 'lucide-react';
import { COMPARISON_CHALLENGES, QUIZ_QUESTIONS } from '../data/seedData';
import { QuizAttempt } from '../types/nutrition';
import { GradeStamp } from './GradeStamp';

interface ActivityQuizViewProps {
  quizAttempts: QuizAttempt[];
  onSaveQuizAttempt: (payload: {
    score: number;
    totalQuestions: number;
    weakTopics: string[];
  }) => Promise<void>;
}

export const ActivityQuizView: React.FC<ActivityQuizViewProps> = ({
  quizAttempts,
  onSaveQuizAttempt,
}) => {
  const [activeMode, setActiveMode] = useState<'compare' | 'quiz'>('compare');

  // Activity 1: Head-to-head comparison state
  const [cmpIndex, setCmpIndex] = useState(0);
  const [cmpChoice, setCmpChoice] = useState<'A' | 'B' | null>(null);
  const [cmpScore, setCmpScore] = useState(0);
  const [cmpFinished, setCmpFinished] = useState(false);

  // Activity 2: 8-Question Evaluation Quiz state
  const [qIndex, setQIndex] = useState(0);
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [answers, setAnswers] = useState<{ correct: boolean; topic: string }[]>([]);
  const [quizFinished, setQuizFinished] = useState(false);
  const [savingQuiz, setSavingQuiz] = useState(false);

  const currentCmp = COMPARISON_CHALLENGES[cmpIndex];
  const currentQuestion = QUIZ_QUESTIONS[qIndex];

  const handleSelectComparison = (choice: 'A' | 'B') => {
    if (cmpChoice !== null) return;
    setCmpChoice(choice);
    if (choice === currentCmp.correctChoice) {
      setCmpScore((s) => s + 1);
    }
  };

  const handleNextComparison = () => {
    if (cmpIndex + 1 < COMPARISON_CHALLENGES.length) {
      setCmpIndex((i) => i + 1);
      setCmpChoice(null);
    } else {
      setCmpFinished(true);
    }
  };

  const resetComparison = () => {
    setCmpIndex(0);
    setCmpChoice(null);
    setCmpScore(0);
    setCmpFinished(false);
  };

  const handleSelectQuizOption = (idx: number) => {
    if (selectedOption !== null) return;
    setSelectedOption(idx);
    const isCorrect = idx === currentQuestion.correctIndex;
    setAnswers((prev) => [...prev, { correct: isCorrect, topic: currentQuestion.topic }]);
  };

  const handleNextQuestion = async () => {
    if (qIndex + 1 < QUIZ_QUESTIONS.length) {
      setQIndex((i) => i + 1);
      setSelectedOption(null);
    } else {
      setQuizFinished(true);
      const finalScore = answers.filter((a) => a.correct).length;
      const weakTopics = Array.from(
        new Set(answers.filter((a) => !a.correct).map((a) => a.topic))
      );
      setSavingQuiz(true);
      try {
        await onSaveQuizAttempt({
          score: finalScore,
          totalQuestions: QUIZ_QUESTIONS.length,
          weakTopics,
        });
      } finally {
        setSavingQuiz(false);
      }
    }
  };

  const resetQuiz = () => {
    setQIndex(0);
    setSelectedOption(null);
    setAnswers([]);
    setQuizFinished(false);
  };

  const latestAttempt = quizAttempts[0];

  return (
    <div className="space-y-8">
      {/* Header & Mode Switcher */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-emerald-700">
            Aktivitas Evaluasi · Uji Kemampuan Memilih Makanan Lebih Sehat
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
            Latihan &amp; Kuis Pemahaman Label Gizi
          </h1>
          <p className="text-sm text-slate-600 max-w-2xl">
            Ukur pemahaman Anda melalui tantangan perbandingan dua label kemasan nyata dan kuis
            evaluasi. Hasil kuis otomatis tersimpan ke Dashboard Kesehatan.
          </p>
        </div>

        <div className="inline-flex items-center p-1 bg-slate-100 rounded-lg shrink-0 self-start">
          <button
            type="button"
            onClick={() => setActiveMode('compare')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-md text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              activeMode === 'compare'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Scale className="w-4 h-4" />
            Bandingkan 2 Label
          </button>
          <button
            type="button"
            onClick={() => setActiveMode('quiz')}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-md text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              activeMode === 'quiz'
                ? 'bg-white text-slate-900 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <ClipboardCheck className="w-4 h-4" />
            Kuis Evaluasi (8 Soal)
          </button>
        </div>
      </div>

      {/* Activity 1: Head-to-Head Label Comparison */}
      {activeMode === 'compare' && (
        <section className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-6">
          {cmpFinished ? (
            <div className="py-8 text-center space-y-4 max-w-md mx-auto">
              <Award className="w-12 h-12 text-emerald-600 mx-auto" />
              <h2 className="text-2xl font-bold text-slate-900">Tantangan Perbandingan Selesai</h2>
              <p className="text-sm text-slate-600">
                Anda memilih opsi yang lebih sehat dengan tepat pada{' '}
                <strong className="font-mono tabular-nums text-slate-900">
                  {cmpScore} dari {COMPARISON_CHALLENGES.length}
                </strong>{' '}
                kasus produk kemasan.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={resetComparison}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-slate-200 text-sm font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                  Ulangi Tantangan
                </button>
                <button
                  type="button"
                  onClick={() => setActiveMode('quiz')}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold cursor-pointer"
                >
                  Lanjut ke Kuis 8 Soal
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-4">
                <div>
                  <p className="text-xs font-mono text-emerald-700 font-semibold">
                    Kasus {cmpIndex + 1} dari {COMPARISON_CHALLENGES.length}
                  </p>
                  <h2 className="text-xl font-bold text-slate-900 mt-0.5">{currentCmp.title}</h2>
                </div>
                <p className="text-xs font-mono tabular-nums text-slate-500">
                  Skor benar: {cmpScore}/{COMPARISON_CHALLENGES.length}
                </p>
              </div>

              <p className="text-sm text-slate-700">{currentCmp.scenario}</p>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {(['A', 'B'] as const).map((side) => {
                  const opt = side === 'A' ? currentCmp.optionA : currentCmp.optionB;
                  const isPicked = cmpChoice === side;
                  const isCorrect = currentCmp.correctChoice === side;
                  const revealed = cmpChoice !== null;

                  let cardBorder = 'border-slate-200 hover:border-emerald-500';
                  if (revealed) {
                    if (isCorrect) cardBorder = 'border-emerald-600 bg-emerald-50/40';
                    else if (isPicked) cardBorder = 'border-red-400 bg-red-50/40';
                    else cardBorder = 'border-slate-200 opacity-75';
                  }

                  return (
                    <button
                      key={side}
                      type="button"
                      disabled={revealed}
                      onClick={() => handleSelectComparison(side)}
                      className={`text-left border rounded-xl p-5 transition-colors space-y-4 cursor-pointer disabled:cursor-default ${cardBorder}`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="text-xs font-semibold text-slate-500">Pilihan {side}</p>
                          <h3 className="text-base font-bold text-slate-900 mt-0.5">{opt.name}</h3>
                          <p className="text-xs text-slate-500">{opt.servingInfo}</p>
                        </div>
                        {revealed && <GradeStamp grade={opt.grade} size="sm" showVerdict={false} />}
                      </div>

                      <div className="grid grid-cols-3 gap-2 pt-3 border-t border-slate-200/80 text-xs">
                        <div>
                          <span className="text-slate-400 block">Kalori</span>
                          <span className="font-mono font-semibold tabular-nums text-slate-900">
                            {opt.calories} kkal
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-400 block">Gula</span>
                          <span className="font-mono font-semibold tabular-nums text-slate-900">
                            {opt.sugarG} g
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-400 block">Natrium</span>
                          <span className="font-mono font-semibold tabular-nums text-slate-900">
                            {opt.sodiumMg} mg
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-400 block">Lemak Jenuh</span>
                          <span className="font-mono font-semibold tabular-nums text-slate-900">
                            {opt.saturatedFatG} g
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-400 block">Serat</span>
                          <span className="font-mono font-semibold tabular-nums text-slate-900">
                            {opt.fiberG} g
                          </span>
                        </div>
                        <div>
                          <span className="text-slate-400 block">Protein</span>
                          <span className="font-mono font-semibold tabular-nums text-slate-900">
                            {opt.proteinG} g
                          </span>
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>

              {cmpChoice !== null && (
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-start gap-3">
                    {cmpChoice === currentCmp.correctChoice ? (
                      <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                    ) : (
                      <XCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
                    )}
                    <div className="space-y-1">
                      <p className="text-sm font-bold text-slate-900">
                        {cmpChoice === currentCmp.correctChoice
                          ? 'Tepat! Anda memilih produk lebih sehat.'
                          : `Kurang tepat — Pilihan ${currentCmp.correctChoice} lebih sehat.`}
                      </p>
                      <p className="text-xs text-slate-600 leading-relaxed">
                        {currentCmp.explanation}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleNextComparison}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 hover:bg-emerald-700 text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {cmpIndex + 1 < COMPARISON_CHALLENGES.length
                      ? 'Kasus Berikutnya'
                      : 'Lihat Hasil'}
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              )}
            </>
          )}
        </section>
      )}

      {/* Activity 2: 8-Question Comprehension Quiz */}
      {activeMode === 'quiz' && (
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-8 bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 space-y-6">
            {quizFinished ? (
              <div className="py-6 space-y-6 text-center max-w-lg mx-auto">
                <Award className="w-12 h-12 text-emerald-600 mx-auto" />
                <div className="space-y-2">
                  <h2 className="text-2xl font-bold text-slate-900">
                    Hasil Evaluasi Pemahaman Label Gizi
                  </h2>
                  <p className="text-3xl font-extrabold font-mono tabular-nums text-emerald-700">
                    {answers.filter((a) => a.correct).length} / {QUIZ_QUESTIONS.length} (
                    {Math.round(
                      (answers.filter((a) => a.correct).length / QUIZ_QUESTIONS.length) * 100
                    )}
                    %)
                  </p>
                  <p className="text-sm text-slate-600">
                    {savingQuiz
                      ? 'Menyimpan skor ke riwayat pemahaman...'
                      : 'Skor pemahaman telah direkam dan disinkronkan ke Dashboard Kesehatan Anda.'}
                  </p>
                </div>

                {answers.some((a) => !a.correct) && (
                  <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-left space-y-1">
                    <p className="text-xs font-semibold text-amber-900">
                      Topik yang perlu ditinjau kembali:
                    </p>
                    <p className="text-xs text-amber-800">
                      {Array.from(
                        new Set(answers.filter((a) => !a.correct).map((a) => a.topic))
                      ).join(' · ')}
                    </p>
                  </div>
                )}

                <button
                  type="button"
                  onClick={resetQuiz}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-slate-900 hover:bg-emerald-700 text-white text-sm font-semibold cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                  Kerjakan Ulang Kuis
                </button>
              </div>
            ) : (
              <>
                <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                  <span className="text-xs font-mono font-semibold text-emerald-700">
                    Soal {qIndex + 1} / {QUIZ_QUESTIONS.length} · Topik: {currentQuestion.topic}
                  </span>
                  <span className="text-xs font-mono tabular-nums text-slate-500">
                    Benar: {answers.filter((a) => a.correct).length}
                  </span>
                </div>

                <h2 className="text-lg font-bold text-slate-900 leading-snug">
                  {currentQuestion.question}
                </h2>

                <div className="space-y-2.5">
                  {currentQuestion.options.map((option, idx) => {
                    const isPicked = selectedOption === idx;
                    const isCorrect = currentQuestion.correctIndex === idx;
                    const revealed = selectedOption !== null;

                    let style = 'border-slate-200 bg-white hover:bg-slate-50 text-slate-800';
                    if (revealed) {
                      if (isCorrect) style = 'border-emerald-600 bg-emerald-50 text-emerald-950 font-semibold';
                      else if (isPicked) style = 'border-red-400 bg-red-50 text-red-900';
                      else style = 'border-slate-200 bg-white text-slate-400';
                    }

                    return (
                      <button
                        key={idx}
                        type="button"
                        disabled={revealed}
                        onClick={() => handleSelectQuizOption(idx)}
                        className={`w-full text-left px-4 py-3 rounded-xl border text-sm transition-colors flex items-center justify-between gap-3 cursor-pointer disabled:cursor-default ${style}`}
                      >
                        <span>{option}</span>
                        {revealed && isCorrect && (
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                        )}
                        {revealed && isPicked && !isCorrect && (
                          <XCircle className="w-4 h-4 text-red-600 shrink-0" />
                        )}
                      </button>
                    );
                  })}
                </div>

                {selectedOption !== null && (
                  <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="space-y-1">
                      <p className="text-xs font-bold text-slate-900">Pembahasan</p>
                      <p className="text-xs text-slate-600 leading-relaxed">
                        {currentQuestion.explanation}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleNextQuestion}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      {qIndex + 1 < QUIZ_QUESTIONS.length ? 'Soal Selanjutnya' : 'Selesai & Simpan'}
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                )}
              </>
            )}
          </div>

          {/* Quiz History Sidebar */}
          <aside className="lg:col-span-4 bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
            <h3 className="text-base font-bold text-slate-900">Riwayat Skor Pemahaman</h3>
            {latestAttempt ? (
              <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 space-y-1">
                <p className="text-xs text-emerald-800">Percobaan Terakhir</p>
                <p className="text-2xl font-bold font-mono tabular-nums text-emerald-950">
                  {latestAttempt.percentage}% ({latestAttempt.score}/{latestAttempt.totalQuestions})
                </p>
              </div>
            ) : (
              <p className="text-xs text-slate-500">
                Belum ada riwayat kuis. Selesaikan 8 soal untuk merekam skor awal Anda.
              </p>
            )}

            {quizAttempts.length > 0 && (
              <div className="divide-y divide-slate-100">
                {quizAttempts.slice(0, 5).map((att) => (
                  <div key={att.id} className="py-2.5 flex items-center justify-between text-xs">
                    <span className="text-slate-600">
                      {new Date(att.completedAt).toLocaleDateString('id-ID', {
                        day: 'numeric',
                        month: 'short',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                    <span className="font-mono font-semibold tabular-nums text-slate-900">
                      {att.score}/{att.totalQuestions} ({att.percentage}%)
                    </span>
                  </div>
                ))}
              </div>
            )}
          </aside>
        </section>
      )}
    </div>
  );
};
