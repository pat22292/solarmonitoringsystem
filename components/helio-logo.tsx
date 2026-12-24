import Image from "next/image";

/** HELIO brand mark supplied as a transparent PNG lockup. */
export function HelioLogo({
  className = "h-11 w-14",
  alt = "Helio Solar Monitoring System logo",
}: {
  className?: string;
  alt?: string;
}) {
  return (
    <span className={`relative inline-flex shrink-0 items-center justify-center ${className}`}>
      <Image
        src="/helio-logo.png"
        alt={alt}
        width={560}
        height={390}
        className="h-full w-full object-contain"
        priority
      />
    </span>
  );
}
