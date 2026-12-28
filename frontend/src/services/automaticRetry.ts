import { useEffect, useRef, useState } from 'react';

const FIRST_DELAY_MS = 10_000;
const LONGEST_DELAY_MS = 60_000;

export const retryNote = 'Mencuba semula secara automatik…';

/** Waits longer after every failure in a row, so a struggling server is not flooded. */
export function retryDelay(failures: number): number {
    const delay = Math.min(LONGEST_DELAY_MS, FIRST_DELAY_MS * 2 ** Math.min(failures - 1, 3));
    return delay + Math.random() * delay * 0.1;
}

/** Calls `retry` by itself for as long as `failed` stays or becomes true again. */
export function useAutomaticRetry({ failed, loaded, retry }: { failed: boolean; loaded: boolean; retry: () => void }): void {
    const retries = useRef(0);
    const latestRetry = useRef(retry);
    latestRetry.current = retry;
    // A retry can fail so fast that `failed` never turns false in between; the round still plans the next one.
    const [round, setRound] = useState(0);

    useEffect(() => { if (loaded) { retries.current = 0; } }, [loaded]);

    useEffect(() => {
        if (!failed) { return; }
        const timer = setTimeout(() => {
            retries.current += 1;
            setRound((value) => value + 1);
            latestRetry.current();
        }, retryDelay(retries.current + 1));
        return () => clearTimeout(timer);
    }, [failed, round]);
}
