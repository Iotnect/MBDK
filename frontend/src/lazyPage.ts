import { lazy, type ComponentType } from 'react';

const guardKey = (page: string) => `mbdk-page-reload:${page}`;

/** A page whose code could not be downloaded, usually because a new deployment replaced the file. */
export class PageLoadError extends Error {
    constructor(public readonly page: string, cause: unknown) {
        super(`Halaman ${page} gagal dimuatkan.`, { cause });
        this.name = 'PageLoadError';
    }
}

/** Reloads at most once per page until that page loads, so a broken deployment cannot cause a reload loop. */
export function reloadOnce(page: string): boolean {
    try {
        if (!navigator.onLine || sessionStorage.getItem(guardKey(page))) { return false; }
        sessionStorage.setItem(guardKey(page), 'true');
    } catch {
        return false;
    }
    window.location.reload();
    return true;
}

/**
 * Loads a page chunk on demand. Failures are only reported here: AppErrorBoundary decides on the
 * reload, because it sees just the page being shown and not one the user has already left.
 */
export function lazyPage<Name extends string>(name: Name, load: () => Promise<Record<Name, ComponentType>>) {
    return lazy(async () => {
        const module = await load().catch((cause: unknown) => { throw new PageLoadError(name, cause); });
        try {
            sessionStorage.removeItem(guardKey(name));
        } catch {
            // Pages remain usable when browser storage is unavailable.
        }
        return { default: module[name] };
    });
}
