/** The public address of this web app. Server only. */
export const appUrl = (): string => (process.env.APP_URL ?? 'http://localhost:3100').replace(/\/+$/, '');
