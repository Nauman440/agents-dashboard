"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { postLooksLong, type ReadablePost } from "@/lib/data/content-queue";

export function ReadMorePost({ readable }: { readable: ReadablePost }) {
  const [open, setOpen] = useState(false);
  const [overflows, setOverflows] = useState(() => postLooksLong(readable));
  const bodyRef = useRef<HTMLDivElement>(null);
  const empty = !readable.headline && !readable.text && !readable.hashtags;

  useLayoutEffect(() => {
    const node = bodyRef.current;
    if (!node || open) return;
    setOverflows(node.scrollHeight > node.clientHeight + 1);
  }, [open, readable.headline, readable.text, readable.hashtags]);

  if (empty) {
    return <p className="mt-4 text-base leading-7 text-ink">No post text yet.</p>;
  }

  return (
    <div className="mt-4 max-w-2xl rounded-2xl bg-bg px-4 py-4 sm:px-5">
      <div
        ref={bodyRef}
        className={`text-base leading-7 text-ink ${open ? "" : "max-h-28 overflow-hidden"}`}
      >
        {readable.headline ? (
          <p className="whitespace-pre-wrap">
            <span className="font-semibold">{readable.headlineLabel}: </span>
            {readable.headline}
          </p>
        ) : null}
        {readable.text ? (
          <p className={`whitespace-pre-wrap ${readable.headline ? "mt-3" : ""}`}>{readable.text}</p>
        ) : null}
        {readable.hashtags ? (
          <p className={`whitespace-pre-wrap text-muted ${readable.headline || readable.text ? "mt-3" : ""}`}>
            {readable.hashtags}
          </p>
        ) : null}
      </div>
      {overflows || open ? (
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen((value) => !value)}
          className="mt-3 inline-flex min-h-11 items-center rounded-full border border-line bg-surface px-4 text-base font-semibold text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mark"
        >
          {open ? "Show less" : "Read more"}
        </button>
      ) : null}
    </div>
  );
}
