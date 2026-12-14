import { Star } from 'lucide-react';
import { cn } from '@/utils/cn';

interface StarRatingProps {
  rating: number;
  onChange?: (rating: number) => void;
  disabled?: boolean;
}

export function StarRating({
  rating,
  onChange,
  disabled = false,
}: StarRatingProps) {
  return (
    <div
      className="flex items-center gap-1"
      role="group"
      aria-label={`Rating: ${rating} out of 5`}
    >
      {[1, 2, 3, 4, 5].map((value) => {
        const star = (
          <Star
            aria-hidden="true"
            className={cn(
              onChange ? 'h-7 w-7' : 'h-4 w-4',
              value <= rating
                ? 'fill-amber-400 text-amber-500'
                : 'text-slate-300',
            )}
          />
        );

        return onChange ? (
          <button
            key={value}
            type="button"
            disabled={disabled}
            aria-label={`Rate ${value} out of 5`}
            aria-pressed={rating === value}
            onClick={() => onChange(value)}
            className="rounded p-1 transition-all duration-150 hover:scale-110 active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {star}
          </button>
        ) : (
          <span key={value}>{star}</span>
        );
      })}
    </div>
  );
}
