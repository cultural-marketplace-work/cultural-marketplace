import TriangleRating from '@/components/TriangleRating';

interface ProductRatingProps {
  rating?: { avg: number; count: number };
  size?: number;
}

export default function ProductRating({ rating, size = 10 }: ProductRatingProps) {
  const count = rating?.count ?? 0;
  const average = rating?.avg ?? 0;
  const hasRatings = count > 0;

  return (
    <div className="flex items-center gap-1.5 text-[10px] text-stone-500">
      <TriangleRating value={hasRatings ? average : 0} size={size} />
      {hasRatings ? (
        <span>
          <span className="font-semibold text-charcoal-900">{average.toFixed(1)}</span>
          <span className="ml-1">
            ({count} {count === 1 ? 'review' : 'reviews'})
          </span>
        </span>
      ) : (
        <span>No ratings yet</span>
      )}
    </div>
  );
}
