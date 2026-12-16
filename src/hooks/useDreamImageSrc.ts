import { useCallback, useEffect, useRef } from "react";
import { fetchDream } from "@infinidream/shared/api/dream/query/useDream";
import { dreamImageUrl } from "../utils/resolve-dream-media";

interface DreamImageSource {
  dreamUuid?: string;
  imageUrl: string;
  onResolved: (imageUrl: string) => void;
}

export function useDreamImageSrc({
  dreamUuid,
  imageUrl,
  onResolved,
}: DreamImageSource) {
  const retriedUrl = useRef<string | undefined>(undefined);

  const refresh = useCallback(async () => {
    if (!dreamUuid || retriedUrl.current === imageUrl) return;
    retriedUrl.current = imageUrl;
    const dream = await fetchDream(dreamUuid, { staleTime: 0 }).catch(
      () => undefined,
    );
    const fresh = dreamImageUrl(dream);
    if (fresh && fresh !== imageUrl) onResolved(fresh);
  }, [dreamUuid, imageUrl, onResolved]);

  useEffect(() => {
    if (dreamUuid && !imageUrl) void refresh();
  }, [dreamUuid, imageUrl, refresh]);

  return {
    src: imageUrl,
    onError: dreamUuid ? () => void refresh() : undefined,
  };
}
