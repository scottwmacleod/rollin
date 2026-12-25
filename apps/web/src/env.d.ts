declare module "*/sm-posthog.js" {
  export function startPostHog(config: {
    token: string;
    product: string;
    options?: Record<string, unknown>;
  }): void;
  export function captureException(error: unknown, properties?: Record<string, unknown>): void;
  export function capture(event: string, properties?: Record<string, unknown>): void;
}
