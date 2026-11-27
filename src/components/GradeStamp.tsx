import React from 'react';
import { CheckCircle2, AlertTriangle, Info, ShieldAlert } from 'lucide-react';
import { FoodGrade, GRADE_META } from '../types/nutrition';

interface GradeStampProps {
  grade: FoodGrade;
  size?: 'sm' | 'md' | 'lg';
  showVerdict?: boolean;
}

export const GradeStamp: React.FC<GradeStampProps> = ({
  grade,
  size = 'md',
  showVerdict = true,
}) => {
  const meta = GRADE_META[grade];

  const Icon =
    grade === 'A' || grade === 'B'
      ? CheckCircle2
      : grade === 'C'
      ? Info
      : grade === 'D'
      ? AlertTriangle
      : ShieldAlert;

  const boxSize =
    size === 'lg'
      ? 'w-14 h-14 text-2xl rounded-xl'
      : size === 'sm'
      ? 'w-8 h-8 text-sm rounded-md'
      : 'w-10 h-10 text-lg rounded-lg';

  return (
    <div className="inline-flex items-center gap-3">
      <div
        className={`${boxSize} ${meta.badgeClass} font-mono font-bold tabular-nums flex items-center justify-center shrink-0`}
        aria-label={`Food Grade ${grade}`}
      >
        {grade}
      </div>
      {showVerdict && (
        <div className="min-w-0">
          <div className={`inline-flex items-center gap-1.5 text-sm font-semibold ${meta.textClass}`}>
            <Icon className="w-4 h-4 shrink-0" />
            <span className="truncate">{meta.label}</span>
          </div>
          <p className="text-xs text-slate-500">
            {grade === 'A' || grade === 'B'
              ? 'Memenuhi kriteria Pilihan Lebih Sehat'
              : grade === 'C'
              ? 'Konsumsi dalam porsi wajar'
              : 'Tinggi Gula, Garam, atau Lemak Jenuh'}
          </p>
        </div>
      )}
    </div>
  );
};
