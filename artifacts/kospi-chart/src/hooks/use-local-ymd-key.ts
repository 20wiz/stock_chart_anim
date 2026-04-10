import { useEffect, useState } from "react";
import { format } from "date-fns";

/**
 * 로컬 캘린더 기준 오늘(YYYY-MM-DD) 문자열.
 * 자정·탭 포커스·1분 간격으로 바뀌면 갱신되어, OHLCV 쿼리 `to`가 하루 이상 밀리지 않게 합니다.
 */
export function useLocalYmdKey(): string {
  const [ymd, setYmd] = useState(() => format(new Date(), "yyyy-MM-dd"));

  useEffect(() => {
    const sync = () => {
      const next = format(new Date(), "yyyy-MM-dd");
      setYmd((prev) => (prev === next ? prev : next));
    };

    const onVisibility = () => {
      if (document.visibilityState === "visible") {
        sync();
      }
    };

    window.addEventListener("focus", sync);
    document.addEventListener("visibilitychange", onVisibility);
    const id = window.setInterval(sync, 60_000);

    return () => {
      window.removeEventListener("focus", sync);
      document.removeEventListener("visibilitychange", onVisibility);
      window.clearInterval(id);
    };
  }, []);

  return ymd;
}
