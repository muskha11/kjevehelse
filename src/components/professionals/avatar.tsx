import type { RenderImage } from "@/lib/media-variants";
import { cn } from "@/lib/utils";

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("");
}

/** Profile photo, or initials when there is none. Decorative: the name is always next to it. */
export function Avatar({
  name,
  photo,
  className,
}: {
  name: string;
  photo: RenderImage | null;
  className?: string;
}) {
  if (photo) {
    return (
      <picture>
        {photo.sources.map((s) => (
          <source key={s.type} type={s.type} srcSet={s.srcSet} sizes="160px" />
        ))}
        <img
          src={photo.src}
          alt=""
          width={photo.width}
          height={photo.height}
          className={cn("rounded-full object-cover", className)}
        />
      </picture>
    );
  }
  return (
    <span
      aria-hidden="true"
      className={cn(
        "flex items-center justify-center rounded-full bg-primary-soft font-semibold text-primary-soft-foreground",
        className,
      )}
    >
      {initials(name)}
    </span>
  );
}
