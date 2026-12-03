'use client';

import { useState } from 'react';
import { MoreHorizontal } from 'lucide-react';

/**
 * The composer's `…` (review), at the end of the title's row — no face of
 * mine, the writer always being me (Yoonji, in the session) — whose one item asks for the
 * page's description, or takes the asked-for field away again. The field
 * is never shown unasked, so it is not taken for the body.
 */
export function ComposeTop({
  describing,
  onDescribing,
}: {
  describing: boolean;
  onDescribing: (on: boolean) => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    // Centred on the title's row, beside the icon (H75: the title is one small line).
    <div data-compose-top className="flex shrink-0 items-center">
      <div className="relative shrink-0">
        <button
          type="button"
          aria-label="More"
          aria-expanded={open}
          data-compose-more
          onClick={() => setOpen((was) => !was)}
          className="flex h-8 w-8 items-center justify-center text-gray-500"
        >
          <MoreHorizontal aria-hidden size={18} />
        </button>
        {open ? (
          <ul
            role="menu"
            data-compose-menu
            className="absolute top-full right-0 z-10 flex w-56 flex-col rounded-xl border border-gray-100 bg-white py-1 text-sm shadow-lg"
          >
            <li>
              <button
                type="button"
                role="menuitem"
                data-compose-description={describing ? 'hide' : 'add'}
                onClick={() => {
                  setOpen(false);
                  onDescribing(!describing);
                }}
                className="text-ink flex w-full items-center px-3 py-2 text-left hover:bg-gray-100"
              >
                {describing ? 'Hide page description' : 'Add page description'}
              </button>
            </li>
          </ul>
        ) : null}
      </div>
    </div>
  );
}
