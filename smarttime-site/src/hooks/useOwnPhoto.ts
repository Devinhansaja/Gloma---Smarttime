"use client";

import { useEffect, useState } from "react";
import { getPhoto, type PhotoKind } from "@/store/photos";

/** Object URL for a seller-added product's stored photo, or null while loading / when there is none. */
export function useOwnPhoto(slug: string, kind: PhotoKind, enabled = true, index = 0) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!enabled) return;
    let u: string | null = null, live = true;
    getPhoto(slug, kind, index).then((b) => {
      if (!b || !live) return;
      u = URL.createObjectURL(b);
      setUrl(u);
    }).catch(() => {});
    return () => { live = false; if (u) URL.revokeObjectURL(u); setUrl(null); };
  }, [slug, kind, enabled, index]);
  return url;
}
