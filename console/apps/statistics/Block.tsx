/** One titled block of a report, separated from the one above by a hairline. */
export function Block({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="border-t border-hairline px-5 py-4 first:border-t-0">
      <h3 className="mb-3 text-[13px] font-semibold text-ink-2">{title}</h3>
      {children}
    </div>
  );
}
