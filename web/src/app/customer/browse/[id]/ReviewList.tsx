import type { ProductReview } from '@/lib/types';
import TriangleRating from '@/components/TriangleRating';

export default function ReviewList({ reviews, empty }: { reviews: ProductReview[]; empty: string }) {
  if (reviews.length === 0) return <p className="mt-3 text-xs text-charcoal-500">{empty}</p>;

  const avg = reviews.reduce((s, r) => s + r.review_rating, 0) / reviews.length;

  return (
    <div className="mt-3">
      <p className="text-xs text-charcoal-500">
        <span className="text-sm font-bold text-charcoal-900">{avg.toFixed(1)}</span> / 5 ·{' '}
        {reviews.length} review{reviews.length > 1 ? 's' : ''}
      </p>
      <div className="mt-2 max-h-[240px] space-y-3 overflow-y-auto pr-1">
        {reviews.map((r) => (
          <div key={r.id} className="border-b border-abaca-200 pb-2 last:border-0">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-charcoal-900">{r.customer_name || 'Customer'}</span>
              <TriangleRating value={r.review_rating} />
            </div>
            {r.review_comment && (
              <p className="mt-1 text-xs leading-snug text-charcoal-600">“{r.review_comment}”</p>
            )}
            {r.reviewed_at && (
              <p className="mt-0.5 text-[10px] text-charcoal-400">
                {new Date(r.reviewed_at).toLocaleDateString('en-PH', {
                  day: 'numeric',
                  month: 'short',
                  year: 'numeric',
                })}
              </p>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
