// Placeholder shown the instant a screen is opened, until its data arrives.
export function PageSkeleton() {
  const block = "card motion-safe:animate-pulse";
  return (
    <div role="status" aria-label="Loading" className="animate-fade">
      <div className="mb-6 sm:mb-8">
        <div className="h-3.5 w-28 rounded-full bg-white/6" />
        <div className="mt-3 h-9 w-48 rounded-xl bg-white/8" />
      </div>
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-12">
        <div className={`${block} col-span-2 h-60 lg:col-span-7`} />
        <div className={`${block} col-span-2 h-60 lg:col-span-5`} />
        <div className={`${block} h-28 lg:col-span-3`} />
        <div className={`${block} h-28 lg:col-span-3`} />
        <div className={`${block} h-28 lg:col-span-3`} />
        <div className={`${block} h-28 lg:col-span-3`} />
      </div>
    </div>
  );
}
