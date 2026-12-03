/** Where a note or a reply was written, "in Church": the card stack's and the page's All (H75). */
export function ThreadLabel({ children }: { children: string }) {
  return (
    <span data-card-thread-label className="text-[10px] font-medium text-gray-500">
      {children}
    </span>
  );
}
