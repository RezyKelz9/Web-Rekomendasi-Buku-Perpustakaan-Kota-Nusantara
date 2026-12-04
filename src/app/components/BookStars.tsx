import { Star } from "lucide-react";

export function BookStars({ value, size = 12 }: { value: number; size?: number }) {
  return (
    <div className="flex items-center gap-0.5">
      {Array.from({ length: 5 }, (_, i) => (
        <Star
          key={i}
          size={size}
          className={i < Math.round(value) ? "text-yellow-400 fill-yellow-400" : "text-slate-300"}
        />
      ))}
    </div>
  );
}
