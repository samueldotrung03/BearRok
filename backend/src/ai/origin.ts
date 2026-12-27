// Whether a model call was started by the app on its own or by the student. Work runs inside
// withOrigin(); every call started inside it can read currentOrigin() without it being passed down.
import { AsyncLocalStorage } from 'node:async_hooks';

export type AiOrigin = 'automatic' | 'by-hand';

const context = new AsyncLocalStorage<AiOrigin>();

/** Run `fn` with `origin` as the origin of everything it starts. */
export const withOrigin = <T>(origin: AiOrigin, fn: () => Promise<T>): Promise<T> => context.run(origin, fn);

/** The origin of the work this code is running in, if any. */
export const currentOrigin = (): AiOrigin | undefined => context.getStore();
