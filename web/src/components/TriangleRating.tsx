interface TriangleRatingProps {
  value: number;
  max?: number;
  size?: number;
  onChange?: (value: number) => void;
}

const filledColors = ['#A50000', '#D6A23E', '#252525'];

export default function TriangleRating({
  value,
  max = 5,
  size = 12,
  onChange,
}: TriangleRatingProps) {
  const rating = Math.max(0, Math.min(max, Math.round(value)));
  const triangles = Array.from({ length: max }, (_, index) => {
    const active = index < rating;
    const className = 'block shrink-0';
    const shape = (
      <svg
        width={size}
        height={size}
        viewBox="0 0 12 11"
        aria-hidden="true"
        className={className}
      >
        <path
          d="M6 1 11 10H1L6 1Z"
          fill={active ? filledColors[index % filledColors.length] : 'none'}
          stroke={active ? filledColors[index % filledColors.length] : '#A8A29E'}
          strokeWidth="1"
          strokeLinejoin="round"
        />
      </svg>
    );

    return onChange ? (
      <button
        key={index}
        type="button"
        aria-label={`Rate ${index + 1} out of ${max}`}
        aria-pressed={rating === index + 1}
        onClick={() => onChange(index + 1)}
        className="rounded-sm transition-transform hover:scale-125 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-crimson-700"
      >
        {shape}
      </button>
    ) : (
      <span key={index}>{shape}</span>
    );
  });

  return (
    <span
      className="inline-flex items-center gap-0.5"
      role={onChange ? 'group' : 'img'}
      aria-label={onChange ? 'Choose a rating' : `${rating} out of ${max}`}
    >
      {triangles}
    </span>
  );
}
